-- =============================================================================
-- SKRIP PEMBERSIHAN DATA DEMO HARI-H PELUNCURAN — KELURAHAN MERUYA UTARA
-- =============================================================================
-- Jalankan skrip ini di Supabase SQL Editor HANYA ketika seluruh demo/presentasi
-- selesai dan aplikasi siap diisi oleh pelaku UMKM asli Kelurahan Meruya Utara.
--
-- Yang dihapus (hanya data contoh `dm01` s/d `dm07`, UMKM asli TETAP AMAN):
-- 1. Seluruh pesanan demo yang terkait dengan toko contoh (`-dm01` s/d `-dm07`).
-- 2. Seluruh toko contoh (`slug LIKE '%-dm0%'` atau `image_path LIKE 'seed/%'`),
--    termasuk menu, ulasan, dan PIN contohnya (otomatis terhapus via ON DELETE CASCADE).
-- =============================================================================

DELETE FROM public.orders
WHERE business_id IN (
  SELECT id FROM public.businesses
  WHERE slug ~ '-dm0[0-9]$' OR image_path LIKE 'seed/%'
);

DELETE FROM public.businesses
WHERE slug ~ '-dm0[0-9]$' OR image_path LIKE 'seed/%';
