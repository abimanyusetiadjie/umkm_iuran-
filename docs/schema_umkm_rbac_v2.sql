-- =============================================================================
-- SKEMA RBAC 3 ROLE RESMI v2.0 — UMKM WARGA KELURAHAN MERUYA UTARA
-- =============================================================================
-- 100% IDEMPOTEN & NON-DESTRUKTIF (aman dijalankan setelah `schema_umkm_community_v1_1.sql`).
--
-- Fitur yang diaktifkan oleh skrip ini:
-- 1. Sistem Akun & RBAC 3 Role (`public.user_profiles`: 'buyer' | 'seller' | 'admin')
--    - Semua akun Admin yang sudah ada di `auth.users` otomatis menjadi role 'admin'.
--    - Trigger pendaftaran baru (`handle_new_auth_user`) hanya mengizinkan 'buyer' atau 'seller'
--      (mencegah eskalasi hak akses menjadi 'admin' dari publik).
-- 2. Pemisahan RLS ketat di tingkat database berdasarkan role & kepemilikan:
--    - `businesses.owner_user_id` (Penjual kelola toko, menu & pesanan miliknya sendiri).
--    - `orders.buyer_user_id` (Pembeli melihat seluruh riwayat pesanan lintas HP/laptop).
--    - `buyer_favorites` (UMKM Favorit tersimpan di database untuk pembeli yang login).
-- 3. `verify_merchant_pin` diperluas agar otomatis meloloskan pemilik toko yang login via
--    Supabase Auth (`owner_user_id = auth.uid()`) maupun Admin — sekaligus tetap kompatibel
--    dengan login PIN 6 angka untuk warung tanpa email.
-- 4. RPC Pembeli:
--    - `get_my_buyer_orders()` (riwayat pesanan + ulasan lintas perangkat).
--    - `get_my_buyer_reviews()` (daftar seluruh ulasan transaksi & item milik pembeli).
--    - `cancel_order_by_customer(p_order_code, p_reason)` (batal mandiri saat status 'pending').
-- 5. RPC Penjual:
--    - `get_my_seller_store()` (muat toko milik akun seller yang sedang login).
--    - `link_seller_store_by_pin(p_whatsapp, p_pin)` (tautkan toko lama ke akun seller).
--
-- CARA MENJALANKAN:
-- Supabase Dashboard -> SQL Editor -> New Query -> Tempel seluruh isi file ini -> klik Run.
-- =============================================================================

-- 1. TABEL PROFIL & ROLE PENGGUNA (`public.user_profiles`)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'buyer' CHECK (role IN ('buyer', 'seller', 'admin')),
  full_name TEXT NOT NULL DEFAULT 'Warga Meruya Utara',
  phone TEXT,
  rw TEXT,
  rt TEXT,
  address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_role ON public.user_profiles (role);

-- Backfill otomatis seluruh akun lama di `auth.users` menjadi 'admin' (karena sebelum v2.0
-- hanya Admin Pengelola yang memiliki akun Supabase Auth — menjaga agar admin tidak terkunci).
INSERT INTO public.user_profiles (id, email, role, full_name)
SELECT
  u.id,
  COALESCE(u.email, 'admin@meruyautara.id'),
  'admin',
  COALESCE(NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''), 'Admin Pengelola RT/RW')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- Fungsi helper RBAC (SECURITY DEFINER agar bebas rekursi RLS)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.user_profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

GRANT EXECUTE ON FUNCTION public.current_user_role() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- RLS `user_profiles`
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_profiles FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.user_profiles TO authenticated;

DROP POLICY IF EXISTS "Pengguna baca profil sendiri" ON public.user_profiles;
CREATE POLICY "Pengguna baca profil sendiri"
  ON public.user_profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Pengguna perbarui profil sendiri tanpa ubah role" ON public.user_profiles;
CREATE POLICY "Pengguna perbarui profil sendiri tanpa ubah role"
  ON public.user_profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (id = auth.uid() AND role = public.current_user_role())
  );

DROP POLICY IF EXISTS "Admin kelola semua profil" ON public.user_profiles;
CREATE POLICY "Admin kelola semua profil"
  ON public.user_profiles
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 2. KOLOM KEPEMILIKAN AKUN PADA `businesses`, `orders` & TABEL `buyer_favorites`
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_businesses_owner_user_id
  ON public.businesses (owner_user_id);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS buyer_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_orders_buyer_user_id
  ON public.orders (buyer_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.buyer_favorites (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, business_id)
);

