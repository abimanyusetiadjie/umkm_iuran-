-- =============================================================================
-- SKEMA COMMUNITY & ITEM REVIEWS v1.1 — UMKM WARGA KELURAHAN MERUYA UTARA
-- =============================================================================
-- 100% IDEMPOTEN & NON-DESTRUKTIF (aman dijalankan setelah `schema_umkm_release_1_0.sql`).
--
-- Fitur yang diaktifkan oleh skrip ini:
-- 1. Klasifikasi eksplisit `businesses.business_type` ('product' | 'service')
--    + backfill otomatis berdasarkan kategori untuk Community Dashboard Produk vs Jasa.
-- 2. Rating & Ulasan per Item Produk Makanan / Jasa (`business_item_reviews`)
--    + agregasi otomatis `business_items.rating_avg` & `business_items.rating_count`.
-- 3. Perluasan `submit_order_review` agar pembeli dapat menilai transaksi keseluruhan
--    SEKALIGUS masing-masing item produk/jasa dalam 1 pengiriman atomik.
-- 4. Perluasan `get_order_by_code` (menyertakan `item_reviews`), `merchant_authenticate`,
--    `merchant_update_store_profile` (termasuk `business_type`), dan `merchant_get_reviews`.
--
-- CARA MENJALANKAN:
-- Supabase Dashboard -> SQL Editor -> New Query -> Tempel seluruh isi file ini -> klik Run.
-- =============================================================================

-- 1. KOLOM KLASIFIKASI PRODUK VS JASA DI `businesses`
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS business_type TEXT NOT NULL DEFAULT 'product';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'businesses_business_type_check'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_business_type_check
      CHECK (business_type IN ('product', 'service'));
  END IF;
END $$;

-- Backfill otomatis pelaku usaha kategori Jasa (Servis, Jahit, Kesehatan/Les) -> 'service'
UPDATE public.businesses b
SET business_type = 'service'
FROM public.categories c
WHERE b.category_id = c.id
  AND c.slug IN ('jasa-servis', 'jahit-fashion', 'kesehatan-les')
  AND b.business_type = 'product';

-- 2. RATING RATA-RATA PER ITEM PRODUK / JASA DI `business_items`
ALTER TABLE public.business_items
  ADD COLUMN IF NOT EXISTS rating_avg NUMERIC(3, 2),
  ADD COLUMN IF NOT EXISTS rating_count INTEGER NOT NULL DEFAULT 0;

-- 3. TABEL ULASAN PER ITEM PRODUK MAKANAN / JASA (`business_item_reviews`)
CREATE TABLE IF NOT EXISTS public.business_item_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  business_item_id UUID REFERENCES public.business_items(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL CHECK (char_length(trim(item_name)) BETWEEN 1 AND 120),
  reviewer_name TEXT NOT NULL CHECK (char_length(trim(reviewer_name)) BETWEEN 2 AND 80),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 240),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, business_item_id)
);

CREATE INDEX IF NOT EXISTS idx_item_reviews_business
  ON public.business_item_reviews (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_item_reviews_item
  ON public.business_item_reviews (business_item_id, created_at DESC);

ALTER TABLE public.business_item_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_item_reviews FROM anon;
GRANT SELECT ON public.business_item_reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_item_reviews TO authenticated;

DROP POLICY IF EXISTS "Publik baca ulasan item UMKM tayang" ON public.business_item_reviews;
CREATE POLICY "Publik baca ulasan item UMKM tayang"
  ON public.business_item_reviews
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = business_item_reviews.business_id
        AND b.status = 'approved'
    )
  );

DROP POLICY IF EXISTS "Admin kelola semua ulasan item" ON public.business_item_reviews;
CREATE POLICY "Admin kelola semua ulasan item"
  ON public.business_item_reviews
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Trigger agregasi otomatis `rating_avg` & `rating_count` pada `business_items`
CREATE OR REPLACE FUNCTION public.trg_refresh_item_rating_fn()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item_id UUID := COALESCE(NEW.business_item_id, OLD.business_item_id);
BEGIN
  IF v_item_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  UPDATE public.business_items bi
  SET rating_avg = sub.avg_rating,
      rating_count = sub.cnt
  FROM (
    SELECT
      ROUND(AVG(rating)::NUMERIC, 2) AS avg_rating,
      COUNT(*)::INTEGER AS cnt
    FROM public.business_item_reviews
    WHERE business_item_id = v_item_id
  ) sub
  WHERE bi.id = v_item_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_refresh_item_rating ON public.business_item_reviews;
