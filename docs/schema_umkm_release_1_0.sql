-- =============================================================================
-- SKEMA RILIS 1.0 — UMKM WARGA KELURAHAN MERUYA UTARA (PRODUCTION HARDENING)
-- =============================================================================
-- Skrip terpadu ini 100% IDEMPOTEN & NON-DESTRUKTIF (aman dijalankan berkali-kali
-- setelah `docs/schema_umkm_commerce.sql`, baik di Supabase Cloud maupun VPS Postgres).
--
-- Yang diaktifkan sekaligus oleh 1 skrip ini:
-- 1. Enkripsi bcrypt (`pgcrypto`) seluruh PIN 6 angka pemilik toko + trigger otomatis
--    yang menghapus teks biasa setiap kali toko mendaftar, ganti PIN, atau direset Admin.
-- 2. Rate-limit anti-brute-force: 5× salah PIN berturut-turut mengunci akses 10 menit.
-- 3. Foto per item menu (`merchant_upsert_item` mendukung `p_image_url`, `p_image_path`, `p_clear_image`).
-- 4. Edit profil & foto sampul toko mandiri (`merchant_update_store_profile`) & ganti PIN (`merchant_change_pin`).
-- 5. Alasan pembatalan pesanan (`orders.cancel_reason` di `merchant_update_order_status`,
--    `get_order_by_code`, dan `merchant_get_orders`).
-- 6. Rating & Ulasan Warga (`business_reviews` + `submit_order_review` RPC + agregasi otomatis
--    `businesses.rating_avg` & `businesses.rating_count` via trigger).
-- 7. Foto pratinjau ringan pada menu demo yang belum memiliki gambar.
--
-- CARA MENJALANKAN:
-- Supabase Dashboard -> SQL Editor -> New Query -> Tempel seluruh isi file ini -> klik Run.
-- =============================================================================

-- 1. AKTIFKAN PGCRYPTO
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. PERLUASAN TABEL `businesses`, `orders`, & `business_merchant_access`
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS rating_avg NUMERIC(3, 2),
  ADD COLUMN IF NOT EXISTS rating_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT;

ALTER TABLE public.business_merchant_access
  ADD COLUMN IF NOT EXISTS pin_hash TEXT,
  ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;

ALTER TABLE public.business_merchant_access
  ALTER COLUMN pin_code DROP NOT NULL;

-- Migrasi otomatis seluruh PIN teks biasa lama menjadi bcrypt hash
DO $$
BEGIN
  PERFORM set_config('search_path', 'public, extensions', true);
  UPDATE public.business_merchant_access
  SET pin_hash = crypt(pin_code, gen_salt('bf', 8)),
      pin_code = NULL,
      failed_attempts = 0,
      locked_until = NULL,
      updated_at = now()
  WHERE pin_code IS NOT NULL
    AND pin_code ~ '^[0-9]{6}$';
END $$;

-- Trigger otomatis: setiap insert/update `pin_code` langsung di-hash & dihapus teks biasanya
CREATE OR REPLACE FUNCTION public.trg_hash_merchant_pin_fn()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NEW.pin_code IS NOT NULL THEN
    IF NEW.pin_code !~ '^[0-9]{6}$' THEN
      RAISE EXCEPTION 'PIN toko wajib tepat 6 angka.';
    END IF;
    NEW.pin_hash := crypt(NEW.pin_code, gen_salt('bf', 8));
    NEW.pin_code := NULL;
    NEW.failed_attempts := 0;
    NEW.locked_until := NULL;
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hash_merchant_pin ON public.business_merchant_access;
CREATE TRIGGER trg_hash_merchant_pin
  BEFORE INSERT OR UPDATE ON public.business_merchant_access
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_hash_merchant_pin_fn();

-- 3. TABEL ULASAN & RATING WARGA (`business_reviews`) + AGREGASI OTOMATIS
CREATE TABLE IF NOT EXISTS public.business_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID UNIQUE NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  reviewer_name TEXT NOT NULL CHECK (char_length(trim(reviewer_name)) BETWEEN 2 AND 80),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 240),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_reviews_business_created
  ON public.business_reviews (business_id, created_at DESC);

ALTER TABLE public.business_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_reviews FROM anon;
GRANT SELECT ON public.business_reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_reviews TO authenticated;

DROP POLICY IF EXISTS "Publik baca ulasan UMKM tayang" ON public.business_reviews;
CREATE POLICY "Publik baca ulasan UMKM tayang"
  ON public.business_reviews
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_reviews.business_id
        AND b.status = 'approved'
    )
  );

