-- =============================================================================
-- SKEMA UMKM WARGA COMMERCE — KELURAHAN MERUYA UTARA (100% FOKUS UMKM)
-- =============================================================================
-- Fitur yang diaktifkan oleh skema ini:
-- 1. Status Buka/Tutup Toko real-time (`is_open`), QRIS Pembayaran Asli UMKM
--    (`qris_image_url`), estimasi waktu siap, serta opsi layanan Jemput & Antar.
-- 2. Katalog Produk / Menu / Jasa per UMKM (`business_items`).
-- 3. Tarif Pengantaran / Ojek Warga dinamis berbasis jarak zona RW Meruya Utara
--    (`delivery_tariffs` — Satu RW / RW Tetangga / Lintas Wilayah).
-- 4. Alur Pesanan Lengkap (`orders` & `order_items`):
--    - Ambil Sendiri ke Toko (`pickup`, Rp 0)
--    - Antar Ojek / Kurir Warga (`local_delivery`, tarif otomatis sesuai zona RW)
--    - Kirim Ojek Sendiri / GoSend / Grab (`customer_courier`, Rp 0 di toko)
--    - Pembayaran Tunai (COD) atau QRIS Asli Toko (+ bukti transfer)
-- 5. Akses Kelola Toko untuk Pemilik UMKM (`business_merchant_access`, PIN 6 digit
--    diamankan RLS + RPC SECURITY DEFINER, tidak pernah bocor ke publik).
--
-- CARA MENJALANKAN:
-- Tempel seluruh isi file ini ke Supabase Dashboard -> SQL Editor -> Run.
-- Skrip ini 100% idempoten (aman dijalankan ulang tanpa menghapus data UMKM lama).
-- =============================================================================

-- 1. PERLUASAN TABEL `businesses`
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS is_open BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS qris_image_url TEXT,
  ADD COLUMN IF NOT EXISTS qris_image_path TEXT,
  ADD COLUMN IF NOT EXISTS supports_pickup BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS supports_local_delivery BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS supports_customer_courier BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS estimated_prep_minutes INTEGER NOT NULL DEFAULT 15;

-- 2. VAULT PIN PEMILIK TOKO (PRIVAT — TIDAK BOLEH DIBACA ROLE `anon`)
CREATE TABLE IF NOT EXISTS public.business_merchant_access (
  business_id UUID PRIMARY KEY REFERENCES public.businesses(id) ON DELETE CASCADE,
  pin_code TEXT NOT NULL CHECK (pin_code ~ '^[0-9]{6}$'),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.business_merchant_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_merchant_access FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_merchant_access TO authenticated;

DROP POLICY IF EXISTS "Admin kelola PIN toko" ON public.business_merchant_access;
CREATE POLICY "Admin kelola PIN toko"
  ON public.business_merchant_access
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 3. KATALOG MENU / PRODUK / JASA PER UMKM
CREATE TABLE IF NOT EXISTS public.business_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 80),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 180),
  price INTEGER NOT NULL CHECK (price >= 0 AND price <= 50000000),
  unit_label TEXT NOT NULL DEFAULT 'porsi' CHECK (char_length(trim(unit_label)) BETWEEN 1 AND 24),
  image_url TEXT,
  image_path TEXT,
  is_available BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_items_business_id
  ON public.business_items (business_id, sort_order, created_at);

ALTER TABLE public.business_items ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.business_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_items TO authenticated;

DROP POLICY IF EXISTS "Publik baca menu UMKM tayang" ON public.business_items;
CREATE POLICY "Publik baca menu UMKM tayang"
  ON public.business_items
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_items.business_id
        AND b.status = 'approved'
    )
  );

DROP POLICY IF EXISTS "Admin kelola semua menu UMKM" ON public.business_items;
CREATE POLICY "Admin kelola semua menu UMKM"
  ON public.business_items
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 4. TARIF ANTAR / OJEK WARGA MERUYA UTARA (BERBASIS ZONA JARAK RW)
CREATE TABLE IF NOT EXISTS public.delivery_tariffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_code TEXT UNIQUE NOT NULL,
  zone_name TEXT NOT NULL,
  description TEXT NOT NULL,
  min_rw_diff INTEGER NOT NULL DEFAULT 0,
  max_rw_diff INTEGER NOT NULL DEFAULT 0,
  fee INTEGER NOT NULL CHECK (fee >= 0 AND fee <= 500000),
  estimated_minutes INTEGER NOT NULL DEFAULT 15,
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.delivery_tariffs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.delivery_tariffs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.delivery_tariffs TO authenticated;