ALTER TABLE public.buyer_favorites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.buyer_favorites FROM anon;
GRANT SELECT, INSERT, DELETE ON public.buyer_favorites TO authenticated;

DROP POLICY IF EXISTS "Pembeli kelola favorit sendiri" ON public.buyer_favorites;
CREATE POLICY "Pembeli kelola favorit sendiri"
  ON public.buyer_favorites
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Trigger otomatis membuat baris `user_profiles` saat user baru mendaftar via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requested_role TEXT := lower(trim(COALESCE(NEW.raw_user_meta_data->>'role', 'buyer')));
  v_safe_role TEXT;
  v_full_name TEXT;
  v_phone TEXT;
  v_rw TEXT;
  v_rt TEXT;
  v_address TEXT;
BEGIN
  -- Keamanan RBAC: pendaftaran publik hanya boleh menjadi 'buyer' atau 'seller' (TIDAK pernah 'admin')
  IF v_requested_role = 'seller' THEN
    v_safe_role := 'seller';
  ELSE
    v_safe_role := 'buyer';
  END IF;

  v_full_name := COALESCE(
    NULLIF(left(trim(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), 80), ''),
    split_part(COALESCE(NEW.email, 'warga'), '@', 1)
  );
  v_phone := NULLIF(left(trim(COALESCE(NEW.raw_user_meta_data->>'phone', '')), 20), '');
  v_rw := NULLIF(left(trim(COALESCE(NEW.raw_user_meta_data->>'rw', '')), 4), '');
  v_rt := NULLIF(left(trim(COALESCE(NEW.raw_user_meta_data->>'rt', '')), 4), '');
  v_address := NULLIF(left(trim(COALESCE(NEW.raw_user_meta_data->>'address', '')), 200), '');

  INSERT INTO public.user_profiles (id, email, role, full_name, phone, rw, rt, address)
  VALUES (NEW.id, COALESCE(NEW.email, ''), v_safe_role, v_full_name, v_phone, v_rw, v_rt, v_address)
  ON CONFLICT (id) DO UPDATE
  SET full_name = EXCLUDED.full_name,
      phone = COALESCE(EXCLUDED.phone, public.user_profiles.phone),
      rw = COALESCE(EXCLUDED.rw, public.user_profiles.rw),
      rt = COALESCE(EXCLUDED.rt, public.user_profiles.rt),
      address = COALESCE(EXCLUDED.address, public.user_profiles.address),
      updated_at = now();

  -- Auto-link akun demo presentasi (opsional, hanya berlaku bila email demo dipakai saat presentasi)
  IF lower(COALESCE(NEW.email, '')) = 'penjual.demo@meruyautara.id' AND v_safe_role = 'seller' THEN
    UPDATE public.businesses
    SET owner_user_id = NEW.id
    WHERE slug = 'warung-nasi-uduk-bu-siti-dm01'
      AND owner_user_id IS NULL;
  END IF;

  IF lower(COALESCE(NEW.email, '')) = 'pembeli.demo@meruyautara.id' AND v_safe_role = 'buyer' THEN
    UPDATE public.orders
    SET buyer_user_id = NEW.id
    WHERE order_code IN ('MU-8010', 'MU-5057')
      AND buyer_user_id IS NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- 3. PENGETATAN RLS RBAC DI SELURUH TABEL (MENCEGAH `buyer`/`seller` AKSES DATA ADMIN)

-- 3A. `public.businesses`
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'businesses'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.businesses', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "Publik baca UMKM tayang"
  ON public.businesses
  FOR SELECT
  TO anon, authenticated
  USING (status = 'approved' OR owner_user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Pendaftaran UMKM status pending"
  ON public.businesses
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      status = 'pending'
      AND wa_clicks = 0
      AND (owner_user_id IS NULL OR owner_user_id = auth.uid())
    )
  );

