import type { ReactNode } from 'react';
import { Drawer } from 'vaul';
import { SolarIcon } from './SolarIcon';

export interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Swipeable Native Bottom Sheet ditenagai `vaul` + Solar Bold-Duotone Close icon.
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
          onPointerDownOutside={(event) => {
            const target = event.target as HTMLElement | null;
            if (target?.closest('[data-lightbox-portal="true"]')) {
              event.preventDefault();
            }
          }}
          onInteractOutside={(event) => {
            const target = event.target as HTMLElement | null;
            if (target?.closest('[data-lightbox-portal="true"]')) {
              event.preventDefault();
            }
          }}
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl border-t border-slate-100 bg-surface shadow-2xl focus:outline-none"
        >
          <div className="flex justify-center pt-3 pb-1">
            <Drawer.Handle className="h-1.5 w-11 rounded-full bg-slate-300" />
          </div>

          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 pt-2 pb-3.5">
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
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-ink-primary active:scale-95 cursor-pointer"
            >
              <SolarIcon name="close-circle-bold-duotone" size={24} />
            </button>
          </div>

          <div
            data-vaul-no-drag=""
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 min-[375px]:px-5"
          >
            {children}
          </div>

          {footer && (
            <div className="border-t border-slate-100 bg-surface px-4 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] min-[375px]:px-5">
              {footer}
            </div>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
