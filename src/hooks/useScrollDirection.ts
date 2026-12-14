import { useEffect, useRef, useState } from 'react';

export interface UseScrollVisibilityOptions {
  /** Jarak gulir ke bawah (px) sebelum footer disembunyikan — lebih tegas agar tidak tidak sengaja hilang */
  hideThreshold?: number;
  /** Jarak tarik ke atas (px) untuk memunculkan footer kembali — sangat responsif bagi warga senior */
  showThreshold?: number;
  /** Posisi minimal dari atas layar (px) sebelum bar boleh disembunyikan */
  topOffset?: number;
  /** Paksa bar selalu tampil (misal saat drawer/modal sedang terbuka) */
  forceVisible?: boolean;
}

/**
 * Hook deteksi arah scroll asimetris bergaya Grab + Ramah Lansia:
 * - Butuh guliran turun yang mantap (`16px`) untuk menyembunyikan footer.
 * - Cukup tarikan naik ringan (`6px`) untuk memunculkan footer kembali seketika.
 * - Selalu tampil saat di puncak maupun di ujung paling bawah halaman.
 */
export function useScrollVisibility({
  hideThreshold = 16,
  showThreshold = 6,
  topOffset = 64,
  forceVisible = false,
}: UseScrollVisibilityOptions = {}): boolean {
  const [isVisible, setIsVisible] = useState(true);
  const lastScrollYRef = useRef(0);
  const tickingRef = useRef(false);

  useEffect(() => {
    if (forceVisible) {
      setIsVisible(true);
      return;
    }

    lastScrollYRef.current = Math.max(0, window.scrollY);

    const updateVisibility = () => {
      const currentY = Math.max(0, window.scrollY);
      const delta = currentY - lastScrollYRef.current;

      if (currentY <= 36) {
        setIsVisible(true);
        lastScrollYRef.current = currentY;
        tickingRef.current = false;
        return;
      }

      const reachedBottom =
        window.innerHeight + currentY >= document.documentElement.scrollHeight - 20;
      if (reachedBottom) {
        setIsVisible(true);
        lastScrollYRef.current = currentY;
        tickingRef.current = false;
        return;
      }

      if (delta >= hideThreshold && currentY > topOffset) {
        setIsVisible(false);
        lastScrollYRef.current = currentY;
      } else if (delta <= -showThreshold) {
        setIsVisible(true);
        lastScrollYRef.current = currentY;
      }

      tickingRef.current = false;
    };

    const handleScroll = () => {
      if (!tickingRef.current) {
        tickingRef.current = true;
        window.requestAnimationFrame(updateVisibility);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [forceVisible, hideThreshold, showThreshold, topOffset]);

  return forceVisible ? true : isVisible;
}
