import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  Bike,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Download,
  FileSpreadsheet,
  Home,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { AdminAnalyticsPanel } from '../components/admin/AdminAnalyticsPanel';
import { AdminMenuHelperModal } from '../components/admin/AdminMenuHelperModal';
import { AdminOrdersSection } from '../components/admin/AdminOrdersSection';
import { AdminStatsCards } from '../components/admin/AdminStatsCards';
import { AdminTariffsSection } from '../components/admin/AdminTariffsSection';
import {
  EditBusinessModal,
  type EditBusinessFields,
} from '../components/admin/EditBusinessModal';
import {
  ModerationCard,
  type ModerationAction,
} from '../components/admin/ModerationCard';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { useAuth } from '../hooks/useAuth';
import { useCategories } from '../hooks/useCategories';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  buildRwSummary,
  exportBusinessesToCsv,
  exportRwSummaryToCsv,
} from '../lib/csvExport';
import { generateUploadImagePath } from '../lib/imageCompressor';
import { KELURAHAN_PROFILE, RW_OPTIONS } from '../lib/kelurahan';
import { supabase, UMKM_IMAGES_BUCKET } from '../lib/supabase';
import type { Business, BusinessStatus, Category } from '../types/database';

type CategorySummary = Pick<Category, 'id' | 'name' | 'slug' | 'icon'>;

interface RawAdminBusiness extends Omit<Business, 'categories'> {
  categories?: CategorySummary | CategorySummary[] | null;
}

function normalizeAdminBusiness(row: RawAdminBusiness): Business {
  const categoryRelation = Array.isArray(row.categories)
    ? row.categories[0]
    : (row.categories ?? undefined);

  return {
    ...row,
    categories: categoryRelation,
  };
}

function ModerationListSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-live="polite"
      aria-label="Memuat daftar moderasi usaha"
    >
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-4"
        >
          <div className="flex items-start gap-3.5">
            <Skeleton className="h-24 w-28 shrink-0 rounded-xl sm:h-28 sm:w-36" />
            <div className="flex-1 space-y-2">
              <div className="flex gap-2">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
          <Skeleton className="h-20 w-full rounded-xl" />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

const EMPTY_TAB_CONTENT: Record<
  BusinessStatus,
  { title: string; description: string }
