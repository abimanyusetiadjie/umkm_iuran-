import type { ReactNode } from 'react';
import { Drawer } from 'vaul';
import { MaterialIcon } from './MaterialIcon';

export interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Swipeable Native-Feel Bottom Sheet ditenagai oleh `vaul`:
 * - Warga dapat menarik/geser laci ke bawah dengan jari (swipe-to-dismiss) dengan fisika pegas Android/iOS.
 * - Area konten tetap dapat di-scroll dengan halus tanpa mengganggu gestur tarik.
 */
export function BottomSheet({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
}: BottomSheetProps) {
  return (
    <Drawer.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      repositionInputs={false}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-slate-900/50 transition-opacity" />
        <Drawer.Content
          aria-describedby={description ? undefined : undefined}
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl border-t border-border-subtle bg-surface shadow-2xl focus:outline-none"
        >
          {/* Handle bar resmi yang bisa ditarik ke bawah */}
          <div className="flex justify-center pt-3 pb-1">
            <Drawer.Handle className="h-1.5 w-12 rounded-full bg-slate-300" />
          </div>

          <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 pt-2 pb-3.5">
            <div className="min-w-0">
              <Drawer.Title className="text-lg font-extrabold tracking-tight text-ink-primary">
                {title}
              </Drawer.Title>
              {description ? (
                <Drawer.Description className="mt-0.5 text-sm text-ink-secondary">
                  {description}
                </Drawer.Description>
              ) : (
                <Drawer.Description className="sr-only">{title}</Drawer.Description>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-slate-100 hover:text-ink-primary active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 cursor-pointer"
            >
              <MaterialIcon name="close" size={22} />
            </button>
          </div>

          <div
            data-vaul-no-drag=""
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 min-[375px]:px-5"
          >
            {children}
          </div>

          {footer && (
            <div className="border-t border-border-subtle bg-surface px-4 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] min-[375px]:px-5">
              {footer}
            </div>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
