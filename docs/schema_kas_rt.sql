-- =============================================================================
-- MODUL TRANSPARANSI BERMARTABAT: KAS & IURAN RT/RW — KELURAHAN MERUYA UTARA
-- Prinsip Privacy-by-Design:
-- 1. Saldo Kas, Pemasukan Total, & Pengeluaran + Foto Struk -> 100% TERBUKA.
-- 2. Daftar rumah & daftar penunggak -> TERTUTUP dari publik (hanya Bendahara).
-- 3. Warga mengecek status rumahnya sendiri secara PRIVAT via RPC aman
--    menggunakan Nomor Rumah + 4 Digit Kode Akses (tanpa login akun).
--
-- Aman dijalankan fresh maupun di atas versi schema_kas_rt.sql sebelumnya.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- 1. TABEL DAFTAR RUMAH / KK PER RT/RW (PRIVAT — HANYA ADMIN/BENDAHARA)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.rt_households (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rw TEXT NOT NULL CHECK (rw ~ '^[0-9]{2}$'),
  rt TEXT NOT NULL CHECK (rt ~ '^[0-9]{2}$'),
  house_number TEXT NOT NULL CHECK (char_length(trim(house_number)) BETWEEN 1 AND 30),
  resident_label TEXT NOT NULL CHECK (char_length(trim(resident_label)) BETWEEN 2 AND 80),
  monthly_dues_amount INTEGER NOT NULL DEFAULT 50000 CHECK (monthly_dues_amount >= 0),
  access_code TEXT NOT NULL DEFAULT '0000' CHECK (access_code ~ '^[0-9]{4}$'),
  whatsapp_number TEXT CHECK (whatsapp_number IS NULL OR whatsapp_number ~ '^62[0-9]{8,13}$'),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rt_households_unit UNIQUE (rw, rt, house_number)
);

-- Migrasi aman bila tabel rt_households sudah dibuat dari versi sebelumnya
ALTER TABLE public.rt_households
  ADD COLUMN IF NOT EXISTS access_code TEXT NOT NULL DEFAULT '0000';

ALTER TABLE public.rt_households
  ADD COLUMN IF NOT EXISTS whatsapp_number TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_rt_households_access_code'
  ) THEN
    ALTER TABLE public.rt_households
      ADD CONSTRAINT chk_rt_households_access_code CHECK (access_code ~ '^[0-9]{4}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_rt_households_whatsapp'
  ) THEN
    ALTER TABLE public.rt_households
      ADD CONSTRAINT chk_rt_households_whatsapp
      CHECK (whatsapp_number IS NULL OR whatsapp_number ~ '^62[0-9]{8,13}$');
  END IF;
END $$;

-- =============================================================================
-- 2. TABEL PEMBAYARAN IURAN BULANAN PER RUMAH (PRIVAT — HANYA ADMIN/BENDAHARA)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.rt_dues_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID NOT NULL REFERENCES public.rt_households(id) ON DELETE CASCADE,
  rw TEXT NOT NULL CHECK (rw ~ '^[0-9]{2}$'),
  rt TEXT NOT NULL CHECK (rt ~ '^[0-9]{2}$'),
  period_month TEXT NOT NULL CHECK (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  amount INTEGER NOT NULL CHECK (amount > 0),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note TEXT CHECK (note IS NULL OR char_length(note) <= 120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rt_dues_household_period UNIQUE (household_id, period_month)
);

-- =============================================================================
-- 3. TABEL MUTASI KAS RT (TERBUKA UNTUK PUBLIK — PENGELUARAN WAJIB FOTO STRUK)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.rt_cash_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rw TEXT NOT NULL CHECK (rw ~ '^[0-9]{2}$'),
  rt TEXT NOT NULL CHECK (rt ~ '^[0-9]{2}$'),
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  category TEXT NOT NULL CHECK (
    category IN (
      'iuran_warga',
      'donasi_sumbangan',
      'kebersihan_sampah',
      'keamanan_ronda',
      'operasional_rt',
      'sosial_kegiatan',
      'perbaikan_fasilitas',
      'lainnya'
    )
  ),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 120),
  amount INTEGER NOT NULL CHECK (amount > 0),
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  note TEXT CHECK (note IS NULL OR char_length(note) <= 250),
  receipt_url TEXT,
  receipt_path TEXT,
  dues_payment_id UUID REFERENCES public.rt_dues_payments(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_expense_requires_receipt CHECK (
    type = 'income'
    OR (receipt_url IS NOT NULL AND char_length(trim(receipt_url)) > 0)
  )
);

