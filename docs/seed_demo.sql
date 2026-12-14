-- =============================================================================
-- DATA PERCONTOHAN (SEED DEMO) — PASAR & JASA WARGA KELURAHAN MERUYA UTARA
-- Wilayah: Kelurahan Meruya Utara, Kec. Kembangan, Jakarta Barat 11620 (11 RW)
-- =============================================================================
-- PRASYARAT:
-- 1. Pastikan migrasi skema & seed kategori pada `schema.md` sudah dijalankan
--    di Supabase SQL Editor terlebih dahulu.
-- 2. Script ini aman dijalankan lebih dari sekali (idempotent via ON CONFLICT).
--
-- CARA MENGHAPUS DATA DEMO (SEBELUM / SESUDAH LATIHAN ATAU LIVE DEMO):
-- Jalankan perintah berikut di Supabase SQL Editor untuk membersihkan seluruh
-- data percontohan tanpa mengganggu data asli yang didaftarkan warga:
--
--   DELETE FROM public.businesses WHERE image_path LIKE 'seed/%';
--
-- =============================================================================

INSERT INTO public.businesses (
  slug,
  name,
  owner_name,
  category_id,
  rw,
  rt,
  address_landmark,
  whatsapp_number,
  description,
  price_range,
  open_hours,
  image_url,
  image_path,
  status,
  wa_clicks
)
VALUES
  -- 1. Kuliner & Jajanan (Approved) — RW 04 / RT 10 (Kawasan RPTRA Meruya Utara)
  (
    'warung-nasi-uduk-bu-siti-mu01',
    'Warung Nasi Uduk & Lontong Sayur Bu Siti',
    'Ibu Siti Aminah',
    (SELECT id FROM public.categories WHERE slug = 'kuliner'),
    '04',
    '10',
    'Jl. Mawar Putih, 50 meter dari RPTRA Meruya Utara, pagar hijau',
    '6281200000001',
    'Menyediakan nasi uduk Betawi, lontong sayur labu, semur jengkol, bihun goreng, dan aneka gorengan hangat setiap pagi. Terima pesanan sarapan rapat warga atau antar sekitar Meruya Utara.',
    'Mulai Rp 12.000',
    'Setiap hari, 05.30 - 11.00',
    'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&h=600&q=70&fm=webp',
    'seed/demo-1.webp',
    'approved',
    14
  ),

  -- 2. Jasa & Servis (Approved) — RW 03 / RT 09 (Kawasan Taman Aries / RPTRA Nusa Indah)
  (
    'servis-ac-mesin-cuci-pak-hendra-mu02',
    'Servis AC & Mesin Cuci Pak Hendra',
    'Bapak Hendra Wijaya',
    (SELECT id FROM public.categories WHERE slug = 'jasa-servis'),
    '03',
    '09',
    'Jl. Teknologi VIII, dekat RPTRA Nusa Indah & Taman Aries',
    '6281200000002',
    'Melayani cuci AC rutin, isi freon, bongkar pasang AC, serta perbaikan mesin cuci dan kulkas panggilan ke rumah area Meruya Utara, Taman Aries, dan Kavling DKI. Pengerjaan rapi dan bergaransi.',
    'Cuci AC mulai Rp 70.000',
    'Senin - Sabtu, 08.00 - 18.00',
    'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=800&h=600&q=70&fm=webp',
    'seed/demo-2.webp',
    'approved',
    9
  ),

  -- 3. Warung & Sembako (Approved) — RW 06 / RT 02 (Kawasan Jl. Aries Permai / Kantor Kelurahan)
  (
    'warung-sembako-berkah-aries-mu03',
    'Warung Sembako & Galon Berkah Aries',
    'Ibu Nurhayati',
    (SELECT id FROM public.categories WHERE slug = 'warung-sembako'),
    '06',
    '02',
    'Jl. Aries Permai dekat Kantor Kelurahan Meruya Utara',
    '6281200000003',
    'Sedia beras pulen, minyak goreng, telur ayam segar, gas LPG 3 kg & Bright Gas, serta air galon bermerek. Gratis antar galon dan gas untuk tetangga sekitar RW 03, RW 06, dan RW 09.',
    'Harga eceran warga',
    'Setiap hari, 06.30 - 21.00',
    'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&h=600&q=70&fm=webp',
    'seed/demo-3.webp',
    'approved',
    18
  ),

  -- 4. Jahit & Fashion (Approved) — RW 07 / RT 14 (Kawasan Taman Meruya Ilir / Jl. Topas)
  (
    'rumah-jahit-permak-mbak-rina-mu04',
    'Rumah Jahit & Permak Busana Mbak Rina',
    'Ibu Rina Kartika',
    (SELECT id FROM public.categories WHERE slug = 'jahit-fashion'),
    '07',
    '14',
    'Jl. Topas Taman Meruya Ilir, dekat Masjid Al-Ikhwan',
    '6281200000004',
    'Menerima jahit kebaya, gamis, seragam sekolah, kemeja batik, serta permak potong celana dan ganti resleting cepat. Jahitan halus dan bisa konsultasi ukuran atau model via WhatsApp.',
    'Permak mulai Rp 15.000',
    'Senin - Sabtu, 09.00 - 17.00',
    'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=800&h=600&q=70&fm=webp',
    'seed/demo-4.webp',
    'approved',
    7
  ),

  -- 5. Kesehatan & Les (Approved) — RW 10 / RT 05 (Kawasan Jl. Kecapi / RPTRA Kecapi 72)
  (
    'bimbel-calistung-sd-bu-dewi-mu05',
    'Bimbel Calistung & Matematika SD Bu Dewi',
    'Ibu Dewi Lestari, S.Pd',
    (SELECT id FROM public.categories WHERE slug = 'kesehatan-les'),
    '10',
    '05',
    'Jl. Kecapi II, 100 meter dari RPTRA Kecapi 72 Kavling DKI',
    '6281200000005',
    'Bimbingan belajar baca tulis hitung (Calistung) anak TK serta pendampingan PR Matematika dan Bahasa Inggris kelas 1–6 SD. Kelompok kecil maksimal 5 anak agar lebih fokus dan nyaman.',
    'Rp 175.000 / bulan',
    'Senin - Jumat, 14.00 - 17.30',
    'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=800&h=600&q=70&fm=webp',
    'seed/demo-5.webp',
    'approved',
    11
  ),

  -- 6. Kuliner & Jajanan (Approved) — RW 04 / RT 18 (Kawasan Jl. Safir Raya / Dekat SMPN 134)
  (
    'dapur-ayam-bakar-mas-agung-mu06',
    'Dapur Katering & Ayam Bakar Mas Agung',
    'Bapak Agung Pratama',
    (SELECT id FROM public.categories WHERE slug = 'kuliner'),
    '04',
    '18',
    'Jl. Safir Raya dekat SMPN 134 Jakarta & Polsek Kembangan',
    '6281200000006',
    'Ayam bakar madu dan ayam penyet sambal terasi dadakan dengan lalapan segar. Menerima pesanan nasi kotak untuk pengajian, arisan RT/RW, syukuran, dan kegiatan kelurahan mulai 15 porsi.',
    'Mulai Rp 20.000 / porsi',
    'Selasa - Minggu, 11.00 - 21.00',
    'https://images.unsplash.com/photo-1563379926898-05f4575a45d8?auto=format&fit=crop&w=800&h=600&q=70&fm=webp',
    'seed/demo-6.webp',
    'approved',
    6
  ),

  -- 7. DATA UJI MODERASI ADMIN (STATUS: pending) — RW 11 / RT 03 (Kawasan Kavling DKI / Penyelesaian Tomang)
  -- Gunakan data ini untuk mengetes tab "Menunggu" dan tombol "Setujui (ACC)" di /admin.
  (
    'kue-basah-roti-bunda-sari-mu07',
    'Kue Basah & Snack Box Jakpreneur Bunda Sari',
    'Ibu Sari Wulandari',
    (SELECT id FROM public.categories WHERE slug = 'kuliner'),
    '11',
    '03',
    'Jl. Penyelesaian Tomang II, Kavling DKI Meruya Utara, rumah kanopi putih',
    '6281200000007',
    'Produksi risoles mayo, lemper ayam, pastel, donat kentang, dan snack box binaan Jakpreneur Meruya Utara tanpa bahan pengawet. Cocok untuk pengajian, arisan, atau suguhan tamu.',
    'Mulai Rp 3.500 / pcs',
    'Setiap hari, 06.00 - 16.00',
    'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&h=600&q=70&fm=webp',
    'seed/demo-7.webp',
    'pending',
    0
  )
ON CONFLICT (slug) DO NOTHING;
