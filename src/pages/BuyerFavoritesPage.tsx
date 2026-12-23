import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { BusinessCard } from '../components/catalog/BusinessCard';
import { BottomNavBar } from '../components/layout/BottomNavBar';
import { MobileShell } from '../components/layout/MobileShell';
import { BusinessListSkeleton } from '../components/ui/Skeleton';
import { SolarIcon } from '../components/ui/SolarIcon';
import { useAuth } from '../hooks/useAuth';
import { usePageTitle } from '../hooks/usePageTitle';
import { KELURAHAN_PROFILE } from '../lib/kelurahan';
import {
  FAVORITES_CHANGED_EVENT,
  getFavoriteBusinessIds,
  toggleFavoriteBusinessId,
} from '../lib/preferences';
import { supabase } from '../lib/supabase';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import type { Business, Category } from '../types/database';

type CategorySummary = Pick<Category, 'id' | 'name' | 'slug' | 'icon'>;

interface RawFavBusiness extends Omit<Business, 'categories'> {
  categories?: CategorySummary | CategorySummary[] | null;
}

function normalizeFavBusiness(row: RawFavBusiness): Business {
  const categoryRelation = Array.isArray(row.categories)
    ? row.categories[0]
    : (row.categories ?? undefined);
  return { ...row, categories: categoryRelation };
}

/**
 * Halaman Khusus UMKM Favorit (/favorit) — terpisah bersih dari Pesanan dan Akun.
 * Sinkron otomatis dengan tabel `buyer_favorites` saat pembeli login, serta localStorage saat tamu.
 */
export function BuyerFavoritesPage() {
  usePageTitle('UMKM Favorit');
  const { user } = useAuth();

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getFavoriteBusinessIds());
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadFavorites = useCallback(async () => {
    setIsLoading(true);
    try {
      const localIds = getFavoriteBusinessIds();
      let combinedIds = [...localIds];

      if (user) {
        try {
          const { data: dbFavs, error: dbErr } = await supabase
            .from('buyer_favorites')
            .select('business_id')
            .eq('user_id', user.id);

          if (!dbErr && Array.isArray(dbFavs)) {
            const remoteIds = dbFavs.map((r) => String((r as { business_id: string }).business_id));
            combinedIds = Array.from(new Set([...remoteIds, ...localIds]));
          }
        } catch {
          // Abaikan jika tabel buyer_favorites belum dimigrasi
        }
      }

      setFavoriteIds(combinedIds);

      if (combinedIds.length === 0) {
        setBusinesses([]);
        return;
      }

      const { data, error } = await supabase
        .from('businesses')
        .select('*, categories(id, name, slug, icon)')
        .eq('status', 'approved')
        .in('id', combinedIds.slice(0, 40));

      if (!error && Array.isArray(data)) {
        const normalized = (data as RawFavBusiness[]).map(normalizeFavBusiness);
        const byId = new Map(normalized.map((b) => [b.id, b]));
        setBusinesses(
          combinedIds.map((id) => byId.get(id)).filter((b): b is Business => Boolean(b))
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadFavorites();
  }, [loadFavorites]);

  useEffect(() => {
    const syncFavs = () => void loadFavorites();
    window.addEventListener(FAVORITES_CHANGED_EVENT, syncFavs);
    window.addEventListener('storage', syncFavs);
    return () => {
      window.removeEventListener(FAVORITES_CHANGED_EVENT, syncFavs);
      window.removeEventListener('storage', syncFavs);
    };
  }, [loadFavorites]);

  const handleToggleFavorite = useCallback(
    async (business: Business) => {
      const { isFavorite, ids } = toggleFavoriteBusinessId(business.id);
      setFavoriteIds(ids);

      if (user) {
        try {
          if (isFavorite) {
            await supabase
              .from('buyer_favorites')
              .upsert({ user_id: user.id, business_id: business.id });
          } else {
            await supabase
              .from('buyer_favorites')
              .delete()
              .eq('user_id', user.id)
              .eq('business_id', business.id);
          }
        } catch {
          // Abaikan jika belum migrasi
        }
      }

      if (!isFavorite) {
        setBusinesses((prev) => prev.filter((b) => b.id !== business.id));
      }
      toast.success(
        isFavorite
          ? `${business.name} disimpan ke Favorit!`
          : `${business.name} dihapus dari Favorit.`
      );
    },
    [user]
  );

  const handleWhatsAppClick = useCallback((business: Business) => {
    const waUrl = buildWhatsAppUrl(
      business.whatsapp_number,
      business.name,
      KELURAHAN_PROFILE.name
    );
    void supabase.rpc('increment_wa_clicks', { target_id: business.id }).then(
      () => undefined,
      () => undefined
    );
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }, []);

  return (
    <MobileShell>
      <div className="animate-page-enter flex min-h-dvh flex-col bg-surface">
        <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-2 border-b border-slate-100 bg-surface px-4 pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-2">
            <SolarIcon name="heart-bold-duotone" size={22} className="text-rose-500" />
            <h1 className="text-base font-extrabold text-ink-primary">UMKM Favorit</h1>
          </div>
          <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-extrabold text-rose-600 tabular-nums">
            {businesses.length} toko
          </span>
        </header>

        <main className="flex-1 px-4 pt-3 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
          {isLoading ? (
            <BusinessListSkeleton count={3} />
          ) : businesses.length === 0 ? (
            <section className="mt-4 rounded-3xl border border-slate-200 bg-canvas p-6 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-500">
                <SolarIcon name="heart-bold-duotone" size={28} />
              </div>
              <h2 className="mt-3 text-base font-extrabold text-ink-primary">
                Belum Ada UMKM Favorit
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Ketuk ikon hati (♡) pada warung atau jasa pilihan Anda agar mudah dipesan lagi.{' '}
                {user
                  ? 'Daftar favorit tersimpan otomatis di akun Anda.'
                  : 'Tersimpan di HP ini — masuk akun agar tetap aman saat berganti HP.'}
              </p>
              <div className="mt-4">
                <Link
                  to="/"
                  className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand-600 px-4 text-base font-extrabold text-white hover:bg-brand-700"
                >
                  Jelajahi Katalog UMKM →
                </Link>
              </div>
            </section>
          ) : (
            <div className="divide-y divide-slate-100">
              {businesses.map((biz) => (
                <BusinessCard
                  key={biz.id}
                  business={biz}
                  isFavorite={favoriteIds.includes(biz.id)}
                  onToggleFavorite={(b) => void handleToggleFavorite(b)}
                  onWhatsAppClick={handleWhatsAppClick}
                />
              ))}
            </div>
          )}
        </main>
      </div>

      <BottomNavBar activeTab="favorit" />
    </MobileShell>
  );
}
