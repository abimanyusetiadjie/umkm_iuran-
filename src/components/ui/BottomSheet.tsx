import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function BottomSheet({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
}: BottomSheetProps) {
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

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bottom-sheet-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl border-t border-border-subtle bg-surface shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1">
          <span className="h-1.5 w-12 rounded-full bg-slate-300" aria-hidden="true" />
        </div>

        <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 pt-2 pb-3.5">
          <div className="min-w-0">
            <h2
              id="bottom-sheet-title"
              className="text-lg font-bold tracking-tight text-ink-primary"
            >
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-sm text-ink-secondary">{description}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-secondary transition-colors hover:bg-slate-100 hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 min-[375px]:px-5">{children}</div>

        {footer && (
          <div className="border-t border-border-subtle bg-surface px-4 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] min-[375px]:px-5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
