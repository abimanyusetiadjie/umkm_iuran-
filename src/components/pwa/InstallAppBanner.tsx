import { useEffect, useState } from 'react';
import { notifyError, notifySuccess } from '../../lib/notify';
import { SolarIcon } from '../ui/SolarIcon';

const DISMISS_KEY = 'lw_meruya_pwa_banner_dismissed_v1';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return true;
  const mediaStandalone = window.matchMedia('(display-mode: standalone)').matches;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return mediaStandalone || nav.standalone === true;
}

function isIosSafariBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

/**
 * Kartu pintar & ramah untuk memasang aplikasi ke Layar Utama HP (PWA):
 * - Android/Chrome/Edge: menangkap `beforeinstallprompt` → tombol 1-ketuk "Pasang".
 * - iOS Safari: menampilkan petunjuk singkat 1 baris.
 * - Otomatis tersembunyi jika sudah terpasang (standalone) atau ditutup oleh warga.
 */
export function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [isStandalone, setIsStandalone] = useState<boolean>(() => isRunningStandalone());
  const [isInstalling, setIsInstalling] = useState<boolean>(false);

  const showIosHint = !isStandalone && !deferredPrompt && isIosSafariBrowser();

  useEffect(() => {
    if (isStandalone) return;

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      notifySuccess('UMKM Warga berhasil dipasang di layar utama HP Anda!');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [isStandalone]);

  if (isStandalone || isDismissed || (!deferredPrompt && !showIosHint)) {
    return null;
  }

  const handleDismiss = () => {
    setIsDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Abaikan jika storage dibatasi
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt || isInstalling) return;
    setIsInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } catch {
      notifyError('Gagal membuka jendela pemasangan. Coba lewat menu browser.');
    } finally {
      setIsInstalling(false);
    }
  };

  return (
    <section
      aria-label="Pasang aplikasi di layar utama HP"
      className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-surface p-3 shadow-[0_2px_10px_rgba(15,23,42,0.04)] min-[375px]:gap-3 min-[375px]:p-3.5"
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"
        aria-hidden="true"
      >
        <SolarIcon name="download-minimalistic-bold-duotone" size={21} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-extrabold text-ink-primary min-[375px]:text-sm">
          Pasang di Layar Utama HP
        </p>
        {deferredPrompt ? (
          <p className="mt-0.5 text-xs leading-snug text-ink-secondary">
            Buka instan tanpa tunggu &amp; hemat kuota
          </p>
        ) : (
          <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] leading-snug text-ink-secondary min-[375px]:text-xs">
            <span>Ketuk</span>
            <SolarIcon name="share-bold-duotone" size={14} className="inline text-brand-700" />
            <span>lalu pilih</span>
            <strong className="font-bold text-ink-primary">Tambah ke Layar Utama</strong>.
          </p>
        )}
      </div>

      {deferredPrompt && (
        <button
          type="button"
          disabled={isInstalling}
          onClick={() => void handleInstallClick()}
          className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-brand-600 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-brand-700 active:scale-95 disabled:opacity-60 cursor-pointer"
        >
          <SolarIcon name="download-minimalistic-bold-duotone" size={15} />
          <span>{isInstalling ? '...' : 'Pasang'}</span>
        </button>
      )}

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Tutup saran pasang aplikasi"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-ink-primary cursor-pointer"
      >
        <SolarIcon name="close-circle-bold-duotone" size={18} />
      </button>
    </section>
  );
}
