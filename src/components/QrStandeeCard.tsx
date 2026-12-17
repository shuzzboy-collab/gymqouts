import { useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, Printer } from 'lucide-react';
import { QrCodeCanvas } from './QrCodeCanvas';

interface QrStandeeCardProps {
  gymName: string;
  checkInUrl: string;
}

export function QrStandeeCard({ gymName, checkInUrl }: QrStandeeCardProps) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(checkInUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handlePrintStandee = () => {
    window.print();
  };

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 1160;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Clean white printable poster background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Outer athletic dark frame & top lime bar
      ctx.fillStyle = '#090B0E';
      ctx.fillRect(0, 0, canvas.width, 180);
      ctx.fillStyle = '#B8FF3B';
      ctx.fillRect(0, 0, canvas.width, 14);

      // GymQuots header text
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GymQuots', canvas.width / 2, 92);

      ctx.fillStyle = '#B8FF3B';
      ctx.font = '600 22px sans-serif';
      ctx.fillText(gymName.toUpperCase(), canvas.width / 2, 136);

      // Instruction headline
      ctx.fillStyle = '#090B0E';
      ctx.font = 'bold 38px sans-serif';
      ctx.fillText('Member Self Check-In', canvas.width / 2, 255);

      ctx.fillStyle = '#52525B';
      ctx.font = '24px sans-serif';
      ctx.fillText('Scan with your phone camera & enter your 4-digit PIN', canvas.width / 2, 298);

      // Render high-res QR code onto offscreen canvas
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, checkInUrl, {
        width: 540,
        margin: 2,
        color: {
          dark: '#090B0E',
          light: '#FFFFFF',
        },
        errorCorrectionLevel: 'H',
      });

      const qrX = (canvas.width - qrCanvas.width) / 2;
      const qrY = 345;
      ctx.strokeStyle = '#E4E4E7';
      ctx.lineWidth = 4;
      ctx.strokeRect(qrX - 24, qrY - 24, qrCanvas.width + 48, qrCanvas.height + 48);
      ctx.drawImage(qrCanvas, qrX, qrY);

      // URL & footer attribution
      ctx.fillStyle = '#18181B';
      ctx.font = '600 22px monospace';
      ctx.fillText(checkInUrl, canvas.width / 2, 975);

      ctx.strokeStyle = '#E4E4E7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(90, 1030);
      ctx.lineTo(810, 1030);
      ctx.stroke();

      ctx.fillStyle = '#71717A';
      ctx.font = '20px sans-serif';
      ctx.fillText('GymQuots — Powered by GoMet Digital Marketing Agency', canvas.width / 2, 1090);

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = 'gymquots-checkin-qr.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-6 flex flex-col justify-between print:border-zinc-300 print:bg-white print:text-black print:shadow-none">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/[0.08] print:border-zinc-300">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#B8FF3B] text-[#090B0E] print:border print:border-black">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12" />
              </svg>
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-white print:text-black">
                GymQuots
              </h2>
              <p className="text-xs text-zinc-400 print:text-zinc-600">
                Reception Self Check-In Standee
              </p>
            </div>
          </div>

          <a
            href="/checkin"
            className="no-print inline-flex items-center gap-1 text-xs font-medium text-[#B8FF3B] hover:underline whitespace-nowrap"
          >
            <span>Open /checkin</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {/* Printable Standee QR Frame */}
        <div className="mt-5 flex flex-col items-center rounded-xl border border-white/[0.08] bg-[#090B0E] p-6 text-center print:border-zinc-300 print:bg-white">
          <p className="font-display text-base font-semibold text-white print:text-black">
            Scan to Check In
          </p>
          <p className="mt-0.5 text-xs text-zinc-400 print:text-zinc-600">
            Point phone camera here · Enter Member ID or Phone + 4-digit PIN
          </p>

          <div className="mt-4">
            <QrCodeCanvas
              value={checkInUrl}
              size={224}
              label={`GymQuots Member Check-In QR Code for ${checkInUrl}`}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 max-w-full">
            <span className="font-mono text-[11px] text-zinc-300 print:text-zinc-800 truncate max-w-[260px]">
              {checkInUrl}
            </span>
            <button
              type="button"
              onClick={handleCopyUrl}
              aria-label="Copy check-in URL"
              className="no-print inline-flex items-center gap-1 rounded-md border border-white/[0.1] px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.06] hover:text-white transition-colors"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-[#B8FF3B]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <p className="mt-3 text-[11px] text-zinc-500 print:text-zinc-600">
            {gymName} · Powered by GoMet Digital Marketing Agency
          </p>
        </div>
      </div>

      {/* Print & Download PNG Actions */}
      <div className="no-print mt-4 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={handlePrintStandee}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-zinc-100 hover:border-[#B8FF3B] hover:text-[#B8FF3B] transition-colors whitespace-nowrap"
        >
          <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Print QR Standee</span>
        </button>

        <button
          type="button"
          onClick={() => void handleDownloadPng()}
          disabled={downloading}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#B8FF3B] px-3 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] disabled:opacity-50 transition-colors whitespace-nowrap"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{downloading ? 'Exporting...' : 'Download QR PNG'}</span>
        </button>
      </div>
    </div>
  );
}
