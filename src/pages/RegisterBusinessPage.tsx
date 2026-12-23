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
  KeyRound,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { MobileShell } from '../components/layout/MobileShell';
import { Button } from '../components/ui/Button';
import { useAuth } from '../hooks/useAuth';
import { useCategories } from '../hooks/useCategories';
import { usePageTitle } from '../hooks/usePageTitle';
import { BUSINESS_TYPE_META, inferBusinessTypeByCategorySlug } from '../lib/commerce';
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
import type { BusinessType, NewBusinessPayload } from '../types/database';

const MAX_SERVER_IMAGE_BYTES = 524288; // 512 KB
const DRAFT_STORAGE_KEY = 'lw_meruya_register_draft_v2';

type SubmitStage = 'idle' | 'uploading' | 'saving';

interface DraftMenuItem {
  name: string;
  price: string;
  unitLabel: string;
}

interface FormValues {
  name: string;
  ownerName: string;
  categoryId: string;
  businessType: BusinessType;
  rw: string;
  rt: string;
  addressLandmark: string;
  whatsappInput: string;
  merchantPin: string;
  priceRange: string;
  openHours: string;
  description: string;
  supportsPickup: boolean;
  supportsLocalDelivery: boolean;
  supportsCustomerCourier: boolean;
  estimatedPrepMinutes: string;
}

type FormFieldKey = keyof FormValues | 'image';
type FormErrors = Partial<Record<FormFieldKey, string>>;

const ORDERED_FIELD_IDS: ReadonlyArray<[FormFieldKey, string]> = [
  ['name', 'business-name'],
  ['ownerName', 'owner-name'],
  ['categoryId', 'business-category'],
  ['rw', 'business-rw'],
  ['rt', 'business-rt'],
  ['addressLandmark', 'address-landmark'],
  ['whatsappInput', 'whatsapp-number'],
  ['merchantPin', 'merchant-pin'],
  ['priceRange', 'price-range'],
  ['openHours', 'open-hours'],
  ['description', 'business-description'],
  ['image', 'business-photo-trigger'],
];

const INITIAL_FORM_VALUES: FormValues = {
  name: '',
  ownerName: '',
  categoryId: '',
  businessType: 'product',
  rw: '',
  rt: '',
  addressLandmark: '',
  whatsappInput: '',
  merchantPin: '',
  priceRange: '',
  openHours: '',
  description: '',
  supportsPickup: true,
  supportsLocalDelivery: true,
  supportsCustomerCourier: true,
  estimatedPrepMinutes: '15',
};

function formatSizeLabel(sizeKB: number): string {
  if (sizeKB >= 1024) return `${(sizeKB / 1024).toFixed(1)} MB`;
  return `${sizeKB} KB`;
}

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
          businessType: obj.businessType === 'service' ? 'service' : 'product',
          rw: typeof obj.rw === 'string' && RW_OPTIONS.includes(obj.rw) ? obj.rw : '',
          rt: typeof obj.rt === 'string' && /^\d{2}$/.test(obj.rt) ? obj.rt : '',
          addressLandmark: typeof obj.addressLandmark === 'string' ? obj.addressLandmark : '',
          whatsappInput: typeof obj.whatsappInput === 'string' ? obj.whatsappInput : '',
          merchantPin: typeof obj.merchantPin === 'string' ? obj.merchantPin : '',
          priceRange: typeof obj.priceRange === 'string' ? obj.priceRange : '',
          openHours: typeof obj.openHours === 'string' ? obj.openHours : '',
          description: typeof obj.description === 'string' ? obj.description : '',
          supportsPickup: typeof obj.supportsPickup === 'boolean' ? obj.supportsPickup : true,
          supportsLocalDelivery:
            typeof obj.supportsLocalDelivery === 'boolean' ? obj.supportsLocalDelivery : true,
          supportsCustomerCourier:
            typeof obj.supportsCustomerCourier === 'boolean' ? obj.supportsCustomerCourier : true,
          estimatedPrepMinutes:
            typeof obj.estimatedPrepMinutes === 'string' ? obj.estimatedPrepMinutes : '15',
        };
        if (merged.name || merged.ownerName || merged.whatsappInput || merged.description) {
          return { values: merged, restored: true };
        }
      }
    }
  } catch {
    // Abaikan jika sessionStorage tidak tersedia.
  }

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
    // Abaikan.
  }
}