DROP POLICY IF EXISTS "Publik baca tarif antar aktif" ON public.delivery_tariffs;
CREATE POLICY "Publik baca tarif antar aktif"
  ON public.delivery_tariffs
  FOR SELECT
  TO anon
  USING (is_active = true);

DROP POLICY IF EXISTS "Admin kelola tarif antar" ON public.delivery_tariffs;
CREATE POLICY "Admin kelola tarif antar"
  ON public.delivery_tariffs
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Seed 3 zona tarif default Meruya Utara (aman dijalankan ulang)
INSERT INTO public.delivery_tariffs (
  zone_code, zone_name, description, min_rw_diff, max_rw_diff, fee, estimated_minutes, is_active
)
VALUES
  (
    'same_rw',
    'Zona 1 · Satu RW (Tetangga Dekat)',
    'Lokasi pembeli berada di RW yang sama dengan toko/warung.',
    0, 0, 3000, 15, true
  ),
  (
    'nearby_rw',
    'Zona 2 · RW Tetangga (Jarak Sedang)',
    'Antar lintas 1 sampai 3 RW di wilayah Kelurahan Meruya Utara.',
    1, 3, 5000, 25, true
  ),
  (
    'far_rw',
    'Zona 3 · Lintas Wilayah Meruya Utara',
    'Antar lintas 4 RW atau lebih di wilayah Kelurahan Meruya Utara.',
    4, 20, 8000, 35, true
  )
ON CONFLICT (zone_code) DO NOTHING;