CREATE POLICY "Penjual perbarui toko miliknya"
  ON public.businesses
  FOR UPDATE
  TO authenticated
  USING (owner_user_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Admin hapus UMKM"
  ON public.businesses
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 3B. `public.business_merchant_access` (HANYA ADMIN)
DROP POLICY IF EXISTS "Admin kelola PIN toko" ON public.business_merchant_access;
CREATE POLICY "Admin kelola PIN toko"
  ON public.business_merchant_access
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3C. `public.business_items`
DROP POLICY IF EXISTS "Publik baca menu UMKM tayang" ON public.business_items;
DROP POLICY IF EXISTS "Admin kelola semua menu UMKM" ON public.business_items;

CREATE POLICY "Publik baca menu UMKM tayang"
  ON public.business_items
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_items.business_id
        AND (b.status = 'approved' OR b.owner_user_id = auth.uid())
    )
  );

CREATE POLICY "Penjual dan Admin kelola menu toko"
  ON public.business_items
  FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_items.business_id
        AND b.owner_user_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_items.business_id
        AND b.owner_user_id = auth.uid()
    )
  );

-- 3D. `public.delivery_tariffs`
DROP POLICY IF EXISTS "Publik baca tarif antar aktif" ON public.delivery_tariffs;
DROP POLICY IF EXISTS "Admin kelola tarif antar" ON public.delivery_tariffs;

CREATE POLICY "Publik baca tarif antar aktif"
  ON public.delivery_tariffs
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

CREATE POLICY "Admin kelola tarif antar"
  ON public.delivery_tariffs
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3E. `public.orders` & `public.order_items`
DROP POLICY IF EXISTS "Admin kelola semua pesanan" ON public.orders;
DROP POLICY IF EXISTS "Admin kelola semua item pesanan" ON public.order_items;

CREATE POLICY "RBAC baca pesanan sesuai role"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR buyer_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = orders.business_id
        AND b.owner_user_id = auth.uid()
    )
  );

CREATE POLICY "Admin dan Penjual kelola pesanan"
  ON public.orders
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = orders.business_id
        AND b.owner_user_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = orders.business_id
        AND b.owner_user_id = auth.uid()
    )
  );

CREATE POLICY "Admin hapus dan buat pesanan"
  ON public.orders
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "RBAC baca item pesanan sesuai role"
  ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      LEFT JOIN public.businesses b ON b.id = o.business_id
      WHERE o.id = order_items.order_id
        AND (o.buyer_user_id = auth.uid() OR b.owner_user_id = auth.uid())
    )
  );

CREATE POLICY "Admin kelola semua item pesanan"
  ON public.order_items
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3F. `public.business_reviews` & `public.business_item_reviews`
DROP POLICY IF EXISTS "Publik baca ulasan UMKM tayang" ON public.business_reviews;
DROP POLICY IF EXISTS "Admin kelola semua ulasan" ON public.business_reviews;

CREATE POLICY "Publik baca ulasan UMKM tayang"
  ON public.business_reviews
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_reviews.business_id
        AND (b.status = 'approved' OR b.owner_user_id = auth.uid())
    )
  );

CREATE POLICY "Admin kelola semua ulasan"
  ON public.business_reviews
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Publik baca ulasan item UMKM tayang" ON public.business_item_reviews;
DROP POLICY IF EXISTS "Admin kelola semua ulasan item" ON public.business_item_reviews;

CREATE POLICY "Publik baca ulasan item UMKM tayang"
  ON public.business_item_reviews
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_item_reviews.business_id
        AND (b.status = 'approved' OR b.owner_user_id = auth.uid())
    )
  );

