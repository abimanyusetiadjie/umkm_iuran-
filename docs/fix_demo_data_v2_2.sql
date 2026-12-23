-- =============================================================================
-- PEMBENAHAN DATA & FOTO DEMO UMKM WARGA MERUYA UTARA (v2.2)
-- =============================================================================
-- Tujuan:
-- 1. Mengganti 4 foto toko demo yang sebelumnya tidak sesuai (sate/tirai/udang/sourdough)
--    dengan foto UMKM Indonesia autentik yang tersimpan ringan di /images/demo/*.jpg.
-- 2. Mengganti 3 menu generik (Nasi Ayam Bakar) pada toko Open PO "Kue Basah & Roti
--    Rumahan Bunda Sari" menjadi 4 menu Kue Basah & Snack Box asli mulai Rp 3.000/pcs.
--
-- Aman dijalankan berulang kali (idempotent).
-- =============================================================================

-- 1. Pembenahan Foto Toko Demo agar 100% Cocok dengan Jenis Usahanya
UPDATE public.businesses
SET image_url = '/images/demo/nasi-uduk.jpg',
    updated_at = now()
WHERE slug LIKE '%nasi-uduk%';

UPDATE public.businesses
SET image_url = '/images/demo/servis-ac.jpg',
    updated_at = now()
WHERE slug LIKE '%servis-ac%';

UPDATE public.businesses
SET image_url = '/images/demo/ayam-bakar.jpg',
    updated_at = now()
WHERE slug LIKE '%ayam-bakar%';

UPDATE public.businesses
SET image_url = '/images/demo/kue-basah.jpg',
    price_range = 'Mulai Rp 3.000 / pcs',
    is_open_po = true,
    po_schedule = COALESCE(NULLIF(trim(po_schedule), ''), 'Pengantaran Minggu Pagi · Tutup PO Sabtu 18.00'),
    po_quota = COALESCE(po_quota, 20),
    po_booked_count = GREATEST(COALESCE(po_booked_count, 0), 7),
    updated_at = now()
WHERE slug LIKE '%kue-basah%';

-- 2. Pembenahan Daftar Menu Toko Open PO "Kue Basah & Roti Rumahan Bunda Sari"
DO $$
DECLARE
  v_kue_biz RECORD;
BEGIN
  FOR v_kue_biz IN
    SELECT id FROM public.businesses WHERE slug LIKE '%kue-basah%'
  LOOP
    -- Hapus menu nasi kotak generik yang tidak sesuai jenis toko kue basah
    DELETE FROM public.business_items
    WHERE business_id = v_kue_biz.id
      AND (
        name ILIKE 'Paket Nasi Ayam Bakar%'
        OR name ILIKE 'Nasi Box Syukuran%'
        OR name ILIKE 'Es Teh Manis%'
      );

    -- Tambahkan 4 menu kue basah & snack box autentik (idempotent)
    IF NOT EXISTS (
      SELECT 1 FROM public.business_items
      WHERE business_id = v_kue_biz.id AND name = 'Donat Kentang Gula Halus'
    ) THEN
      INSERT INTO public.business_items (business_id, name, description, price, unit_label, is_available, sort_order)
      VALUES (
        v_kue_biz.id,
        'Donat Kentang Gula Halus',
        'Empuk lembut tanpa pengawet, taburan gula halus segar setiap pagi',
        3000,
        'pcs',
        true,
        1
      );
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.business_items
      WHERE business_id = v_kue_biz.id AND name = 'Lemper Ayam Bakar Daun Pisang'
    ) THEN
      INSERT INTO public.business_items (business_id, name, description, price, unit_label, is_available, sort_order)
      VALUES (
        v_kue_biz.id,
        'Lemper Ayam Bakar Daun Pisang',
        'Ketan pulen gurih isi suwiran ayam bumbu rempah, harum dibakar daun pisang',
        4000,
        'pcs',
        true,
        2
      );
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.business_items
      WHERE business_id = v_kue_biz.id AND name = 'Risoles Mayo Smoked Beef (Isi 5)'
    ) THEN
      INSERT INTO public.business_items (business_id, name, description, price, unit_label, is_available, sort_order)
      VALUES (
        v_kue_biz.id,
        'Risoles Mayo Smoked Beef (Isi 5)',
        'Kulit renyah isi daging asap, telur rebus, dan saus mayones lumer',
        15000,
        'kotak',
        true,
        3
      );
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.business_items
      WHERE business_id = v_kue_biz.id AND name = 'Snack Box Pengajian / Rapat RT (Isi 4)'
    ) THEN
      INSERT INTO public.business_items (business_id, name, description, price, unit_label, is_available, sort_order)
      VALUES (
        v_kue_biz.id,
        'Snack Box Pengajian / Rapat RT (Isi 4)',
        'Isi 3 kue basah pilihan + 1 air mineral gelas, cocok untuk acara warga',
        16000,
        'kotak',
        true,
        4
      );
    END IF;
  END LOOP;
END $$;
