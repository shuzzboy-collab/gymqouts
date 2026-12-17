import crypto from 'node:crypto';
import type { AttendanceRecord, FeeReceipt, GymState, SheetsSyncLog } from '../src/types/gym.ts';
import {
  ATTENDANCE_SHEET_HEADERS,
  ATTENDANCE_SHEET_TAB,
  FEE_PAYMENTS_SHEET_HEADERS,
  FEE_PAYMENTS_SHEET_TAB,
  PROTECTED_SHEET_TABS,
  formatAttendanceSheetRow,
  formatFeePaymentSheetRow,
  validateSafeWebhookUrl,
} from '../src/utils/gymLogic.ts';
import { getServerWebhookUrl } from './database.ts';

interface ServiceAccountCreds {
  clientEmail: string;
  privateKey: string;
}

export interface SyncExecutionResult {
  ok: boolean;
  status: 'Success' | 'Warning' | 'Error';
  rowsSynced: number;
  durationMs: number;
  summary: string;
  errorDetail?: string;
}

function getServiceAccountCredentials(): ServiceAccountCreds | null {
  const rawJson = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? '').trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as { client_email?: string; private_key?: string };
      if (parsed.client_email && parsed.private_key) {
        return {
          clientEmail: parsed.client_email.trim(),
          privateKey: parsed.private_key.replace(/\\n/g, '\n'),
        };
      }
    } catch {
      // Ignore malformed JSON and fall back to individual vars
    }
  }

  const clientEmail = (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? '').trim();
  const privateKey = (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ?? '')
    .trim()
    .replace(/\\n/g, '\n');

  if (clientEmail && privateKey) {
    return { clientEmail, privateKey };
  }
  return null;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function fetchGoogleAccessToken(creds: ServiceAccountCreds): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      exp: nowSec + 3600,
      iat: nowSec,
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = base64UrlEncode(signer.sign(creds.privateKey));
  const assertion = `${signingInput}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
    signal: AbortSignal.timeout(10000),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => '');
    throw new Error(
      `Google OAuth token exchange failed (${tokenRes.status}): ${errText.slice(0, 200)}`
    );
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error('Google OAuth response did not include an access_token.');
  }
  return tokenJson.access_token;
}

async function postToSafeWebhook(
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<{ status: number; bodyText: string; parsedJson: Record<string, unknown> | null }> {
  const initialCheck = validateSafeWebhookUrl(webhookUrl);
  if (!initialCheck.ok) {
    throw new Error(initialCheck.error);
  }

  let currentUrl = initialCheck.url;
  let method: 'POST' | 'GET' = 'POST';
  let body: string | undefined = JSON.stringify(payload);

  // Google Apps Script web app URLs frequently issue a 302 redirect to script.googleusercontent.com
  for (let hop = 0; hop < 4; hop += 1) {
    const res = await fetch(currentUrl, {
      method,
      headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error(`Webhook redirect (${res.status}) missing Location header.`);
      }
      const nextUrl = new URL(location, currentUrl).toString();
      const nextCheck = validateSafeWebhookUrl(nextUrl);
      if (!nextCheck.ok) {
        throw new Error(`Blocked unsafe webhook redirect target: ${nextCheck.error}`);
      }
      currentUrl = nextCheck.url;
      // 302/303 after POST follows as GET to retrieve Apps Script JSON response
      method = 'GET';
      body = undefined;
      continue;
    }

    const bodyText = await res.text();
    let parsedJson: Record<string, unknown> | null = null;
    try {
      parsedJson = JSON.parse(bodyText) as Record<string, unknown>;
    } catch {
      parsedJson = null;
    }
    return { status: res.status, bodyText, parsedJson };
  }

  throw new Error('Too many redirects returned by webhook URL.');
}

async function getNextAppendRowIndex(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<number> {
  const range = encodeURIComponent(`'${tabName}'!A:A`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Unable to read "${tabName}" rows (${res.status}): ${txt.slice(0, 180)}`);
  }
  const json = (await res.json()) as { values?: unknown[][] };
  const existingCount = Array.isArray(json.values) ? json.values.length : 0;
  return Math.max(2, existingCount + 1);
}

