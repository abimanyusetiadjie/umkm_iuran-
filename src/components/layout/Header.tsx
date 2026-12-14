import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { KELURAHAN_PROFILE } from '../../lib/kelurahan';
import { BrandLogo } from '../ui/BrandLogo';

export interface HeaderProps {
  hideRegisterButton?: boolean;
}

export function Header({ hideRegisterButton = false }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border-subtle bg-surface px-4">
      <Link
        to="/"
        className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <BrandLogo size="md" variant="filled" />
        <div className="min-w-0">
          <p className="truncate text-base font-extrabold tracking-tight text-ink-primary leading-tight">
            {KELURAHAN_PROFILE.portalName}
          </p>
          <p className="truncate text-xs font-medium text-ink-secondary leading-tight">
            {KELURAHAN_PROFILE.name} · {KELURAHAN_PROFILE.district}
          </p>
        </div>
      </Link>

      {!hideRegisterButton && (
        <Link
          to="/daftar"
          aria-label="Daftarkan usaha Anda"
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 active:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          <span>Daftar</span>
        </Link>
      )}
    </header>
  );
}