-- 5. TABEL PESANAN (`orders`) & DETAIL ITEM (`order_items`)
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code TEXT UNIQUE NOT NULL,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL CHECK (char_length(trim(customer_name)) BETWEEN 2 AND 80),
  customer_whatsapp TEXT NOT NULL CHECK (customer_whatsapp ~ '^62[0-9]{8,13}$'),
  fulfillment_type TEXT NOT NULL CHECK (fulfillment_type IN ('pickup', 'local_delivery', 'customer_courier')),
  delivery_rw TEXT,
  delivery_rt TEXT,
  delivery_address TEXT,
  courier_note TEXT,
  delivery_zone_name TEXT,
  delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  subtotal INTEGER NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  total_amount INTEGER NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'qris')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'pending_verification', 'paid')),
  payment_proof_url TEXT,
  payment_proof_path TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'preparing', 'ready_or_delivering', 'completed', 'cancelled')),
  customer_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_business_created
  ON public.orders (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_code
  ON public.orders (order_code);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  business_item_id UUID REFERENCES public.business_items(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 100),
  line_total INTEGER NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON public.order_items (order_id);

-- PRIVACY-BY-DESIGN RLS: Publik (`anon`) dilarang membaca daftar pesanan orang lain!
-- Pelanggan hanya bisa membuat pesanan via RPC `create_public_order` dan melacak via `get_order_by_code`.
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.orders FROM anon;
REVOKE ALL ON public.order_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_items TO authenticated;

DROP POLICY IF EXISTS "Admin kelola semua pesanan" ON public.orders;
CREATE POLICY "Admin kelola semua pesanan"
  ON public.orders
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admin kelola semua item pesanan" ON public.order_items;
CREATE POLICY "Admin kelola semua item pesanan"
  ON public.order_items
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- =============================================================================
-- 6. FUNGSI RPC AMAN (SECURITY DEFINER) UNTUK PELANGGAN & PEMILIK UMKM
-- =============================================================================

-- 6A. Setup PIN Awal & Menu Awal saat pendaftaran mandiri (/daftar)
CREATE OR REPLACE FUNCTION public.set_initial_business_setup(
  p_slug TEXT,
  p_whatsapp TEXT,
  p_pin TEXT,
  p_items JSONB DEFAULT '[]'::JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_business_id UUID;
  v_item JSONB;
  v_sort INTEGER := 0;
BEGIN
  IF p_pin IS NULL OR p_pin !~ '^[0-9]{6}$' THEN
    RAISE EXCEPTION 'PIN toko wajib 6 angka.';
  END IF;

  SELECT id INTO v_business_id
  FROM public.businesses
  WHERE slug = p_slug
    AND whatsapp_number = p_whatsapp
  LIMIT 1;

  IF v_business_id IS NULL THEN
    RETURN false;
  END IF;

  -- Hanya boleh diset jika belum memiliki PIN sebelumnya
  IF EXISTS (SELECT 1 FROM public.business_merchant_access WHERE business_id = v_business_id) THEN
    RETURN false;
  END IF;

  INSERT INTO public.business_merchant_access (business_id, pin_code)
  VALUES (v_business_id, p_pin);

  IF jsonb_typeof(p_items) = 'array' THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      IF char_length(trim(COALESCE(v_item->>'name', ''))) >= 2
         AND COALESCE((v_item->>'price')::INTEGER, 0) >= 0 THEN
        INSERT INTO public.business_items (
          business_id, name, description, price, unit_label, is_available, sort_order
        ) VALUES (
          v_business_id,
          left(trim(v_item->>'name'), 80),
          NULLIF(left(trim(COALESCE(v_item->>'description', '')), 180), ''),
          GREATEST(0, COALESCE((v_item->>'price')::INTEGER, 0)),
          COALESCE(NULLIF(left(trim(COALESCE(v_item->>'unit_label', 'porsi')), 24), ''), 'porsi'),
          true,
          v_sort
        );
        v_sort := v_sort + 1;
      END IF;
    END LOOP;
  END IF;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_initial_business_setup(TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;

-- 6B. Buat Pesanan Pelanggan Publik (Validasi Harga & Tarif Ongkir di Server!)
CREATE OR REPLACE FUNCTION public.create_public_order(
  p_business_id UUID,
  p_customer_name TEXT,
  p_customer_whatsapp TEXT,
  p_fulfillment_type TEXT,
  p_delivery_rw TEXT DEFAULT NULL,
  p_delivery_rt TEXT DEFAULT NULL,
  p_delivery_address TEXT DEFAULT NULL,
  p_courier_note TEXT DEFAULT NULL,
  p_payment_method TEXT DEFAULT 'cash',
  p_payment_proof_url TEXT DEFAULT NULL,
  p_payment_proof_path TEXT DEFAULT NULL,
  p_customer_note TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_biz RECORD;
  v_tariff RECORD;
  v_rw_diff INTEGER := 0;
  v_delivery_fee INTEGER := 0;
  v_zone_name TEXT := NULL;
  v_subtotal INTEGER := 0;
  v_total INTEGER := 0;
  v_order_id UUID;
  v_order_code TEXT;
  v_item_input JSONB;
  v_db_item RECORD;
  v_qty INTEGER;
  v_line_total INTEGER;
  v_payment_status TEXT := 'unpaid';
  v_items_count INTEGER := 0;
BEGIN
  SELECT * INTO v_biz
  FROM public.businesses
  WHERE id = p_business_id AND status = 'approved';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Toko UMKM tidak ditemukan atau belum tayang.';
  END IF;

  IF NOT COALESCE(v_biz.is_open, true) THEN
    RAISE EXCEPTION 'Maaf, toko ini sedang TUTUP untuk sementara.';
  END IF;

  IF p_fulfillment_type NOT IN ('pickup', 'local_delivery', 'customer_courier') THEN
    RAISE EXCEPTION 'Metode pengambilan/pengantaran tidak valid.';
  END IF;

  IF p_fulfillment_type = 'pickup' AND NOT COALESCE(v_biz.supports_pickup, true) THEN
    RAISE EXCEPTION 'Toko ini tidak melayani ambil sendiri.';
  END IF;

  IF p_fulfillment_type = 'local_delivery' AND NOT COALESCE(v_biz.supports_local_delivery, true) THEN
    RAISE EXCEPTION 'Toko ini belum melayani antar ojek warga.';
  END IF;

  IF p_fulfillment_type = 'customer_courier' AND NOT COALESCE(v_biz.supports_customer_courier, true) THEN
    RAISE EXCEPTION 'Toko ini tidak melayani jemput ojek sendiri.';
  END IF;

  IF p_payment_method NOT IN ('cash', 'qris') THEN
    RAISE EXCEPTION 'Metode pembayaran tidak valid.';
  END IF;

  -- Hitung tarif antar resmi dari tabel `delivery_tariffs` bila memilih Ojek/Kurir Warga
  IF p_fulfillment_type = 'local_delivery' THEN
    IF p_delivery_rw IS NULL OR p_delivery_rw !~ '^[0-9]{2}$' THEN
      RAISE EXCEPTION 'Pilih RW tujuan pengantaran terlebih dahulu.';
    END IF;
    IF p_delivery_address IS NULL OR char_length(trim(p_delivery_address)) < 3 THEN
      RAISE EXCEPTION 'Isi alamat/patokan rumah tujuan pengantaran.';
    END IF;

    v_rw_diff := ABS(COALESCE(NULLIF(regexp_replace(v_biz.rw, '\D', '', 'g'), '')::INTEGER, 1)
                   - COALESCE(NULLIF(regexp_replace(p_delivery_rw, '\D', '', 'g'), '')::INTEGER, 1));

    SELECT zone_name, fee INTO v_tariff
    FROM public.delivery_tariffs
    WHERE is_active = true
      AND v_rw_diff >= min_rw_diff
      AND v_rw_diff <= max_rw_diff
    ORDER BY min_rw_diff ASC
    LIMIT 1;

    IF FOUND THEN
      v_delivery_fee := v_tariff.fee;
      v_zone_name := v_tariff.zone_name;
    ELSE
      v_delivery_fee := 5000;
      v_zone_name := 'Tarif Antar Warga';
    END IF;
  ELSIF p_fulfillment_type = 'pickup' THEN
    v_delivery_fee := 0;
    v_zone_name := 'Ambil Sendiri ke Toko (Gratis)';
  ELSE
    v_delivery_fee := 0;
    v_zone_name := 'Kirim Ojek Sendiri ke Toko (Ongkir bayar ke ojek)';
  END IF;

  -- Validasi & hitung subtotal item dari harga asli server
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Keranjang pesanan masih kosong.';
  END IF;

  -- Buat kode pesanan unik mudah dibaca (MU-XXXX)
  LOOP
    v_order_code := 'MU-' || lpad((floor(random() * 9000) + 1000)::TEXT, 4, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.orders WHERE order_code = v_order_code);
  END LOOP;

  IF p_payment_method = 'qris' AND p_payment_proof_url IS NOT NULL AND char_length(trim(p_payment_proof_url)) > 0 THEN
    v_payment_status := 'pending_verification';
  END IF;

  INSERT INTO public.orders (
    order_code, business_id, customer_name, customer_whatsapp,
    fulfillment_type, delivery_rw, delivery_rt, delivery_address, courier_note,
    delivery_zone_name, delivery_fee, subtotal, total_amount,
    payment_method, payment_status, payment_proof_url, payment_proof_path,
    status, customer_note
  ) VALUES (
    v_order_code, p_business_id, left(trim(p_customer_name), 80), p_customer_whatsapp,
    p_fulfillment_type, NULLIF(trim(COALESCE(p_delivery_rw, '')), ''),
    NULLIF(trim(COALESCE(p_delivery_rt, '')), ''),
    NULLIF(left(trim(COALESCE(p_delivery_address, '')), 200), ''),
    NULLIF(left(trim(COALESCE(p_courier_note, '')), 200), ''),
    v_zone_name, v_delivery_fee, 0, v_delivery_fee,
    p_payment_method, v_payment_status,
    NULLIF(trim(COALESCE(p_payment_proof_url, '')), ''),
    NULLIF(trim(COALESCE(p_payment_proof_path, '')), ''),
    'pending',
    NULLIF(left(trim(COALESCE(p_customer_note, '')), 250), '')
  )
  RETURNING id INTO v_order_id;

  FOR v_item_input IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := GREATEST(1, LEAST(99, COALESCE((v_item_input->>'quantity')::INTEGER, 1)));

    SELECT * INTO v_db_item
    FROM public.business_items
    WHERE id = (v_item_input->>'item_id')::UUID
      AND business_id = p_business_id
      AND is_available = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Salah satu produk di keranjang sedang habis atau tidak tersedia.';
    END IF;

    v_line_total := v_db_item.price * v_qty;
    v_subtotal := v_subtotal + v_line_total;
    v_items_count := v_items_count + 1;

    INSERT INTO public.order_items (
      order_id, business_item_id, item_name, unit_price, quantity, line_total
    ) VALUES (
      v_order_id, v_db_item.id, v_db_item.name, v_db_item.price, v_qty, v_line_total
    );
  END LOOP;

  IF v_items_count = 0 THEN
    RAISE EXCEPTION 'Minimal 1 produk wajib dipilih.';
  END IF;

  v_total := v_subtotal + v_delivery_fee;

  UPDATE public.orders
  SET subtotal = v_subtotal,
      total_amount = v_total,
      updated_at = now()
  WHERE id = v_order_id;

  -- Tambah statistik peminat usaha
  UPDATE public.businesses
  SET wa_clicks = wa_clicks + 1
  WHERE id = p_business_id;

  RETURN public.get_order_by_code(v_order_code);
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_public_order(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB
) TO anon, authenticated;

-- 6C. Lacak Status Pesanan Berdasarkan Kode Pesanan (Privat per Kode)
CREATE OR REPLACE FUNCTION public.get_order_by_code(p_order_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_code TEXT := upper(trim(COALESCE(p_order_code, '')));
  v_result JSONB;
BEGIN
  IF v_clean_code = '' THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'id', o.id,
    'order_code', o.order_code,
    'business_id', o.business_id,
    'customer_name', o.customer_name,
    'customer_whatsapp', o.customer_whatsapp,
    'fulfillment_type', o.fulfillment_type,
    'delivery_rw', o.delivery_rw,
    'delivery_rt', o.delivery_rt,
    'delivery_address', o.delivery_address,
    'courier_note', o.courier_note,
    'delivery_zone_name', o.delivery_zone_name,
    'delivery_fee', o.delivery_fee,
    'subtotal', o.subtotal,
    'total_amount', o.total_amount,
    'payment_method', o.payment_method,
    'payment_status', o.payment_status,
    'payment_proof_url', o.payment_proof_url,
    'status', o.status,
    'customer_note', o.customer_note,
    'created_at', o.created_at,
    'updated_at', o.updated_at,
    'business', jsonb_build_object(
      'id', b.id,
      'slug', b.slug,
      'name', b.name,
      'owner_name', b.owner_name,
      'rw', b.rw,
      'rt', b.rt,
      'address_landmark', b.address_landmark,
      'whatsapp_number', b.whatsapp_number,
      'qris_image_url', b.qris_image_url,
      'estimated_prep_minutes', COALESCE(b.estimated_prep_minutes, 15),
      'is_open', COALESCE(b.is_open, true)
    ),
    'items', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', oi.id,
            'business_item_id', oi.business_item_id,
            'item_name', oi.item_name,
            'unit_price', oi.unit_price,
            'quantity', oi.quantity,
            'line_total', oi.line_total
          )
          ORDER BY oi.id
        )
        FROM public.order_items oi
        WHERE oi.order_id = o.id
      ),
      '[]'::JSONB
    )
  ) INTO v_result
  FROM public.orders o
  JOIN public.businesses b ON b.id = o.business_id
  WHERE upper(o.order_code) = v_clean_code
  LIMIT 1;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_order_by_code(TEXT) TO anon, authenticated;