function validateForm(
  values: FormValues,
  compressedImage: CompressedImageResult | null
): FormErrors {
  const errors: FormErrors = {};

  if (values.name.trim().length < 2 || values.name.trim().length > 80) {
    errors.name = 'Nama usaha wajib diisi (2–80 karakter).';
  }
  if (values.ownerName.trim().length < 2 || values.ownerName.trim().length > 60) {
    errors.ownerName = 'Nama pemilik wajib diisi (2–60 karakter).';
  }
  if (!values.categoryId) {
    errors.categoryId = 'Silakan pilih kategori usaha Anda.';
  }
  if (!values.rw) errors.rw = 'Pilih RW.';
  if (!values.rt) errors.rt = 'Pilih RT.';

  if (values.addressLandmark.trim().length < 3 || values.addressLandmark.trim().length > 160) {
    errors.addressLandmark = 'Patokan alamat wajib diisi (3–160 karakter).';
  }
  if (!values.whatsappInput.trim()) {
    errors.whatsappInput = 'Nomor WhatsApp aktif wajib diisi.';
  } else if (!isValidWhatsAppNumber(values.whatsappInput)) {
    errors.whatsappInput = 'Format nomor WhatsApp tidak valid. Contoh: 081234567890.';
  }
  if (!/^\d{6}$/.test(values.merchantPin.trim())) {
    errors.merchantPin = 'Buat 6 angka PIN Kelola Toko (untuk Buka/Tutup toko & kelola pesanan).';
  }
  if (values.description.trim().length < 5 || values.description.trim().length > 350) {
    errors.description = 'Deskripsi singkat wajib diisi (5–350 karakter).';
  }
  if (!compressedImage) {
    errors.image = 'Foto produk atau tempat usaha wajib diunggah.';
  } else if (compressedImage.file.size > MAX_SERVER_IMAGE_BYTES) {
    errors.image = 'Ukuran foto melebihi 512 KB. Silakan pilih foto lain.';
  }

  return errors;
}

