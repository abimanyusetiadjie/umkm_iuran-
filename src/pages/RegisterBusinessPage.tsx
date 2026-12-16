import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { MobileShell } from '../components/layout/MobileShell';
import { Button } from '../components/ui/Button';
import { useCategories } from '../hooks/useCategories';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  compressBusinessImage,
  generateUploadImagePath,
  type CompressedImageResult,
} from '../lib/imageCompressor';
import {
  getRtOptionsForRw,
  getRwAreaHint,
  KELURAHAN_PROFILE,
  RW_OPTIONS,
} from '../lib/kelurahan';
import { getSavedRtRw } from '../lib/preferences';
import { slugify } from '../lib/slugify';
import { supabase, UMKM_IMAGES_BUCKET } from '../lib/supabase';
import { isValidWhatsAppNumber, normalizeWhatsAppNumber } from '../lib/whatsapp';
import type { NewBusinessPayload } from '../types/database';

const MAX_SERVER_IMAGE_BYTES = 524288; // 512 KB sesuai batas bucket umkm-images
const DRAFT_STORAGE_KEY = 'lw_meruya_register_draft_v1';

const ORDERED_FIELD_IDS: ReadonlyArray<[FormFieldKey, string]> = [
  ['name', 'business-name'],
  ['ownerName', 'owner-name'],
  ['categoryId', 'business-category'],
  ['rw', 'business-rw'],
  ['rt', 'business-rt'],
  ['addressLandmark', 'address-landmark'],
  ['whatsappInput', 'whatsapp-number'],
  ['priceRange', 'price-range'],
  ['openHours', 'open-hours'],
  ['description', 'business-description'],
  ['image', 'business-photo-trigger'],
];

type SubmitStage = 'idle' | 'uploading' | 'saving';

interface FormValues {
  name: string;
  ownerName: string;
  categoryId: string;
  rw: string;
  rt: string;
  addressLandmark: string;
  whatsappInput: string;
  priceRange: string;
  openHours: string;
  description: string;
}

type FormFieldKey = keyof FormValues | 'image';
type FormErrors = Partial<Record<FormFieldKey, string>>;

const INITIAL_FORM_VALUES: FormValues = {
  name: '',
  ownerName: '',
  categoryId: '',
  rw: '',
  rt: '',
  addressLandmark: '',
  whatsappInput: '',
  priceRange: '',
  openHours: '',
  description: '',
};

function readInitialDraft(): { values: FormValues; restored: boolean } {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        const obj = parsed as Partial<Record<keyof FormValues, unknown>>;
        const merged: FormValues = {
          name: typeof obj.name === 'string' ? obj.name : '',
          ownerName: typeof obj.ownerName === 'string' ? obj.ownerName : '',
          categoryId: typeof obj.categoryId === 'string' ? obj.categoryId : '',
          rw: typeof obj.rw === 'string' && RW_OPTIONS.includes(obj.rw) ? obj.rw : '',
          rt: typeof obj.rt === 'string' && /^\d{2}$/.test(obj.rt) ? obj.rt : '',
          addressLandmark: typeof obj.addressLandmark === 'string' ? obj.addressLandmark : '',
          whatsappInput: typeof obj.whatsappInput === 'string' ? obj.whatsappInput : '',
          priceRange: typeof obj.priceRange === 'string' ? obj.priceRange : '',
          openHours: typeof obj.openHours === 'string' ? obj.openHours : '',
          description: typeof obj.description === 'string' ? obj.description : '',
        };
        const hasAnyInput = Object.values(merged).some((v) => v.trim().length > 0);
        if (hasAnyInput) {
          return { values: merged, restored: true };
        }
      }
    }
  } catch {
    // Abaikan jika sessionStorage tidak tersedia.
  }

  // Jika tidak ada draf namun warga sudah pernah memilih RT/RW sebelumnya, bantu isikan otomatis.
  const saved = getSavedRtRw();
  if (saved && getRtOptionsForRw(saved.rw).includes(saved.rt)) {
    return {
      values: { ...INITIAL_FORM_VALUES, rw: saved.rw, rt: saved.rt },
      restored: false,
    };
  }

  return { values: INITIAL_FORM_VALUES, restored: false };
}

function clearSavedDraft(): void {
  try {
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Abaikan jika storage dibatasi.
  }
}

