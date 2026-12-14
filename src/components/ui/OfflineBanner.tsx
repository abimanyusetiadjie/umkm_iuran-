import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

/**
 * Pita notifikasi halus di bagian atas layar ketika perangkat warga kehilangan koneksi internet,
 * agar warga senior tahu masalah ada di sinyal HP (bukan aplikasinya rusak).
 */
export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (!isOffline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="assertive"
      className="sticky top-0 z-50 border-b border-amber-300 bg-amber-100 px-4 py-2.5 text-center text-sm font-bold text-amber-950"
    >
      <p className="mx-auto flex max-w-md items-center justify-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Koneksi internet terputus — periksa sinyal HP Anda.</span>
      </p>
    </div>
  );
}
