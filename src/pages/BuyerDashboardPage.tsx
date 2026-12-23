import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { BottomNavBar } from '../components/layout/BottomNavBar';
import { MobileShell } from '../components/layout/MobileShell';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { SolarIcon } from '../components/ui/SolarIcon';
import { getHomePathForRole, useAuth, USER_ROLE_LABELS } from '../hooks/useAuth';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  formatDateTimeShort,
  formatRupiah,
  getSavedOrderHistory,
} from '../lib/commerce';
import {
  getRtOptionsForRw,
  getRwAreaHint,
  KELURAHAN_PROFILE,
  RW_OPTIONS,
} from '../lib/kelurahan';
import {
  getSavedBuyerProfile,
  saveBuyerProfile,
} from '../lib/preferences';
import { supabase } from '../lib/supabase';
import { isValidWhatsAppNumber, normalizeWhatsAppNumber } from '../lib/whatsapp';
import type { OrderRecord } from '../types/database';

/**
 * Dashboard Akun Pembeli (/pembeli) — Fokus 100% pada Profil Akun, KPI Belanja & Ulasan Saya
 * (Bebas duplikasi dari tab Pesanan `/pesanan` dan tab Favorit `/favorit`).
 */
export function BuyerDashboardPage() {
  const navigate = useNavigate();
  const { user, profile, role, loading: authLoading, signOut, updateProfile } = useAuth();
  usePageTitle('Akun Pembeli');

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const localProfile = useMemo(() => getSavedBuyerProfile(), []);
  const [buyerName, setBuyerName] = useState<string>('');
  const [buyerWa, setBuyerWa] = useState<string>('');
  const [buyerRw, setBuyerRw] = useState<string>('');
  const [buyerRt, setBuyerRt] = useState<string>('');
  const [buyerAddress, setBuyerAddress] = useState<string>('');

  // Sinkronkan form profil dari akun database (prioritas) atau lokal HP
  useEffect(() => {
    if (profile) {
      setBuyerName(profile.full_name || localProfile?.name || '');
      setBuyerWa(profile.phone || localProfile?.whatsapp || '');
      setBuyerRw(profile.rw || localProfile?.rw || '');
      setBuyerRt(profile.rt || localProfile?.rt || '');
      setBuyerAddress(profile.address || localProfile?.address || '');
    } else if (localProfile) {
      setBuyerName(localProfile.name);
      setBuyerWa(localProfile.whatsapp);
      setBuyerRw(localProfile.rw);
      setBuyerRt(localProfile.rt);
      setBuyerAddress(localProfile.address);
    }
  }, [profile, localProfile]);

  const loadBuyerStats = useCallback(async () => {
    setIsLoadingOrders(true);
    try {
      const merged = new Map<string, OrderRecord>();

      // 1. Jika login sebagai pembeli, muat seluruh pesanan akun dari database (sinkron lintas HP!)
      if (user) {
        try {
          const { data, error } = await supabase.rpc('get_my_buyer_orders');
          if (!error && Array.isArray(data)) {
            for (const o of data as OrderRecord[]) {
              merged.set(o.order_code, o);
            }
          }
        } catch {
          // Abaikan jika RPC belum dimigrasi
        }
      }

      // 2. Gabungkan dengan riwayat lokal HP untuk pesanan sebelum login
      const localHistory = getSavedOrderHistory().slice(0, 10);
      const missingLocal = localHistory.filter((item) => !merged.has(item.order_code));
      if (missingLocal.length > 0) {
        const fetched = await Promise.all(
          missingLocal.map(async (item) => {
            try {
              const { data } = await supabase.rpc('get_order_by_code', {
                p_order_code: item.order_code,
              });
              if (data && typeof data === 'object' && 'order_code' in data) {
                return data as OrderRecord;
              }
            } catch {
              // Abaikan
            }
            return null;
          })
        );
        for (const o of fetched) {
          if (o) merged.set(o.order_code, o);
        }
      }

      const sorted = Array.from(merged.values()).sort(
        (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
      );
      setOrders(sorted);
    } finally {
      setIsLoadingOrders(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      void loadBuyerStats();
    }
  }, [authLoading, loadBuyerStats]);

  const summary = useMemo(() => {
    let totalSpent = 0;
    let completedCount = 0;
    const unreviewed: OrderRecord[] = [];
    const myReviews: Array<{
      key: string;
      orderCode: string;
      storeName: string;
      storeSlug?: string;
      rating: number;
      comment: string | null;
      itemNames: string[];
      createdAt: string;
    }> = [];

    for (const o of orders) {
      if (o.status !== 'cancelled') totalSpent += o.total_amount;
      if (o.status === 'completed') {
        completedCount += 1;
        if (o.review) {
          myReviews.push({
            key: o.review.id,
            orderCode: o.order_code,
            storeName: o.business?.name ?? 'UMKM Warga',
            storeSlug: o.business?.slug,
            rating: o.review.rating,
            comment: o.review.comment,
            itemNames: (o.item_reviews ?? []).map((ir) => `${ir.item_name} (★${ir.rating})`),
            createdAt: o.review.created_at,
          });
        } else {
          unreviewed.push(o);
        }
      }
    }

    return {
      totalOrders: orders.length,
      totalSpent,
      completedCount,
      unreviewed,
      myReviews,
    };
  }, [orders]);

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = buyerName.trim();
    const cleanWa = buyerWa.trim();
    if (cleanName.length < 2) {
      toast.error('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (cleanWa && !isValidWhatsAppNumber(cleanWa)) {
      toast.error('Format nomor WhatsApp tidak valid (contoh: 081234567890).');
      return;
    }

    const normalizedWa = cleanWa ? normalizeWhatsAppNumber(cleanWa) : '';
    setIsSavingProfile(true);
    try {
      // Selalu simpan ke localStorage agar checkout cepat otomatis terisi
      saveBuyerProfile({
        name: cleanName,
        whatsapp: normalizedWa,
        rw: buyerRw,
        rt: buyerRt,
        address: buyerAddress.trim(),
      });

      // Jika sudah login, sinkronkan juga ke tabel `user_profiles` di Supabase
      if (user) {
        const res = await updateProfile({
          full_name: cleanName,
          phone: normalizedWa || null,
          rw: buyerRw || null,
          rt: buyerRt || null,
          address: buyerAddress.trim() || null,
        });
        if (res.error) {
          toast.success('Profil tersimpan di perangkat (jalankan SQL v2.0 untuk sinkron cloud).');
          return;
        }
      }

      if (normalizedWa) setBuyerWa(normalizedWa);
      toast.success('Profil & alamat pengiriman berhasil disimpan!');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      const res = await signOut();
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success('Anda telah keluar dari akun.');
      navigate('/', { replace: true });
    } finally {
      setIsSigningOut(false);
    }
  };

  const rtOptions = getRtOptionsForRw(buyerRw);
  const rwHint = getRwAreaHint(buyerRw);

  if (authLoading) {
    return (
      <MobileShell>
        <main className="space-y-4 p-4">
          <Skeleton className="h-28 w-full rounded-3xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </main>
      </MobileShell>
    );
  }

  return (
    <MobileShell>
      <div className="animate-page-enter flex min-h-dvh flex-col bg-canvas">
        {/* Header Akun */}
        <header className="bg-brand-600 px-4 pt-[max(0.9rem,env(safe-area-inset-top))] pb-7 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-white">
                <SolarIcon
                  name={
                    role === 'admin'
                      ? 'shield-check-bold-duotone'
                      : role === 'seller'
                        ? 'shop-2-bold-duotone'
                        : 'user-rounded-bold-duotone'
                  }
                  size={26}
                />
              </span>
              <div className="min-w-0">
                <span className="inline-flex rounded bg-white/20 px-2 py-0.5 text-[11px] leading-none font-extrabold tracking-wide uppercase">
                  {user && role ? USER_ROLE_LABELS[role] : 'Mode Tamu'}
                </span>
                <h1 className="mt-1 truncate text-base font-extrabold text-white">
                  {profile?.full_name || buyerName || 'Warga Meruya Utara'}
                </h1>
                <p className="truncate text-xs text-emerald-50/90">
                  {user?.email ?? `${KELURAHAN_PROFILE.name} · Belum masuk akun`}
                </p>
              </div>
            </div>

            {user && (
              <button
                type="button"
                disabled={isSigningOut}
                onClick={() => void handleSignOut()}
                aria-label="Keluar dari akun"
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-white/20 px-3 text-xs font-extrabold text-white hover:bg-white/30 cursor-pointer"
              >
                <SolarIcon name="logout-2-bold-duotone" size={16} />
                <span>Keluar</span>
              </button>
            )}
          </div>
        </header>

        <main className="-mt-4 flex-1 space-y-4 px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
          {/* Jika user sedang login sebagai Penjual / Admin, tampilkan pintasan langsung ke Dashboard Khusus Role-nya */}
          {user && (role === 'seller' || role === 'admin') && (
            <section className="space-y-3 rounded-3xl border border-emerald-200 bg-surface p-4 shadow-xs">
              <p className="text-sm font-extrabold text-ink-primary">
                Anda masuk sebagai {USER_ROLE_LABELS[role]}
              </p>
              <p className="text-xs leading-relaxed text-slate-600">
                {role === 'admin'
                  ? 'Buka Community Dashboard Admin untuk memantau statistik Produk vs Jasa, Transaksi Terbesar, Best Seller, dan moderasi UMKM.'
                  : 'Buka Seller Center untuk mengelola pesanan masuk, menu & foto, omzet, ulasan pelanggan, dan QRIS toko Anda.'}
              </p>
              <Link
                to={getHomePathForRole(role)}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 text-sm font-extrabold text-white hover:bg-brand-700"
              >
                <span>
                  {role === 'admin' ? 'Buka Community Dashboard Admin →' : 'Buka Seller Center →'}
                </span>
              </Link>
            </section>
          )}

          {/* Jika belum login, tampilkan kartu Pintu Masuk & Daftar Akun Warga */}
          {!user && (
            <section className="space-y-3 rounded-3xl border border-slate-200 bg-surface p-5 shadow-xs">
              <div>
                <h2 className="text-base font-extrabold text-ink-primary">
                  Masuk atau Buat Akun
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Agar riwayat pesanan, toko favorit, dan ulasan Anda aman tersimpan walau berganti
                  HP. Penjual UMKM juga masuk dari sini.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  to="/masuk"
                  className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-2xl bg-brand-600 px-4 text-sm font-extrabold text-white hover:bg-brand-700"
                >
                  <SolarIcon name="login-2-bold-duotone" size={18} />
                  <span>Masuk</span>
                </Link>
                <Link
                  to="/masuk?tab=daftar"
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-slate-300 bg-surface px-4 text-sm font-extrabold text-ink-primary hover:bg-slate-50"
                >
                  Daftar Akun
                </Link>
              </div>
            </section>
          )}

          {/* 1. Ringkasan Aktivitas Belanja (Jelas mana yang tombol, mana yang info statis) */}
          <section className="grid grid-cols-3 gap-2">
            <Link
              to="/pesanan"
              className="rounded-2xl border border-brand-600/30 bg-surface p-3 text-center shadow-xs transition-colors hover:bg-brand-50/40"
            >
              <p className="text-xl font-extrabold text-ink-primary tabular-nums">
                {summary.totalOrders}
              </p>
              <p className="mt-0.5 text-[11px] font-extrabold text-brand-700">Pesanan ›</p>
            </Link>

            <div className="rounded-2xl bg-slate-100/80 p-3 text-center">
              <p className="truncate text-sm leading-7 font-extrabold text-ink-primary tabular-nums">
                {formatRupiah(summary.totalSpent)}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-600">Total Belanja</p>
            </div>

            <div className="rounded-2xl bg-amber-50/80 p-3 text-center">
              <p className="text-xl font-extrabold text-amber-800 tabular-nums">
                {summary.myReviews.length}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-amber-800">Ulasan</p>
            </div>
          </section>

          {/* Banner Pesanan Menunggu Ulasan */}
          {summary.unreviewed.length > 0 && (
            <section className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 shadow-xs">
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-amber-950">
                  {summary.unreviewed.length} Pesanan Belum Diulas
                </p>
                <p className="truncate text-xs text-amber-800">
                  Bantu UMKM warga dengan rating &amp; ulasan Anda
                </p>
              </div>
              <Link
                to={`/pesanan/${summary.unreviewed[0].order_code}`}
                className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-amber-500 px-3.5 text-xs font-extrabold text-white hover:bg-amber-600"
              >
                Nilai ★
              </Link>
            </section>
          )}

          {/* 2. Daftar Ulasan yang Pernah Diberikan Pembeli */}
          <section className="space-y-3 rounded-3xl border border-slate-200 bg-surface p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-ink-primary">
                <SolarIcon name="star-bold-duotone" size={18} className="text-amber-500" />
                <span>Ulasan Saya</span>
              </h2>
              <Link to="/pesanan" className="text-xs font-extrabold text-brand-700 hover:underline">
                Lihat Pesanan →
              </Link>
            </div>

            {isLoadingOrders ? (
              <Skeleton className="h-20 w-full rounded-xl" />
            ) : summary.myReviews.length === 0 ? (
              <p className="rounded-xl bg-canvas p-3.5 text-center text-xs text-slate-500">
                Belum ada ulasan. Setelah pesanan selesai, beri bintang &amp; ulasan untuk toko dan
                produk yang Anda beli.
              </p>
            ) : (
              <div className="space-y-2">
                {summary.myReviews.map((rev) => (
                  <article
                    key={rev.key}
                    className="space-y-1.5 rounded-2xl border border-slate-100 bg-canvas p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={rev.storeSlug ? `/usaha/${rev.storeSlug}` : `/pesanan/${rev.orderCode}`}
                        className="truncate font-extrabold text-ink-primary hover:text-brand-700"
                      >
                        {rev.storeName}
                      </Link>
                      <span className="shrink-0 font-extrabold text-amber-600">
                        ★ {rev.rating}/5
                      </span>
                    </div>
                    {rev.comment && <p className="text-slate-700">“{rev.comment}”</p>}
                    {rev.itemNames.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {rev.itemNames.map((label) => (
                          <span
                            key={label}
                            className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700"
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400">
                      {rev.orderCode} · {formatDateTimeShort(rev.createdAt)}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 3. Profil & Alamat Pengiriman Pembeli */}
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="space-y-3 rounded-3xl border border-slate-200 bg-surface p-4 shadow-xs"
          >
            <div>
              <h2 className="text-sm font-extrabold text-ink-primary">
                {user
                  ? 'Profil & Alamat Pengiriman'
                  : 'Alamat Pengiriman Cepat (Di HP Ini)'}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                {user
                  ? 'Tersinkron ke akun Anda dan otomatis terisi saat memesan.'
                  : 'Tersimpan lokal di HP ini saja (bukan pendaftaran akun) agar saat pesan tidak perlu mengetik ulang alamat.'}
              </p>
            </div>

            <div className="space-y-1">
              <label htmlFor="buyer-name" className="block text-xs font-bold text-ink-primary">
                Nama Lengkap
              </label>
              <input
                id="buyer-name"
                type="text"
                maxLength={60}
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Contoh: Ibu Rina / Pak Budi"
                className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="buyer-wa" className="block text-xs font-bold text-ink-primary">
                Nomor WhatsApp Aktif
              </label>
              <input
                id="buyer-wa"
                type="tel"
                inputMode="tel"
                value={buyerWa}
                onChange={(e) => setBuyerWa(e.target.value)}
                placeholder="081234567890"
                className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="buyer-rw" className="block text-xs font-bold text-ink-primary">
                  RW
                </label>
                <div className="relative">
                  <select
                    id="buyer-rw"
                    value={buyerRw}
                    onChange={(e) => {
                      setBuyerRw(e.target.value);
                      setBuyerRt('');
                    }}
                    className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-canvas pr-9 pl-3.5 text-base text-ink-primary focus:border-brand-600 focus:bg-surface focus:outline-none"
                  >
                    <option value="">Pilih RW</option>
                    {RW_OPTIONS.map((rw) => (
                      <option key={rw} value={rw}>
                        RW {rw}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="buyer-rt" className="block text-xs font-bold text-ink-primary">
                  RT
                </label>
                <div className="relative">
                  <select
                    id="buyer-rt"
                    value={buyerRt}
                    onChange={(e) => setBuyerRt(e.target.value)}
                    className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-canvas pr-9 pl-3.5 text-base text-ink-primary focus:border-brand-600 focus:bg-surface focus:outline-none"
                  >
                    <option value="">Pilih RT</option>
                    {rtOptions.map((rt) => (
                      <option key={rt} value={rt}>
                        RT {rt}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                </div>
              </div>
            </div>

            {rwHint && (
              <p className="rounded-xl bg-brand-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                Kawasan RW {buyerRw}: {rwHint}
              </p>
            )}

            <div className="space-y-1">
              <label htmlFor="buyer-address" className="block text-xs font-bold text-ink-primary">
                Alamat / Patokan Rumah
              </label>
              <input
                id="buyer-address"
                type="text"
                maxLength={160}
                value={buyerAddress}
                onChange={(e) => setBuyerAddress(e.target.value)}
                placeholder="Jl. Meruya Utara No. 12, pagar putih"
                className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:bg-surface focus:outline-none"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              fullWidth
              isLoading={isSavingProfile}
              disabled={isSavingProfile}
            >
              {user ? 'Simpan Profil Akun' : 'Simpan Alamat di HP Ini'}
            </Button>
          </form>

          {/* 4. Pintu Khusus Pelaku UMKM / Pemilik Warung */}
          {(!user || role === 'buyer') && (
            <section className="space-y-2.5 rounded-3xl border border-amber-200/80 bg-amber-50/40 p-4 shadow-xs">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <SolarIcon name="shop-2-bold-duotone" size={22} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-ink-primary">
                    Punya Usaha atau Warung?
                  </p>
                  <p className="text-xs text-slate-600">
                    0% komisi · kelola pesanan, menu &amp; Open PO gratis
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/daftar"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-600 px-3 text-xs font-extrabold text-white hover:bg-brand-700"
                >
                  Daftarkan Usaha
                </Link>
                <Link
                  to="/toko"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-surface px-3 text-xs font-extrabold text-ink-primary hover:bg-slate-50"
                >
                  Masuk Toko Saya
                </Link>
              </div>
            </section>
          )}
        </main>
      </div>

      <BottomNavBar activeTab="akun" />
    </MobileShell>
  );
}
