import { useCallback, useRef, useState } from 'react';
import { Check, Copy, Download, QrCode, Share2 } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { toast } from 'sonner';
import { getRwAreaHint, KELURAHAN_PROFILE } from '../../lib/kelurahan';
import type { Business } from '../../types/database';
import { Button } from '../ui/Button';

export interface QRCodeShareCardProps {
  business: Business;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Lanjut ke fallback textarea untuk browser/WebView tertentu.
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }
      current = word;
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  // Pangkas dengan elipsis jika masih melebihi maxWidth di baris terakhir.
  const lastIndex = lines.length - 1;
  if (lastIndex >= 0) {
    let lastLine = lines[lastIndex];
    const hasMoreWords = words.join(' ').length > lines.join(' ').length;
    if (hasMoreWords && !lastLine.endsWith('…')) {
      lastLine = `${lastLine}…`;
    }
    while (ctx.measureText(lastLine).width > maxWidth && lastLine.length > 4) {
      lastLine = `${lastLine.slice(0, -2)}…`;
    }
    lines[lastIndex] = lastLine;
  }

  return lines;
}

/**
 * Merender Poster Kartu QR siap cetak / Status WA (800×1040 PNG) memakai Canvas 2D murni.
 */
function buildPrintableQrPosterDataUrl(
  qrCanvas: HTMLCanvasElement,
  business: Business
): string {
  const width = 800;
  const height = 1040;
  const poster = document.createElement('canvas');
  poster.width = width;
  poster.height = height;

  const ctx = poster.getContext('2d');
  if (!ctx) {
    return qrCanvas.toDataURL('image/png');
  }

  const fontStack = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  // Latar belakang kanvas terang
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Kartu utama putih
  const cardX = 40;
  const cardY = 40;
  const cardW = width - 80;
  const cardH = height - 80;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  // Header emerald civic di dalam kartu (clip rounded top)
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.clip();
  ctx.fillStyle = '#059669';
  ctx.fillRect(cardX, cardY, cardW, 180);
  ctx.restore();

  // Teks header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#D1FAE5';
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText('DIREKTORI UMKM & JASA TETANGGA', width / 2, cardY + 52);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 38px ${fontStack}`;
  ctx.fillText(KELURAHAN_PROFILE.appName.toUpperCase(), width / 2, cardY + 102);

  ctx.fillStyle = '#ECFDF5';
  ctx.font = `600 22px ${fontStack}`;
  ctx.fillText(
    `${KELURAHAN_PROFILE.name} · ${KELURAHAN_PROFILE.district}, ${KELURAHAN_PROFILE.city}`,
    width / 2,
    cardY + 144
  );

  // Bingkai QR Code di tengah
  const qrFrameSize = 468;
  const qrFrameX = (width - qrFrameSize) / 2;
  const qrFrameY = cardY + 216;

  drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#A7F3D0';
  ctx.stroke();

  // Gambar QR tajam (tanpa blur)
  const qrDrawSize = 420;
  const qrDrawX = (width - qrDrawSize) / 2;
  const qrDrawY = qrFrameY + (qrFrameSize - qrDrawSize) / 2;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrCanvas, qrDrawX, qrDrawY, qrDrawSize, qrDrawSize);
  ctx.imageSmoothingEnabled = true;

  // Nama usaha (maks 2 baris)
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 36px ${fontStack}`;
  const nameLines = wrapCanvasText(ctx, business.name, cardW - 96, 2);
  let cursorY = qrFrameY + qrFrameSize + 54;

  for (const line of nameLines) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += 44;
  }

  // Pill lokasi RT/RW
  const rwHint = getRwAreaHint(business.rw);
  const locationText = rwHint
    ? `RT ${business.rt} / RW ${business.rw} · ${KELURAHAN_PROFILE.name}`
    : `RT ${business.rt} / RW ${business.rw}`;
  ctx.font = `700 24px ${fontStack}`;
  const pillTextWidth = ctx.measureText(locationText).width;
  const pillW = Math.min(cardW - 80, pillTextWidth + 56);
  const pillH = 48;
  const pillX = (width - pillW) / 2;
  const pillY = cursorY - 6;

  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 24);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#A7F3D0';
  ctx.stroke();

  ctx.fillStyle = '#065F46';
  ctx.fillText(locationText, width / 2, pillY + pillH / 2 + 1);

  // Patokan alamat (1 baris)
  ctx.fillStyle = '#475569';
  ctx.font = `500 22px ${fontStack}`;
  const landmarkLines = wrapCanvasText(ctx, business.address_landmark, cardW - 104, 1);
  if (landmarkLines[0]) {
    ctx.fillText(landmarkLines[0], width / 2, pillY + pillH + 34);
  }

  // Footer ajakan scan
  const footerY = cardY + cardH - 54;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 48, footerY - 34);
  ctx.lineTo(cardX + cardW - 48, footerY - 34);
  ctx.stroke();

  ctx.fillStyle = '#15803D';
  ctx.font = `700 23px ${fontStack}`;
  ctx.fillText(
    'Scan QR ini pakai kamera HP untuk pesan via WhatsApp',
    width / 2,
    footerY + 4
  );

  return poster.toDataURL('image/png');
}