function formatSizeLabel(sizeKB: number): string {
  if (sizeKB >= 1024) {
    return `${(sizeKB / 1024).toFixed(1)} MB`;
  }
  return `${sizeKB} KB`;
}

function validateForm(
  values: FormValues,
  compressedImage: CompressedImageResult | null
): FormErrors {
  const errors: FormErrors = {};

  const trimmedName = values.name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 80) {
    errors.name = 'Nama usaha wajib diisi (2–80 karakter).';
  }

  const trimmedOwner = values.ownerName.trim();
  if (trimmedOwner.length < 2 || trimmedOwner.length > 60) {
    errors.ownerName = 'Nama pemilik wajib diisi (2–60 karakter).';
  }

  if (!values.categoryId) {
    errors.categoryId = 'Silakan pilih kategori usaha Anda.';
  }

  if (!values.rw) {
    errors.rw = 'Pilih RW.';
  }

  if (!values.rt) {
    errors.rt = 'Pilih RT.';
  }

  const trimmedLandmark = values.addressLandmark.trim();
  if (trimmedLandmark.length < 3 || trimmedLandmark.length > 160) {
    errors.addressLandmark = 'Patokan alamat wajib diisi (3–160 karakter).';
  }

  if (!values.whatsappInput.trim()) {
    errors.whatsappInput = 'Nomor WhatsApp aktif wajib diisi.';
  } else if (!isValidWhatsAppNumber(values.whatsappInput)) {
    errors.whatsappInput =
      'Format nomor WhatsApp tidak valid. Contoh yang benar: 081234567890.';
  }

  if (values.priceRange.trim().length > 60) {
    errors.priceRange = 'Kisaran harga maksimal 60 karakter.';
  }

  if (values.openHours.trim().length > 80) {
    errors.openHours = 'Jam buka maksimal 80 karakter.';
  }

  const trimmedDescription = values.description.trim();
  if (trimmedDescription.length < 5 || trimmedDescription.length > 350) {
    errors.description = 'Deskripsi singkat wajib diisi (5–350 karakter).';
  }

  if (!compressedImage) {
    errors.image = 'Foto produk atau tempat usaha wajib diunggah.';
  } else if (compressedImage.file.size > MAX_SERVER_IMAGE_BYTES) {
    errors.image = 'Ukuran foto masih melebihi 512 KB. Silakan pilih foto lain.';
  }

  return errors;
}