> = {
  pending: {
    title: 'Tidak Ada Antrean Menunggu',
    description:
      'Semua pendaftaran usaha warga sudah diperiksa. Tekan tombol Muat Ulang jika ada warga yang baru mendaftar.',
  },
  approved: {
    title: 'Belum Ada Usaha Tayang',
    description:
      'Usaha yang Anda setujui (ACC) dari tab Menunggu akan langsung tampil di sini dan di katalog publik.',
  },
  rejected: {
    title: 'Tidak Ada Usaha Ditolak',
    description:
      'Pendaftaran yang ditolak akan muncul di tab ini dan masih dapat disetujui ulang atau dihapus permanen.',
  },
};

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  usePageTitle('Panel Pengurus RT/RW');
  const { categories } = useCategories();

  const [adminModule, setAdminModule] = useState<'analytics' | 'umkm' | 'orders' | 'tariffs'>(
    'analytics'
  );
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [activeTab, setActiveTab] = useState<BusinessStatus>('pending');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterRw, setFilterRw] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [busyActions, setBusyActions] = useState<Record<string, ModerationAction>>({});
  const [editingBusiness, setEditingBusiness] = useState<Business | null>(null);
  const [menuHelperBusiness, setMenuHelperBusiness] = useState<Business | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);
  const [isSigningOut, setIsSigningOut] = useState<boolean>(false);
  const [showRwSummary, setShowRwSummary] = useState<boolean>(false);

  const fetchAllBusinesses = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const { data, error: queryError } = await supabase
        .from('businesses')
        .select('*, categories(id, name, slug, icon)')
        .order('created_at', { ascending: false });

      if (queryError) {
        throw new Error(queryError.message);
      }

      const normalized = ((data ?? []) as RawAdminBusiness[]).map(normalizeAdminBusiness);
      setBusinesses(normalized);

      if (isManualRefresh) {
        toast.success('Data moderasi berhasil diperbarui.');
      }
    } catch {
      const message =
        'Gagal memuat data moderasi. Periksa koneksi internet Anda lalu coba lagi.';
      setError(message);
      if (isManualRefresh) {
        toast.error(message);
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchAllBusinesses(false);
  }, [fetchAllBusinesses]);

  const stats = useMemo(() => {
    let pendingCount = 0;
    let approvedCount = 0;
    let rejectedCount = 0;
    let totalWaClicks = 0;

    for (const item of businesses) {
      totalWaClicks += item.wa_clicks;
      if (item.status === 'pending') pendingCount += 1;
      else if (item.status === 'approved') approvedCount += 1;
      else if (item.status === 'rejected') rejectedCount += 1;
    }

    return { pendingCount, approvedCount, rejectedCount, totalWaClicks };
  }, [businesses]);

  const filteredBusinesses = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return businesses.filter((item) => {
      if (item.status !== activeTab) return false;
      if (filterRw && item.rw !== filterRw) return false;
      if (!query) return true;

      return (
        item.name.toLowerCase().includes(query) ||
        item.owner_name.toLowerCase().includes(query) ||
        item.address_landmark.toLowerCase().includes(query)
      );
    });
  }, [businesses, activeTab, filterRw, searchQuery]);

  const hasAdminFilter = Boolean(searchQuery.trim() || filterRw);
  const rwSummary = useMemo(() => buildRwSummary(businesses), [businesses]);

  const handleExportAllCsv = useCallback(() => {
    if (businesses.length === 0) {
      toast.error('Belum ada data usaha untuk diunduh.');
      return;
    }

    const scope = filterRw ? `rw-${filterRw}` : 'semua';
    const targetData = filterRw
      ? businesses.filter((item) => item.rw === filterRw)
      : businesses;

    if (targetData.length === 0) {
      toast.error(`Belum ada data usaha pada RW ${filterRw}.`);
      return;
    }

    exportBusinessesToCsv(targetData, scope);
    toast.success(
      `Rekap ${targetData.length} UMKM berhasil diunduh (.csv siap buka di Excel & Sheets).`
    );
  }, [businesses, filterRw]);

  const handleExportRwCsv = useCallback(() => {
    if (businesses.length === 0) {
      toast.error('Belum ada data usaha untuk direkap per RW.');
      return;
    }

    exportRwSummaryToCsv(businesses);
    toast.success('Rekap sebaran per RW (RW 01–11) berhasil diunduh (.csv).');
  }, [businesses]);

  const setCardAction = useCallback((id: string, action: ModerationAction | null) => {
    setBusyActions((prev) => {
      if (action === null) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: action };
    });
  }, []);

  const handleUpdateStatus = useCallback(
    async (business: Business, nextStatus: 'approved' | 'rejected') => {
      const action: ModerationAction = nextStatus === 'approved' ? 'approve' : 'reject';
      setCardAction(business.id, action);

      try {
        const { error: updateError } = await supabase
          .from('businesses')
          .update({ status: nextStatus })
          .eq('id', business.id);

        if (updateError) {
          throw new Error(updateError.message);
        }

        setBusinesses((prev) =>
          prev.map((item) =>
            item.id === business.id ? { ...item, status: nextStatus } : item
          )
        );

        if (nextStatus === 'approved') {
          toast.success(`"${business.name}" disetujui dan langsung tayang di katalog!`);
        } else {
          toast.success(`"${business.name}" dipindahkan ke daftar ditolak.`);
        }
      } catch {
        toast.error('Gagal memperbarui status usaha. Silakan coba lagi.');
      } finally {
        setCardAction(business.id, null);
      }
    },
    [setCardAction]
  );

  const handleToggleStoreOpen = useCallback(
    async (business: Business) => {
      const nextOpen = business.is_open === false;
      setCardAction(business.id, 'toggle_open');
      try {
        const { error: updErr } = await supabase
          .from('businesses')
          .update({ is_open: nextOpen })
          .eq('id', business.id);

        if (updErr) {
          throw new Error(
            updErr.message.toLowerCase().includes('column')
              ? 'Jalankan docs/schema_umkm_commerce.sql di Supabase untuk mengaktifkan fitur Buka/Tutup toko.'
              : updErr.message
          );
        }

        setBusinesses((prev) =>
          prev.map((item) =>
            item.id === business.id ? { ...item, is_open: nextOpen } : item
          )
        );
        toast.success(
          nextOpen
            ? `"${business.name}" sekarang BUKA!`
            : `"${business.name}" ditandai TUTUP sementara.`
        );
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Gagal mengubah status buka/tutup.');
      } finally {
        setCardAction(business.id, null);
      }
    },
    [setCardAction]
  );

  const handleSaveEdit = useCallback(
    async (businessId: string, fields: EditBusinessFields) => {
      setIsSavingEdit(true);
      let uploadedNewPath: string | null = null;
      let uploadedQrisPath: string | null = null;

      try {
        const { newImage, newQris, newMerchantPin, ...textFields } = fields;
        const currentTarget = businesses.find((item) => item.id === businessId);
        const oldImagePath = currentTarget?.image_path ?? null;
        const oldQrisPath = currentTarget?.qris_image_path ?? null;

        let imagePatch: { image_url: string; image_path: string } | Record<string, never> = {};
        let qrisPatch: { qris_image_url: string; qris_image_path: string } | Record<string, never> = {};

        if (newImage) {
          const newPath = generateUploadImagePath(newImage.file.type, 'biz');
          const { error: uploadError } = await supabase.storage
            .from(UMKM_IMAGES_BUCKET)
            .upload(newPath, newImage.file, {
              cacheControl: '3600',
              contentType: newImage.file.type,
            });

          if (uploadError) {
            throw new Error('Gagal mengunggah foto baru ke penyimpanan.');
          }

          uploadedNewPath = newPath;
          const { data: pub } = supabase.storage.from(UMKM_IMAGES_BUCKET).getPublicUrl(newPath);
          imagePatch = { image_url: pub.publicUrl, image_path: newPath };
        }

        if (newQris) {
          const nextQrisPath = generateUploadImagePath(newQris.file.type, 'qris');
          const { error: qrisUploadErr } = await supabase.storage
            .from(UMKM_IMAGES_BUCKET)
            .upload(nextQrisPath, newQris.file, {
              cacheControl: '3600',
              contentType: newQris.file.type,
            });

          if (qrisUploadErr) {
            throw new Error('Gagal mengunggah gambar QRIS baru.');
          }

          uploadedQrisPath = nextQrisPath;
          const { data: qrisPub } = supabase.storage
            .from(UMKM_IMAGES_BUCKET)
            .getPublicUrl(nextQrisPath);
          qrisPatch = { qris_image_url: qrisPub.publicUrl, qris_image_path: nextQrisPath };
        }

        let { data, error: updateError } = await supabase
          .from('businesses')
          .update({ ...textFields, ...imagePatch, ...qrisPatch })
          .eq('id', businessId)
          .select('*, categories(id, name, slug, icon)')
          .single();

        // Fallback aman jika kolom business_type (v1.1) belum dimigrasi di database
        if (updateError && updateError.message.toLowerCase().includes('business_type')) {
          const { business_type: _omitType, ...legacyFields } = textFields;
          void _omitType;
          const retry = await supabase
            .from('businesses')
            .update({ ...legacyFields, ...imagePatch, ...qrisPatch })
            .eq('id', businessId)
            .select('*, categories(id, name, slug, icon)')
            .single();
          data = retry.data;
          updateError = retry.error;
        }

        if (updateError || !data) {
          throw new Error(updateError?.message || 'Gagal menyimpan perubahan.');
        }

        if (newMerchantPin && /^\d{6}$/.test(newMerchantPin)) {
          const { error: pinErr } = await supabase
            .from('business_merchant_access')
            .upsert(
              {
                business_id: businessId,
                pin_code: newMerchantPin,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'business_id' }
            );
          if (pinErr) {
            toast.error('Data toko tersimpan, namun PIN gagal diperbarui.');
          }
        }

        const pathsToCleanup: string[] = [];
        if (uploadedNewPath && oldImagePath && !oldImagePath.startsWith('seed/')) {
          pathsToCleanup.push(oldImagePath);
        }
        if (uploadedQrisPath && oldQrisPath && !oldQrisPath.startsWith('seed/')) {
          pathsToCleanup.push(oldQrisPath);
        }
        if (pathsToCleanup.length > 0) {
          await supabase.storage.from(UMKM_IMAGES_BUCKET).remove(pathsToCleanup);
        }

        const updated = normalizeAdminBusiness(data as RawAdminBusiness);
        setBusinesses((prev) =>
          prev.map((item) => (item.id === businessId ? updated : item))
        );
        setEditingBusiness(null);
        toast.success(`Perubahan untuk "${updated.name}" berhasil disimpan!`);
      } catch (err) {
        const orphanPaths = [uploadedNewPath, uploadedQrisPath].filter(Boolean) as string[];
        if (orphanPaths.length > 0) {
          await supabase.storage.from(UMKM_IMAGES_BUCKET).remove(orphanPaths);
        }
        toast.error(
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan perubahan data usaha. Silakan coba lagi.'
        );
      } finally {
        setIsSavingEdit(false);
      }
    },
    [businesses]
  );

  const handleDeletePermanent = useCallback(
    async (business: Business) => {
      setCardAction(business.id, 'delete');

      try {
        const filesToRemove = [business.image_path, business.qris_image_path].filter(
          (p): p is string => Boolean(p && !p.startsWith('seed/'))
        );

        if (filesToRemove.length > 0) {
          const { error: storageError } = await supabase.storage
            .from(UMKM_IMAGES_BUCKET)
            .remove(filesToRemove);

          if (storageError) {
            throw new Error(
              'Gagal menghapus file foto di penyimpanan. Penghapusan dibatalkan agar data tetap sinkron.'
            );
          }
        }

        const { error: deleteError } = await supabase
          .from('businesses')
          .delete()
          .eq('id', business.id);

        if (deleteError) {
          throw new Error('Gagal menghapus baris data usaha dari database.');
        }

        setBusinesses((prev) => prev.filter((item) => item.id !== business.id));
        toast.success(`"${business.name}" beserta file fotonya berhasil dihapus permanen.`);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal menghapus usaha secara permanen. Silakan coba lagi.';
        toast.error(message);
      } finally {
        setCardAction(business.id, null);
      }
    },
    [setCardAction]
  );

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);

    try {
      const { error: signOutError } = await signOut();
      if (signOutError) {
        toast.error(signOutError);
        return;
      }

      toast.success('Anda telah keluar dari Panel Moderasi.');
      navigate('/admin/login', { replace: true });
    } finally {
      setIsSigningOut(false);
    }
  };

  const tabs: Array<{
    key: BusinessStatus;
    label: string;
    count: number;
    icon: typeof Clock;
  }> = [
    { key: 'pending', label: 'Menunggu', count: stats.pendingCount, icon: Clock },
    { key: 'approved', label: 'Tayang', count: stats.approvedCount, icon: CheckCircle2 },
    { key: 'rejected', label: 'Ditolak', count: stats.rejectedCount, icon: XCircle },
  ];

  const navItems: Array<{
    key: 'analytics' | 'umkm' | 'orders' | 'tariffs';
    label: string;
    shortLabel: string;
    icon: typeof BarChart3;
    badge?: number;
  }> = [
    { key: 'analytics', label: 'Community Dashboard', shortLabel: 'Community', icon: BarChart3 },
    {
      key: 'umkm',
      label: 'Moderasi UMKM',
      shortLabel: 'UMKM',
      icon: Store,
      badge: stats.pendingCount > 0 ? stats.pendingCount : undefined,
    },
    { key: 'orders', label: 'Semua Pesanan', shortLabel: 'Pesanan', icon: ClipboardList },
    { key: 'tariffs', label: 'Tarif Ojek RW', shortLabel: 'Tarif', icon: Bike },
  ];

  return (
    <div className="min-h-dvh bg-canvas text-ink-primary">
      {/* Header Atas Terpadu (Clean Light Mode, Lebar max-w-6xl untuk Proyektor & Mobile) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-surface pt-[env(safe-area-inset-top)] shadow-[0_1px_8px_rgba(15,23,42,0.04)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <BrandLogo size="sm" variant="filled" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] leading-none font-extrabold text-brand-700 uppercase">
                  <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Admin Pengelola</span>
                </span>
              </div>
              <h1 className="mt-0.5 truncate text-sm font-extrabold tracking-tight text-ink-primary sm:text-base">
                Community Dashboard · {KELURAHAN_PROFILE.name}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={isRefreshing || isLoading}
              onClick={() => void fetchAllBusinesses(true)}
              aria-label="Muat ulang data"
              title="Muat ulang data"
              className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-canvas px-2.5 text-xs font-bold text-ink-primary transition-colors hover:bg-slate-100 disabled:opacity-60 sm:px-3 cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 shrink-0 text-brand-600 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>

            <Link
              to="/"
              aria-label="Lihat Katalog Publik"
              title="Lihat Katalog"
              className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-canvas px-2.5 text-xs font-bold text-ink-primary transition-colors hover:bg-slate-100 sm:px-3"
            >
              <Home className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              <span className="hidden sm:inline">Katalog</span>
            </Link>

            <button
              type="button"
              disabled={isSigningOut}
              onClick={() => void handleSignOut()}
              aria-label="Keluar dari akun admin"
              title="Keluar"
              className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl bg-rose-50 px-2.5 text-xs font-extrabold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 sm:px-3 cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{isSigningOut ? 'Keluar...' : 'Keluar'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Shell Web Dashboard: Sidebar Kiri (Desktop lg+) + Konten Utama */}
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 pt-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] lg:flex-row lg:items-start">
        {/* Sidebar Desktop (lg+) */}
        <aside
          aria-label="Navigasi Admin Pengelola"
          className="hidden w-60 shrink-0 space-y-3 lg:sticky lg:top-20 lg:block"
        >
          <div className="space-y-1 rounded-2xl border border-slate-200 bg-surface p-2.5 shadow-xs">
            <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-extrabold tracking-wider text-slate-400 uppercase">
              Menu Pengelola
            </p>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = adminModule === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setAdminModule(item.key)}
                  className={[
                    'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold transition-colors cursor-pointer',
                    isActive
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-ink-secondary hover:bg-slate-100 hover:text-ink-primary',
                  ].join(' ')}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-extrabold ${
                        isActive
                          ? 'bg-white/25 text-white'
                          : 'bg-status-pending-bg text-status-pending-text'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="space-y-1 rounded-2xl border border-slate-200 bg-surface p-3.5 text-xs shadow-xs">
            <p className="font-extrabold text-ink-primary">Akun Aktif</p>
            <p className="truncate text-slate-600">{user?.email ?? 'Admin Kelurahan'}</p>
            <p className="pt-1 text-[11px] text-slate-500">
              {KELURAHAN_PROFILE.district} · {KELURAHAN_PROFILE.totalRw} RW /{' '}
              {KELURAHAN_PROFILE.totalRt} RT
            </p>
          </div>
        </aside>

        {/* Konten Utama */}
        <main className="min-w-0 flex-1 space-y-5">
          {/* Switcher Mobile/Tablet (< lg) */}
          <div
            role="tablist"
            aria-label="Pilih modul pengelolaan admin UMKM"
            className="grid grid-cols-4 gap-1 rounded-2xl border border-slate-200 bg-surface p-1.5 shadow-xs lg:hidden"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = adminModule === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setAdminModule(item.key)}
                  className={[
                    'inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-xs font-bold transition-colors sm:px-2 sm:text-sm cursor-pointer',
                    isActive
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-ink-secondary hover:bg-slate-100 hover:text-ink-primary',
                  ].join(' ')}
                >
                  <Icon className="hidden h-4 w-4 shrink-0 sm:inline" aria-hidden="true" />
                  <span className="truncate">{item.shortLabel}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-status-pending-bg text-status-pending-text'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

        {adminModule === 'orders' ? (
          <AdminOrdersSection businesses={businesses} />
        ) : adminModule === 'tariffs' ? (
          <AdminTariffsSection />
        ) : adminModule === 'analytics' ? (
          <AdminAnalyticsPanel businesses={businesses} />
        ) : (
          <>
        <AdminStatsCards
          approvedCount={stats.approvedCount}
          pendingCount={stats.pendingCount}
          totalWaClicks={stats.totalWaClicks}
          isLoading={isLoading}
        />

        {/* Bar Laporan & Rekap Sebaran RW (Ringan, tanpa library berat) */}
        {!isLoading && !error && (
          <section className="rounded-2xl border border-border-subtle bg-surface p-3.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setShowRwSummary((prev) => !prev)}
                aria-expanded={showRwSummary}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-bold text-ink-primary transition-colors hover:bg-slate-100 cursor-pointer"
              >
                <BarChart3 className="h-4 w-4 text-brand-600" aria-hidden="true" />
                <span>Rekap &amp; Laporan per RW</span>
                {showRwSummary ? (
                  <ChevronUp className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                )}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleExportAllCsv}
                  disabled={businesses.length === 0}
                  leftIcon={<FileSpreadsheet className="h-4 w-4 text-brand-600" aria-hidden="true" />}
                >
                  {filterRw ? `Unduh CSV RW ${filterRw}` : 'Unduh CSV UMKM'}
                </Button>

                {showRwSummary && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleExportRwCsv}
                    disabled={businesses.length === 0}
                    leftIcon={<Download className="h-4 w-4 text-brand-600" aria-hidden="true" />}
                  >
                    CSV Rekap RW
                  </Button>
                )}
              </div>
            </div>

            {showRwSummary && (
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border-subtle pt-3 sm:grid-cols-3">
                {rwSummary.map((row) => (
                  <button
                    key={row.rwCode}
                    type="button"
                    onClick={() =>
                      setFilterRw((prev) => (prev === row.rwCode ? '' : row.rwCode))
                    }
                    className={[
                      'rounded-xl border p-2.5 text-left transition-colors cursor-pointer',
                      filterRw === row.rwCode
                        ? 'border-brand-600 bg-brand-50'
                        : 'border-border-subtle bg-canvas hover:bg-slate-100',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-bold text-ink-primary">{row.label}</span>
                      <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-brand-700 border border-border-subtle">
                        {row.total} UMKM
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-ink-secondary">{row.areaHint}</p>
                    <p className="mt-1 text-xs font-medium text-ink-secondary">
                      Tayang: <strong className="text-ink-primary">{row.approved}</strong> · WA:{' '}
                      <strong className="text-wa-600">{row.waClicks}</strong>
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        <nav
          aria-label="Filter status moderasi"
          role="tablist"
          className="grid grid-cols-3 gap-1.5 rounded-2xl border border-border-subtle bg-surface p-1.5 shadow-xs"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            const Icon = tab.icon;

            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={[
                  'inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-xs font-semibold transition-colors cursor-pointer sm:gap-1.5 sm:px-2 sm:text-sm',
                  'focus-visible:outline-2 focus-visible:outline-brand-600',
                  isActive
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'text-ink-secondary hover:bg-slate-100 hover:text-ink-primary',
                ].join(' ')}
              >
                <Icon className="hidden h-4 w-4 shrink-0 sm:inline" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
                <span
                  className={[
                    'inline-flex min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold leading-none sm:min-w-6',
                    isActive
                      ? 'bg-white/20 text-white'
                      : tab.key === 'pending' && tab.count > 0
                        ? 'bg-status-pending-bg text-status-pending-text'
                        : 'bg-slate-200 text-slate-700',
                  ].join(' ')}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Pencarian Cepat & Filter RW untuk Panitia */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_160px]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-ink-secondary"
              aria-hidden="true"
            />
            <input
              type="text"
              inputMode="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama usaha, pemilik, atau alamat..."
              aria-label="Cari data usaha di panel moderasi"
              className="h-12 w-full rounded-xl border border-slate-300 bg-surface pr-11 pl-11 text-base text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian admin"
                className="absolute top-1/2 right-1.5 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-ink-secondary hover:bg-slate-100 hover:text-ink-primary cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="relative">
            <select
              value={filterRw}
              onChange={(e) => setFilterRw(e.target.value)}
              aria-label="Filter RW di panel moderasi"
              className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-surface pr-10 pl-3.5 text-base text-ink-primary transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none"
            >
              <option value="">Semua RW</option>
              {RW_OPTIONS.map((rw) => (
                <option key={rw} value={rw}>
                  RW {rw}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-ink-secondary"
              aria-hidden="true"
            />
          </div>
        </div>

        {isLoading ? (
          <ModerationListSkeleton />
        ) : error ? (
          <section
            role="alert"
            className="rounded-2xl border border-red-200 bg-surface p-6 text-center shadow-xs"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-rejected-bg text-status-rejected-text">
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-lg font-bold text-ink-primary">
              Gagal Memuat Data Moderasi
            </h2>
            <p className="mt-1.5 text-base leading-relaxed text-ink-secondary">{error}</p>
            <div className="mx-auto mt-5 max-w-xs">
              <Button
                variant="primary"
                fullWidth
                onClick={() => void fetchAllBusinesses(false)}
                leftIcon={<RefreshCw className="h-5 w-5" aria-hidden="true" />}
              >
                Coba Lagi
              </Button>
            </div>
          </section>
        ) : filteredBusinesses.length === 0 ? (
          <section className="rounded-2xl border border-border-subtle bg-surface p-8 text-center shadow-xs">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              {activeTab === 'pending' ? (
                <Clock className="h-7 w-7" aria-hidden="true" />
              ) : activeTab === 'approved' ? (
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              ) : (
                <XCircle className="h-7 w-7" aria-hidden="true" />
              )}
            </div>
            <h2 className="mt-3.5 text-lg font-bold text-ink-primary">
              {hasAdminFilter
                ? 'Tidak Ada Usaha yang Cocok'
                : EMPTY_TAB_CONTENT[activeTab].title}
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-base leading-relaxed text-ink-secondary">
              {hasAdminFilter
                ? 'Coba ubah kata kunci pencarian atau pilih Semua RW.'
                : EMPTY_TAB_CONTENT[activeTab].description}
            </p>
            {hasAdminFilter && (
              <div className="mx-auto mt-4 max-w-xs">
                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => {
                    setSearchQuery('');
                    setFilterRw('');
                  }}
                >
                  Reset Filter Pencarian
                </Button>
              </div>
            )}
          </section>
        ) : (
          <div className="space-y-4">
            {filteredBusinesses.map((business) => (
              <ModerationCard
                key={business.id}
                business={business}
                activeAction={busyActions[business.id] ?? null}
                onApprove={(item) => void handleUpdateStatus(item, 'approved')}
                onEdit={(item) => setEditingBusiness(item)}
                onManageMenu={(item) => setMenuHelperBusiness(item)}
                onReject={(item) => void handleUpdateStatus(item, 'rejected')}
                onToggleOpen={(item) => void handleToggleStoreOpen(item)}
                onDelete={handleDeletePermanent}
              />
            ))}
          </div>
        )}
          </>
        )}
        </main>
      </div>

      <AdminMenuHelperModal
        business={menuHelperBusiness}
        onClose={() => setMenuHelperBusiness(null)}
      />

      <EditBusinessModal
        business={editingBusiness}
        categories={categories}
        isSaving={isSavingEdit}
        onClose={() => {
          if (!isSavingEdit) {
            setEditingBusiness(null);
          }
        }}
        onSave={handleSaveEdit}
      />
    </div>
  );
}