export function RegisterBusinessPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile, role } = useAuth();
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
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitStage, setSubmitStage] = useState<SubmitStage>('idle');

  const [compressedImage, setCompressedImage] = useState<CompressedImageResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);

  const [compressedQris, setCompressedQris] = useState<CompressedImageResult | null>(null);
  const [qrisPreviewUrl, setQrisPreviewUrl] = useState<string | null>(null);
  const [isCompressingQris, setIsCompressingQris] = useState<boolean>(false);

  const [menuDrafts, setMenuDrafts] = useState<DraftMenuItem[]>([
    { name: '', price: '', unitLabel: 'porsi' },
  ]);

  const [submittedBusiness, setSubmittedBusiness] = useState<{
    name: string;
    rw: string;
    rt: string;
    whatsapp: string;
    pin: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const qrisInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  // Isi otomatis data pemilik bila user sudah login sebagai akun Penjual/Warga
  useEffect(() => {
    if (!profile) return;
    setValues((prev) => ({
      ...prev,
      ownerName: prev.ownerName || profile.full_name || '',
      whatsappInput: prev.whatsappInput || profile.phone || '',
      rw: prev.rw || (profile.rw && RW_OPTIONS.includes(profile.rw) ? profile.rw : ''),
      rt: prev.rt || (profile.rt && /^\d{2}$/.test(profile.rt) ? profile.rt : ''),
    }));
  }, [profile]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (qrisPreviewUrl) URL.revokeObjectURL(qrisPreviewUrl);
    };
  }, [previewUrl, qrisPreviewUrl]);

  useEffect(() => {
    if (submittedBusiness) return;
    try {
      if (values.name || values.ownerName || values.whatsappInput || values.description) {
        window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(values));
      } else {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      }
    } catch {
      // Abaikan.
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
    if (/^\d{6}$/.test(values.merchantPin.trim())) count += 1;
    if (values.description.trim().length >= 5) count += 1;
    if (compressedImage) count += 1;
    return count;
  }, [values, compressedImage]);
  const completionPercent = Math.round((completedRequiredCount / 9) * 100);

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

  const handleImageChange = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = '';
    if (!selectedFile) return;

    setIsCompressing(true);
    setErrors((prev) => ({ ...prev, image: undefined }));
    setSubmitError(null);

    try {
      const result = await compressBusinessImage(selectedFile);
      if (result.file.size > MAX_SERVER_IMAGE_BYTES) {
        throw new Error('Ukuran foto setelah kompresi masih melebihi 512 KB.');
      }

      const nextPreviewUrl = URL.createObjectURL(result.file);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextPreviewUrl;
      });
      setCompressedImage(result);
      toast.success(
        `Foto usaha dikompresi: ${formatSizeLabel(result.originalSizeKB)} → ${formatSizeLabel(result.compressedSizeKB)}`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal memproses foto usaha. Coba gambar lain.';
      setErrors((prev) => ({ ...prev, image: message }));
      toast.error(message);
    } finally {
      setIsCompressing(false);
    }
  }, []);

  const handleQrisChange = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = '';
    if (!selectedFile) return;

    setIsCompressingQris(true);
    try {
      const result = await compressBusinessImage(selectedFile);
      if (result.file.size > MAX_SERVER_IMAGE_BYTES) {
        throw new Error('Ukuran gambar QRIS melebihi 512 KB.');
      }
      const nextUrl = URL.createObjectURL(result.file);
      setQrisPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setCompressedQris(result);
      toast.success(`QRIS toko siap (${formatSizeLabel(result.compressedSizeKB)})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses gambar QRIS.');
    } finally {
      setIsCompressingQris(false);
    }
  }, []);

  const handleResetForNewSubmission = useCallback(() => {
    clearSavedDraft();
    setValues(INITIAL_FORM_VALUES);
    setHasRestoredDraft(false);
    setErrors({});
    setSubmitError(null);
    setSubmitStage('idle');
    setCompressedImage(null);
    setCompressedQris(null);
    setMenuDrafts([{ name: '', price: '', unitLabel: 'porsi' }]);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setQrisPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setSubmittedBusiness(null);
    setWizardStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleNextStep = () => {
    const allErrors = validateForm(values, compressedImage);
    const stepKeys: FormFieldKey[] =
      wizardStep === 1
        ? ['name', 'ownerName', 'categoryId', 'rw', 'rt', 'addressLandmark', 'description']
        : ['whatsappInput', 'merchantPin'];

    const stepErrors: FormErrors = {};
    for (const k of stepKeys) {
      if (allErrors[k]) stepErrors[k] = allErrors[k];
    }

    if (Object.keys(stepErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...stepErrors }));
      toast.error('Mohon lengkapi kolom wajib yang ditandai merah di langkah ini.');
      for (const [fieldKey, elementId] of ORDERED_FIELD_IDS) {
        if (stepErrors[fieldKey]) {
          const el = document.getElementById(elementId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            window.setTimeout(() => el.focus({ preventScroll: true }), 220);
          }
          break;
        }
      }
      return;
    }

    setWizardStep((prev) => (prev === 1 ? 2 : 3));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitStage !== 'idle' || isCompressing || isCompressingQris) return;

    const validationErrors = validateForm(values, compressedImage);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      toast.error('Mohon lengkapi kolom yang ditandai merah.');

      const step1Fields: FormFieldKey[] = [
        'name',
        'ownerName',
        'categoryId',
        'rw',
        'rt',
        'addressLandmark',
        'description',
      ];
      const step2Fields: FormFieldKey[] = ['whatsappInput', 'merchantPin'];
      if (step1Fields.some((k) => Boolean(validationErrors[k]))) {
        setWizardStep(1);
      } else if (step2Fields.some((k) => Boolean(validationErrors[k]))) {
        setWizardStep(2);
      } else {
        setWizardStep(3);
      }

      window.setTimeout(() => {
        for (const [fieldKey, elementId] of ORDERED_FIELD_IDS) {
          if (validationErrors[fieldKey]) {
            const targetEl = document.getElementById(elementId);
            if (targetEl) {
              targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
              window.setTimeout(() => targetEl.focus({ preventScroll: true }), 220);
            }
            break;
          }
        }
      }, 60);
      return;
    }

    if (!compressedImage) return;

    setSubmitError(null);
    setSubmitStage('uploading');

    try {
      // 1. Upload foto utama usaha ke `umkm-images/uploads/...` TANPA upsert: true
      const imagePath = generateUploadImagePath(compressedImage.file.type, 'biz');
      const { error: uploadError } = await supabase.storage
        .from(UMKM_IMAGES_BUCKET)
        .upload(imagePath, compressedImage.file, {
          cacheControl: '3600',
          contentType: compressedImage.file.type,
        });

      if (uploadError) {
        throw new Error('Gagal mengunggah foto usaha. Periksa koneksi internet Anda lalu coba lagi.');
      }

      const { data: publicUrlData } = supabase.storage
        .from(UMKM_IMAGES_BUCKET)
        .getPublicUrl(imagePath);

      // 2. Upload QRIS Pembayaran Asli (bila diunggah) ke `umkm-images/uploads/qris-...`
      let qrisUrl: string | null = null;
      let qrisPath: string | null = null;
      if (compressedQris) {
        const nextQrisPath = generateUploadImagePath(compressedQris.file.type, 'qris');
        const { error: qrisUploadErr } = await supabase.storage
          .from(UMKM_IMAGES_BUCKET)
          .upload(nextQrisPath, compressedQris.file, {
            cacheControl: '3600',
            contentType: compressedQris.file.type,
          });
        if (!qrisUploadErr) {
          const { data: qrisUrlData } = supabase.storage
            .from(UMKM_IMAGES_BUCKET)
            .getPublicUrl(nextQrisPath);
          qrisUrl = qrisUrlData.publicUrl;
          qrisPath = nextQrisPath;
        }
      }

      setSubmitStage('saving');

      const trimmedName = values.name.trim();
      const generatedSlug = slugify(trimmedName);
      const normalizedWa = normalizeWhatsAppNumber(values.whatsappInput);
      const prepMinutes = Math.max(5, Math.min(180, Number.parseInt(values.estimatedPrepMinutes, 10) || 15));

      const basePayload: NewBusinessPayload = {
        slug: generatedSlug,
        name: trimmedName,
        owner_name: values.ownerName.trim(),
        category_id: values.categoryId,
        rw: values.rw,
        rt: values.rt,
        address_landmark: values.addressLandmark.trim(),
        whatsapp_number: normalizedWa,
        description: values.description.trim(),
        price_range: values.priceRange.trim() || null,
        open_hours: values.openHours.trim() || null,
        image_url: publicUrlData.publicUrl,
        image_path: imagePath,
        status: 'pending',
        wa_clicks: 0,
      };

      const extendedWithoutType: NewBusinessPayload = {
        ...basePayload,
        is_open: true,
        qris_image_url: qrisUrl,
        qris_image_path: qrisPath,
        supports_pickup: values.supportsPickup || (!values.supportsLocalDelivery && !values.supportsCustomerCourier),
        supports_local_delivery: values.supportsLocalDelivery,
        supports_customer_courier: values.supportsCustomerCourier,
        estimated_prep_minutes: prepMinutes,
      };

      const extendedPayload: NewBusinessPayload = {
        ...extendedWithoutType,
        business_type: values.businessType,
        ...(user?.id ? { owner_user_id: user.id } : {}),
      };

      // KRITIS RLS: Jangan memanggil .select() setelah .insert() karena role anon tidak boleh membaca baris 'pending'.
      let { error: insertError } = await supabase.from('businesses').insert(extendedPayload);

      // Graceful fallback bila kolom owner_user_id / business_type / commerce belum dijalankan di SQL Supabase
      if (insertError && insertError.message.toLowerCase().includes('column')) {
        const retryWithoutOwner = await supabase.from('businesses').insert({
          ...extendedWithoutType,
          business_type: values.businessType,
        });
        insertError = retryWithoutOwner.error;
        if (insertError && insertError.message.toLowerCase().includes('column')) {
          const retryWithoutType = await supabase.from('businesses').insert(extendedWithoutType);
          insertError = retryWithoutType.error;
          if (insertError && insertError.message.toLowerCase().includes('column')) {
            const retryBase = await supabase.from('businesses').insert(basePayload);
            insertError = retryBase.error;
          }
        }
      }

      if (insertError) {
        throw new Error(
          'Foto berhasil diunggah, tetapi data pendaftaran gagal disimpan. Silakan coba kirim ulang.'
        );
      }

      // 3. Simpan PIN Kelola Toko 6 digit & menu awal via RPC SECURITY DEFINER (aman bagi anon)
      const validMenus = menuDrafts
        .filter((m) => m.name.trim().length >= 2 && Number(m.price.replace(/\D/g, '')) > 0)
        .map((m) => ({
          name: m.name.trim(),
          price: Number(m.price.replace(/\D/g, '')),
          unit_label: m.unitLabel.trim() || 'porsi',
        }));

      await supabase
        .rpc('set_initial_business_setup', {
          p_slug: generatedSlug,
          p_whatsapp: normalizedWa,
          p_pin: values.merchantPin.trim(),
          p_items: validMenus,
        })
        .then(
          () => undefined,
          () => undefined
        );

      clearSavedDraft();
      setHasRestoredDraft(false);
      setSubmittedBusiness({
        name: trimmedName,
        rw: values.rw,
        rt: values.rt,
        whatsapp: normalizedWa,
        pin: values.merchantPin.trim(),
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

  const isBusy = isCompressing || isCompressingQris || submitStage !== 'idle';
  const submitButtonLabel =
    submitStage === 'uploading'
      ? 'Mengunggah foto...'
      : submitStage === 'saving'
        ? 'Menyimpan pendaftaran...'
        : 'Kirim Pendaftaran Usaha';

  const inputBaseClass =
    'h-12 w-full rounded-xl border bg-surface px-3.5 text-base text-ink-primary placeholder:text-slate-500 transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-slate-100';

  const selectBaseClass =
    'h-12 w-full appearance-none rounded-xl border bg-surface pl-3.5 pr-10 text-base text-ink-primary transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-slate-100';

  return (
    <MobileShell>
      <header className="sticky top-0 z-30 flex min-h-14 items-center border-b border-border-subtle bg-surface px-3 pt-[env(safe-area-inset-top)]">
        {cameFromInternal ? (
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Kembali</span>
          </button>
        ) : (
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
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
              Pendaftaran berhasil dikirim! Panitia sedang memeriksa data usaha Anda agar segera
              tampil di katalog UMKM Warga.
            </p>

            <div className="mt-4 space-y-2 rounded-xl border border-emerald-200 bg-brand-50/70 px-4 py-3.5 text-left text-sm">
              <p className="font-extrabold text-ink-primary">{submittedBusiness.name}</p>
              <p className="text-xs font-semibold text-slate-600">
                RT {submittedBusiness.rt} / RW {submittedBusiness.rw} · {KELURAHAN_PROFILE.name}
              </p>
              <div className="border-t border-emerald-200 pt-2 text-xs text-emerald-900">
                <p className="font-bold">
                  {user && role === 'seller'
                    ? 'Toko otomatis terhubung ke Akun Penjual Anda! Catat juga PIN cadangan:'
                    : 'Catat Kunci Toko Anda (untuk masuk ke Dashboard Penjual di /toko):'}
                </p>
                <p className="mt-0.5">
                  No. WA: <strong>+{submittedBusiness.whatsapp}</strong> · PIN Toko:{' '}
                  <strong>{submittedBusiness.pin}</strong>
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-3">
              <Link
                to="/toko"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-base font-bold text-white transition-colors hover:bg-brand-700"
              >
                <KeyRound className="h-5 w-5" aria-hidden="true" />
                <span>Buka Dashboard Penjual</span>
              </Link>

              <Link
                to="/"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-brand-50 px-4 py-2.5 text-base font-semibold text-brand-700 transition-colors hover:bg-brand-100"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                <span>Kembali ke Beranda</span>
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
          <div className="space-y-4">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
                Daftarkan Usaha Warga
              </h1>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Gratis · 0% komisi untuk pelaku usaha {KELURAHAN_PROFILE.name}. Cukup 3 langkah
                ringkas.
              </p>
              {user && role === 'seller' && (
                <p className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Otomatis terhubung ke akun Penjual ({user.email})</span>
                </p>
              )}
            </div>

            {/* Stepper 3 Langkah Ringan (Bebas Form Panjang di HP!) */}
            <div className="space-y-2.5 rounded-2xl border border-emerald-200/80 bg-surface p-3.5 shadow-xs">
              <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Langkah pendaftaran usaha">
                {(
                  [
                    { num: 1, title: '1. Info Usaha' },
                    { num: 2, title: '2. Akses & Menu' },
                    { num: 3, title: '3. Foto & Kirim' },
                  ] as const
                ).map((st) => {
                  const isCurrent = wizardStep === st.num;
                  const isDone = wizardStep > st.num;
                  return (
                    <button
                      key={st.num}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      onClick={() => {
                        if (st.num <= wizardStep) {
                          setWizardStep(st.num);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      className={[
                        'min-h-10 rounded-xl px-2 py-1.5 text-center text-xs font-extrabold transition-colors',
                        isCurrent
                          ? 'bg-brand-600 text-white shadow-xs'
                          : isDone
                            ? 'bg-brand-50 text-brand-700 hover:bg-brand-100 cursor-pointer'
                            : 'bg-slate-100 text-slate-500',
                      ].join(' ')}
                    >
                      {st.title}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="text-slate-600">
                  Kelengkapan Data Wajib: {completedRequiredCount} / 9
                </span>
                <span className="text-brand-700">{completionPercent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-brand-600 transition-all duration-300"
                  style={{ width: `${completionPercent}%` }}
                />
              </div>
              {hasRestoredDraft && (
                <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                  <span className="font-medium text-emerald-800">
                    Draf ketikan sebelumnya dipulihkan otomatis.
                  </span>
                  <button
                    type="button"
                    onClick={handleResetForNewSubmission}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2 font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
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
              {/* ============ LANGKAH 1: INFO USAHA & LOKASI ============ */}
              {wizardStep === 1 && (
                <>
              {/* 1. Nama Usaha */}
              <div className="space-y-1.5">
                <label htmlFor="business-name" className="block text-base font-semibold text-ink-primary">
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
                <label htmlFor="owner-name" className="block text-base font-semibold text-ink-primary">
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
                {errors.ownerName && <p className="text-sm font-medium text-red-600">{errors.ownerName}</p>}
              </div>

              {/* 3. Kategori */}
              <div className="space-y-1.5">
                <label htmlFor="business-category" className="block text-base font-semibold text-ink-primary">
                  Kategori Usaha <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <select
                    id="business-category"
                    disabled={isBusy || isCategoriesLoading}
                    value={values.categoryId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      updateField('categoryId', nextId);
                      const matchedCat = categories.find((cat) => cat.id === nextId);
                      if (matchedCat) {
                        updateField('businessType', inferBusinessTypeByCategorySlug(matchedCat.slug));
                      }
                    }}
                    className={`${selectBaseClass} ${errors.categoryId ? 'border-red-500' : 'border-slate-300'}`}
                  >
                    <option value="">
                      {isCategoriesLoading ? 'Memuat kategori...' : 'Pilih kategori usaha'}
                    </option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 h-5 w-5 -translate-y-1/2 text-ink-secondary" />
                </div>
                {categoriesError && (
                  <button
                    type="button"
                    onClick={() => void refetchCategories()}
                    className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-red-700 underline cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Muat ulang kategori
                  </button>
                )}
                {errors.categoryId && <p className="text-sm font-medium text-red-600">{errors.categoryId}</p>}
              </div>

              {/* 3b. Klasifikasi Produk vs Jasa */}
              <div className="space-y-1.5">
                <p className="block text-base font-semibold text-ink-primary">
                  Jenis Usaha <span className="text-red-600">*</span>
                </p>
                <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Pilih jenis usaha">
                  {(['product', 'service'] as const).map((typeKey) => {
                    const meta = BUSINESS_TYPE_META[typeKey];
                    const isSelected = values.businessType === typeKey;
                    return (
                      <button
                        key={typeKey}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={isBusy}
                        onClick={() => updateField('businessType', typeKey)}
                        className={[
                          'flex min-h-14 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-60',
                          isSelected
                            ? typeKey === 'service'
                              ? 'border-indigo-500 bg-indigo-50 text-indigo-900 ring-1 ring-indigo-500/30'
                              : 'border-brand-600 bg-brand-50 text-emerald-950 ring-1 ring-brand-600/30'
                            : 'border-slate-300 bg-surface text-ink-primary hover:bg-slate-50',
                        ].join(' ')}
                      >
                        <span className="text-sm font-extrabold">{meta.label}</span>
                        <span className="mt-0.5 text-xs font-medium text-slate-600">
                          {typeKey === 'product' ? 'Makanan · Sembako · Barang' : 'Servis · Jahit · Les · Jasa'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. RW & RT */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="business-rw" className="block text-base font-semibold text-ink-primary">
                      RW <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <select
                        id="business-rw"
                        disabled={isBusy}
                        value={values.rw}
                        onChange={(e) => updateField('rw', e.target.value)}
                        className={`${selectBaseClass} ${errors.rw ? 'border-red-500' : 'border-slate-300'}`}
                      >
                        <option value="">Pilih RW</option>
                        {RW_OPTIONS.map((num) => (
                          <option key={num} value={num}>
                            RW {num}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-ink-secondary" />
                    </div>
                    {errors.rw && <p className="text-sm font-medium text-red-600">{errors.rw}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="business-rt" className="block text-base font-semibold text-ink-primary">
                      RT <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <select
                        id="business-rt"
                        disabled={isBusy}
                        value={values.rt}
                        onChange={(e) => updateField('rt', e.target.value)}
                        className={`${selectBaseClass} ${errors.rt ? 'border-red-500' : 'border-slate-300'}`}
                      >
                        <option value="">Pilih RT</option>
                        {rtOptions.map((num) => (
                          <option key={num} value={num}>
                            RT {num}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-ink-secondary" />
                    </div>
                    {errors.rt && <p className="text-sm font-medium text-red-600">{errors.rt}</p>}
                  </div>
                </div>
                {selectedRwHint && (
                  <p className="rounded-lg bg-brand-50 px-3 py-2 text-xs font-medium text-emerald-800">
                    Kawasan RW {values.rw}: <strong>{selectedRwHint}</strong>
                  </p>
                )}
              </div>

              {/* 5. Patokan Alamat */}
              <div className="space-y-1.5">
                <label htmlFor="address-landmark" className="block text-base font-semibold text-ink-primary">
                  Patokan Alamat <span className="text-red-600">*</span>
                </label>
                <input
                  id="address-landmark"
                  type="text"
                  maxLength={160}
                  disabled={isBusy}
                  value={values.addressLandmark}
                  onChange={(e) => updateField('addressLandmark', e.target.value)}
                  placeholder="Dekat RPTRA / Masjid, pagar hijau"
                  className={`${inputBaseClass} ${errors.addressLandmark ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.addressLandmark && (
                  <p className="text-sm font-medium text-red-600">{errors.addressLandmark}</p>
                )}
              </div>

              {/* 6. Deskripsi Usaha */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="business-description" className="block text-base font-semibold text-ink-primary">
                    Deskripsi Usaha <span className="text-red-600">*</span>
                  </label>
                  <span className="text-xs font-semibold text-slate-600">
                    {values.description.length} / 350
                  </span>
                </div>
                <textarea
                  id="business-description"
                  rows={3}
                  maxLength={350}
                  disabled={isBusy}
                  value={values.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  placeholder="Jelaskan menu andalan, jenis jasa, atau keunggulan usaha Anda..."
                  className={`w-full rounded-xl border bg-surface px-3.5 py-3 text-base leading-relaxed text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none ${
                    errors.description ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
                {errors.description && (
                  <p className="text-sm font-medium text-red-600">{errors.description}</p>
                )}
              </div>

              <div className="pt-1">
                <Button type="button" variant="primary" fullWidth onClick={handleNextStep}>
                  Lanjut ke Kontak &amp; Menu →
                </Button>
              </div>
                </>
              )}

              {/* ============ LANGKAH 2: KONTAK WA, PIN, LAYANAN & MENU ============ */}
              {wizardStep === 2 && (
                <>
              {/* 6. Nomor WhatsApp Aktif */}
              <div className="space-y-1.5">
                <label htmlFor="whatsapp-number" className="block text-base font-semibold text-ink-primary">
                  Nomor WhatsApp Aktif <span className="text-red-600">*</span>
                </label>
                <input
                  id="whatsapp-number"
                  type="tel"
                  inputMode="tel"
                  disabled={isBusy}
                  value={values.whatsappInput}
                  onChange={(e) => updateField('whatsappInput', e.target.value)}
                  placeholder="Contoh: 0812-3456-7890"
                  className={`${inputBaseClass} ${errors.whatsappInput ? 'border-red-500' : 'border-slate-300'}`}
                />
                {values.whatsappInput.trim().length > 0 && (
                  <p
                    className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                      isWaPreviewValid
                        ? 'bg-status-approved-bg text-status-approved-text'
                        : 'bg-status-pending-bg text-status-pending-text'
                    }`}
                  >
                    Format WA: <strong>{normalizedWaPreview || '-'}</strong>{' '}
                    {isWaPreviewValid ? '(Valid)' : '(Lengkapi 10–15 digit)'}
                  </p>
                )}
                {errors.whatsappInput && (
                  <p className="text-sm font-medium text-red-600">{errors.whatsappInput}</p>
                )}
              </div>

              {/* 7. PIN Kelola Toko 6 Angka */}
              <div className="space-y-1.5 rounded-2xl border border-emerald-200 bg-brand-50/50 p-3.5">
                <label
                  htmlFor="merchant-pin"
                  className="flex items-center gap-1.5 text-base font-bold text-ink-primary"
                >
                  <KeyRound className="h-4 w-4 text-brand-600" aria-hidden="true" />
                  <span>
                    PIN Kelola Toko (6 Angka) <span className="text-red-600">*</span>
                  </span>
                </label>
                <p className="text-xs font-medium text-emerald-900">
                  Kunci toko untuk masuk ke <strong>Dashboard Penjual (/toko)</strong> apabila Anda
                  tidak memakai email — dipakai untuk Buka/Tutup toko, ubah menu, Open PO, dan
                  terima pesanan.
                </p>
                <input
                  id="merchant-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  disabled={isBusy}
                  value={values.merchantPin}
                  onChange={(e) =>
                    updateField('merchantPin', e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="6 angka (misal: 123456)"
                  className={`${inputBaseClass} tracking-[0.2em] font-bold placeholder:font-normal placeholder:tracking-normal ${
                    errors.merchantPin ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
                {errors.merchantPin && (
                  <p className="text-sm font-medium text-red-600">{errors.merchantPin}</p>
                )}
              </div>

              {/* 8. Layanan Jemput & Antar */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-canvas p-3.5">
                <p className="text-sm font-extrabold text-ink-primary">
                  Layanan Pengambilan &amp; Pengantaran
                </p>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-ink-primary">
                  <input
                    type="checkbox"
                    checked={values.supportsPickup}
                    onChange={(e) => updateField('supportsPickup', e.target.checked)}
                    className="h-5 w-5 accent-brand-600"
                  />
                  <span>Bisa Ambil Sendiri ke Toko (Gratis)</span>
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-ink-primary">
                  <input
                    type="checkbox"
                    checked={values.supportsLocalDelivery}
                    onChange={(e) => updateField('supportsLocalDelivery', e.target.checked)}
                    className="h-5 w-5 accent-brand-600"
                  />
                  <span>Bisa Antar Ojek / Kurir Warga (Tarif Zona RW)</span>
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-ink-primary">
                  <input
                    type="checkbox"
                    checked={values.supportsCustomerCourier}
                    onChange={(e) => updateField('supportsCustomerCourier', e.target.checked)}
                    className="h-5 w-5 accent-brand-600"
                  />
                  <span>Terima Jemput Ojek Pelanggan (GoSend / Grab)</span>
                </label>
              </div>

              {/* 9. Kisaran Harga & Jam Buka */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="price-range" className="block text-base font-semibold text-ink-primary">
                    Kisaran Harga <span className="text-xs font-normal text-slate-600">(Opsional)</span>
                  </label>
                  <input
                    id="price-range"
                    type="text"
                    maxLength={60}
                    disabled={isBusy}
                    value={values.priceRange}
                    onChange={(e) => updateField('priceRange', e.target.value)}
                    placeholder="Contoh: Mulai Rp 10.000"
                    className={`${inputBaseClass} border-slate-300`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="open-hours" className="block text-base font-semibold text-ink-primary">
                    Jam Buka <span className="text-xs font-normal text-slate-600">(Opsional)</span>
                  </label>
                  <input
                    id="open-hours"
                    type="text"
                    maxLength={80}
                    disabled={isBusy}
                    value={values.openHours}
                    onChange={(e) => updateField('openHours', e.target.value)}
                    placeholder="Contoh: 07.00 - 20.00"
                    className={`${inputBaseClass} border-slate-300`}
                  />
                </div>
              </div>

              {/* 11. Daftar Menu / Produk Awal (Opsional) */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-canvas p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-ink-primary">
                      Daftar Menu / Jasa Awal (Opsional)
                    </p>
                    <p className="text-xs text-slate-600">
                      Bisa ditambah atau diubah kapan saja dari Dashboard Penjual.
                    </p>
                  </div>
                </div>

                {menuDrafts.map((item, idx) => (
                  <div
                    key={idx}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-surface p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-brand-700">
                        {values.businessType === 'service' ? `Jasa #${idx + 1}` : `Menu #${idx + 1}`}
                      </span>
                      {menuDrafts.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setMenuDrafts((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Hapus item ${idx + 1}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-ink-primary">
                        Nama {values.businessType === 'service' ? 'Layanan / Paket' : 'Menu / Produk'}
                      </label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          setMenuDrafts((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, name: e.target.value } : m))
                          )
                        }
                        placeholder={
                          values.businessType === 'service'
                            ? 'Misal: Cuci AC 1 PK'
                            : 'Misal: Nasi Uduk Komplit'
                        }
                        className="h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-ink-primary">
                          Harga (Angka Rp)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={item.price}
                          onChange={(e) =>
                            setMenuDrafts((prev) =>
                              prev.map((m, i) =>
                                i === idx
                                  ? { ...m, price: e.target.value.replace(/\D/g, '') }
                                  : m
                              )
                            )
                          }
                          placeholder="15000"
                          className="h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-ink-primary">
                          Satuan
                        </label>
                        <input
                          type="text"
                          value={item.unitLabel}
                          onChange={(e) =>
                            setMenuDrafts((prev) =>
                              prev.map((m, i) =>
                                i === idx ? { ...m, unitLabel: e.target.value } : m
                              )
                            )
                          }
                          placeholder={values.businessType === 'service' ? 'unit / sesi' : 'porsi / pcs'}
                          className="h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}

                {menuDrafts.length < 5 && (
                  <button
                    type="button"
                    onClick={() =>
                      setMenuDrafts((prev) => [
                        ...prev,
                        {
                          name: '',
                          price: '',
                          unitLabel: values.businessType === 'service' ? 'unit' : 'porsi',
                        },
                      ])
                    }
                    className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-surface px-3 text-xs font-bold text-brand-700 hover:bg-brand-50 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {values.businessType === 'service'
                        ? 'Tambah Baris Layanan'
                        : 'Tambah Baris Menu'}
                    </span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-[auto_1fr] gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setWizardStep(1);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  ← Kembali
                </Button>
                <Button type="button" variant="primary" fullWidth onClick={handleNextStep}>
                  Lanjut ke Foto &amp; Kirim →
                </Button>
              </div>
                </>
              )}

              {/* ============ LANGKAH 3: FOTO USAHA, QRIS & KIRIM ============ */}
              {wizardStep === 3 && (
                <>
              {/* Ringkasan Singkat Data yang Akan Dikirim */}
              <div className="space-y-1 rounded-2xl border border-slate-200 bg-canvas p-3.5 text-xs">
                <p className="font-extrabold text-ink-primary">{values.name || 'Usaha Baru'}</p>
                <p className="text-slate-600">
                  Pemilik: {values.ownerName || '-'} · RT {values.rt || '-'} / RW {values.rw || '-'}
                </p>
                <p className="text-slate-600">WA: {normalizedWaPreview || '-'}</p>
              </div>

              {/* 12. Foto Produk / Tempat Usaha (Wajib) */}
              <div className="space-y-2">
                <label htmlFor="business-photo" className="block text-base font-semibold text-ink-primary">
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
                      <img src={previewUrl} alt="Pratinjau foto usaha" className="h-full w-full object-cover" />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-status-approved-bg px-3 py-1.5 text-xs font-semibold text-status-approved-text">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          Terkompresi: {formatSizeLabel(compressedImage.originalSizeKB)} →{' '}
                          {formatSizeLabel(compressedImage.compressedSizeKB)}
                        </span>
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => fileInputRef.current?.click()}
                        leftIcon={<Camera className="h-4 w-4" />}
                      >
                        Ganti Foto
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    id="business-photo-trigger"
                    type="button"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex min-h-40 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer ${
                      errors.image
                        ? 'border-red-400 bg-red-50/40'
                        : 'border-slate-300 bg-canvas hover:border-brand-600'
                    }`}
                  >
                    {isCompressing ? (
                      <>
                        <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
                        <p className="text-sm font-bold">Mengompres foto...</p>
                      </>
                    ) : (
                      <>
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                          <ImagePlus className="h-6 w-6" />
                        </span>
                        <p className="text-base font-semibold text-ink-primary">
                          Ketuk untuk Ambil Foto / Pilih Galeri
                        </p>
                        <p className="text-xs text-slate-600">Otomatis dikompresi ≤ 150 KB</p>
                      </>
                    )}
                  </button>
                )}
                {errors.image && <p className="text-sm font-medium text-red-600">{errors.image}</p>}
              </div>

              {/* 13. Upload QRIS Pembayaran Asli Toko (Opsional) */}
              <div className="space-y-2">
                <label className="flex items-start gap-1.5 text-base font-semibold text-ink-primary">
                  <QrCode className="mt-1 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                  <span>
                    Gambar QRIS Pembayaran Asli{' '}
                    <span className="text-xs font-normal text-slate-600">(Opsional)</span>
                  </span>
                </label>
                <input
                  ref={qrisInputRef}
                  type="file"
                  accept="image/*"
                  disabled={isBusy}
                  onChange={(e) => void handleQrisChange(e)}
                  className="sr-only"
                />

                {qrisPreviewUrl && compressedQris ? (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/40 p-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={qrisPreviewUrl}
                        alt="Pratinjau QRIS Toko"
                        className="h-16 w-16 rounded-xl bg-white object-contain p-1"
                      />
                      <div className="text-xs">
                        <p className="font-bold text-blue-900">QRIS Asli Siap Diunggah</p>
                        <p className="text-slate-600">{compressedQris.compressedSizeKB} KB</p>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => qrisInputRef.current?.click()}
                    >
                      Ganti
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => qrisInputRef.current?.click()}
                    className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-blue-300 bg-blue-50/30 px-4 py-3 text-sm font-bold text-blue-800 hover:bg-blue-50 cursor-pointer"
                  >
                    {isCompressingQris ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Mengompres QRIS...</span>
                      </>
                    ) : (
                      <>
                        <QrCode className="h-4 w-4" />
                        <span>Unggah Gambar QRIS Asli Warung/Toko</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-[auto_1fr] gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isBusy}
                  onClick={() => {
                    setWizardStep(2);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  ← Kembali
                </Button>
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
              </div>
                </>
              )}
            </form>
          </div>
        )}
      </main>
    </MobileShell>
  );
}