function getTabNamesFromState(state: GymState): {
  attendanceTab: string;
  feeTab: string;
  attendanceEnabled: boolean;
  feeEnabled: boolean;
} {
  const att = state.sheetsConfig.mappings.find((m) => m.entity === 'attendance');
  const fee = state.sheetsConfig.mappings.find((m) => m.entity === 'receipts');

  const safeTabName = (name: string | undefined, fallback: string) => {
    const cleaned = (name ?? fallback).trim();
    if (!cleaned || PROTECTED_SHEET_TABS.some((p) => p.toLowerCase() === cleaned.toLowerCase())) {
      return fallback;
    }
    return cleaned;
  };

  return {
    attendanceTab: safeTabName(att?.tabName, ATTENDANCE_SHEET_TAB),
    feeTab: safeTabName(fee?.tabName, FEE_PAYMENTS_SHEET_TAB),
    attendanceEnabled: att ? att.enabled : true,
    feeEnabled: fee ? fee.enabled : true,
  };
}

export async function testGoogleSheetsConnection(state: GymState): Promise<SyncExecutionResult> {
  const started = Date.now();
  const sheetId = state.sheetsConfig.spreadsheetId.trim();
  if (!sheetId) {
    return {
      ok: false,
      status: 'Error',
      rowsSynced: 0,
      durationMs: Date.now() - started,
      summary: 'Target Google Sheet ID is missing.',
      errorDetail: 'Enter a valid Google Sheet URL or Sheet ID before testing.',
    };
  }

  const webhookUrl = getServerWebhookUrl();
  const creds = getServiceAccountCredentials();
  const { attendanceTab, feeTab } = getTabNamesFromState(state);

  if (webhookUrl) {
    try {
      const response = await postToSafeWebhook(webhookUrl, {
        action: 'test',
        spreadsheetId: sheetId,
        targetTabs: [attendanceTab, feeTab],
        protectedTabs: [...PROTECTED_SHEET_TABS],
      });
      const durationMs = Date.now() - started;
      if (response.status >= 400) {
        return {
          ok: false,
          status: 'Error',
          rowsSynced: 0,
          durationMs,
          summary: `Webhook returned HTTP ${response.status}.`,
          errorDetail: response.bodyText.slice(0, 220) || `HTTP ${response.status}`,
        };
      }
      if (response.parsedJson && response.parsedJson.ok === false) {
        const msg = String(response.parsedJson.error || 'Webhook reported a failure.');
        return {
          ok: false,
          status: 'Error',
          rowsSynced: 0,
          durationMs,
          summary: 'Webhook test failed.',
          errorDetail: msg,
        };
      }
      return {
        ok: true,
        status: 'Success',
        rowsSynced: 0,
        durationMs,
        summary: `Connected via Apps Script webhook to "${attendanceTab}" & "${feeTab}" (Dashboard formulas protected).`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'Error',
        rowsSynced: 0,
        durationMs: Date.now() - started,
        summary: 'Webhook connection check failed.',
        errorDetail: err instanceof Error ? err.message : 'Unable to reach webhook URL.',
      };
    }
  }

  if (creds) {
    try {
      const token = await fetchGoogleAccessToken(creds);
      const res = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}?fields=properties.title,sheets.properties.title`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(10000),
        }
      );
      const durationMs = Date.now() - started;
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        return {
          ok: false,
          status: 'Error',
          rowsSynced: 0,
          durationMs,
          summary: `Google Sheets API error (${res.status}).`,
          errorDetail:
            res.status === 403
              ? `Share sheet "${sheetId}" with ${creds.clientEmail} as Editor.`
              : txt.slice(0, 220),
        };
      }
      const meta = (await res.json()) as {
        properties?: { title?: string };
        sheets?: Array<{ properties?: { title?: string } }>;
      };
      const sheetTitles = (meta.sheets ?? [])
        .map((s) => s.properties?.title ?? '')
        .filter(Boolean);
      const missing = [attendanceTab, feeTab].filter((t) => !sheetTitles.includes(t));
      if (missing.length > 0) {
        return {
          ok: false,
          status: 'Warning',
          rowsSynced: 0,
          durationMs,
          summary: `Connected to "${meta.properties?.title || sheetId}", missing tab(s): ${missing.join(', ')}.`,
          errorDetail: `Create tabs ${missing.join(' & ')} in your spreadsheet before syncing.`,
        };
      }
      return {
        ok: true,
        status: 'Success',
        rowsSynced: 0,
        durationMs,
        summary: `Verified Google Sheets API access to "${meta.properties?.title || sheetId}" (${attendanceTab} & ${feeTab}).`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'Error',
        rowsSynced: 0,
        durationMs: Date.now() - started,
        summary: 'Service Account verification failed.',
        errorDetail: err instanceof Error ? err.message : 'Service Account error.',
      };
    }
  }

  return {
    ok: false,
    status: 'Error',
    rowsSynced: 0,
    durationMs: Date.now() - started,
    summary: 'No server-side Google Sheets connection configured.',
    errorDetail:
      'Save a Google Apps Script Web App webhook URL or configure GOOGLE_SERVICE_ACCOUNT_EMAIL & GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY in server secrets.',
  };
}

export async function syncAttendanceEventToSheet(
  state: GymState,
  record: AttendanceRecord
): Promise<SyncExecutionResult> {
  const started = Date.now();
  const { attendanceTab, attendanceEnabled } = getTabNamesFromState(state);
  if (!state.sheetsConfig.autoSyncEnabled || !attendanceEnabled) {
    return {
      ok: true,
      status: 'Warning',
      rowsSynced: 0,
      durationMs: Date.now() - started,
      summary: 'Attendance auto-sync is disabled in settings.',
    };
  }

  const row = formatAttendanceSheetRow(record);
  const webhookUrl = getServerWebhookUrl();
  const creds = getServiceAccountCredentials();
  const sheetId = state.sheetsConfig.spreadsheetId.trim();

  if (webhookUrl) {
    try {
      const response = await postToSafeWebhook(webhookUrl, {
        action: 'appendAttendance',
        spreadsheetId: sheetId,
        tabName: attendanceTab,
        protectedTabs: [...PROTECTED_SHEET_TABS],
        headers: [...ATTENDANCE_SHEET_HEADERS],
        rows: [row],
      });
      if (response.status >= 400 || response.parsedJson?.ok === false) {
        const msg = String(response.parsedJson?.error || response.bodyText || `HTTP ${response.status}`);
        return {
          ok: false,
          status: 'Error',
          rowsSynced: 0,
          durationMs: Date.now() - started,
          summary: `Auto-sync to "${attendanceTab}" failed for ${record.memberCode}.`,
          errorDetail: msg.slice(0, 220),
        };
      }
      return {
        ok: true,
        status: 'Success',
        rowsSynced: 1,
        durationMs: Date.now() - started,
        summary: `Auto-synced check-in for ${record.memberName} (${record.memberCode}) to "${attendanceTab}".`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'Error',
        rowsSynced: 0,
        durationMs: Date.now() - started,
        summary: `Auto-sync to "${attendanceTab}" failed.`,
        errorDetail: err instanceof Error ? err.message : 'Network error.',
      };
    }
  }

  if (creds) {
    try {
      const token = await fetchGoogleAccessToken(creds);
      const nextRow = await getNextAppendRowIndex(token, sheetId, attendanceTab);
      const range = encodeURIComponent(`'${attendanceTab}'!A${nextRow}:F${nextRow}`);
      const res = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${range}?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: [row] }),
          signal: AbortSignal.timeout(10000),
        }
      );
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
      }
      return {
        ok: true,
        status: 'Success',
        rowsSynced: 1,
        durationMs: Date.now() - started,
        summary: `Auto-synced check-in for ${record.memberName} (${record.memberCode}) to "${attendanceTab}".`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'Error',
        rowsSynced: 0,
        durationMs: Date.now() - started,
        summary: `Auto-sync to "${attendanceTab}" failed.`,
        errorDetail: err instanceof Error ? err.message : 'Google Sheets API error.',
      };
    }
  }

  return {
    ok: false,
    status: 'Warning',
    rowsSynced: 0,
    durationMs: Date.now() - started,
    summary: `Saved ${record.memberCode} check-in in SQLite DB; Sheets webhook/credentials not configured yet.`,
  };
}

export async function syncFeePaymentEventToSheet(
  state: GymState,
  receipt: FeeReceipt
): Promise<SyncExecutionResult> {
  const started = Date.now();
  const { feeTab, feeEnabled } = getTabNamesFromState(state);
  if (!state.sheetsConfig.autoSyncEnabled || !feeEnabled) {
    return {
      ok: true,
      status: 'Warning',
      rowsSynced: 0,
      durationMs: Date.now() - started,
      summary: 'Fee payment auto-sync is disabled in settings.',
    };
  }

  const member = state.members.find((m) => m.id === receipt.memberId);
  const formatted = formatFeePaymentSheetRow(receipt, member);
  const webhookUrl = getServerWebhookUrl();
  const creds = getServiceAccountCredentials();
  const sheetId = state.sheetsConfig.spreadsheetId.trim();

  if (webhookUrl) {
    try {
      const response = await postToSafeWebhook(webhookUrl, {
        action: 'appendFeePayment',
        spreadsheetId: sheetId,
        tabName: feeTab,
        protectedTabs: [...PROTECTED_SHEET_TABS],
        headers: [...FEE_PAYMENTS_SHEET_HEADERS],
        preserveFormulaColumns: [11, 12, 13],
        rows: [formatted],
      });
      if (response.status >= 400 || response.parsedJson?.ok === false) {
        const msg = String(response.parsedJson?.error || response.bodyText || `HTTP ${response.status}`);
        return {
          ok: false,
          status: 'Error',
          rowsSynced: 0,
          durationMs: Date.now() - started,
          summary: `Auto-sync to "${feeTab}" failed for ${receipt.receiptNo}.`,
          errorDetail: msg.slice(0, 220),
        };
      }
      return {
        ok: true,
        status: 'Success',
        rowsSynced: 1,
        durationMs: Date.now() - started,
        summary: `Auto-synced fee receipt ${receipt.receiptNo} to "${feeTab}" (formula columns preserved).`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'Error',
        rowsSynced: 0,
        durationMs: Date.now() - started,
        summary: `Auto-sync to "${feeTab}" failed.`,
        errorDetail: err instanceof Error ? err.message : 'Network error.',
      };
    }
  }

  if (creds) {
    try {
      const token = await fetchGoogleAccessToken(creds);
      const nextRow = await getNextAppendRowIndex(token, sheetId, feeTab);
      const res = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: [
              {
                range: `'${feeTab}'!A${nextRow}:J${nextRow}`,
                values: [formatted.leftValues],
              },
              {
                range: `'${feeTab}'!N${nextRow}:O${nextRow}`,
                values: [formatted.rightValues],
              },
            ],
          }),
          signal: AbortSignal.timeout(10000),
        }
      );
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
      }
      return {
        ok: true,
        status: 'Success',
        rowsSynced: 1,
        durationMs: Date.now() - started,
        summary: `Auto-synced fee receipt ${receipt.receiptNo} to "${feeTab}" (formula columns K–M untouched).`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'Error',
        rowsSynced: 0,
        durationMs: Date.now() - started,
        summary: `Auto-sync to "${feeTab}" failed.`,
        errorDetail: err instanceof Error ? err.message : 'Google Sheets API error.',
      };
    }
  }

  return {
    ok: false,
    status: 'Warning',
    rowsSynced: 0,
    durationMs: Date.now() - started,
    summary: `Saved receipt ${receipt.receiptNo} in SQLite DB; Sheets webhook/credentials not configured yet.`,
  };
}

export async function runManualGoogleSheetsSync(state: GymState): Promise<SyncExecutionResult> {
  const started = Date.now();
  const { attendanceTab, feeTab, attendanceEnabled, feeEnabled } = getTabNamesFromState(state);
  const sheetId = state.sheetsConfig.spreadsheetId.trim();
  const webhookUrl = getServerWebhookUrl();
  const creds = getServiceAccountCredentials();

  const attendanceRows = attendanceEnabled
    ? state.attendance.slice(0, 100).reverse().map((r) => formatAttendanceSheetRow(r))
    : [];
  const feeRows = feeEnabled
    ? state.receipts
        .slice(0, 100)
        .reverse()
        .map((r) =>
          formatFeePaymentSheetRow(
            r,
            state.members.find((m) => m.id === r.memberId)
          )
        )
    : [];

  if (!attendanceEnabled && !feeEnabled) {
    return {
      ok: false,
      status: 'Warning',
      rowsSynced: 0,
      durationMs: Date.now() - started,
      summary: 'No target tabs enabled for sync.',
      errorDetail: 'Enable Attendance or Fee_Structure_And_Payments mapping to sync.',
    };
  }

  if (webhookUrl) {
    try {
      const response = await postToSafeWebhook(webhookUrl, {
        action: 'sync',
        spreadsheetId: sheetId,
        protectedTabs: [...PROTECTED_SHEET_TABS],
        attendance: attendanceEnabled
          ? {
              tabName: attendanceTab,
              headers: [...ATTENDANCE_SHEET_HEADERS],
              rows: attendanceRows,
            }
          : null,
        feePayments: feeEnabled
          ? {
              tabName: feeTab,
              headers: [...FEE_PAYMENTS_SHEET_HEADERS],
              preserveFormulaColumns: [11, 12, 13],
              rows: feeRows,
            }
          : null,
      });
      const durationMs = Date.now() - started;
      if (response.status >= 400 || response.parsedJson?.ok === false) {
        const msg = String(response.parsedJson?.error || response.bodyText || `HTTP ${response.status}`);
        return {
          ok: false,
          status: 'Error',
          rowsSynced: 0,
          durationMs,
          summary: 'Manual Google Sheets sync failed.',
          errorDetail: msg.slice(0, 240),
        };
      }
      const totalRows = attendanceRows.length + feeRows.length;
      return {
        ok: true,
        status: 'Success',
        rowsSynced: totalRows,
        durationMs,
        summary: `Synced ${attendanceRows.length} "${attendanceTab}" & ${feeRows.length} "${feeTab}" rows (Dashboard untouched).`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'Error',
        rowsSynced: 0,
        durationMs: Date.now() - started,
        summary: 'Manual Google Sheets sync failed.',
        errorDetail: err instanceof Error ? err.message : 'Unable to reach webhook URL.',
      };
    }
  }

  if (creds) {
    try {
      const token = await fetchGoogleAccessToken(creds);
      const batchData: Array<{ range: string; values: Array<Array<string | number>> }> = [];

      if (attendanceEnabled && attendanceRows.length > 0) {
        const startRow = await getNextAppendRowIndex(token, sheetId, attendanceTab);
        const endRow = startRow + attendanceRows.length - 1;
        batchData.push({
          range: `'${attendanceTab}'!A${startRow}:F${endRow}`,
          values: attendanceRows,
        });
      }

      if (feeEnabled && feeRows.length > 0) {
        const startRow = await getNextAppendRowIndex(token, sheetId, feeTab);
        const endRow = startRow + feeRows.length - 1;
        batchData.push({
          range: `'${feeTab}'!A${startRow}:J${endRow}`,
          values: feeRows.map((f) => f.leftValues),
        });
        batchData.push({
          range: `'${feeTab}'!N${startRow}:O${endRow}`,
          values: feeRows.map((f) => f.rightValues),
        });
      }

      if (batchData.length > 0) {
        const res = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values:batchUpdate`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              valueInputOption: 'USER_ENTERED',
              data: batchData,
            }),
            signal: AbortSignal.timeout(12000),
          }
        );
        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          throw new Error(`Google Sheets API HTTP ${res.status}: ${txt.slice(0, 200)}`);
        }
      }

      const totalRows = attendanceRows.length + feeRows.length;
      return {
        ok: true,
        status: 'Success',
        rowsSynced: totalRows,
        durationMs: Date.now() - started,
        summary: `Synced ${attendanceRows.length} "${attendanceTab}" & ${feeRows.length} "${feeTab}" rows via Sheets API (Dashboard & formula columns K–M preserved).`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'Error',
        rowsSynced: 0,
        durationMs: Date.now() - started,
        summary: 'Manual Google Sheets API sync failed.',
        errorDetail: err instanceof Error ? err.message : 'Google Sheets API error.',
      };
    }
  }

  return {
    ok: false,
    status: 'Error',
    rowsSynced: 0,
    durationMs: Date.now() - started,
    summary: 'Manual sync could not run: no webhook URL or service account configured.',
    errorDetail:
      'Add a Google Apps Script Web App webhook URL or configure server-side Service Account secrets first.',
  };
}

export function buildSyncLogEntry(
  trigger: SheetsSyncLog['trigger'],
  result: SyncExecutionResult
): SheetsSyncLog {
  return {
    id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    trigger,
    status: result.status,
    rowsSynced: result.rowsSynced,
    durationMs: result.durationMs,
    summary: result.summary,
    errorDetail: result.errorDetail,
  };
}
