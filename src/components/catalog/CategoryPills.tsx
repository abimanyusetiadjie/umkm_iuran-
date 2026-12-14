import {
  BookOpen,
  LayoutGrid,
  Scissors,
  ShoppingBasket,
  Store,
  Utensils,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { Category } from '../../types/database';
import { Skeleton } from '../ui/Skeleton';

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  utensils: Utensils,
  wrench: Wrench,
  'shopping-basket': ShoppingBasket,
  scissors: Scissors,
  'book-open': BookOpen,
  store: Store,
};

export interface CategoryVisualTheme {
  tileBg: string;
  iconColor: string;
  shortLabel?: string;
}

const CATEGORY_THEME_MAP: Record<string, CategoryVisualTheme> = {
  utensils: { tileBg: 'bg-orange-50', iconColor: 'text-orange-600', shortLabel: 'Kuliner' },
  wrench: { tileBg: 'bg-blue-50', iconColor: 'text-blue-600', shortLabel: 'Servis' },
  'shopping-basket': {
    tileBg: 'bg-teal-50',
    iconColor: 'text-teal-600',
    shortLabel: 'Sembako',
  },
  scissors: { tileBg: 'bg-rose-50', iconColor: 'text-rose-600', shortLabel: 'Jahit' },
  'book-open': {
    tileBg: 'bg-violet-50',
    iconColor: 'text-violet-600',
    shortLabel: 'Les & Sehat',
  },
  store: { tileBg: 'bg-slate-100', iconColor: 'text-slate-600', shortLabel: 'Lainnya' },
};

export function getCategoryIcon(iconName?: string): LucideIcon {
  if (!iconName) return Store;
  return CATEGORY_ICON_MAP[iconName.toLowerCase()] ?? Store;
}

export function getCategoryTheme(iconName?: string): CategoryVisualTheme {
  if (!iconName) {
    return CATEGORY_THEME_MAP.store;
  }
  return CATEGORY_THEME_MAP[iconName.toLowerCase()] ?? CATEGORY_THEME_MAP.store;
}

export interface CategoryPillsProps {
  categories: Category[];
  selectedCategoryId: string | null;
  onSelect: (categoryId: string | null) => void;
  isLoading?: boolean;
}

/**
 * Satu baris kategori horizontal dengan ikon bulat minimalis ala GrabFood / GrabMart.
 */
export function CategoryPills({
  categories,
  selectedCategoryId,
  onSelect,
  isLoading = false,
}: CategoryPillsProps) {
  if (isLoading && categories.length === 0) {
    return (
      <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1" aria-hidden="true">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
            <Skeleton className="h-12 w-12 rounded-full" />
            <Skeleton className="h-3 w-12" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className="flex items-start gap-2.5 overflow-x-auto scroll-smooth no-scrollbar py-1"
      role="tablist"
      aria-label="Pilih kategori UMKM warga"
    >
      <button
        type="button"
        role="tab"
        aria-selected={selectedCategoryId === null}
        onClick={() => onSelect(null)}
        className="group flex w-16 shrink-0 flex-col items-center gap-1.5 rounded-xl py-0.5 text-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-brand-600 cursor-pointer"
      >
        <span
          className={[
            'flex h-12 w-12 items-center justify-center rounded-full transition-all',
            selectedCategoryId === null
              ? 'bg-brand-600 text-white shadow-sm'
              : 'bg-brand-50 text-brand-700',
          ].join(' ')}
        >
          <LayoutGrid className="h-5 w-5" aria-hidden="true" />
        </span>
        <span
          className={[
            'line-clamp-1 text-xs leading-tight',
            selectedCategoryId === null
              ? 'font-extrabold text-brand-700'
              : 'font-medium text-ink-secondary',
          ].join(' ')}
        >
          Semua
        </span>
      </button>

      {categories.map((category) => {
        const isActive = selectedCategoryId === category.id;
        const Icon = getCategoryIcon(category.icon);
        const theme = getCategoryTheme(category.icon);
        const displayLabel = theme.shortLabel ?? category.name;

        return (
          <button
            key={category.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-label={category.name}
            onClick={() => onSelect(isActive ? null : category.id)}
            className="group flex w-16 shrink-0 flex-col items-center gap-1.5 rounded-xl py-0.5 text-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-brand-600 cursor-pointer"
          >
            <span
              className={[
                'flex h-12 w-12 items-center justify-center rounded-full transition-all',
                isActive
                  ? 'bg-brand-600 text-white shadow-sm'
                  : `${theme.tileBg} ${theme.iconColor}`,
              ].join(' ')}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span
              className={[
                'line-clamp-1 max-w-full text-xs leading-tight',
                isActive ? 'font-extrabold text-brand-700' : 'font-medium text-ink-secondary',
              ].join(' ')}
            >
              {displayLabel}
            </span>
          </button>
        );
      })}
    </div>
  );
}
