import { SolarIcon } from '../ui/SolarIcon';

export interface FloatingAssistantButtonProps {
  onClick: () => void;
  position?: 'bottom' | 'above-nav';
  isNavVisible?: boolean;
  extended?: boolean;
}

/**
 * Floating Assistant Button Grab Green (#00B14F) dengan Solar Bold-Duotone Chat.
 */
export function FloatingAssistantButton({
  onClick,
  position = 'bottom',
  isNavVisible = true,
  extended = true,
}: FloatingAssistantButtonProps) {
  const showAboveNav = position === 'above-nav' && isNavVisible;
  const isExtended = extended && (position === 'bottom' || isNavVisible);

  const bottomClass = showAboveNav
    ? 'bottom-[calc(4.7rem+env(safe-area-inset-bottom))]'
    : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))]';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md">
      <button
        type="button"
        onClick={onClick}
        aria-label="Buka Asisten Chat Warga"
        title="Tanya Asisten Warga"
        className={[
          'pointer-events-auto absolute right-4 inline-flex h-12 items-center justify-center rounded-full bg-brand-600 text-white shadow-[0_8px_22px_rgba(0,177,79,0.34)] ring-4 ring-white transition-all duration-200 ease-out hover:bg-brand-700 active:scale-95 cursor-pointer',
          isExtended ? 'gap-2 px-4' : 'w-12 px-0',
          bottomClass,
        ].join(' ')}
      >
        <SolarIcon name="chat-round-dots-bold-duotone" size={23} />
        {isExtended && (
          <span className="text-sm font-extrabold tracking-tight whitespace-nowrap">Tanya</span>
        )}
      </button>
    </div>
  );
}
