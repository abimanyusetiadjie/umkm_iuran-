-- =============================================================================
-- DATA PERCONTOHAN TRANSPARANSI BERMARTABAT — RT 10 / RW 04 MERUYA UTARA
-- =============================================================================
-- PRASYARAT:
-- Jalankan `docs/schema_kas_rt.sql` terlebih dahulu di Supabase SQL Editor.
--
-- CONTOH UJI COBA CEK IURAN PRIBADI DI `/kas` (RT 10 / RW 04):
-- - Status LUNAS       : No. Rumah = `No. 01` | Kode Akses = `1001`
-- - Status BELUM BAYAR : No. Rumah = `No. 07` | Kode Akses = `1007`
--
-- CARA MENGHAPUS DATA DEMO KAS RT:
--   DELETE FROM public.rt_cash_transactions WHERE note LIKE '%[DEMO]%';
--   DELETE FROM public.rt_households WHERE rw = '04' AND rt = '10' AND house_number LIKE 'No. 0%';
--   DELETE FROM public.rt_payment_settings WHERE default_dues_note LIKE '%[DEMO]%';
-- =============================================================================

DO $$
DECLARE
  v_period TEXT := to_char(CURRENT_DATE, 'YYYY-MM');
  v_hh RECORD;
  v_pay_id UUID;