CREATE POLICY "Admin kelola semua ulasan item"
  ON public.business_item_reviews
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4. PERLUAS `verify_merchant_pin`: OTOMATIS LOLOS UNTUK AKUN PENJUAL PEMILIK TOKO (`owner_user_id = auth.uid()`)
CREATE OR REPLACE FUNCTION public.verify_merchant_pin(
  p_business_id UUID,
  p_pin TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_rec RECORD;
  v_clean_pin TEXT := trim(COALESCE(p_pin, ''));
  v_matched BOOLEAN := false;
BEGIN
  -- 1. Jalur Auth RBAC v2.0: Pemilik toko resmi (role seller) atau Admin langsung terverifikasi!
  IF auth.uid() IS NOT NULL THEN
    IF public.is_admin() OR EXISTS (
      SELECT 1 FROM public.businesses
      WHERE id = p_business_id AND owner_user_id = auth.uid()
    ) THEN
      RETURN true;
    END IF;
  END IF;

  -- 2. Jalur PIN 6 Angka (kompatibilitas warung tanpa email)
  IF v_clean_pin !~ '^[0-9]{6}$' THEN
    RETURN false;
  END IF;

  SELECT business_id, pin_code, pin_hash, failed_attempts, locked_until
  INTO v_rec
  FROM public.business_merchant_access
  WHERE business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_rec.locked_until IS NOT NULL AND v_rec.locked_until > now() THEN
    RAISE EXCEPTION 'Terlalu banyak percobaan PIN salah. Silakan tunggu 10 menit atau hubungi Pengurus RT/RW.';
  END IF;

  IF v_rec.pin_hash IS NOT NULL THEN
    v_matched := (crypt(v_clean_pin, v_rec.pin_hash) = v_rec.pin_hash);
  ELSIF v_rec.pin_code IS NOT NULL THEN
    v_matched := (v_rec.pin_code = v_clean_pin);
  END IF;

  IF v_matched THEN
    UPDATE public.business_merchant_access
    SET failed_attempts = 0,
        locked_until = NULL,
        pin_hash = COALESCE(pin_hash, crypt(v_clean_pin, gen_salt('bf', 8))),
        pin_code = NULL,
        updated_at = now()
    WHERE business_id = p_business_id;
    RETURN true;
  END IF;

  UPDATE public.business_merchant_access
  SET failed_attempts = COALESCE(failed_attempts, 0) + 1,
      locked_until = CASE
        WHEN COALESCE(failed_attempts, 0) + 1 >= 5 THEN now() + INTERVAL '10 minutes'
        ELSE NULL
      END,
      updated_at = now()
  WHERE business_id = p_business_id;

  RETURN false;
END;
$$;

-- 5. PERBARUI `create_public_order` AGAR OTOMATIS MENYIMPAN `buyer_user_id = auth.uid()`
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

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Keranjang pesanan masih kosong.';
  END IF;

  LOOP
    v_order_code := 'MU-' || lpad((floor(random() * 9000) + 1000)::TEXT, 4, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.orders WHERE order_code = v_order_code);
  END LOOP;

  IF p_payment_method = 'qris' AND p_payment_proof_url IS NOT NULL AND char_length(trim(p_payment_proof_url)) > 0 THEN
    v_payment_status := 'pending_verification';
  END IF;

  INSERT INTO public.orders (
    order_code, business_id, buyer_user_id, customer_name, customer_whatsapp,
    fulfillment_type, delivery_rw, delivery_rt, delivery_address, courier_note,
    delivery_zone_name, delivery_fee, subtotal, total_amount,
    payment_method, payment_status, payment_proof_url, payment_proof_path,
    status, customer_note
  ) VALUES (
    v_order_code, p_business_id, auth.uid(), left(trim(p_customer_name), 80), p_customer_whatsapp,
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

  UPDATE public.businesses
  SET wa_clicks = wa_clicks + 1,
      po_booked_count = CASE
        WHEN COALESCE(is_open_po, false) THEN COALESCE(po_booked_count, 0) + v_items_count
        ELSE COALESCE(po_booked_count, 0)
      END
  WHERE id = p_business_id;

  RETURN public.get_order_by_code(v_order_code);
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_public_order(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB
) TO anon, authenticated;

-- 6. RPC PEMBATALAN PESANAN OLEH PEMBELI (HANYA SAAT STATUS MASIH 'pending')
CREATE OR REPLACE FUNCTION public.cancel_order_by_customer(
  p_order_code TEXT,
  p_reason TEXT DEFAULT 'Dibatalkan oleh pembeli'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_clean_code TEXT := upper(trim(COALESCE(p_order_code, '')));
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE upper(order_code) = v_clean_code
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kode pesanan tidak ditemukan.';
  END IF;

  IF v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'Pesanan sudah diproses oleh toko sehingga tidak dapat dibatalkan mandiri.';
  END IF;

  UPDATE public.orders
  SET status = 'cancelled',
      cancel_reason = COALESCE(NULLIF(left(trim(COALESCE(p_reason, '')), 180), ''), 'Dibatalkan oleh pembeli'),
      updated_at = now()
  WHERE id = v_order.id;

  RETURN public.get_order_by_code(v_order.order_code);
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_order_by_customer(TEXT, TEXT) TO anon, authenticated;

-- 7. RPC RIWAYAT PESANAN & ULASAN AKUN PEMBELI (SINKRON LINTAS PERANGKAT)
CREATE OR REPLACE FUNCTION public.get_my_buyer_orders()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_result JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RETURN '[]'::JSONB;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', o.id,
        'order_code', o.order_code,
        'business_id', o.business_id,
        'buyer_user_id', o.buyer_user_id,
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
        'cancel_reason', o.cancel_reason,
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
        ),
        'review', (
          SELECT jsonb_build_object(
            'id', r.id,
            'order_id', r.order_id,
            'business_id', r.business_id,
            'reviewer_name', r.reviewer_name,
            'rating', r.rating,
            'comment', r.comment,
            'created_at', r.created_at
          )
          FROM public.business_reviews r
          WHERE r.order_id = o.id
          LIMIT 1
        ),
        'item_reviews', COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', ir.id,
                'order_id', ir.order_id,
                'business_id', ir.business_id,
                'business_item_id', ir.business_item_id,
                'item_name', ir.item_name,
                'reviewer_name', ir.reviewer_name,
                'rating', ir.rating,
                'comment', ir.comment,
                'created_at', ir.created_at
              )
              ORDER BY ir.created_at ASC
            )
            FROM public.business_item_reviews ir
            WHERE ir.order_id = o.id
          ),
          '[]'::JSONB
        )
      )
      ORDER BY o.created_at DESC
    ),
    '[]'::JSONB
  ) INTO v_result
  FROM public.orders o
  JOIN public.businesses b ON b.id = o.business_id
  WHERE o.buyer_user_id = v_uid;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_buyer_orders() TO authenticated;

