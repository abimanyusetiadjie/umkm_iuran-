import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  KeyRound,
  Loader2,
  QrCode,
  Save,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BUSINESS_TYPE_META,
  inferBusinessType,
  inferBusinessTypeByCategorySlug,
} from '../../lib/commerce';
import {
  compressBusinessImage,
  type CompressedImageResult,
} from '../../lib/imageCompressor';
import { getRtOptionsForRw, getRwAreaHint, RW_OPTIONS } from '../../lib/kelurahan';
import { isValidWhatsAppNumber, normalizeWhatsAppNumber } from '../../lib/whatsapp';
import type { Business, BusinessType, Category } from '../../types/database';
import { Button } from '../ui/Button';

export interface EditBusinessFields {
  name: string;
  owner_name: string;
  category_id: string;
  business_type: BusinessType;
  rw: string;
  rt: string;
  address_landmark: string;
  whatsapp_number: string;
  price_range: string | null;
  open_hours: string | null;
  description: string;
  is_open: boolean;
  supports_pickup: boolean;
  supports_local_delivery: boolean;
  supports_customer_courier: boolean;
  estimated_prep_minutes: number;
  newImage?: CompressedImageResult | null;
  newQris?: CompressedImageResult | null;
  newMerchantPin?: string | null;
}

export interface EditBusinessModalProps {
  business: Business | null;
  categories: Category[];
  isSaving: boolean;
  onClose: () => void;
  onSave: (businessId: string, fields: EditBusinessFields) => Promise<void>;
}

interface EditFormState {
  name: string;
  ownerName: string;
  categoryId: string;
  businessType: BusinessType;
  rw: string;
  rt: string;
  addressLandmark: string;
  whatsappInput: string;
  priceRange: string;
  openHours: string;
  description: string;
  isOpen: boolean;
  supportsPickup: boolean;
  supportsLocalDelivery: boolean;
  supportsCustomerCourier: boolean;
  estimatedPrepMinutes: string;
  newMerchantPin: string;
}

type EditFormErrors = Partial<Record<keyof EditFormState, string>>;

function toFormState(business: Business): EditFormState {
  return {
    name: business.name,
    ownerName: business.owner_name,
    categoryId: business.category_id,
    businessType: inferBusinessType(business),
    rw: business.rw,
    rt: business.rt,
    addressLandmark: business.address_landmark,
    whatsappInput: business.whatsapp_number,
    priceRange: business.price_range ?? '',
    openHours: business.open_hours ?? '',
    description: business.description,
    isOpen: business.is_open !== false,
    supportsPickup: business.supports_pickup !== false,
    supportsLocalDelivery: business.supports_local_delivery !== false,
    supportsCustomerCourier: business.supports_customer_courier !== false,
    estimatedPrepMinutes: String(business.estimated_prep_minutes ?? 15),
    newMerchantPin: '',
  };
}

function validateEditForm(state: EditFormState): EditFormErrors {
  const errors: EditFormErrors = {};

  const trimmedName = state.name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 80) {
    errors.name = 'Nama usaha wajib 2–80 karakter.';
  }

  const trimmedOwner = state.ownerName.trim();
  if (trimmedOwner.length < 2 || trimmedOwner.length > 60) {
    errors.ownerName = 'Nama pemilik wajib 2–60 karakter.';
  }

  if (!state.categoryId) {
    errors.categoryId = 'Kategori wajib dipilih.';
  }

  if (!state.rw) {
    errors.rw = 'RW wajib dipilih.';
  }

  if (!state.rt) {
    errors.rt = 'RT wajib dipilih.';
  }

  const trimmedLandmark = state.addressLandmark.trim();
  if (trimmedLandmark.length < 3 || trimmedLandmark.length > 160) {
    errors.addressLandmark = 'Patokan alamat wajib 3–160 karakter.';
  }

  if (!isValidWhatsAppNumber(state.whatsappInput)) {
    errors.whatsappInput = 'Format nomor WhatsApp tidak valid (contoh: 081234567890).';
  }

  if (state.priceRange.trim().length > 60) {
    errors.priceRange = 'Kisaran harga maksimal 60 karakter.';
  }

  if (state.openHours.trim().length > 80) {
    errors.openHours = 'Jam buka maksimal 80 karakter.';
  }

  const trimmedDesc = state.description.trim();
  if (trimmedDesc.length < 5 || trimmedDesc.length > 350) {
    errors.description = 'Deskripsi wajib 5–350 karakter.';
  }

  if (state.newMerchantPin.trim().length > 0 && !/^\d{6}$/.test(state.newMerchantPin.trim())) {
    errors.newMerchantPin = 'PIN baru wajib tepat 6 angka (atau kosongkan jika tidak diubah).';
  }

  return errors;
}

