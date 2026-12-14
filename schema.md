# Database & Storage Schema (Supabase PostgreSQL)
**Proyek:** Pasar & Jasa Warga  
**Instruksi:** Jalankan seluruh blok SQL di bawah ini secara berurutan pada **Supabase SQL Editor**.

---

## 1. Entity Relationship Ringkas

* `categories` (1) ──── (N) `businesses`
* Storage Bucket `umkm-images` menyimpan file WebP yang direferensikan melalui `businesses.image_url` dan `businesses.image_path`.

---

## 2. Full SQL Migration Script (Copy-Paste Ready)

```sql
-- ==========================================
-- 1. EXTENSIONS
-- ==========================================
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==========================================
-- 2. TABLES
-- ==========================================

-- Tabel Kategori UMKM & Jasa
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  icon TEXT NOT NULL DEFAULT 'store',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tabel Direktori Usaha Warga
CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 80),
  owner_name TEXT NOT NULL CHECK (char_length(trim(owner_name)) BETWEEN 2 AND 60),
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  rw TEXT NOT NULL CHECK (rw ~ '^[0-9]{2}$'),
  rt TEXT NOT NULL CHECK (rt ~ '^[0-9]{2}$'),
  address_landmark TEXT NOT NULL CHECK (char_length(trim(address_landmark)) BETWEEN 3 AND 160),
  whatsapp_number TEXT NOT NULL CHECK (whatsapp_number ~ '^62[0-9]{8,13}$'),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 5 AND 350),
  price_range TEXT CHECK (price_range IS NULL OR char_length(price_range) <= 60),
  open_hours TEXT CHECK (open_hours IS NULL OR char_length(open_hours) <= 80),
  image_url TEXT NOT NULL,
  image_path TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  wa_clicks INTEGER NOT NULL DEFAULT 0 CHECK (wa_clicks >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 3. INDEXES (Optimasi Filter Katalog & Admin)
-- ==========================================
CREATE INDEX IF NOT EXISTS idx_businesses_status_created
  ON public.businesses (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_businesses_category_id
  ON public.businesses (category_id);

CREATE INDEX IF NOT EXISTS idx_businesses_rw_rt
  ON public.businesses (rw, rt);

-- ==========================================
-- 4. TRIGGERS (Auto Update Timestamp)
-- ==========================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$ BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS trg_businesses_updated_at ON public.businesses;
CREATE TRIGGER trg_businesses_updated_at
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ==========================================
-- 5. RPC FUNCTION: SAFE ANALYTICS COUNTER
-- ==========================================
-- Memungkinkan publik mencatat klik WA tanpa memberi izin UPDATE ke tabel businesses
CREATE OR REPLACE FUNCTION public.increment_wa_clicks(target_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$ BEGIN UPDATE public.businesses SET wa_clicks = wa_clicks + 1 WHERE id = target_id AND status = 'approved'; END; $$;

-- ==========================================
-- 6. EXPLICIT GRANTS (Kompatibel Kebijakan Supabase 2026)
-- ==========================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON TABLE public.categories TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.categories TO authenticated;

GRANT SELECT, INSERT ON TABLE public.businesses TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.businesses TO authenticated;

GRANT EXECUTE ON FUNCTION public.increment_wa_clicks(UUID) TO anon, authenticated;

-- ==========================================
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;

-- Policies: categories
DROP POLICY IF EXISTS "categories_public_read" ON public.categories;
CREATE POLICY "categories_public_read"
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "categories_admin_write" ON public.categories;
CREATE POLICY "categories_admin_write"
  ON public.categories
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Policies: businesses
-- 1) Publik hanya boleh melihat usaha yang sudah disetujui (approved)
DROP POLICY IF EXISTS "businesses_public_read_approved" ON public.businesses;
CREATE POLICY "businesses_public_read_approved"
  ON public.businesses
  FOR SELECT
  TO anon
  USING (status = 'approved');

-- 2) Publik boleh mendaftarkan usaha baru, tetapi wajib status 'pending' & wa_clicks = 0
DROP POLICY IF EXISTS "businesses_public_insert_pending" ON public.businesses;
CREATE POLICY "businesses_public_insert_pending"
  ON public.businesses
  FOR INSERT
  TO anon
  WITH CHECK (status = 'pending' AND wa_clicks = 0);

-- 3) Admin (authenticated) memiliki akses penuh untuk moderasi, edit, dan hapus
DROP POLICY IF EXISTS "businesses_admin_all" ON public.businesses;
CREATE POLICY "businesses_admin_all"
  ON public.businesses
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- ==========================================
-- 8. STORAGE BUCKET & STORAGE RLS POLICIES
-- ==========================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'umkm-images',
  'umkm-images',
  true,
  524288, -- Batas maksimal server-side 512 KB (target kompresi client <= 150 KB)
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Publik & Admin boleh mengunggah gambar baru ke folder uploads/ (tanpa overwrite)
DROP POLICY IF EXISTS "umkm_images_public_upload" ON storage.objects;
CREATE POLICY "umkm_images_public_upload"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    bucket_id = 'umkm-images'
    AND (storage.foldername(name))[1] = 'uploads'
  );

-- Hanya Admin (authenticated) yang boleh melihat daftar internal, memperbarui, atau menghapus file
DROP POLICY IF EXISTS "umkm_images_admin_manage" ON storage.objects;
CREATE POLICY "umkm_images_admin_manage"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'umkm-images');

DROP POLICY IF EXISTS "umkm_images_admin_update" ON storage.objects;
CREATE POLICY "umkm_images_admin_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'umkm-images');
```

---

## 3. Seed Data Awal (Kategori Wajib)

Jalankan setelah migrasi utama agar form pendaftaran dan filter kategori langsung berfungsi:

```sql
INSERT INTO public.categories (name, slug, icon, sort_order) VALUES
  ('Kuliner & Jajanan', 'kuliner', 'utensils', 1),
  ('Jasa & Servis', 'jasa-servis', 'wrench', 2),
  ('Warung & Sembako', 'warung-sembako', 'shopping-basket', 3),
  ('Jahit & Fashion', 'jahit-fashion', 'scissors', 4),
  ('Kesehatan & Les', 'kesehatan-les', 'book-open', 5),
  ('Lainnya', 'lainnya', 'store', 6)
ON CONFLICT (slug) DO NOTHING;
```

---

## 4. TypeScript Definitions (`src/types/database.ts`)

```ts
export type BusinessStatus = 'pending' | 'approved' | 'rejected';

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string;
  sort_order: number;
  created_at: string;
}

export interface Business {
  id: string;
  slug: string;
  name: string;
  owner_name: string;
  category_id: string;
  rw: string;
  rt: string;
  address_landmark: string;
  whatsapp_number: string;
  description: string;
  price_range: string | null;
  open_hours: string | null;
  image_url: string;
  image_path: string;
  status: BusinessStatus;
  wa_clicks: number;
  created_at: string;
  updated_at: string;
  categories?: Pick<Category, 'id' | 'name' | 'slug' | 'icon'>;
}

export interface NewBusinessPayload {
  slug: string;
  name: string;
  owner_name: string;
  category_id: string;
  rw: string;
  rt: string;
  address_landmark: string;
  whatsapp_number: string;
  description: string;
  price_range: string | null;
  open_hours: string | null;
  image_url: string;
  image_path: string;
  status: 'pending';
  wa_clicks: 0;
}
```