-- 6D. Unggah / Perbarui Bukti Bayar QRIS dari Halaman Lacak Pesanan
CREATE OR REPLACE FUNCTION public.submit_order_payment_proof(
  p_order_code TEXT,
  p_proof_url TEXT,
  p_proof_path TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.orders
  SET payment_proof_url = p_proof_url,
      payment_proof_path = p_proof_path,
      payment_status = CASE WHEN payment_status = 'paid' THEN 'paid' ELSE 'pending_verification' END,
      updated_at = now()
  WHERE upper(order_code) = upper(trim(p_order_code))
    AND status NOT IN ('cancelled');

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_order_payment_proof(TEXT, TEXT, TEXT) TO anon, authenticated;

-- 6E. Autentikasi Pemilik Toko (/toko) Menggunakan No. WA + PIN 6 Angka
CREATE OR REPLACE FUNCTION public.merchant_authenticate(
  p_whatsapp TEXT,
  p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'id', b.id,
    'slug', b.slug,
    'name', b.name,
    'owner_name', b.owner_name,
    'rw', b.rw,
    'rt', b.rt,
    'address_landmark', b.address_landmark,
    'whatsapp_number', b.whatsapp_number,
    'open_hours', b.open_hours,
    'image_url', b.image_url,
    'status', b.status,
    'is_open', COALESCE(b.is_open, true),
    'qris_image_url', b.qris_image_url,
    'qris_image_path', b.qris_image_path,
    'supports_pickup', COALESCE(b.supports_pickup, true),
    'supports_local_delivery', COALESCE(b.supports_local_delivery, true),
    'supports_customer_courier', COALESCE(b.supports_customer_courier, true),
    'estimated_prep_minutes', COALESCE(b.estimated_prep_minutes, 15)
  ) INTO v_result
  FROM public.businesses b
  JOIN public.business_merchant_access a ON a.business_id = b.id
  WHERE b.whatsapp_number = trim(p_whatsapp)
    AND a.pin_code = trim(p_pin)
  ORDER BY b.created_at DESC
  LIMIT 1;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_authenticate(TEXT, TEXT) TO anon, authenticated;

-- 6F. Pemilik Toko: Update Buka/Tutup, Layanan Jemput/Antar, Estimasi & QRIS Asli
CREATE OR REPLACE FUNCTION public.merchant_update_store_settings(
  p_business_id UUID,
  p_pin TEXT,
  p_is_open BOOLEAN,
  p_supports_pickup BOOLEAN,
  p_supports_local_delivery BOOLEAN,
  p_supports_customer_courier BOOLEAN,
  p_estimated_prep_minutes INTEGER,
  p_open_hours TEXT DEFAULT NULL,
  p_qris_image_url TEXT DEFAULT NULL,
  p_qris_image_path TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.business_merchant_access
    WHERE business_id = p_business_id AND pin_code = trim(p_pin)
  ) THEN
    RAISE EXCEPTION 'PIN toko tidak valid.';
  END IF;

  UPDATE public.businesses
  SET is_open = p_is_open,
      supports_pickup = p_supports_pickup,
      supports_local_delivery = p_supports_local_delivery,
      supports_customer_courier = p_supports_customer_courier,
      estimated_prep_minutes = GREATEST(5, LEAST(180, COALESCE(p_estimated_prep_minutes, 15))),
      open_hours = COALESCE(NULLIF(trim(COALESCE(p_open_hours, '')), ''), open_hours),
      qris_image_url = COALESCE(p_qris_image_url, qris_image_url),
      qris_image_path = COALESCE(p_qris_image_path, qris_image_path),
      updated_at = now()
  WHERE id = p_business_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_update_store_settings(
  UUID, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, INTEGER, TEXT, TEXT, TEXT
) TO anon, authenticated;

-- 6G. Pemilik Toko: Tambah / Edit Menu Produk
CREATE OR REPLACE FUNCTION public.merchant_upsert_item(
  p_business_id UUID,
  p_pin TEXT,
  p_item_id UUID DEFAULT NULL,
  p_name TEXT DEFAULT '',
  p_description TEXT DEFAULT NULL,
  p_price INTEGER DEFAULT 0,
  p_unit_label TEXT DEFAULT 'porsi',
  p_is_available BOOLEAN DEFAULT true
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.business_merchant_access
    WHERE business_id = p_business_id AND pin_code = trim(p_pin)
  ) THEN
    RAISE EXCEPTION 'PIN toko tidak valid.';
  END IF;

  IF p_item_id IS NOT NULL THEN
    UPDATE public.business_items
    SET name = left(trim(p_name), 80),
        description = NULLIF(left(trim(COALESCE(p_description, '')), 180), ''),
        price = GREATEST(0, p_price),
        unit_label = COALESCE(NULLIF(left(trim(COALESCE(p_unit_label, 'porsi')), 24), ''), 'porsi'),
        is_available = p_is_available,
        updated_at = now()
    WHERE id = p_item_id AND business_id = p_business_id
    RETURNING id INTO v_id;
  ELSE
    INSERT INTO public.business_items (
      business_id, name, description, price, unit_label, is_available
    ) VALUES (
      p_business_id,
      left(trim(p_name), 80),
      NULLIF(left(trim(COALESCE(p_description, '')), 180), ''),
      GREATEST(0, p_price),
      COALESCE(NULLIF(left(trim(COALESCE(p_unit_label, 'porsi')), 24), ''), 'porsi'),
      p_is_available
    )
    RETURNING id INTO v_id;
  END IF;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_upsert_item(
  UUID, TEXT, UUID, TEXT, TEXT, INTEGER, TEXT, BOOLEAN
) TO anon, authenticated;

-- 6H. Pemilik Toko: Hapus Menu Produk
CREATE OR REPLACE FUNCTION public.merchant_delete_item(
  p_business_id UUID,
  p_pin TEXT,
  p_item_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.business_merchant_access
    WHERE business_id = p_business_id AND pin_code = trim(p_pin)
  ) THEN
    RAISE EXCEPTION 'PIN toko tidak valid.';
  END IF;

  DELETE FROM public.business_items
  WHERE id = p_item_id AND business_id = p_business_id;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_delete_item(UUID, TEXT, UUID) TO anon, authenticated;

-- 6I. Pemilik Toko: Ambil Daftar Pesanan Masuk
CREATE OR REPLACE FUNCTION public.merchant_get_orders(
  p_business_id UUID,
  p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orders JSONB;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.business_merchant_access
    WHERE business_id = p_business_id AND pin_code = trim(p_pin)
  ) THEN
    RAISE EXCEPTION 'PIN toko tidak valid.';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', o.id,
        'order_code', o.order_code,
        'business_id', o.business_id,
        'customer_name', o.customer_name,
        'customer_whatsapp', o.customer_whatsapp,
        'fulfillment_type', o.fulfillment_type,
        'delivery_rw', o.delivery_rw,
        'delivery_rt', o.delivery_rt,
        'delivery_address', o.delivery_address,
        'courier_note', o.courier_note,
        'delivery_zone_name', o.delivery_zone_name,
        'delivery_fee', o.delivery_fee,
        'subtotal', o.subtotal,
        'total_amount', o.total_amount,
        'payment_method', o.payment_method,
        'payment_status', o.payment_status,
        'payment_proof_url', o.payment_proof_url,
        'status', o.status,
        'customer_note', o.customer_note,
        'created_at', o.created_at,
        'updated_at', o.updated_at,
        'items', COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', oi.id,
                'business_item_id', oi.business_item_id,
                'item_name', oi.item_name,
                'unit_price', oi.unit_price,
                'quantity', oi.quantity,
                'line_total', oi.line_total
              )
            )
            FROM public.order_items oi
            WHERE oi.order_id = o.id
          ),
          '[]'::JSONB
        )
      )
      ORDER BY o.created_at DESC
    ),
    '[]'::JSONB
  ) INTO v_orders
  FROM public.orders o
  WHERE o.business_id = p_business_id;

  RETURN v_orders;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_get_orders(UUID, TEXT) TO anon, authenticated;