-- =============================================================================
-- 3B. TABEL PENGATURAN PEMBAYARAN KAS RT (REKENING / QRIS / WA BENDAHARA)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.rt_payment_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rw TEXT NOT NULL CHECK (rw ~ '^[0-9]{2}$'),
  rt TEXT NOT NULL CHECK (rt ~ '^[0-9]{2}$'),
  treasurer_name TEXT NOT NULL CHECK (char_length(trim(treasurer_name)) BETWEEN 2 AND 80),
  treasurer_whatsapp TEXT NOT NULL CHECK (treasurer_whatsapp ~ '^62[0-9]{8,13}$'),
  bank_name TEXT CHECK (bank_name IS NULL OR char_length(bank_name) <= 50),
  account_number TEXT CHECK (account_number IS NULL OR char_length(account_number) <= 40),
  account_holder TEXT CHECK (account_holder IS NULL OR char_length(account_holder) <= 80),
  qris_image_url TEXT,
  qris_image_path TEXT,
  default_dues_note TEXT CHECK (default_dues_note IS NULL OR char_length(default_dues_note) <= 160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rt_payment_settings_unit UNIQUE (rw, rt)
);

-- =============================================================================
-- 4. INDEXES
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_rt_households_rw_rt
  ON public.rt_households (rw, rt, house_number);

CREATE INDEX IF NOT EXISTS idx_rt_dues_rw_rt_period
  ON public.rt_dues_payments (rw, rt, period_month);

CREATE INDEX IF NOT EXISTS idx_rt_cash_rw_rt_date
  ON public.rt_cash_transactions (rw, rt, transaction_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rt_cash_dues_payment_id
  ON public.rt_cash_transactions (dues_payment_id);

-- =============================================================================
-- 5. TRIGGER AUTO-UPDATE TIMESTAMP
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$ BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS trg_rt_households_updated_at ON public.rt_households;
CREATE TRIGGER trg_rt_households_updated_at
  BEFORE UPDATE ON public.rt_households
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_rt_payment_settings_updated_at ON public.rt_payment_settings;
CREATE TRIGGER trg_rt_payment_settings_updated_at
  BEFORE UPDATE ON public.rt_payment_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- =============================================================================
-- 6. RPC AMAN UNTUK PUBLIK (PRIVACY-BY-DESIGN)
-- =============================================================================

-- RPC 1: Mengembalikan HANYA angka partisipasi agregat (tanpa nama / nomor rumah!)
CREATE OR REPLACE FUNCTION public.get_rt_dues_participation(
  p_rw TEXT,
  p_rt TEXT,
  p_period_month TEXT
)
RETURNS TABLE (
  total_households INTEGER,
  paid_households INTEGER,
  total_dues_collected INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    (
      SELECT COUNT(*)::INTEGER
      FROM public.rt_households h
      WHERE h.rw = p_rw AND h.rt = p_rt AND h.is_active = true
    ) AS total_households,
    (
      SELECT COUNT(DISTINCT p.household_id)::INTEGER
      FROM public.rt_dues_payments p
      INNER JOIN public.rt_households h ON h.id = p.household_id
      WHERE p.rw = p_rw
        AND p.rt = p_rt
        AND p.period_month = p_period_month
        AND h.is_active = true
    ) AS paid_households,
    (
      SELECT COALESCE(SUM(p.amount), 0)::INTEGER
      FROM public.rt_dues_payments p
      WHERE p.rw = p_rw
        AND p.rt = p_rt
        AND p.period_month = p_period_month
    ) AS total_dues_collected;
END;
$$;

-- RPC 2: Cek status iuran pribadi HANYA milik rumah yang cocok Nomor Rumah + 4 Digit Kode Akses
-- Toleran bagi warga senior: "No. 01" cocok dengan "No 01", "no.1", "01", maupun "1".
CREATE OR REPLACE FUNCTION public.check_my_household_dues(
  p_rw TEXT,
  p_rt TEXT,
  p_house_number TEXT,
  p_access_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_household RECORD;
  v_payments JSONB;
  v_input_clean TEXT := lower(regexp_replace(trim(p_house_number), '[^a-z0-9]+', '', 'g'));
  v_input_stripped TEXT := regexp_replace(regexp_replace(v_input_clean, '^(nomor|no)', ''), '^0+(?=[0-9])', '');
BEGIN
  SELECT id, house_number, resident_label, monthly_dues_amount
  INTO v_household
  FROM public.rt_households
  WHERE rw = p_rw
    AND rt = p_rt
    AND is_active = true
    AND access_code = trim(p_access_code)
    AND (
      lower(regexp_replace(trim(house_number), '[^a-z0-9]+', '', 'g')) = v_input_clean
      OR (
        v_input_stripped <> ''
        AND regexp_replace(
          regexp_replace(
            lower(regexp_replace(trim(house_number), '[^a-z0-9]+', '', 'g')),
            '^(nomor|no)',
            ''
          ),
          '^0+(?=[0-9])',
          ''
        ) = v_input_stripped
      )
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'period_month', p.period_month,
        'amount', p.amount,
        'paid_at', p.paid_at,
        'note', p.note
      )
      ORDER BY p.period_month DESC
    ),
    '[]'::jsonb
  )
  INTO v_payments
  FROM public.rt_dues_payments p
  WHERE p.household_id = v_household.id;

  RETURN jsonb_build_object(
    'house_number', v_household.house_number,
    'resident_label', v_household.resident_label,
    'monthly_dues_amount', v_household.monthly_dues_amount,
    'payments', v_payments
  );
END;
$$;

-- RPC 3: Menghitung total saldo kas RT di sisi PostgreSQL (akurat meski transaksi > 1.000 baris)
CREATE OR REPLACE FUNCTION public.get_rt_cash_balance(
  p_rw TEXT,
  p_rt TEXT
)
RETURNS BIGINT
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    SUM(CASE WHEN type = 'income' THEN amount::BIGINT ELSE -amount::BIGINT END),
    0
  )::BIGINT
  FROM public.rt_cash_transactions
  WHERE rw = p_rw AND rt = p_rt;