export function RegisterBusinessPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const cameFromInternal =
    typeof location.state === 'object' &&
    location.state !== null &&
    'fromInternal' in location.state &&
    (location.state as { fromInternal?: unknown }).fromInternal === true;

  const {
    categories,
    isLoading: isCategoriesLoading,
    error: categoriesError,
    refetch: refetchCategories,
  } = useCategories();
  usePageTitle('Daftarkan Usaha Warga');

  const initialDraft = useMemo(() => readInitialDraft(), []);
  const [values, setValues] = useState<FormValues>(initialDraft.values);
  const [hasRestoredDraft, setHasRestoredDraft] = useState<boolean>(initialDraft.restored);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitStage, setSubmitStage] = useState<SubmitStage>('idle');

  const [compressedImage, setCompressedImage] = useState<CompressedImageResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);

  const [submittedBusiness, setSubmittedBusiness] = useState<{
    name: string;
    rw: string;
    rt: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Simpan draf isian teks ke sessionStorage secara otomatis agar tidak hilang bila browser ter-refresh
  useEffect(() => {
    if (submittedBusiness) return;
    const hasAnyValue = Object.values(values).some((val) => val.trim().length > 0);
    try {
      if (hasAnyValue) {
        window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(values));
      } else {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      }
    } catch {
      // Abaikan jika sessionStorage penuh atau dibatasi
    }
  }, [values, submittedBusiness]);

  const completedRequiredCount = useMemo(() => {
    let count = 0;
    if (values.name.trim().length >= 2) count += 1;
    if (values.ownerName.trim().length >= 2) count += 1;
    if (values.categoryId) count += 1;
    if (values.rw && values.rt) count += 1;
    if (values.addressLandmark.trim().length >= 3) count += 1;
    if (values.whatsappInput.trim().length > 0 && isValidWhatsAppNumber(values.whatsappInput)) {
      count += 1;
    }
    if (values.description.trim().length >= 5) count += 1;
    if (compressedImage) count += 1;
    return count;
  }, [values, compressedImage]);
  const completionPercent = Math.round((completedRequiredCount / 8) * 100);

  const normalizedWaPreview = normalizeWhatsAppNumber(values.whatsappInput);
  const isWaPreviewValid =
    values.whatsappInput.trim().length > 0 && isValidWhatsAppNumber(values.whatsappInput);
  const selectedRwHint = getRwAreaHint(values.rw);
  const rtOptions = getRtOptionsForRw(values.rw);

  const updateField = useCallback(
    <K extends keyof FormValues>(field: K, value: FormValues[K]) => {
      setValues((prev) => ({ ...prev, [field]: value }));
      setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
      setSubmitError(null);
    },
    []
  );

  const handleImageChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const selectedFile = event.target.files?.[0];
      event.target.value = '';

      if (!selectedFile) {
        return;
      }

      setIsCompressing(true);
      setErrors((prev) => ({ ...prev, image: undefined }));
      setSubmitError(null);

      try {
        const result = await compressBusinessImage(selectedFile);

        if (result.file.size > MAX_SERVER_IMAGE_BYTES) {
          throw new Error('Ukuran foto setelah kompresi masih melebihi 512 KB.');
        }

        const nextPreviewUrl = URL.createObjectURL(result.file);
        setPreviewUrl((prevUrl) => {
          if (prevUrl) {
            URL.revokeObjectURL(prevUrl);
          }
          return nextPreviewUrl;
        });
        setCompressedImage(result);

        toast.success(
          `Foto berhasil dikompresi: ${formatSizeLabel(result.originalSizeKB)} → ${formatSizeLabel(result.compressedSizeKB)}`
        );
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal memproses foto. Pastikan file berupa gambar JPG, PNG, atau WebP.';
        setErrors((prev) => ({ ...prev, image: message }));
        toast.error(message);
      } finally {
        setIsCompressing(false);
      }
    },
    []
  );

  const handleResetForNewSubmission = useCallback(() => {
    clearSavedDraft();
    setValues(INITIAL_FORM_VALUES);
    setHasRestoredDraft(false);
    setErrors({});
    setSubmitError(null);
    setSubmitStage('idle');
    setCompressedImage(null);
    setPreviewUrl((prevUrl) => {
      if (prevUrl) {
        URL.revokeObjectURL(prevUrl);
      }
      return null;
    });
    setSubmittedBusiness(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submitStage !== 'idle' || isCompressing) {
      return;
    }

    const validationErrors = validateForm(values, compressedImage);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      toast.error('Mohon lengkapi kolom yang ditandai merah.');

      // Gulir halus & fokus langsung ke kolom pertama yang belum valid agar warga tidak bingung
      for (const [fieldKey, elementId] of ORDERED_FIELD_IDS) {
        if (validationErrors[fieldKey]) {
          const targetEl = document.getElementById(elementId);
          if (targetEl) {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            window.setTimeout(() => {
              targetEl.focus({ preventScroll: true });
            }, 250);
          }
          break;
        }
      }
      return;
    }

    if (!compressedImage) {
      return;
    }

    setSubmitError(null);
    setSubmitStage('uploading');

    try {
      const imagePath = generateUploadImagePath(compressedImage.file.type);

      const { error: uploadError } = await supabase.storage
        .from(UMKM_IMAGES_BUCKET)
        .upload(imagePath, compressedImage.file, {
          cacheControl: '3600',
          contentType: compressedImage.file.type,
        });

      if (uploadError) {
        throw new Error(
          'Gagal mengunggah foto usaha. Periksa koneksi internet Anda lalu coba lagi.'
        );
      }

      const { data: publicUrlData } = supabase.storage
        .from(UMKM_IMAGES_BUCKET)
        .getPublicUrl(imagePath);

      setSubmitStage('saving');

      const trimmedName = values.name.trim();
      const payload: NewBusinessPayload = {
        slug: slugify(trimmedName),
        name: trimmedName,
        owner_name: values.ownerName.trim(),
        category_id: values.categoryId,
        rw: values.rw,
        rt: values.rt,
        address_landmark: values.addressLandmark.trim(),
        whatsapp_number: normalizeWhatsAppNumber(values.whatsappInput),
        description: values.description.trim(),
        price_range: values.priceRange.trim() || null,
        open_hours: values.openHours.trim() || null,
        image_url: publicUrlData.publicUrl,
        image_path: imagePath,
        status: 'pending',
        wa_clicks: 0,
      };

      // KRITIS RLS: Jangan memanggil .select() setelah .insert() karena role anon tidak boleh membaca baris 'pending'.
      const { error: insertError } = await supabase.from('businesses').insert(payload);

      if (insertError) {
        throw new Error(
          'Foto berhasil diunggah, tetapi data pendaftaran gagal disimpan. Silakan coba kirim ulang.'
        );
      }

      clearSavedDraft();
      setHasRestoredDraft(false);
      setSubmittedBusiness({
        name: payload.name,
        rw: payload.rw,
        rt: payload.rt,
      });
      toast.success('Pendaftaran usaha berhasil dikirim!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat mengirim pendaftaran. Silakan coba lagi.';
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitStage('idle');
    }
  };

  const isBusy = isCompressing || submitStage !== 'idle';
  const submitButtonLabel =
    submitStage === 'uploading'
      ? 'Mengunggah foto...'
      : submitStage === 'saving'
        ? 'Menyimpan pendaftaran...'
        : 'Kirim Pendaftaran';

  const inputBaseClass =
    'h-12 w-full rounded-xl border bg-surface px-3.5 text-base text-ink-primary placeholder:text-slate-500 transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-slate-100';

  return (
    <MobileShell>
      <header className="sticky top-0 z-30 flex min-h-14 items-center border-b border-border-subtle bg-surface px-3 pt-[env(safe-area-inset-top)]">
        {cameFromInternal ? (
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-600 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Kembali</span>
          </button>
        ) : (
          <Link
            to="/umkm"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-600"
          >
            <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Kembali ke UMKM Warga</span>
          </Link>
        )}
      </header>

      <main className="flex-1 px-4 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {submittedBusiness ? (
          <section
            aria-live="polite"
            className="rounded-2xl border border-emerald-200 bg-surface p-6 text-center shadow-xs"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-status-approved-bg text-brand-600">
              <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink-primary">
              Pendaftaran Terkirim!
            </h1>

            <p className="mt-2 text-base leading-relaxed text-ink-secondary">
              Pendaftaran berhasil dikirim! Panitia sedang memeriksa data usaha Anda agar segera tampil di katalog.
            </p>

            <div className="mt-4 rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-left text-sm">
              <p className="font-semibold text-ink-primary">{submittedBusiness.name}</p>
              <p className="mt-0.5 text-ink-secondary">
                RT {submittedBusiness.rt} / RW {submittedBusiness.rw} · {KELURAHAN_PROFILE.name}
              </p>
            </div>

            <div className="mt-6 space-y-3">
              <Link
                to="/umkm"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-base font-semibold text-white transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                <span>Kembali ke UMKM Warga</span>
              </Link>

              <Button
                variant="secondary"
                fullWidth
                onClick={handleResetForNewSubmission}
                leftIcon={<Plus className="h-5 w-5" aria-hidden="true" />}
              >
                Daftarkan Usaha Lain
              </Button>
            </div>
          </section>
        ) : (
          <div className="space-y-5">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
                Daftarkan Usaha Warga
              </h1>
              <p className="text-base leading-relaxed text-ink-secondary">
                Gratis dan tanpa perlu buat akun. Isi data usaha Anda di {KELURAHAN_PROFILE.name} ({KELURAHAN_PROFILE.district}) agar mudah ditemukan tetangga sekitar.
              </p>
            </div>

            {/* Indikator Progres Ringkas 8 Data Wajib + Info Draf Tersimpan */}
            <div className="space-y-2 rounded-2xl border border-emerald-200/80 bg-surface p-3.5 shadow-xs">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="text-ink-primary">
                  Kelengkapan Data Wajib: {completedRequiredCount} / 8
                </span>
                <span className="text-brand-700">{completionPercent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-brand-600 transition-all duration-300"
                  style={{ width: `${completionPercent}%` }}
                />
              </div>

              {hasRestoredDraft && (
                <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                  <span className="font-medium text-emerald-800">
                    Draf ketikan Anda sebelumnya dipulihkan otomatis.
                  </span>
                  <button
                    type="button"
                    onClick={handleResetForNewSubmission}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2 font-bold text-slate-600 hover:bg-slate-100 hover:text-ink-primary cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Kosongkan</span>
                  </button>
                </div>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-200 bg-status-rejected-bg p-3.5 text-sm text-status-rejected-text"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <p className="leading-relaxed font-medium">{submitError}</p>
              </div>
            )}

            <form
              onSubmit={(event) => void handleSubmit(event)}
              noValidate
              className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs"
            >
              {/* 1. Nama Usaha */}
              <div className="space-y-1.5">
                <label
                  htmlFor="business-name"
                  className="block text-base font-semibold text-ink-primary"
                >
                  Nama Usaha <span className="text-red-600">*</span>
                </label>
                <input
                  id="business-name"
                  type="text"
                  maxLength={80}
                  disabled={isBusy}
                  value={values.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="Contoh: Warung Nasi Uduk Bu Siti"
                  className={`${inputBaseClass} ${errors.name ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.name && <p className="text-sm font-medium text-red-600">{errors.name}</p>}
              </div>

              {/* 2. Nama Pemilik */}
              <div className="space-y-1.5">
                <label
                  htmlFor="owner-name"
                  className="block text-base font-semibold text-ink-primary"
                >
                  Nama Pemilik <span className="text-red-600">*</span>
                </label>
                <input
                  id="owner-name"
                  type="text"
                  maxLength={60}
                  disabled={isBusy}
                  value={values.ownerName}
                  onChange={(e) => updateField('ownerName', e.target.value)}
                  placeholder="Contoh: Ibu Siti Aminah"
                  className={`${inputBaseClass} ${errors.ownerName ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.ownerName && (
                  <p className="text-sm font-medium text-red-600">{errors.ownerName}</p>
                )}
              </div>

              {/* 3. Kategori Usaha */}
              <div className="space-y-1.5">
                <label
                  htmlFor="business-category"
                  className="block text-base font-semibold text-ink-primary"
                >
                  Kategori Usaha <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <select
                    id="business-category"
                    disabled={isBusy || isCategoriesLoading}
                    value={values.categoryId}
                    onChange={(e) => updateField('categoryId', e.target.value)}
                    className={`${inputBaseClass} appearance-none pr-10 ${errors.categoryId ? 'border-red-500' : 'border-slate-300'}`}
                  >
                    <option value="">
                      {isCategoriesLoading ? 'Memuat kategori...' : 'Pilih kategori usaha'}
                    </option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-3.5 h-5 w-5 -translate-y-1/2 text-ink-secondary"
                    aria-hidden="true"
                  />
                </div>
                {categoriesError && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-status-rejected-bg px-3 py-2 text-sm text-status-rejected-text">
                    <span>Gagal memuat kategori.</span>
                    <button
                      type="button"
                      onClick={() => void refetchCategories()}
                      className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 font-semibold underline cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Muat ulang
                    </button>
                  </div>
                )}
                {errors.categoryId && (
                  <p className="text-sm font-medium text-red-600">{errors.categoryId}</p>
                )}
              </div>

              {/* 4. RW & RT */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="business-rw"
                      className="block text-base font-semibold text-ink-primary"
                    >
                      RW <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <select
                        id="business-rw"
                        disabled={isBusy}
                        value={values.rw}
                        onChange={(e) => updateField('rw', e.target.value)}
                        className={`${inputBaseClass} appearance-none pr-10 ${errors.rw ? 'border-red-500' : 'border-slate-300'}`}
                      >
                        <option value="">Pilih RW</option>
                        {RW_OPTIONS.map((num) => (
                          <option key={num} value={num}>
                            RW {num}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-ink-secondary"
                        aria-hidden="true"
                      />
                    </div>
                    {errors.rw && <p className="text-sm font-medium text-red-600">{errors.rw}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="business-rt"
                      className="block text-base font-semibold text-ink-primary"
                    >
                      RT <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <select
                        id="business-rt"
                        disabled={isBusy}
                        value={values.rt}
                        onChange={(e) => updateField('rt', e.target.value)}
                        className={`${inputBaseClass} appearance-none pr-10 ${errors.rt ? 'border-red-500' : 'border-slate-300'}`}
                      >
                        <option value="">Pilih RT</option>
                        {rtOptions.map((num) => (
                          <option key={num} value={num}>
                            RT {num}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-ink-secondary"
                        aria-hidden="true"
                      />
                    </div>
                    {errors.rt && <p className="text-sm font-medium text-red-600">{errors.rt}</p>}
                  </div>
                </div>

                {selectedRwHint && (
                  <p className="rounded-lg bg-brand-50 px-3 py-2 text-xs font-medium text-emerald-800">
                    Kawasan RW {values.rw}: <strong className="font-semibold">{selectedRwHint}</strong>
                  </p>
                )}
              </div>

              {/* 5. Patokan Alamat */}
              <div className="space-y-1.5">
                <label
                  htmlFor="address-landmark"
                  className="block text-base font-semibold text-ink-primary"
                >
                  Patokan Alamat <span className="text-red-600">*</span>
                </label>
                <input
                  id="address-landmark"
                  type="text"
                  maxLength={160}
                  disabled={isBusy}
                  value={values.addressLandmark}
                  onChange={(e) => updateField('addressLandmark', e.target.value)}
                  placeholder="Contoh: Dekat RPTRA Meruya Utara, Jl. Mawar Putih"
                  className={`${inputBaseClass} ${errors.addressLandmark ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.addressLandmark && (
                  <p className="text-sm font-medium text-red-600">{errors.addressLandmark}</p>
                )}
              </div>

              {/* 6. Nomor WhatsApp Aktif */}
              <div className="space-y-1.5">
                <label
                  htmlFor="whatsapp-number"
                  className="block text-base font-semibold text-ink-primary"
                >
                  Nomor WhatsApp Aktif <span className="text-red-600">*</span>
                </label>
                <input
                  id="whatsapp-number"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  disabled={isBusy}
                  value={values.whatsappInput}
                  onChange={(e) => updateField('whatsappInput', e.target.value)}
                  placeholder="Contoh: 0812-3456-7890"
                  className={`${inputBaseClass} ${errors.whatsappInput ? 'border-red-500' : 'border-slate-300'}`}
                />

                {values.whatsappInput.trim().length > 0 && (
                  <div
                    className={[
                      'flex items-center gap-2 rounded-lg px-3 py-2 text-sm',
                      isWaPreviewValid
                        ? 'bg-status-approved-bg text-status-approved-text'
                        : 'bg-status-pending-bg text-status-pending-text',
                    ].join(' ')}
                  >
                    {isWaPreviewValid ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      Format WhatsApp:{' '}
                      <strong className="font-bold">
                        {normalizedWaPreview || '-'}
                      </strong>{' '}
                      {isWaPreviewValid ? '(Valid)' : '(Lengkapi 10–15 digit)'}
                    </span>
                  </div>
                )}

                {errors.whatsappInput && (
                  <p className="text-sm font-medium text-red-600">{errors.whatsappInput}</p>
                )}
              </div>

              {/* 7. Kisaran Harga (Opsional) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="price-range"
                  className="block text-base font-semibold text-ink-primary"
                >
                  Kisaran Harga{' '}
                  <span className="text-sm font-normal text-ink-secondary">(Opsional)</span>
                </label>
                <input
                  id="price-range"
                  type="text"
                  maxLength={60}
                  disabled={isBusy}
                  value={values.priceRange}
                  onChange={(e) => updateField('priceRange', e.target.value)}
                  placeholder="Contoh: Mulai Rp 10.000"
                  className={`${inputBaseClass} ${errors.priceRange ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.priceRange && (
                  <p className="text-sm font-medium text-red-600">{errors.priceRange}</p>
                )}
              </div>

              {/* 8. Jam Buka (Opsional) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="open-hours"
                  className="block text-base font-semibold text-ink-primary"
                >
                  Jam Buka{' '}
                  <span className="text-sm font-normal text-ink-secondary">(Opsional)</span>
                </label>
                <input
                  id="open-hours"
                  type="text"
                  maxLength={80}
                  disabled={isBusy}
                  value={values.openHours}
                  onChange={(e) => updateField('openHours', e.target.value)}
                  placeholder="Contoh: Setiap hari, 07.00 - 20.00"
                  className={`${inputBaseClass} ${errors.openHours ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.openHours && (
                  <p className="text-sm font-medium text-red-600">{errors.openHours}</p>
                )}
              </div>

              {/* 9. Deskripsi Singkat */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="business-description"
                    className="block text-base font-semibold text-ink-primary"
                  >
                    Deskripsi Singkat Produk/Jasa <span className="text-red-600">*</span>
                  </label>
                  <span
                    className={[
                      'text-xs font-semibold',
                      values.description.length > 350 ? 'text-red-600' : 'text-ink-secondary',
                    ].join(' ')}
                  >
                    {values.description.length} / 350
                  </span>
                </div>
                <textarea
                  id="business-description"
                  rows={4}
                  maxLength={350}
                  disabled={isBusy}
                  value={values.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  placeholder="Jelaskan menu andalan, jenis jasa, atau layanan antar yang tersedia..."
                  className={[
                    'w-full rounded-xl border bg-surface px-3.5 py-3 text-base leading-relaxed text-ink-primary placeholder:text-slate-500 transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-slate-100',
                    errors.description ? 'border-red-500' : 'border-slate-300',
                  ].join(' ')}
                />
                {errors.description && (
                  <p className="text-sm font-medium text-red-600">{errors.description}</p>
                )}
              </div>

              {/* 10. Foto Produk / Tempat Usaha */}
              <div className="space-y-2">
                <label
                  htmlFor="business-photo"
                  className="block text-base font-semibold text-ink-primary"
                >
                  Foto Produk / Tempat Usaha <span className="text-red-600">*</span>
                </label>

                <input
                  ref={fileInputRef}
                  id="business-photo"
                  type="file"
                  accept="image/*"
                  disabled={isBusy}
                  onChange={(e) => void handleImageChange(e)}
                  className="sr-only"
                />

                {previewUrl && compressedImage ? (
                  <div className="space-y-3 rounded-2xl border border-emerald-200 bg-brand-50/40 p-3">
                    <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-100">
                      <img
                        src={previewUrl}
                        alt="Pratinjau foto usaha"
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <span className="inline-flex max-w-full items-center gap-1.5 rounded-xl bg-status-approved-bg px-3 py-1.5 text-xs font-semibold text-status-approved-text">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="break-words">
                          Terkompresi otomatis:{' '}
                          {formatSizeLabel(compressedImage.originalSizeKB)} →{' '}
                          {formatSizeLabel(compressedImage.compressedSizeKB)}
                        </span>
                      </span>

                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isBusy}
                        isLoading={isCompressing}
                        onClick={() => fileInputRef.current?.click()}
                        leftIcon={<Camera className="h-4 w-4" aria-hidden="true" />}
                      >
                        {isCompressing ? 'Mengompres...' : 'Ganti Foto'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    id="business-photo-trigger"
                    type="button"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className={[
                      'flex min-h-44 w-full flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-60',
                      errors.image
                        ? 'border-red-400 bg-red-50/40'
                        : 'border-slate-300 bg-canvas hover:border-brand-600 hover:bg-brand-50/40',
                    ].join(' ')}
                  >
                    {isCompressing ? (
                      <>
                        <Loader2
                          className="h-9 w-9 animate-spin text-brand-600"
                          aria-hidden="true"
                        />
                        <p className="text-base font-semibold text-ink-primary">
                          Mengompres foto...
                        </p>
                        <p className="text-sm text-ink-secondary">
                          Mohon tunggu sebentar agar foto ringan dibuka warga.
                        </p>
                      </>
                    ) : (
                      <>
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                          <ImagePlus className="h-6 w-6" aria-hidden="true" />
                        </span>
                        <p className="text-base font-semibold text-ink-primary">
                          Ketuk untuk Ambil Foto / Pilih dari Galeri
                        </p>
                        <p className="text-sm text-ink-secondary">
                          Foto akan otomatis dikompresi agar hemat kuota (&le; 150 KB).
                        </p>
                      </>
                    )}
                  </button>
                )}

                {errors.image && (
                  <p className="text-sm font-medium text-red-600">{errors.image}</p>
                )}
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  disabled={isBusy}
                  isLoading={submitStage !== 'idle'}
                  leftIcon={<Send className="h-5 w-5" aria-hidden="true" />}
                >
                  {submitButtonLabel}
                </Button>
                <p className="mt-2.5 text-center text-xs leading-relaxed text-ink-secondary">
                  Data yang Anda kirim akan diperiksa singkat oleh panitia sebelum tampil di katalog warga.
                </p>
              </div>
            </form>
          </div>
        )}
      </main>
    </MobileShell>
  );
}