DROP POLICY IF EXISTS "Admin kelola semua ulasan" ON public.business_reviews;
CREATE POLICY "Admin kelola semua ulasan"
  ON public.business_reviews
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.trg_refresh_business_rating_fn()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_business_id UUID := COALESCE(NEW.business_id, OLD.business_id);
BEGIN
  UPDATE public.businesses b
  SET rating_avg = sub.avg_rating,
      rating_count = sub.cnt
  FROM (
    SELECT
      ROUND(AVG(rating)::NUMERIC, 2) AS avg_rating,
      COUNT(*)::INTEGER AS cnt
    FROM public.business_reviews
    WHERE business_id = v_business_id
  ) sub
  WHERE b.id = v_business_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_refresh_business_rating ON public.business_reviews;
CREATE TRIGGER trg_refresh_business_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.business_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_refresh_business_rating_fn();

-- 4. RPC KIRIM RATING & ULASAN SETELAH PESANAN SELESAI (1 ULASAN PER PESANAN)
CREATE OR REPLACE FUNCTION public.submit_order_review(
  p_order_code TEXT,
  p_rating INTEGER,
  p_comment TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_review RECORD;
BEGIN
  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'Rating wajib bernilai 1 sampai 5 bintang.';
  END IF;

  SELECT id, business_id, customer_name, status
  INTO v_order
  FROM public.orders
  WHERE upper(order_code) = upper(trim(COALESCE(p_order_code, '')))
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kode pesanan tidak ditemukan.';
  END IF;

  IF v_order.status <> 'completed' THEN
    RAISE EXCEPTION 'Rating hanya dapat diberikan setelah pesanan berstatus Selesai.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.business_reviews WHERE order_id = v_order.id) THEN
    RAISE EXCEPTION 'Pesanan ini sudah pernah diberi ulasan.';
  END IF;

  INSERT INTO public.business_reviews (
    order_id, business_id, reviewer_name, rating, comment
  ) VALUES (
    v_order.id,
    v_order.business_id,
    left(trim(v_order.customer_name), 80),
    p_rating,
    NULLIF(left(trim(COALESCE(p_comment, '')), 240), '')
  )
  RETURNING * INTO v_review;

  RETURN jsonb_build_object(
    'id', v_review.id,
    'order_id', v_review.order_id,
    'business_id', v_review.business_id,
    'reviewer_name', v_review.reviewer_name,
    'rating', v_review.rating,
    'comment', v_review.comment,
    'created_at', v_review.created_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_order_review(TEXT, INTEGER, TEXT) TO anon, authenticated;

-- 5. PERBARUI `get_order_by_code` (TERMASUK `cancel_reason` & `review`)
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

-- 6. HELPER VERIFIKASI PIN INTERNAL (BCRYPT + RATE LIMIT 5× / 10 MENIT)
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
  v_row RECORD;
  v_clean_pin TEXT := trim(COALESCE(p_pin, ''));
  v_valid BOOLEAN := false;
  v_next_attempts INTEGER;
  v_wait_minutes INTEGER;
BEGIN
  SELECT business_id, pin_code, pin_hash, failed_attempts, locked_until
  INTO v_row
  FROM public.business_merchant_access
  WHERE business_id = p_business_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until > now() THEN
    v_wait_minutes := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_row.locked_until - now())) / 60.0))::INTEGER;
    RAISE EXCEPTION 'Terlalu banyak percobaan salah PIN. Coba lagi dalam % menit atau hubungi pengurus RT/RW.', v_wait_minutes;
  END IF;

  IF v_row.pin_hash IS NOT NULL THEN
    v_valid := (crypt(v_clean_pin, v_row.pin_hash) = v_row.pin_hash);
  ELSIF v_row.pin_code IS NOT NULL THEN
    v_valid := (v_row.pin_code = v_clean_pin);
  END IF;

  IF v_valid THEN
    IF v_row.failed_attempts > 0 OR v_row.locked_until IS NOT NULL THEN
      UPDATE public.business_merchant_access
      SET failed_attempts = 0,
          locked_until = NULL
      WHERE business_id = p_business_id;
    END IF;
    RETURN true;
  END IF;

  v_next_attempts := COALESCE(v_row.failed_attempts, 0) + 1;
  IF v_next_attempts >= 5 THEN
    UPDATE public.business_merchant_access
    SET failed_attempts = v_next_attempts,
        locked_until = now() + interval '10 minutes'
    WHERE business_id = p_business_id;
    RAISE EXCEPTION 'Terlalu banyak percobaan salah PIN (5 kali). Akses dikunci 10 menit demi keamanan toko.';
  ELSE
    UPDATE public.business_merchant_access
    SET failed_attempts = v_next_attempts
    WHERE business_id = p_business_id;
    RETURN false;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_merchant_pin(UUID, TEXT) FROM PUBLIC, anon, authenticated;

