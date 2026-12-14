import type { ReactNode } from 'react';

export interface MobileShellProps {
  children: ReactNode;
  maxWidth?: 'md' | '3xl';
  className?: string;
}

const WIDTH_CLASSES: Record<'md' | '3xl', string> = {
  md: 'max-w-md',
  '3xl': 'max-w-3xl',
};

export function MobileShell({
  children,
  maxWidth = 'md',
  className = '',
}: MobileShellProps) {
  return (
    <div className="min-h-dvh overflow-x-clip bg-slate-100">
      <div
        className={[
          'mx-auto flex min-h-dvh w-full flex-col overflow-x-clip bg-canvas shadow-sm sm:border-x sm:border-border-subtle',
          WIDTH_CLASSES[maxWidth],
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </div>
    </div>
  );
}