-- 6J. Pemilik Toko: Perbarui Status Pesanan & Status Bayar
CREATE OR REPLACE FUNCTION public.merchant_update_order_status(
  p_business_id UUID,
  p_pin TEXT,
  p_order_id UUID,
  p_status TEXT,
  p_payment_status TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.business_merchant_access
    WHERE business_id = p_business_id AND pin_code = trim(p_pin)
  ) THEN
    RAISE EXCEPTION 'PIN toko tidak valid.';
  END IF;

  IF p_status NOT IN ('pending', 'confirmed', 'preparing', 'ready_or_delivering', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'Status pesanan tidak valid.';
  END IF;

  UPDATE public.orders
  SET status = p_status,
      payment_status = COALESCE(p_payment_status, payment_status),
      updated_at = now()
  WHERE id = p_order_id AND business_id = p_business_id;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_update_order_status(UUID, TEXT, UUID, TEXT, TEXT) TO anon, authenticated;

-- =============================================================================
-- 7. INISIALISASI PIN DEFAULT (123456) & MENU AWAL UNTUK UMKM YANG SUDAH ADA
--    (Hanya mengisi jika toko belum punya PIN/menu — aman dijalankan ulang!)
-- =============================================================================
INSERT INTO public.business_merchant_access (business_id, pin_code)
SELECT b.id, '123456'
FROM public.businesses b
WHERE NOT EXISTS (
  SELECT 1 FROM public.business_merchant_access a WHERE a.business_id = b.id
);

DO $$
DECLARE
  v_biz RECORD;
BEGIN
  FOR v_biz IN
    SELECT b.id, b.slug, c.slug AS cat_slug
    FROM public.businesses b
    LEFT JOIN public.categories c ON c.id = b.category_id
    WHERE NOT EXISTS (
      SELECT 1 FROM public.business_items bi WHERE bi.business_id = b.id
    )
  LOOP
    IF v_biz.slug LIKE '%nasi-uduk%' THEN
      INSERT INTO public.business_items (business_id, name, description, price, unit_label, sort_order) VALUES
        (v_biz.id, 'Nasi Uduk Komplit Telur Balado', 'Nasi uduk gurih, bihun goreng, orek tempe, telur balado & kerupuk', 15000, 'porsi', 1),
        (v_biz.id, 'Lontong Sayur Labu Siam', 'Kuah santan segar, labu siam, tahu, telur & sambal', 13000, 'porsi', 2),
        (v_biz.id, 'Paket Gorengan Hangat (Isi 4)', 'Bakwan, tahu isi, dan tempe mendoan hangat', 6000, 'paket', 3);
    ELSIF v_biz.slug LIKE '%servis-ac%' OR v_biz.cat_slug = 'jasa-servis' THEN
      INSERT INTO public.business_items (business_id, name, description, price, unit_label, sort_order) VALUES
        (v_biz.id, 'Cuci AC Split 0.5 – 1 PK', 'Pembersihan filter, evaporator & pengecekan tekanan freon', 75000, 'unit', 1),
        (v_biz.id, 'Tambah Freon R32 / R410', 'Pengisian freon sesuai standar pabrik bergaransi', 150000, 'unit', 2),
        (v_biz.id, 'Cek & Servis Mesin Cuci 2 Tabung', 'Pengecekan motor, drainase, atau pengering', 85000, 'kunjungan', 3);
    ELSIF v_biz.slug LIKE '%sembako%' OR v_biz.cat_slug = 'warung-sembako' THEN
      INSERT INTO public.business_items (business_id, name, description, price, unit_label, sort_order) VALUES
        (v_biz.id, 'Isi Ulang Air Galon Mineral', 'Antar sampai depan pintu rumah warga Meruya Utara', 21000, 'galon', 1),
        (v_biz.id, 'Beras Pulen Premium 5 Kg', 'Beras putih bersih pulen siap masak', 74000, 'karung', 2),
        (v_biz.id, 'Telur Ayam Negeri 1 Kg', 'Telur segar pilihan langsung dari agen', 29000, 'kg', 3);
    ELSIF v_biz.slug LIKE '%jahit%' OR v_biz.cat_slug = 'jahit-fashion' THEN
      INSERT INTO public.business_items (business_id, name, description, price, unit_label, sort_order) VALUES
        (v_biz.id, 'Permak Potong / Kecilkan Celana', 'Jahitan rapi standar konveksi, selesai 1–2 hari', 20000, 'potong', 1),
        (v_biz.id, 'Ganti Resleting Celana / Jaket', 'Sudah termasuk resleting berkualitas kuat', 25000, 'potong', 2),
        (v_biz.id, 'Jahit Gamis / Seragam Sekolah', 'Konsultasi ukuran bisa langsung di rumah', 120000, 'setel', 3);
    ELSIF v_biz.slug LIKE '%bimbel%' OR v_biz.cat_slug = 'kesehatan-les' THEN
      INSERT INTO public.business_items (business_id, name, description, price, unit_label, sort_order) VALUES
        (v_biz.id, 'Les Calistung PAUD / TK (Per Pertemuan)', 'Durasi 60 menit, sabar & menyenangkan', 35000, 'sesi', 1),
        (v_biz.id, 'Bimbel Matematika SD Kelas 1–6', 'Bantu PR sekolah & persiapan ulangan harian', 45000, 'sesi', 2),
        (v_biz.id, 'Paket Bulanan 8x Pertemuan', 'Lebih hemat untuk pendampingan belajar rutin', 280000, 'bulan', 3);
    ELSE
      INSERT INTO public.business_items (business_id, name, description, price, unit_label, sort_order) VALUES
        (v_biz.id, 'Paket Nasi Ayam Bakar Madu', 'Nasi hangat, ayam bakar madu, lalapan & sambal terasi', 22000, 'kotak', 1),
        (v_biz.id, 'Nasi Box Syukuran / Pengajian (Min. 10)', 'Lauk lengkap cocok untuk acara RT/RW', 25000, 'kotak', 2),
        (v_biz.id, 'Es Teh Manis / Jeruk Peras Segar', 'Minuman dingin segar pendamping makan', 5000, 'gelas', 3);
    END IF;
  END LOOP;
END $$;