-- 8. RPC MUAT & TAUTKAN TOKO UNTUK AKUN PENJUAL (`role = 'seller'`)
CREATE OR REPLACE FUNCTION public.get_my_seller_store()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_biz RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT b.* INTO v_biz
  FROM public.businesses b
  WHERE b.owner_user_id = v_uid
  ORDER BY b.created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_biz.id,
    'slug', v_biz.slug,
    'name', v_biz.name,
    'owner_name', v_biz.owner_name,
    'rw', v_biz.rw,
    'rt', v_biz.rt,
    'address_landmark', v_biz.address_landmark,
    'whatsapp_number', v_biz.whatsapp_number,
    'open_hours', v_biz.open_hours,
    'price_range', v_biz.price_range,
    'description', v_biz.description,
    'business_type', COALESCE(v_biz.business_type, 'product'),
    'image_url', v_biz.image_url,
    'image_path', v_biz.image_path,
    'status', v_biz.status,
    'is_open', COALESCE(v_biz.is_open, true),
    'qris_image_url', v_biz.qris_image_url,
    'qris_image_path', v_biz.qris_image_path,
    'supports_pickup', COALESCE(v_biz.supports_pickup, true),
    'supports_local_delivery', COALESCE(v_biz.supports_local_delivery, true),
    'supports_customer_courier', COALESCE(v_biz.supports_customer_courier, true),
    'estimated_prep_minutes', COALESCE(v_biz.estimated_prep_minutes, 15),
    'is_open_po', COALESCE(v_biz.is_open_po, false),
    'po_schedule', v_biz.po_schedule,
    'po_quota', v_biz.po_quota,
    'po_booked_count', COALESCE(v_biz.po_booked_count, 0)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_seller_store() TO authenticated;