export function QRCodeShareCard({ business }: QRCodeShareCardProps) {
  const qrContainerRef = useRef<HTMLDivElement>(null);
  const [hasCopied, setHasCopied] = useState(false);

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleDownloadQR = useCallback(() => {
    const canvas = qrContainerRef.current?.querySelector('canvas');

    if (!canvas) {
      toast.error('Gambar QR belum siap. Silakan coba beberapa saat lagi.');
      return;
    }

    try {
      const pngUrl = buildPrintableQrPosterDataUrl(canvas, business);
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `qr-${business.slug}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success(
        'Poster QR siap cetak berhasil disimpan! Langsung bisa dicetak atau dipasang di Status WA.'
      );
    } catch {
      toast.error('Gagal mengunduh gambar QR. Silakan coba lagi.');
    }
  }, [business]);

  const handleCopyLink = useCallback(async () => {
    const copied = await copyTextToClipboard(shareUrl);

    if (copied) {
      setHasCopied(true);
      toast.success('Link usaha berhasil disalin!');
      window.setTimeout(() => setHasCopied(false), 2000);
    } else {
      toast.error('Gagal menyalin link. Silakan salin alamat langsung dari browser.');
    }
  }, [shareUrl]);

  const handleShare = useCallback(async () => {
    const shareTitle = business.name;
    const shareText = `Yuk dukung usaha tetangga ${KELURAHAN_PROFILE.name}: ${business.name} (RT ${business.rt} / RW ${business.rw})`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Fallback ke salin tautan jika Web Share gagal.
      }
    }

    const copied = await copyTextToClipboard(shareUrl);
    if (copied) {
      toast.success('Link usaha disalin! Silakan tempel di WhatsApp atau media sosial.');
    } else {
      toast.error('Browser tidak mendukung berbagi otomatis. Silakan salin link secara manual.');
    }
  }, [business.name, business.rt, business.rw, shareUrl]);

  return (
    <section
      aria-labelledby="qr-promo-heading"
      className="rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 p-5 text-center"
    >
      <div className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-emerald-800">
        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Poster Promosi Mandiri</span>
      </div>

      <h2
        id="qr-promo-heading"
        className="mt-3 text-lg font-bold tracking-tight text-ink-primary"
      >
        Promosikan Usaha Ini
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
        Simpan poster QR siap cetak (lengkap dengan nama usaha &amp; RT/RW) untuk dipasang di warung atau Status WA.
      </p>

      <div
        ref={qrContainerRef}
        className="mx-auto mt-4 inline-flex max-w-full flex-col items-center rounded-2xl border border-emerald-100 bg-surface p-3.5 shadow-xs"
      >
        <QRCodeCanvas
          value={shareUrl}
          size={180}
          marginSize={4}
          level="M"
          bgColor="#FFFFFF"
          fgColor="#0F172A"
        />
        <p className="mt-2 max-w-[200px] truncate text-xs font-semibold text-ink-secondary">
          {business.name}
        </p>
      </div>

      <div className="mt-4 space-y-3">
        <Button
          variant="primary"
          fullWidth
          onClick={handleDownloadQR}
          leftIcon={<Download className="h-5 w-5" aria-hidden="true" />}
        >
          Simpan Poster QR (PNG)
        </Button>

        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="secondary"
            fullWidth
            onClick={() => void handleCopyLink()}
            leftIcon={
              hasCopied ? (
                <Check className="h-4 w-4 text-brand-600 sm:h-5 sm:w-5" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              )
            }
            className="px-3 text-sm sm:px-4 sm:text-base"
          >
            {hasCopied ? 'Tersalin' : 'Salin Link'}
          </Button>

          <Button
            variant="secondary"
            fullWidth
            onClick={() => void handleShare()}
            leftIcon={<Share2 className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />}
            className="px-3 text-sm sm:px-4 sm:text-base"
          >
            Bagikan
          </Button>
        </div>
      </div>
    </section>
  );
}