BEGIN
  -- 1. Masukkan 8 Rumah Contoh (beserta 4 digit Kode Akses & No. WA untuk pengingat sopan)
  INSERT INTO public.rt_households (
    rw, rt, house_number, resident_label, monthly_dues_amount, access_code, whatsapp_number
  )
  VALUES
    ('04', '10', 'No. 01', 'Kel. Bpk. Ahmad Fauzi', 50000, '1001', '6281200001001'),
    ('04', '10', 'No. 02', 'Kel. Ibu Siti Aminah', 50000, '1002', '6281200001002'),
    ('04', '10', 'No. 03', 'Kel. Bpk. Hendra Wijaya', 50000, '1003', '6281200001003'),
    ('04', '10', 'No. 04', 'Kel. Bpk. Rudi Hartono', 50000, '1004', '6281200001004'),
    ('04', '10', 'No. 05', 'Kel. Ibu Nurhayati', 50000, '1005', '6281200001005'),
    ('04', '10', 'No. 06', 'Kel. Bpk. Dedi Kurniawan', 50000, '1006', '6281200001006'),
    ('04', '10', 'No. 07', 'Kel. Bpk. Bambang Sutrisno', 50000, '1007', '6281200001007'),
    ('04', '10', 'No. 08', 'Kel. Ibu Rahmawati', 50000, '1008', '6281200001008')
  ON CONFLICT (rw, rt, house_number) DO UPDATE SET
    access_code = EXCLUDED.access_code,
    whatsapp_number = EXCLUDED.whatsapp_number;

  -- 2. Saldo Awal Kas Bulan Lalu
  IF NOT EXISTS (
    SELECT 1 FROM public.rt_cash_transactions
    WHERE rw = '04' AND rt = '10' AND title = 'Saldo Awal Kas RT 10 / RW 04'
  ) THEN
    INSERT INTO public.rt_cash_transactions (
      rw, rt, type, category, title, amount, transaction_date, note
    ) VALUES (
      '04', '10', 'income', 'lainnya',
      'Saldo Awal Kas RT 10 / RW 04',
      1850000,
      date_trunc('month', CURRENT_DATE)::DATE,
      'Sisa saldo kas periode bulan sebelumnya [DEMO]'
    );
  END IF;

  -- 3. Tandai 6 dari 8 Rumah Lunas Bulan Ini (No. 01 s.d. No. 06)
  --    PRINSIP PRIVASI: Judul mutasi publik TIDAK menyebut nama/no. rumah individu!
  FOR v_hh IN
    SELECT id, monthly_dues_amount
    FROM public.rt_households
    WHERE rw = '04' AND rt = '10'
      AND house_number IN ('No. 01', 'No. 02', 'No. 03', 'No. 04', 'No. 05', 'No. 06')
    ORDER BY house_number
  LOOP
    INSERT INTO public.rt_dues_payments (household_id, rw, rt, period_month, amount, note)
    VALUES (
      v_hh.id, '04', '10', v_period, v_hh.monthly_dues_amount,
      'Iuran Sampah, Keamanan & Kas RT [DEMO]'
    )
    ON CONFLICT (household_id, period_month) DO NOTHING
    RETURNING id INTO v_pay_id;

    IF v_pay_id IS NOT NULL THEN
      INSERT INTO public.rt_cash_transactions (
        rw, rt, type, category, title, amount, transaction_date, note, dues_payment_id
      ) VALUES (
        '04', '10', 'income', 'iuran_warga',
        'Setoran Iuran Warga — ' || v_period,
        v_hh.monthly_dues_amount,
        CURRENT_DATE,
        'Tercatat otomatis dari pelunasan iuran RT 10 / RW 04 [DEMO]',
        v_pay_id
      );
    END IF;
  END LOOP;

  -- 4. Catat 3 Pengeluaran Operasional Nyata (Wajib Foto Struk Belanja)
  IF NOT EXISTS (
    SELECT 1 FROM public.rt_cash_transactions
    WHERE rw = '04' AND rt = '10' AND title = 'Iuran Angkut Sampah Gerobak RT (2 Minggu)'
  ) THEN
    INSERT INTO public.rt_cash_transactions (
      rw, rt, type, category, title, amount, transaction_date, note, receipt_url, receipt_path
    ) VALUES (
      '04', '10', 'expense', 'kebersihan_sampah',
      'Iuran Angkut Sampah Gerobak RT (2 Minggu)',
      250000,
      CURRENT_DATE,
      'Pembayaran petugas pengangkut sampah Gang Mawar Putih [DEMO]',
      'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=800&q=75&fm=webp',
      'seed/struk-1.webp'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.rt_cash_transactions
    WHERE rw = '04' AND rt = '10' AND title = 'Beli 3 Lampu LED Jalan Gang Mawar Putih'
  ) THEN
    INSERT INTO public.rt_cash_transactions (
      rw, rt, type, category, title, amount, transaction_date, note, receipt_url, receipt_path
    ) VALUES (
      '04', '10', 'expense', 'perbaikan_fasilitas',
      'Beli 3 Lampu LED Jalan Gang Mawar Putih',
      135000,
      CURRENT_DATE,
      'Penggantian lampu penerangan gang dekat RPTRA Meruya Utara [DEMO]',
      'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&w=800&q=75&fm=webp',
      'seed/struk-2.webp'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.rt_cash_transactions
    WHERE rw = '04' AND rt = '10' AND title = 'Konsumsi & Plastik Sampah Kerja Bakti Minggu'
  ) THEN
    INSERT INTO public.rt_cash_transactions (
      rw, rt, type, category, title, amount, transaction_date, note, receipt_url, receipt_path
    ) VALUES (
      '04', '10', 'expense', 'sosial_kegiatan',
      'Konsumsi & Plastik Sampah Kerja Bakti Minggu',
      95000,
      CURRENT_DATE,
      'Air mineral, gorengan, dan trash bag bersih-bersih saluran air [DEMO]',
      'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=800&q=75&fm=webp',
      'seed/struk-3.webp'
    );
  END IF;
  -- 5. Pengaturan Rekening & Bendahara RT 10 / RW 04 (untuk tombol Konfirmasi Bayar via WA)
  INSERT INTO public.rt_payment_settings (
    rw, rt, treasurer_name, treasurer_whatsapp, bank_name, account_number, account_holder, default_dues_note
  ) VALUES (
    '04', '10',
    'Ibu Hj. Sulastri (Bendahara RT 10)',
    '6281200009910',
    'Bank DKI',
    '104200889910',
    'Kas RT 10 RW 04 Meruya Utara',
    'Iuran Sampah, Keamanan & Kas RT (jatuh tempo tgl 10 tiap bulan) [DEMO]'
  )
  ON CONFLICT (rw, rt) DO UPDATE SET
    treasurer_name = EXCLUDED.treasurer_name,
    treasurer_whatsapp = EXCLUDED.treasurer_whatsapp,
    bank_name = EXCLUDED.bank_name,
    account_number = EXCLUDED.account_number,
    account_holder = EXCLUDED.account_holder,
    default_dues_note = EXCLUDED.default_dues_note;
END $$;
