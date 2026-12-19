import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatRupiah } from '../../lib/commerce';
import {
  compressBusinessImage,
  generateUploadImagePath,
  type CompressedImageResult,
} from '../../lib/imageCompressor';
import { supabase, UMKM_IMAGES_BUCKET } from '../../lib/supabase';
import type { Business, BusinessItem } from '../../types/database';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';
import { SolarIcon } from '../ui/SolarIcon';

export interface AdminMenuHelperModalProps {
  business: Business | null;
  onClose: () => void;
}

/**
 * Modul Bantu Kelola Menu oleh Pengurus RT/RW (/admin) khusus untuk mendampingi
 * pelaku UMKM senior yang membutuhkan bantuan menginput daftar menu & foto produk.
 */
export function AdminMenuHelperModal({ business, onClose }: AdminMenuHelperModalProps) {
  const [items, setItems] = useState<BusinessItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [editingItem, setEditingItem] = useState<BusinessItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [unitLabel, setUnitLabel] = useState('porsi');
  const [description, setDescription] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [compressedPhoto, setCompressedPhoto] = useState<CompressedImageResult | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);

  const loadItems = useCallback(async (businessId: string) => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('business_items')
        .select('*')
        .eq('business_id', businessId)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

      if (error) throw new Error(error.message);
      setItems((data ?? []) as BusinessItem[]);
    } catch {
      toast.error('Gagal memuat daftar menu UMKM.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (business) {
      setShowForm(false);
      setEditingItem(null);
      void loadItems(business.id);
    }
  }, [business, loadItems]);

  useEffect(() => {
    return () => {
      if (photoPreview && photoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(photoPreview);
      }
    };
  }, [photoPreview]);

  const openForm = (item?: BusinessItem) => {
    setCompressedPhoto(null);
    if (item) {
      setEditingItem(item);
      setName(item.name);
      setPrice(String(item.price));
      setUnitLabel(item.unit_label);
      setDescription(item.description ?? '');
      setIsAvailable(item.is_available);
      setPhotoPreview(item.image_url ?? null);
    } else {
      setEditingItem(null);
      setName('');
      setPrice('');
      setUnitLabel('porsi');
      setDescription('');
      setIsAvailable(true);
      setPhotoPreview(null);
    }
    setShowForm(true);
  };

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsCompressing(true);
    try {
      const result = await compressBusinessImage(file);
      const nextUrl = URL.createObjectURL(result.file);
      setPhotoPreview((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setCompressedPhoto(result);
      toast.success(`Foto menu siap (${result.compressedSizeKB} KB)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengompres foto menu.');
    } finally {
      setIsCompressing(false);
    }
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!business || isSaving || isCompressing) return;

    const cleanName = name.trim();
    const numericPrice = Number.parseInt(price.replace(/\D/g, ''), 10);
    if (cleanName.length < 2) {
      toast.error('Nama menu minimal 2 karakter.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      toast.error('Isi harga menu yang valid.');
      return;
    }

    setIsSaving(true);
    let uploadedPath: string | null = null;
    try {
      let imageUrl = editingItem?.image_url ?? null;
      let imagePath = editingItem?.image_path ?? null;

      if (compressedPhoto) {
        const path = generateUploadImagePath(compressedPhoto.file.type, 'item');
        const { error: uploadErr } = await supabase.storage
          .from(UMKM_IMAGES_BUCKET)
          .upload(path, compressedPhoto.file, {
            cacheControl: '3600',
            contentType: compressedPhoto.file.type,
          });
        if (uploadErr) throw new Error('Gagal mengunggah foto menu.');
        uploadedPath = path;
        const { data: urlData } = supabase.storage.from(UMKM_IMAGES_BUCKET).getPublicUrl(path);
        imageUrl = urlData.publicUrl;
        imagePath = path;
      }

      const payload = {
        business_id: business.id,
        name: cleanName,
        price: numericPrice,
        unit_label: unitLabel.trim() || 'porsi',
        description: description.trim() || null,
        is_available: isAvailable,
        image_url: imageUrl,
        image_path: imagePath,
        updated_at: new Date().toISOString(),
      };

      if (editingItem) {
        const { error } = await supabase
          .from('business_items')
          .update(payload)
          .eq('id', editingItem.id);
        if (error) throw new Error(error.message);
        if (
          uploadedPath &&
          editingItem.image_path &&
          editingItem.image_path.startsWith('uploads/')
        ) {
          await supabase.storage.from(UMKM_IMAGES_BUCKET).remove([editingItem.image_path]);
        }
        toast.success('Menu UMKM berhasil diperbarui!');
      } else {
        const { error } = await supabase.from('business_items').insert({
          ...payload,
          sort_order: items.length + 1,
        });
        if (error) throw new Error(error.message);
        toast.success('Menu baru berhasil ditambahkan untuk UMKM ini!');
      }

      setShowForm(false);
      await loadItems(business.id);
    } catch (err) {
      if (uploadedPath) {
        await supabase.storage.from(UMKM_IMAGES_BUCKET).remove([uploadedPath]);
      }
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan menu.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleAvailable = async (item: BusinessItem) => {
    if (!business) return;
    try {
      const { error } = await supabase
        .from('business_items')
        .update({ is_available: !item.is_available, updated_at: new Date().toISOString() })
        .eq('id', item.id);
      if (error) throw new Error(error.message);
      await loadItems(business.id);
    } catch {
      toast.error('Gagal mengubah status ketersediaan menu.');
    }
  };

  const handleDelete = async (item: BusinessItem) => {
    if (!business) return;
    if (!window.confirm(`Hapus menu "${item.name}" dari ${business.name}?`)) return;
    try {
      if (item.image_path && item.image_path.startsWith('uploads/')) {
        await supabase.storage.from(UMKM_IMAGES_BUCKET).remove([item.image_path]);
      }
      const { error } = await supabase.from('business_items').delete().eq('id', item.id);
      if (error) throw new Error(error.message);
      toast.success(`Menu "${item.name}" dihapus.`);
      await loadItems(business.id);
    } catch {
      toast.error('Gagal menghapus menu.');
    }
  };

  return (
    <BottomSheet
      isOpen={Boolean(business)}
      onClose={onClose}
      title={business ? `Bantu Menu: ${business.name}` : 'Kelola Menu UMKM'}
      description="Pendampingan pengurus RT/RW untuk membantu pedagang mengelola produk & harga."
      footer={
        showForm ? (
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="secondary"
              fullWidth
              disabled={isSaving}
              onClick={() => setShowForm(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="admin-menu-helper-form"
              variant="primary"
              fullWidth
              isLoading={isSaving}
              disabled={isSaving || isCompressing}
            >
              Simpan Menu
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="primary"
            fullWidth
            onClick={() => openForm()}
            leftIcon={<Plus className="h-5 w-5" aria-hidden="true" />}
          >
            Tambah Menu untuk Toko Ini
          </Button>
        )
      }
    >
      {showForm ? (
        <form
          id="admin-menu-helper-form"
          onSubmit={(e) => void handleSave(e)}
          className="space-y-3.5"
        >
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handlePhotoChange(e)}
            className="sr-only"
          />
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-canvas p-2.5">
            {photoPreview ? (
              <img
                src={photoPreview}
                alt="Pratinjau menu"
                className="h-16 w-16 shrink-0 rounded-xl bg-slate-100 object-cover"
              />
            ) : (
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-400">
                <SolarIcon name="gallery-bold-duotone" size={24} />
              </span>
            )}
            <button
              type="button"
              disabled={isCompressing || isSaving}
              onClick={() => photoInputRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-surface px-3 text-xs font-bold text-ink-primary hover:bg-slate-50 cursor-pointer"
            >
              {isCompressing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4 text-brand-600" />
              )}
              <span>{isCompressing ? 'Mengompres...' : photoPreview ? 'Ganti Foto' : 'Upload Foto'}</span>
            </button>
          </div>

          <div className="space-y-1">
            <label className="block text-sm font-bold text-ink-primary">Nama Menu / Jasa *</label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Nasi Uduk Komplit"
              className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-sm font-bold text-ink-primary">Harga (Rp) *</label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
                placeholder="15000"
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-sm font-bold text-ink-primary">Satuan</label>
              <input
                type="text"
                maxLength={24}
                value={unitLabel}
                onChange={(e) => setUnitLabel(e.target.value)}
                placeholder="porsi / unit"
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-sm font-bold text-ink-primary">Deskripsi (Opsional)</label>
            <textarea
              rows={2}
              maxLength={180}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detail lauk, porsi, atau layanan..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
            />
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-bold">
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => setIsAvailable(e.target.checked)}
              className="h-5 w-5 accent-brand-600"
            />
            <span>Menu tersedia untuk dipesan</span>
          </label>
        </form>
      ) : isLoading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-canvas p-6 text-center text-sm text-slate-600">
          Toko ini belum memiliki daftar menu. Klik tombol di bawah untuk membantu menambahkan menu
          pertamanya.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-surface p-3"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.name}
                    className="h-12 w-12 shrink-0 rounded-xl bg-slate-100 object-cover"
                  />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                    <SolarIcon name="gallery-bold-duotone" size={20} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold text-ink-primary">{item.name}</p>
                  <p className="text-xs font-bold text-brand-700 tabular-nums">
                    {formatRupiah(item.price)} / {item.unit_label}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleToggleAvailable(item)}
                  className={`min-h-9 rounded-lg px-2 text-xs font-bold cursor-pointer ${
                    item.is_available
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {item.is_available ? 'Ada' : 'Habis'}
                </button>
                <button
                  type="button"
                  onClick={() => openForm(item)}
                  aria-label={`Edit ${item.name}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-ink-primary hover:bg-slate-50 cursor-pointer"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item)}
                  aria-label={`Hapus ${item.name}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </BottomSheet>
  );
}
