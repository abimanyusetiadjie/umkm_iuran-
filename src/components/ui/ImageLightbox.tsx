import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SolarIcon } from './SolarIcon';

export interface ImageLightboxProps {
  isOpen: boolean;
  imageUrl: string;
  alt: string;
  caption?: string;
  onClose: () => void;
}

/**
 * Penampil foto layar penuh (tap-to-zoom) berlatar gelap kontras tinggi tanpa backdrop-blur,
 * dirender lewat React Portal di z-[70] agar selalu berada di atas `vaul` BottomSheet (z-50).
 */
export function ImageLightbox({
  isOpen,
  imageUrl,
  alt,
  caption,
  onClose,
}: ImageLightboxProps) {
  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Tampilan penuh foto ${alt}`}
      data-lightbox-portal="true"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onClose();
      }}
      className="pointer-events-auto fixed inset-0 z-[70] flex flex-col items-center justify-center bg-slate-950/95 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex w-full max-w-lg items-center justify-between gap-3 pb-3">
        <p className="min-w-0 truncate text-sm font-bold text-white">{alt}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup tampilan foto penuh"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 active:scale-95 cursor-pointer"
        >
          <SolarIcon name="close-circle-bold-duotone" size={24} />
        </button>
      </div>

      <div
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[78dvh] w-full max-w-lg items-center justify-center overflow-hidden rounded-2xl bg-black"
      >
        <img
          src={imageUrl}
          alt={alt}
          className="max-h-[78dvh] w-auto max-w-full object-contain"
        />
      </div>

      {caption && (
        <p className="mt-3 max-w-lg text-center text-xs font-medium text-slate-300">
          {caption}
        </p>
      )}
    </div>,
    document.body
  );
}