export function EditBusinessModal({
  business,
  categories,
  isSaving,
  onClose,
  onSave,
}: EditBusinessModalProps) {
  const [form, setForm] = useState<EditFormState>(() =>
    business
      ? toFormState(business)
      : {
          name: '',
          ownerName: '',
          categoryId: '',
          businessType: 'product',
          rw: '',
          rt: '',
          addressLandmark: '',
          whatsappInput: '',
          priceRange: '',
          openHours: '',
          description: '',
          isOpen: true,
          supportsPickup: true,
          supportsLocalDelivery: true,
          supportsCustomerCourier: true,
          estimatedPrepMinutes: '15',
          newMerchantPin: '',
        }
  );
  const [errors, setErrors] = useState<EditFormErrors>({});
  const [newImage, setNewImage] = useState<CompressedImageResult | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(
    business?.image_url ?? null
  );
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [newQris, setNewQris] = useState<CompressedImageResult | null>(null);
  const [qrisPreviewUrl, setQrisPreviewUrl] = useState<string | null>(
    business?.qris_image_url ?? null
  );
  const [isCompressingQris, setIsCompressingQris] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const qrisInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (business) {
      setForm(toFormState(business));
      setErrors({});
      setNewImage(null);
      setNewQris(null);
      setPhotoPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return business.image_url || null;
      });
      setQrisPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return business.qris_image_url || null;
      });
    }
  }, [business]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl && photoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
      if (qrisPreviewUrl && qrisPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(qrisPreviewUrl);
      }
    };
  }, [photoPreviewUrl, qrisPreviewUrl]);

  useEffect(() => {
    if (!business) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [business, isSaving, onClose]);

  if (!business) {
    return null;
  }

  const normalizedWa = normalizeWhatsAppNumber(form.whatsappInput);
  const isWaValid = form.whatsappInput.trim().length > 0 && isValidWhatsAppNumber(form.whatsappInput);
  const rwSelectOptions = RW_OPTIONS.includes(form.rw)
    ? RW_OPTIONS
    : form.rw
      ? [...RW_OPTIONS, form.rw]
      : RW_OPTIONS;
  const selectedRwHint = getRwAreaHint(form.rw);
  const baseRtOptions = getRtOptionsForRw(form.rw);
  const rtSelectOptions = baseRtOptions.includes(form.rt)
    ? baseRtOptions
    : form.rt
      ? [...baseRtOptions, form.rt]
      : baseRtOptions;

  const updateField = <K extends keyof EditFormState>(field: K, value: EditFormState[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;

    setIsCompressingPhoto(true);
    try {
      const result = await compressBusinessImage(selected);
      if (result.file.size > 524288) {
        throw new Error('Ukuran foto melebihi batas 512 KB. Silakan pilih foto lain.');
      }
      const nextUrl = URL.createObjectURL(result.file);
      setPhotoPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setNewImage(result);
      toast.success(`Foto baru siap (${result.compressedSizeKB} KB)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses foto baru.');
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleQrisChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;

    setIsCompressingQris(true);
    try {
      const result = await compressBusinessImage(selected);
      if (result.file.size > 524288) {
        throw new Error('Ukuran gambar QRIS melebihi 512 KB.');
      }
      const nextUrl = URL.createObjectURL(result.file);
      setQrisPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setNewQris(result);
      toast.success(`QRIS baru siap (${result.compressedSizeKB} KB)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses gambar QRIS.');
    } finally {
      setIsCompressingQris(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving || isCompressingPhoto || isCompressingQris) return;

    const validationErrors = validateEditForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const prepMin = Math.max(5, Math.min(180, Number.parseInt(form.estimatedPrepMinutes, 10) || 15));

    await onSave(business.id, {
      name: form.name.trim(),
      owner_name: form.ownerName.trim(),
      category_id: form.categoryId,
      business_type: form.businessType,
      rw: form.rw,
      rt: form.rt,
      address_landmark: form.addressLandmark.trim(),
      whatsapp_number: normalizeWhatsAppNumber(form.whatsappInput),
      price_range: form.priceRange.trim() || null,
      open_hours: form.openHours.trim() || null,
      description: form.description.trim(),
      is_open: form.isOpen,
      supports_pickup:
        form.supportsPickup || (!form.supportsLocalDelivery && !form.supportsCustomerCourier),
      supports_local_delivery: form.supportsLocalDelivery,
      supports_customer_courier: form.supportsCustomerCourier,
      estimated_prep_minutes: prepMin,
      newImage,
      newQris,
      newMerchantPin: form.newMerchantPin.trim() || null,
    });
  };

  const inputBaseClass =
    'h-12 w-full rounded-xl border bg-surface px-3.5 text-base text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-slate-100';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-business-title"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        className="animate-sheet-up flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl border border-border-subtle bg-surface shadow-xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <span className="h-1.5 w-12 rounded-full bg-slate-300" aria-hidden="true" />
        </div>

        <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="edit-business-title"
              className="text-lg font-bold tracking-tight text-ink-primary"
            >
              Edit Data Usaha
            </h2>
            <p className="mt-0.5 truncate text-sm text-ink-secondary">{business.name}</p>
          </div>

          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Tutup jendela edit"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-secondary transition-colors hover:bg-slate-100 hover:text-ink-primary disabled:opacity-50 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form
          id="edit-business-form"
          onSubmit={(event) => void handleSubmit(event)}
          noValidate
          className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
        >
          {/* Ganti Foto Usaha (Opsional) */}
          <div className="space-y-2">
            <p className="text-base font-semibold text-ink-primary">Foto Usaha</p>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handlePhotoChange(e)}
              className="sr-only"
            />
            <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-canvas p-3">
              <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-200">
                {photoPreviewUrl ? (
                  <img
                    src={photoPreviewUrl}
                    alt={form.name || business.name}
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                {newImage ? (
                  <span className="inline-block rounded-lg bg-status-approved-bg px-2 py-0.5 text-xs font-semibold text-status-approved-text">
                    Foto baru: {newImage.compressedSizeKB} KB
                  </span>
                ) : (
                  <p className="text-xs text-ink-secondary">
                    Ganti foto jika foto sebelumnya buram atau kurang jelas.
                  </p>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSaving || isCompressingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  leftIcon={
                    isCompressingPhoto ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Camera className="h-4 w-4 text-brand-600" aria-hidden="true" />
                    )
                  }
                >
                  {isCompressingPhoto ? 'Memproses...' : 'Ganti Foto'}
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="edit-name" className="block text-base font-semibold text-ink-primary">
              Nama Usaha <span className="text-red-600">*</span>
            </label>
            <input
              id="edit-name"
              type="text"
              maxLength={80}
              disabled={isSaving}
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              className={`${inputBaseClass} ${errors.name ? 'border-red-500' : 'border-slate-300'}`}
            />
            {errors.name && <p className="text-sm font-medium text-red-600">{errors.name}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="edit-owner" className="block text-base font-semibold text-ink-primary">
              Nama Pemilik <span className="text-red-600">*</span>
            </label>
            <input
              id="edit-owner"
              type="text"
              maxLength={60}
              disabled={isSaving}
              value={form.ownerName}
              onChange={(e) => updateField('ownerName', e.target.value)}
              className={`${inputBaseClass} ${errors.ownerName ? 'border-red-500' : 'border-slate-300'}`}
            />
            {errors.ownerName && (
              <p className="text-sm font-medium text-red-600">{errors.ownerName}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="edit-category"
              className="block text-base font-semibold text-ink-primary"
            >
              Kategori Usaha <span className="text-red-600">*</span>
            </label>
            <div className="relative">
              <select
                id="edit-category"
                disabled={isSaving}
                value={form.categoryId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  updateField('categoryId', nextId);
                  const matchedCat = categories.find((cat) => cat.id === nextId);
                  if (matchedCat) {
                    updateField('businessType', inferBusinessTypeByCategorySlug(matchedCat.slug));
                  }
                }}
                className={`${inputBaseClass} appearance-none pr-10 ${errors.categoryId ? 'border-red-500' : 'border-slate-300'}`}
              >
                <option value="">Pilih kategori</option>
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
            {errors.categoryId && (
              <p className="text-sm font-medium text-red-600">{errors.categoryId}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="block text-base font-semibold text-ink-primary">
              Jenis Usaha <span className="text-red-600">*</span>
            </p>
            <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Jenis usaha">
              {(['product', 'service'] as const).map((typeKey) => {
                const isSelected = form.businessType === typeKey;
                const meta = BUSINESS_TYPE_META[typeKey];
                return (
                  <button
                    key={typeKey}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isSaving}
                    onClick={() => updateField('businessType', typeKey)}
                    className={[
                      'min-h-12 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-60',
                      isSelected
                        ? typeKey === 'service'
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                          : 'border-brand-600 bg-brand-50 text-emerald-950'
                        : 'border-slate-300 bg-surface text-ink-primary hover:bg-slate-50',
                    ].join(' ')}
                  >
                    <span className="block text-sm font-extrabold">{meta.label}</span>
                    <span className="block text-xs text-slate-600">
                      {typeKey === 'product' ? 'Makanan / Barang' : 'Servis / Layanan'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="edit-rw" className="block text-base font-semibold text-ink-primary">
                  RW <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <select
                    id="edit-rw"
                    disabled={isSaving}
                    value={form.rw}
                    onChange={(e) => updateField('rw', e.target.value)}
                    className={`${inputBaseClass} appearance-none pr-10 ${errors.rw ? 'border-red-500' : 'border-slate-300'}`}
                  >
                    {rwSelectOptions.map((num) => (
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
                <label htmlFor="edit-rt" className="block text-base font-semibold text-ink-primary">
                  RT <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <select
                    id="edit-rt"
                    disabled={isSaving}
                    value={form.rt}
                    onChange={(e) => updateField('rt', e.target.value)}
                    className={`${inputBaseClass} appearance-none pr-10 ${errors.rt ? 'border-red-500' : 'border-slate-300'}`}
                  >
                    {rtSelectOptions.map((num) => (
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
                Kawasan RW {form.rw}: <strong className="font-semibold">{selectedRwHint}</strong>
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="edit-landmark"
              className="block text-base font-semibold text-ink-primary"
            >
              Patokan Alamat <span className="text-red-600">*</span>
            </label>
            <input
              id="edit-landmark"
              type="text"
              maxLength={160}
              disabled={isSaving}
              value={form.addressLandmark}
              onChange={(e) => updateField('addressLandmark', e.target.value)}
              className={`${inputBaseClass} ${errors.addressLandmark ? 'border-red-500' : 'border-slate-300'}`}
            />
            {errors.addressLandmark && (
              <p className="text-sm font-medium text-red-600">{errors.addressLandmark}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="edit-whatsapp"
              className="block text-base font-semibold text-ink-primary"
            >
              Nomor WhatsApp <span className="text-red-600">*</span>
            </label>
            <input
              id="edit-whatsapp"
              type="tel"
              inputMode="tel"
              disabled={isSaving}
              value={form.whatsappInput}
              onChange={(e) => updateField('whatsappInput', e.target.value)}
              className={`${inputBaseClass} ${errors.whatsappInput ? 'border-red-500' : 'border-slate-300'}`}
            />
            {form.whatsappInput.trim().length > 0 && (
              <div
                className={[
                  'flex items-center gap-2 rounded-lg px-3 py-2 text-sm',
                  isWaValid
                    ? 'bg-status-approved-bg text-status-approved-text'
                    : 'bg-status-pending-bg text-status-pending-text',
                ].join(' ')}
              >
                {isWaValid ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  Format WhatsApp: <strong className="font-bold">{normalizedWa || '-'}</strong>
                </span>
              </div>
            )}
            {errors.whatsappInput && (
              <p className="text-sm font-medium text-red-600">{errors.whatsappInput}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-price"
                className="block text-base font-semibold text-ink-primary"
              >
                Kisaran Harga
              </label>
              <input
                id="edit-price"
                type="text"
                maxLength={60}
                disabled={isSaving}
                value={form.priceRange}
                onChange={(e) => updateField('priceRange', e.target.value)}
                placeholder="Opsional"
                className={`${inputBaseClass} ${errors.priceRange ? 'border-red-500' : 'border-slate-300'}`}
              />
              {errors.priceRange && (
                <p className="text-sm font-medium text-red-600">{errors.priceRange}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-hours"
                className="block text-base font-semibold text-ink-primary"
              >
                Jam Buka
              </label>
              <input
                id="edit-hours"
                type="text"
                maxLength={80}
                disabled={isSaving}
                value={form.openHours}
                onChange={(e) => updateField('openHours', e.target.value)}
                placeholder="Opsional"
                className={`${inputBaseClass} ${errors.openHours ? 'border-red-500' : 'border-slate-300'}`}
              />
              {errors.openHours && (
                <p className="text-sm font-medium text-red-600">{errors.openHours}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="edit-description"
                className="block text-base font-semibold text-ink-primary"
              >
                Deskripsi Singkat <span className="text-red-600">*</span>
              </label>
              <span className="text-xs font-semibold text-ink-secondary">
                {form.description.length} / 350
              </span>
            </div>
            <textarea
              id="edit-description"
              rows={4}
              maxLength={350}
              disabled={isSaving}
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              className={[
                'w-full rounded-xl border bg-surface px-3.5 py-3 text-base leading-relaxed text-ink-primary transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-slate-100',
                errors.description ? 'border-red-500' : 'border-slate-300',
              ].join(' ')}
            />
            {errors.description && (
              <p className="text-sm font-medium text-red-600">{errors.description}</p>
            )}
          </div>

          {/* Status Buka/Tutup & Layanan Jemput/Antar */}
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-canvas p-3.5">
            <p className="text-sm font-extrabold text-ink-primary">
              Status Toko &amp; Layanan Jemput/Antar
            </p>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-bold text-brand-700">
              <input
                type="checkbox"
                checked={form.isOpen}
                onChange={(e) => updateField('isOpen', e.target.checked)}
                className="h-5 w-5 accent-brand-600"
              />
              <span>Toko Sedang BUKA (menerima pesanan)</span>
            </label>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.supportsPickup}
                onChange={(e) => updateField('supportsPickup', e.target.checked)}
                className="h-5 w-5 accent-brand-600"
              />
              <span>Bisa Ambil Sendiri ke Toko</span>
            </label>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.supportsLocalDelivery}
                onChange={(e) => updateField('supportsLocalDelivery', e.target.checked)}
                className="h-5 w-5 accent-brand-600"
              />
              <span>Bisa Antar Ojek / Kurir Warga</span>
            </label>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.supportsCustomerCourier}
                onChange={(e) => updateField('supportsCustomerCourier', e.target.checked)}
                className="h-5 w-5 accent-brand-600"
              />
              <span>Terima Kirim Ojek Sendiri (GoSend/Grab)</span>
            </label>
          </div>

          {/* Unggah / Ganti QRIS Pembayaran Asli */}
          <div className="space-y-2 rounded-2xl border border-blue-200 bg-blue-50/40 p-3.5">
            <p className="flex items-center gap-1.5 text-sm font-extrabold text-ink-primary">
              <QrCode className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span>QRIS Pembayaran Asli Toko</span>
            </p>
            <input
              ref={qrisInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleQrisChange(e)}
              className="sr-only"
            />
            <div className="flex items-center gap-3">
              {qrisPreviewUrl && (
                <img
                  src={qrisPreviewUrl}
                  alt="Pratinjau QRIS"
                  className="h-16 w-16 shrink-0 rounded-xl border border-blue-200 bg-white object-contain p-1"
                />
              )}
              <Button
                variant="secondary"
                size="sm"
                disabled={isSaving || isCompressingQris}
                isLoading={isCompressingQris}
                onClick={() => qrisInputRef.current?.click()}
                leftIcon={
                  isCompressingQris ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <QrCode className="h-4 w-4 text-blue-700" />
                  )
                }
              >
                {qrisPreviewUrl ? 'Ganti Gambar QRIS' : 'Unggah QRIS Asli'}
              </Button>
            </div>
          </div>

          {/* Reset PIN Kelola Toko (Opsional) */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-merchant-pin"
              className="flex items-center gap-1.5 text-sm font-bold text-ink-primary"
            >
              <KeyRound className="h-4 w-4 text-brand-600" aria-hidden="true" />
              <span>Atur / Reset PIN Kelola Toko (6 Angka — Opsional)</span>
            </label>
            <input
              id="edit-merchant-pin"
              type="text"
              inputMode="numeric"
              maxLength={6}
              disabled={isSaving}
              value={form.newMerchantPin}
              onChange={(e) =>
                updateField('newMerchantPin', e.target.value.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="Kosongkan jika tidak ingin mengubah PIN"
              className={`${inputBaseClass} ${errors.newMerchantPin ? 'border-red-500' : 'border-slate-300'}`}
            />
            {errors.newMerchantPin && (
              <p className="text-sm font-medium text-red-600">{errors.newMerchantPin}</p>
            )}
          </div>
        </form>

        <div className="grid grid-cols-2 gap-3 border-t border-border-subtle bg-surface px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button variant="secondary" fullWidth disabled={isSaving} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form="edit-business-form"
            variant="primary"
            fullWidth
            isLoading={isSaving}
            disabled={isSaving || isCompressingPhoto || isCompressingQris}
            leftIcon={<Save className="h-5 w-5" aria-hidden="true" />}
          >
            {isSaving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </div>
      </div>
    </div>
  );
}