-- 7. PERBARUI SEMUA RPC MODE PENJUAL (/toko)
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
    'image_url', v_biz.image_url,
    'image_path', v_biz.image_path,
    'status', v_biz.status,
    'is_open', COALESCE(v_biz.is_open, true),
    'qris_image_url', v_biz.qris_image_url,
    'qris_image_path', v_biz.qris_image_path,
    'supports_pickup', COALESCE(v_biz.supports_pickup, true),
    'supports_local_delivery', COALESCE(v_biz.supports_local_delivery, true),
    'supports_customer_courier', COALESCE(v_biz.supports_customer_courier, true),
    'estimated_prep_minutes', COALESCE(v_biz.estimated_prep_minutes, 15)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_authenticate(TEXT, TEXT) TO anon, authenticated;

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
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.verify_merchant_pin(p_business_id, p_pin) THEN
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

CREATE OR REPLACE FUNCTION public.merchant_update_store_profile(
  p_business_id UUID,
  p_pin TEXT,
  p_name TEXT,
  p_owner_name TEXT,
  p_address_landmark TEXT,
  p_price_range TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_image_url TEXT DEFAULT NULL,
  p_image_path TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_name TEXT := left(trim(COALESCE(p_name, '')), 80);
  v_owner TEXT := left(trim(COALESCE(p_owner_name, '')), 60);
  v_landmark TEXT := left(trim(COALESCE(p_address_landmark, '')), 160);
BEGIN
  IF NOT public.verify_merchant_pin(p_business_id, p_pin) THEN
    RAISE EXCEPTION 'PIN toko tidak valid.';
  END IF;

  IF char_length(v_name) < 2 OR char_length(v_owner) < 2 OR char_length(v_landmark) < 3 THEN
    RAISE EXCEPTION 'Nama usaha, nama pemilik, dan patokan alamat wajib diisi lengkap.';
  END IF;

  UPDATE public.businesses
  SET name = v_name,
      owner_name = v_owner,
      address_landmark = v_landmark,
      price_range = NULLIF(left(trim(COALESCE(p_price_range, '')), 60), ''),
      description = COALESCE(NULLIF(left(trim(COALESCE(p_description, '')), 350), ''), description),
      image_url = COALESCE(NULLIF(trim(COALESCE(p_image_url, '')), ''), image_url),
      image_path = COALESCE(NULLIF(trim(COALESCE(p_image_path, '')), ''), image_path),
      updated_at = now()
  WHERE id = p_business_id;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_update_store_profile(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.merchant_change_pin(
  p_business_id UUID,
  p_current_pin TEXT,
  p_new_pin TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean_new TEXT := trim(COALESCE(p_new_pin, ''));
BEGIN
  IF NOT public.verify_merchant_pin(p_business_id, p_current_pin) THEN
    RAISE EXCEPTION 'PIN saat ini tidak valid.';
  END IF;

  IF v_clean_new !~ '^[0-9]{6}$' THEN
    RAISE EXCEPTION 'PIN baru wajib tepat 6 angka.';
  END IF;

  UPDATE public.business_merchant_access
  SET pin_code = v_clean_new,
      updated_at = now()
  WHERE business_id = p_business_id;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_change_pin(UUID, TEXT, TEXT) TO anon, authenticated;

DROP FUNCTION IF EXISTS public.merchant_upsert_item(
  UUID, TEXT, UUID, TEXT, TEXT, INTEGER, TEXT, BOOLEAN
);

CREATE OR REPLACE FUNCTION public.merchant_upsert_item(
  p_business_id UUID,
  p_pin TEXT,
  p_item_id UUID DEFAULT NULL,
  p_name TEXT DEFAULT '',
  p_description TEXT DEFAULT NULL,
  p_price INTEGER DEFAULT 0,
  p_unit_label TEXT DEFAULT 'porsi',
  p_is_available BOOLEAN DEFAULT true,
  p_image_url TEXT DEFAULT NULL,
  p_image_path TEXT DEFAULT NULL,
  p_clear_image BOOLEAN DEFAULT false
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF NOT public.verify_merchant_pin(p_business_id, p_pin) THEN
    RAISE EXCEPTION 'PIN toko tidak valid.';
  END IF;

  IF p_item_id IS NOT NULL THEN
    UPDATE public.business_items
    SET name = left(trim(p_name), 80),
        description = NULLIF(left(trim(COALESCE(p_description, '')), 180), ''),
        price = GREATEST(0, p_price),
        unit_label = COALESCE(NULLIF(left(trim(COALESCE(p_unit_label, 'porsi')), 24), ''), 'porsi'),
        is_available = p_is_available,
        image_url = CASE
          WHEN p_clear_image THEN NULL
          WHEN NULLIF(trim(COALESCE(p_image_url, '')), '') IS NOT NULL THEN trim(p_image_url)
          ELSE image_url
        END,
        image_path = CASE
          WHEN p_clear_image THEN NULL
          WHEN NULLIF(trim(COALESCE(p_image_path, '')), '') IS NOT NULL THEN trim(p_image_path)
          ELSE image_path
        END,
        updated_at = now()
    WHERE id = p_item_id AND business_id = p_business_id
    RETURNING id INTO v_id;
  ELSE
    INSERT INTO public.business_items (
      business_id, name, description, price, unit_label, is_available, image_url, image_path
    ) VALUES (
      p_business_id,
      left(trim(p_name), 80),
      NULLIF(left(trim(COALESCE(p_description, '')), 180), ''),
      GREATEST(0, p_price),
      COALESCE(NULLIF(left(trim(COALESCE(p_unit_label, 'porsi')), 24), ''), 'porsi'),
      p_is_available,
      NULLIF(trim(COALESCE(p_image_url, '')), ''),
      NULLIF(trim(COALESCE(p_image_path, '')), '')
    )
    RETURNING id INTO v_id;
  END IF;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_upsert_item(
  UUID, TEXT, UUID, TEXT, TEXT, INTEGER, TEXT, BOOLEAN, TEXT, TEXT, BOOLEAN
) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.merchant_delete_item(
  p_business_id UUID,
  p_pin TEXT,
  p_item_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.verify_merchant_pin(p_business_id, p_pin) THEN
    RAISE EXCEPTION 'PIN toko tidak valid.';
  END IF;

  DELETE FROM public.business_items
  WHERE id = p_item_id AND business_id = p_business_id;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_delete_item(UUID, TEXT, UUID) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.merchant_get_orders(
  p_business_id UUID,
  p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_orders JSONB;
BEGIN
  IF NOT public.verify_merchant_pin(p_business_id, p_pin) THEN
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
        'cancel_reason', o.cancel_reason,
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

DROP FUNCTION IF EXISTS public.merchant_update_order_status(
  UUID, TEXT, UUID, TEXT, TEXT
);

CREATE OR REPLACE FUNCTION public.merchant_update_order_status(
  p_business_id UUID,
  p_pin TEXT,
  p_order_id UUID,
  p_status TEXT,
  p_payment_status TEXT DEFAULT NULL,
  p_cancel_reason TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.verify_merchant_pin(p_business_id, p_pin) THEN
    RAISE EXCEPTION 'PIN toko tidak valid.';
  END IF;

  IF p_status NOT IN ('pending', 'confirmed', 'preparing', 'ready_or_delivering', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'Status pesanan tidak valid.';
  END IF;

  UPDATE public.orders
  SET status = p_status,
      payment_status = COALESCE(p_payment_status, payment_status),
      cancel_reason = CASE
        WHEN p_status = 'cancelled' THEN NULLIF(left(trim(COALESCE(p_cancel_reason, '')), 180), '')
        ELSE cancel_reason
      END,
      updated_at = now()
  WHERE id = p_order_id AND business_id = p_business_id;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_update_order_status(UUID, TEXT, UUID, TEXT, TEXT, TEXT) TO anon, authenticated;

-- 8. ISI FOTO PRATINJAU RINGAN PADA MENU DEMO YANG BELUM MEMILIKI GAMBAR
UPDATE public.business_items
SET image_url = CASE
  WHEN name ILIKE '%nasi uduk%' THEN 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=400&h=400&q=70&fm=webp'
  WHEN name ILIKE '%lontong%' THEN 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=400&h=400&q=70&fm=webp'
  WHEN name ILIKE '%gorengan%' THEN 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=400&h=400&q=70&fm=webp'
  WHEN name ILIKE '%ayam bakar%' OR name ILIKE '%nasi box%' THEN 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=400&h=400&q=70&fm=webp'
  WHEN name ILIKE '%es teh%' OR name ILIKE '%jeruk%' THEN 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=400&h=400&q=70&fm=webp'
  WHEN name ILIKE '%galon%' THEN 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=400&h=400&q=70&fm=webp'
  WHEN name ILIKE '%beras%' THEN 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=400&h=400&q=70&fm=webp'
  WHEN name ILIKE '%telur%' THEN 'https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?auto=format&fit=crop&w=400&h=400&q=70&fm=webp'
  ELSE image_url
END
WHERE image_url IS NULL;
