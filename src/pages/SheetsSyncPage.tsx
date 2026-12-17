import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  ExternalLink,
  PlugZap,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { SheetsSyncConfig, SheetsSyncLog, SyncFrequency } from '../types/gym';
import {
  ATTENDANCE_SHEET_HEADERS,
  FEE_PAYMENTS_SHEET_HEADERS,
  buildGoogleSheetUrl,
  extractGoogleSheetId,
  formatShortDate,
  formatTimeOnly,
} from '../utils/gymLogic';
import { StatusText } from '../components/StatusText';

interface SheetsSyncPageProps {
  config: SheetsSyncConfig;
  logs: SheetsSyncLog[];
  onSaveConfig: (
    config: Partial<SheetsSyncConfig> & { webhookUrl?: string; clearWebhook?: boolean }
  ) => Promise<void>;
  onTestConnection: () => Promise<{ ok: boolean; message: string }>;
  onRunSync: () => Promise<{ ok: boolean; message: string }>;
}

const FREQUENCIES: SyncFrequency[] = [
  'Real-Time',
  'Hourly',
  'Daily at Midnight',
  'Manual Only',
];

const APPS_SCRIPT_SNIPPET = `function doPost(e) {
  var payload = JSON.parse(e.postData.contents || '{}');
  var ss = payload.spreadsheetId
    ? SpreadsheetApp.openById(payload.spreadsheetId)
    : SpreadsheetApp.getActiveSpreadsheet();

  var protectedTabs = ['Dashboard'];
  if (payload.action === 'test') {
    return jsonResponse({ ok: true, name: ss.getName() });
  }

  if (payload.action === 'appendAttendance' && payload.rows) {
    appendAttendanceRows(ss, payload.tabName || 'Attendance', payload.rows, protectedTabs);
    return jsonResponse({ ok: true });
  }

  if (payload.action === 'appendFeePayment' && payload.rows) {
    appendFeeRows(ss, payload.tabName || 'Fee_Structure_And_Payments', payload.rows, protectedTabs);
    return jsonResponse({ ok: true });
  }

  if (payload.action === 'sync') {
    if (payload.attendance && payload.attendance.rows) {
      appendAttendanceRows(ss, payload.attendance.tabName || 'Attendance', payload.attendance.rows, protectedTabs);
    }
    if (payload.feePayments && payload.feePayments.rows) {
      appendFeeRows(ss, payload.feePayments.tabName || 'Fee_Structure_And_Payments', payload.feePayments.rows, protectedTabs);
    }
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ ok: false, error: 'Unknown action' });
}

function appendAttendanceRows(ss, tabName, rows, protectedTabs) {
  if (protectedTabs.indexOf(tabName) !== -1) throw new Error('Dashboard tab is protected.');
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) throw new Error('Missing tab: ' + tabName);
  if (!rows.length) return;
  var startRow = Math.max(2, sheet.getLastRow() + 1);
  sheet.getRange(startRow, 1, rows.length, 6).setValues(rows);
}

function appendFeeRows(ss, tabName, rows, protectedTabs) {
  if (protectedTabs.indexOf(tabName) !== -1) throw new Error('Dashboard tab is protected.');
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) throw new Error('Missing tab: ' + tabName);
  if (!rows.length) return;
  var startRow = Math.max(2, sheet.getLastRow() + 1);
  // Write columns A..J (1..10) and N..O (14..15) only; leave formula columns K..M untouched
  var leftRows = rows.map(function (r) { return r.leftValues; });
  var rightRows = rows.map(function (r) { return r.rightValues; });
  sheet.getRange(startRow, 1, leftRows.length, 10).setValues(leftRows);
  sheet.getRange(startRow, 14, rightRows.length, 2).setValues(rightRows);
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export function SheetsSyncPage({
  config,
  logs,
  onSaveConfig,
  onTestConnection,
  onRunSync,
}: SheetsSyncPageProps) {
  const [spreadsheetUrl, setSpreadsheetUrl] = useState(config.spreadsheetUrl);
  const [spreadsheetId, setSpreadsheetId] = useState(config.spreadsheetId);
  const [spreadsheetName, setSpreadsheetName] = useState(config.spreadsheetName);
  const [serviceEmail, setServiceEmail] = useState(config.serviceAccountEmail);
  const [webhookInput, setWebhookInput] = useState('');
  const [frequency, setFrequency] = useState<SyncFrequency>(config.frequency);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(config.autoSyncEnabled);
  const [mappings, setMappings] = useState(config.mappings);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showScript, setShowScript] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  useEffect(() => {
    setSpreadsheetUrl(config.spreadsheetUrl);
    setSpreadsheetId(config.spreadsheetId);
    setSpreadsheetName(config.spreadsheetName);
    setServiceEmail(config.serviceAccountEmail);
    setFrequency(config.frequency);
    setAutoSyncEnabled(config.autoSyncEnabled);
    setMappings(config.mappings);
  }, [config]);

  const handleUrlChange = (value: string) => {
    setSpreadsheetUrl(value);
    const extracted = extractGoogleSheetId(value);
    if (extracted && value.includes('/spreadsheets/d/')) {
      setSpreadsheetId(extracted);
    }
  };

  const handleSheetIdChange = (value: string) => {
    setSpreadsheetId(value);
    const extracted = extractGoogleSheetId(value);
    if (extracted) {
      setSpreadsheetUrl(buildGoogleSheetUrl(extracted));
    }
  };

  const handleToggleMapping = (entity: string) => {
    setMappings((prev) =>
      prev.map((m) => (m.entity === entity ? { ...m, enabled: !m.enabled } : m))
    );
  };

  const handleTabNameChange = (entity: string, tabName: string) => {
    setMappings((prev) =>
      prev.map((m) => (m.entity === entity ? { ...m, tabName } : m))
    );
  };

  const buildSavePayload = () => ({
    spreadsheetId: spreadsheetId.trim(),
    spreadsheetUrl: spreadsheetUrl.trim(),
    spreadsheetName: spreadsheetName.trim(),
    serviceAccountEmail: serviceEmail.trim(),
    frequency,
    autoSyncEnabled,
    mappings,
    ...(webhookInput.trim() ? { webhookUrl: webhookInput.trim() } : {}),
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveConfig(buildSavePayload());
      setWebhookInput('');
      setFeedback({
        type: 'success',
        text: 'Google Sheets sync settings saved to server database.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save Google Sheets settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClearWebhook = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveConfig({ ...buildSavePayload(), clearWebhook: true, webhookUrl: undefined });
      setWebhookInput('');
      setFeedback({
        type: 'success',
        text: 'Saved server webhook URL cleared.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to clear webhook URL.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      await onSaveConfig(buildSavePayload());
      setWebhookInput('');
      const res = await onTestConnection();
      setFeedback({
        type: res.ok ? 'success' : 'error',
        text: res.message,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Connection test failed.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      await onSaveConfig(buildSavePayload());
      setWebhookInput('');
      const res = await onRunSync();
      setFeedback({
        type: res.ok ? 'success' : 'error',
        text: res.message,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Manual Google Sheets sync failed.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_SNIPPET);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      setShowScript(true);
    }
  };

  const authModeLabel = config.hasWebhookUrl
    ? 'Apps Script Webhook (Server)'
    : config.serviceAccountConfigured
      ? 'Service Account API (Server)'
      : 'Not Configured';

  const safeSheetHref = spreadsheetUrl.startsWith('https://docs.google.com/spreadsheets/')
    ? spreadsheetUrl
    : buildGoogleSheetUrl(spreadsheetId);

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Connection Settings */}
        <div className="lg:col-span-2 rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Google Sheets Workbook Connection
              </h2>
              <p className="text-xs text-zinc-400">
                Persistently backed by SQLite — auto-syncs check-ins & fee payments to your GymQuots sheet
              </p>
            </div>
            <StatusText status={config.connectionStatus} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sheet-name" className="block text-xs font-medium text-zinc-300">
                Workbook Display Name
              </label>
              <input
                id="sheet-name"
                type="text"
                value={spreadsheetName}
                onChange={(e) => setSpreadsheetName(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sheet-frequency" className="block text-xs font-medium text-zinc-300">
                Sync Schedule
              </label>
              <select
                id="sheet-frequency"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as SyncFrequency)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              >
                {FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="sheet-url" className="block text-xs font-medium text-zinc-300">
                Google Sheet URL
              </label>
              {safeSheetHref && (
                <a
                  href={safeSheetHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#B8FF3B] hover:underline"
                >
                  <span>Open Sheet</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
            <input
              id="sheet-url"
              type="url"
              value={spreadsheetUrl}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-xs text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sheet-id" className="block text-xs font-medium text-zinc-300">
                Google Sheet ID
              </label>
              <input
                id="sheet-id"
                type="text"
                value={spreadsheetId}
                onChange={(e) => handleSheetIdChange(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-xs text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="service-email" className="block text-xs font-medium text-zinc-300">
                Service Account Email (Optional)
              </label>
              <input
                id="service-email"
                type="email"
                value={serviceEmail}
                onChange={(e) => setServiceEmail(e.target.value)}
                placeholder="Configured via server env secrets"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-xs text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
          </div>

          {/* Server-Side Webhook URL (write-only) */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0B0E13] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label htmlFor="webhook-url" className="block text-xs font-medium text-zinc-200">
                  Google Apps Script Web App Webhook URL (Stored Server-Side Only)
                </label>
                <p className="text-[11px] text-zinc-400">
                  URLs are validated for HTTPS and stored strictly in server secrets — never exposed to client code.
                </p>
              </div>
              {config.hasWebhookUrl && (
                <button
                  type="button"
                  onClick={handleClearWebhook}
                  disabled={saving}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>Clear Saved URL</span>
                </button>
              )}
            </div>

            <input
              id="webhook-url"
              type="password"
              autoComplete="off"
              value={webhookInput}
              onChange={(e) => setWebhookInput(e.target.value)}
              placeholder={
                config.hasWebhookUrl
                  ? `Saved on server (${config.webhookMask}) — enter new URL to replace`
                  : 'https://script.google.com/macros/s/.../exec'
              }
              className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={autoSyncEnabled}
              onChange={(e) => setAutoSyncEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-[#090B0E] accent-[#B8FF3B]"
            />
            <span>
              Auto-sync immediately when a member checks in or a fee payment is recorded
            </span>
          </label>

          {/* Target Tabs & Exact Column Schema */}
          <div className="border-t border-white/[0.08] pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">Target Worksheet Tabs</h3>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>"Dashboard" tab formulas protected (never overwritten)</span>
              </span>
            </div>

            <div className="divide-y divide-white/[0.06] border border-white/[0.08] rounded-xl overflow-hidden">
              {mappings.map((map) => {
                const isAttendance = map.entity === 'attendance';
                const headers = isAttendance
                  ? ATTENDANCE_SHEET_HEADERS
                  : FEE_PAYMENTS_SHEET_HEADERS;
                return (
                  <div key={map.entity} className="bg-[#0B0E13] px-4 py-3.5 space-y-2">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <label className="flex items-center gap-3 text-sm text-zinc-200">
                        <input
                          type="checkbox"
                          checked={map.enabled}
                          onChange={() => handleToggleMapping(map.entity)}
                          className="h-4 w-4 rounded border-white/20 bg-[#090B0E] accent-[#B8FF3B]"
                        />
                        <span className="font-medium">{map.label}</span>
                      </label>
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          aria-label={`Tab name for ${map.label}`}
                          value={map.tabName}
                          onChange={(e) => handleTabNameChange(map.entity, e.target.value)}
                          className="h-8 w-56 rounded-md border border-white/[0.1] bg-[#11151C] px-2.5 font-mono text-xs text-zinc-200 focus:border-[#B8FF3B] focus:outline-none"
                        />
                        <span className="font-mono text-xs text-zinc-400 tabular-nums w-16 text-right">
                          {map.lastRowCount} rows
                        </span>
                      </div>
                    </div>
                    <p className="font-mono text-[11px] leading-relaxed text-zinc-400">
                      Cols: {headers.join(' | ')}
                    </p>
                    {!isAttendance && (
                      <p className="text-[11px] text-amber-300/90">
                        Formula-safe write: Columns K–M (Balance Due, Payment Status, Membership Alert) are left untouched for sheet formulas.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                feedback.type === 'error'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  : 'border-[#B8FF3B]/30 bg-[#B8FF3B]/10 text-[#B8FF3B]'
              }`}
            >
              {feedback.type === 'error' ? (
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.08] pt-4">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing || saving || syncing}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/[0.14] px-4 text-xs font-medium text-zinc-100 hover:bg-white/[0.06] disabled:opacity-50"
            >
              <PlugZap className={`h-4 w-4 ${testing ? 'animate-pulse text-[#B8FF3B]' : ''}`} aria-hidden="true" />
              <span>{testing ? 'Testing...' : 'Test Connection'}</span>
            </button>
            <button
              type="submit"
              disabled={saving || testing || syncing}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/[0.14] px-4 text-xs font-medium text-zinc-100 hover:bg-white/[0.06] disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={syncing || testing || saving}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#B8FF3B] px-5 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{syncing ? 'Syncing...' : 'Manual Sync Now'}</span>
            </button>
          </div>
        </div>

        {/* Sync Summary Card */}
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-6 flex flex-col justify-between space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Sync Telemetry</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Live server persistence & workbook push state
            </p>

            <dl className="mt-5 space-y-3.5 text-xs border-t border-white/[0.08] pt-4">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-zinc-400">Backend Database</dt>
                <dd className="font-mono text-emerald-400">SQLite Active</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-zinc-400">Auth Channel</dt>
                <dd className="text-right text-zinc-100">{authModeLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-zinc-400">Last Sync</dt>
                <dd className="font-mono text-zinc-100 tabular-nums">
                  {config.lastSyncAt
                    ? `${formatShortDate(config.lastSyncAt)} · ${formatTimeOnly(config.lastSyncAt)}`
                    : 'Never'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-zinc-400">Schedule</dt>
                <dd className="text-zinc-100">{config.frequency}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-zinc-400">Enabled Tabs</dt>
                <dd className="font-mono text-[#B8FF3B] tabular-nums">
                  {mappings.filter((m) => m.enabled).length} / {mappings.length}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-zinc-400">Sync Runs</dt>
                <dd className="font-mono text-zinc-100 tabular-nums">{logs.length}</dd>
              </div>
            </dl>

            {config.lastError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200"
              >
                <p className="font-semibold text-rose-300">Last Sync Error</p>
                <p className="mt-1 leading-relaxed break-words">{config.lastError}</p>
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.08] pt-4 space-y-2">
            <p className="text-xs leading-relaxed text-zinc-400">
              Use an <strong className="text-zinc-200">Apps Script Web App URL</strong> or configure{' '}
              <code className="font-mono text-[11px] text-zinc-300">
                GOOGLE_SERVICE_ACCOUNT_EMAIL
              </code>{' '}
              &amp;{' '}
              <code className="font-mono text-[11px] text-zinc-300">
                GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
              </code>{' '}
              in server Secrets.
            </p>
          </div>
        </div>
      </form>

      {/* Collapsible Apps Script Setup Helper */}
      <section className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <button
            type="button"
            onClick={() => setShowScript((prev) => !prev)}
            className="flex items-center gap-2.5 text-left"
          >
            <Code2 className="h-4 w-4 text-[#B8FF3B]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Google Apps Script Web App Handler (Formula-Safe Setup)
              </h2>
              <p className="text-xs text-zinc-400">
                Paste into Extensions → Apps Script in your GymQuots sheet and deploy as a Web App
              </p>
            </div>
            {showScript ? (
              <ChevronUp className="h-4 w-4 text-zinc-400 ml-1" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-zinc-400 ml-1" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyScript}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-zinc-200 hover:bg-white/[0.06]"
          >
            {copiedScript ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#B8FF3B]" aria-hidden="true" />
                <span className="text-[#B8FF3B]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Script</span>
              </>
            )}
          </button>
        </div>

        {showScript && (
          <div className="border-t border-white/[0.08] bg-[#090B0E] p-4 overflow-x-auto">
            <pre className="font-mono text-[11px] leading-relaxed text-zinc-300">
              <code>{APPS_SCRIPT_SNIPPET}</code>
            </pre>
          </div>
        )}
      </section>

      {/* Sync History Log */}
      <section className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md overflow-hidden">
        <div className="border-b border-white/[0.08] px-5 py-4">
          <h2 className="font-display text-lg font-semibold text-white">Sync Execution History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] bg-white/[0.02] text-xs text-zinc-400">
                <th className="px-5 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Trigger</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Rows Synced</th>
                <th className="px-4 py-3 font-medium text-right">Duration</th>
                <th className="px-5 py-3 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-3 font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                    {formatShortDate(log.timestamp)} · {formatTimeOnly(log.timestamp)}
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-300">{log.trigger}</td>
                  <td className="px-4 py-3">
                    <StatusText status={log.status} />
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-zinc-100 tabular-nums">
                    {log.rowsSynced}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-zinc-400 tabular-nums">
                    {log.durationMs} ms
                  </td>
                  <td className="px-5 py-3 text-xs text-zinc-300">
                    <div>{log.summary}</div>
                    {log.errorDetail && (
                      <div className="mt-0.5 text-[11px] text-rose-400">{log.errorDetail}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