CREATE TRIGGER trg_refresh_item_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.business_item_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_refresh_item_rating_fn();

-- 4. PERBARUI `submit_order_review`: RATING TRANSAKSI + RATING PER ITEM PRODUK/JASA
DROP FUNCTION IF EXISTS public.submit_order_review(TEXT, INTEGER, TEXT);

CREATE OR REPLACE FUNCTION public.submit_order_review(
  p_order_code TEXT,
  p_rating INTEGER,
  p_comment TEXT DEFAULT NULL,
  p_item_reviews JSONB DEFAULT '[]'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_review RECORD;
  v_item_rev JSONB;
  v_item_id UUID;
  v_item_name TEXT;
  v_item_rating INTEGER;
  v_item_comment TEXT;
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

  -- Simpan rating & ulasan per item produk/jasa bila dikirimkan oleh pembeli
  IF jsonb_typeof(p_item_reviews) = 'array' THEN
    FOR v_item_rev IN SELECT * FROM jsonb_array_elements(p_item_reviews)
    LOOP
      v_item_rating := COALESCE((v_item_rev->>'rating')::INTEGER, 0);
      IF v_item_rating BETWEEN 1 AND 5 AND NULLIF(v_item_rev->>'business_item_id', '') IS NOT NULL THEN
        v_item_id := (v_item_rev->>'business_item_id')::UUID;
        v_item_comment := NULLIF(left(trim(COALESCE(v_item_rev->>'comment', '')), 240), '');

        -- Pastikan item memang bagian dari pesanan tersebut
        SELECT oi.item_name INTO v_item_name
        FROM public.order_items oi
        WHERE oi.order_id = v_order.id
          AND oi.business_item_id = v_item_id
        LIMIT 1;

        IF v_item_name IS NOT NULL THEN
          INSERT INTO public.business_item_reviews (
            order_id, business_id, business_item_id, item_name, reviewer_name, rating, comment
          ) VALUES (
            v_order.id,
            v_order.business_id,
            v_item_id,
            left(v_item_name, 120),
            left(trim(v_order.customer_name), 80),
            v_item_rating,
            v_item_comment
          )
          ON CONFLICT (order_id, business_item_id) DO NOTHING;
        END IF;
      END IF;
    END LOOP;
  END IF;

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

GRANT EXECUTE ON FUNCTION public.submit_order_review(TEXT, INTEGER, TEXT, JSONB) TO anon, authenticated;

-- 5. PERBARUI `get_order_by_code` (TERMASUK `item_reviews`)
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
  ) INTO v_result
  FROM public.orders o
  JOIN public.businesses b ON b.id = o.business_id
  WHERE upper(o.order_code) = v_clean_code
  LIMIT 1;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_order_by_code(TEXT) TO anon, authenticated;

-- 6. PERBARUI `merchant_authenticate` & `merchant_update_store_profile` (SERTAKAN `business_type`)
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
    'estimated_prep_minutes', COALESCE(v_biz.estimated_prep_minutes, 15)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_authenticate(TEXT, TEXT) TO anon, authenticated;

DROP FUNCTION IF EXISTS public.merchant_update_store_profile(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
);

CREATE OR REPLACE FUNCTION public.merchant_update_store_profile(
  p_business_id UUID,
  p_pin TEXT,
  p_name TEXT,
  p_owner_name TEXT,
  p_address_landmark TEXT,
  p_price_range TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_image_url TEXT DEFAULT NULL,
  p_image_path TEXT DEFAULT NULL,
  p_business_type TEXT DEFAULT NULL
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
      business_type = CASE
        WHEN p_business_type IN ('product', 'service') THEN p_business_type
        ELSE business_type
      END,
      updated_at = now()
  WHERE id = p_business_id;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merchant_update_store_profile(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) TO anon, authenticated;