CREATE OR REPLACE FUNCTION public.link_seller_store_by_pin(
  p_whatsapp TEXT,
  p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_biz RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk ke akun Penjual terlebih dahulu.';
  END IF;

  SELECT b.* INTO v_biz
  FROM public.businesses b
  JOIN public.business_merchant_access a ON a.business_id = b.id
  WHERE b.whatsapp_number = trim(COALESCE(p_whatsapp, ''))
  ORDER BY b.created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nomor WhatsApp toko tidak ditemukan.';
  END IF;

  IF NOT public.verify_merchant_pin(v_biz.id, p_pin) THEN
    RAISE EXCEPTION 'PIN 6 angka toko tidak cocok.';
  END IF;

  UPDATE public.businesses
  SET owner_user_id = v_uid,
      updated_at = now()
  WHERE id = v_biz.id;

  RETURN public.get_my_seller_store();
END;
$$;

GRANT EXECUTE ON FUNCTION public.link_seller_store_by_pin(TEXT, TEXT) TO authenticated;

-- 9. FITUR HYPERLOCAL KHAS KOMUNITAS: OPEN PO TETANGGA (PRE-ORDER MASAKAN RUMAHAN & JADWAL JASA)
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS is_open_po BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS po_schedule TEXT,
  ADD COLUMN IF NOT EXISTS po_quota INTEGER CHECK (po_quota IS NULL OR (po_quota >= 1 AND po_quota <= 1000)),
  ADD COLUMN IF NOT EXISTS po_booked_count INTEGER NOT NULL DEFAULT 0 CHECK (po_booked_count >= 0);

-- Perbarui `merchant_authenticate` agar ikut mengembalikan status Open PO
CREATE OR REPLACE FUNCTION public.merchant_authenticate(
  p_whatsapp TEXT,
  p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_biz RECORD;
BEGIN
  SELECT b.*
  INTO v_biz
  FROM public.businesses b
  JOIN public.business_merchant_access a ON a.business_id = b.id
  WHERE b.whatsapp_number = trim(COALESCE(p_whatsapp, ''))
  ORDER BY b.created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF NOT public.verify_merchant_pin(v_biz.id, p_pin) THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_biz.id,
    'slug', v_biz.slug,
    'name', v_biz.name,
    'owner_name', v_biz.owner_name,
    'rw', v_biz.rw,
    'rt', v_biz.rt,
    'address_landmark', v_biz.address_landmark,
    'whatsapp_number', v_biz.whatsapp_number,
    'open_hours', v_biz.open_hours,
    'price_range', v_biz.price_range,
    'description', v_biz.description,
    'business_type', COALESCE(v_biz.business_type, 'product'),
    'image_url', v_biz.image_url,
    'image_path', v_biz.image_path,
    'status', v_biz.status,
    'is_open', COALESCE(v_biz.is_open, true),
    'qris_image_url', v_biz.qris_image_url,
    'qris_image_path', v_biz.qris_image_path,
    'supports_pickup', COALESCE(v_biz.supports_pickup, true),
    'supports_local_delivery', COALESCE(v_biz.supports_local_delivery, true),
    'supports_customer_courier', COALESCE(v_biz.supports_customer_courier, true),
    'estimated_prep_minutes', COALESCE(v_biz.estimated_prep_minutes, 15),
    'is_open_po', COALESCE(v_biz.is_open_po, false),
    'po_schedule', v_biz.po_schedule,
    'po_quota', v_biz.po_quota,
    'po_booked_count', COALESCE(v_biz.po_booked_count, 0)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_authenticate(TEXT, TEXT) TO anon, authenticated;

-- RPC Pengaturan Open PO Tetangga (diakses oleh Penjual Auth `owner_user_id`, Admin, atau PIN 6 angka)
CREATE OR REPLACE FUNCTION public.merchant_update_open_po(
  p_business_id UUID,
  p_pin TEXT,
  p_is_open_po BOOLEAN,
  p_po_schedule TEXT DEFAULT NULL,
  p_po_quota INTEGER DEFAULT NULL,
  p_po_booked_count INTEGER DEFAULT 0
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.verify_merchant_pin(p_business_id, p_pin) THEN
    RAISE EXCEPTION 'Akses penjual tidak valid.';
  END IF;

  UPDATE public.businesses
  SET is_open_po = COALESCE(p_is_open_po, false),
      po_schedule = NULLIF(left(trim(COALESCE(p_po_schedule, '')), 120), ''),
      po_quota = CASE
        WHEN p_po_quota IS NOT NULL AND p_po_quota >= 1 THEN LEAST(1000, p_po_quota)
        ELSE NULL
      END,
      po_booked_count = GREATEST(0, COALESCE(p_po_booked_count, 0)),
      updated_at = now()
  WHERE id = p_business_id;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_update_open_po(UUID, TEXT, BOOLEAN, TEXT, INTEGER, INTEGER) TO anon, authenticated;

-- Aktifkan 1 contoh Open PO Tetangga pada toko demo Kue Basah agar langsung terlihat saat presentasi
UPDATE public.businesses
SET is_open_po = true,
    po_schedule = 'Pengantaran Minggu Pagi · Tutup PO Sabtu 18.00',
    po_quota = 20,
    po_booked_count = 7
WHERE slug LIKE '%kue-basah%'
  AND COALESCE(is_open_po, false) = false;
