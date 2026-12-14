import type { HTMLAttributes, ReactNode } from 'react';

export type BadgeVariant =
  | 'category'
  | 'location'
  | 'whatsapp'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'neutral';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  icon?: ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  category: 'bg-slate-100 text-slate-700 border border-slate-200',
  location: 'bg-brand-50 text-emerald-800 border border-brand-100',
  whatsapp: 'bg-[#DCFCE7] text-[#15803D] border border-[#86EFAC]',
  pending: 'bg-status-pending-bg text-status-pending-text border border-amber-200',
  approved: 'bg-status-approved-bg text-status-approved-text border border-emerald-200',
  rejected: 'bg-status-rejected-bg text-status-rejected-text border border-red-200',
  neutral: 'bg-slate-100 text-ink-secondary border border-slate-200',
};

export function Badge({
  variant = 'neutral',
  icon,
  className = '',
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap',
        VARIANT_CLASSES[variant],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}