$$;

-- =============================================================================
-- 7. EXPLICIT GRANTS & STRICT RLS POLICIES (TRANSPARANSI BERMARTABAT)
-- =============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Tutup akses langsung `anon` ke tabel pribadi rumah & iuran (mencegah scraping via API/DevTools!)
REVOKE ALL ON TABLE public.rt_households FROM anon;
REVOKE ALL ON TABLE public.rt_dues_payments FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rt_households TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rt_dues_payments TO authenticated;

-- Mutasi kas, foto struk, & info rekening/QRIS RT terbuka dibaca publik
GRANT SELECT ON TABLE public.rt_cash_transactions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rt_cash_transactions TO authenticated;

GRANT SELECT ON TABLE public.rt_payment_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rt_payment_settings TO authenticated;

-- Izinkan publik menjalankan 3 fungsi RPC aman di atas
GRANT EXECUTE ON FUNCTION public.get_rt_dues_participation(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_my_household_dues(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_rt_cash_balance(TEXT, TEXT) TO anon, authenticated;

ALTER TABLE public.rt_households ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rt_dues_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rt_cash_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rt_payment_settings ENABLE ROW LEVEL SECURITY;

-- Hapus policy lama jika pernah dibuat sebelumnya (idempoten agar aman dijalankan ulang)
DROP POLICY IF EXISTS "rt_households_public_read" ON public.rt_households;
DROP POLICY IF EXISTS "rt_households_admin_write" ON public.rt_households;
DROP POLICY IF EXISTS "rt_households_admin_all" ON public.rt_households;
CREATE POLICY "rt_households_admin_all"
  ON public.rt_households
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "rt_dues_payments_public_read" ON public.rt_dues_payments;
DROP POLICY IF EXISTS "rt_dues_payments_admin_write" ON public.rt_dues_payments;
DROP POLICY IF EXISTS "rt_dues_payments_admin_all" ON public.rt_dues_payments;
CREATE POLICY "rt_dues_payments_admin_all"
  ON public.rt_dues_payments
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "rt_cash_transactions_public_read" ON public.rt_cash_transactions;
CREATE POLICY "rt_cash_transactions_public_read"
  ON public.rt_cash_transactions
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "rt_cash_transactions_admin_write" ON public.rt_cash_transactions;
CREATE POLICY "rt_cash_transactions_admin_write"
  ON public.rt_cash_transactions
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "rt_payment_settings_public_read" ON public.rt_payment_settings;
CREATE POLICY "rt_payment_settings_public_read"
  ON public.rt_payment_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "rt_payment_settings_admin_write" ON public.rt_payment_settings;
CREATE POLICY "rt_payment_settings_admin_write"
  ON public.rt_payment_settings
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- =============================================================================
-- 8. STORAGE BUCKET `rt-receipts` (FOTO STRUK BELANJA KAS RT)
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'rt-receipts',
  'rt-receipts',
  true,
  524288, -- Maksimal 512 KB (target kompresi client WebP <= 150 KB)
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "rt_receipts_admin_insert" ON storage.objects;
CREATE POLICY "rt_receipts_admin_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'rt-receipts'
    AND (storage.foldername(name))[1] IN ('receipts', 'qris')
  );

DROP POLICY IF EXISTS "rt_receipts_admin_update" ON storage.objects;
CREATE POLICY "rt_receipts_admin_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'rt-receipts');

DROP POLICY IF EXISTS "rt_receipts_admin_delete" ON storage.objects;
CREATE POLICY "rt_receipts_admin_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'rt-receipts');
