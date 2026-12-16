import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Home,
  ImageDown,
  ImagePlus,
  KeyRound,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Trash2,
  Undo2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { toast } from 'sonner';
import { useKasData } from '../../hooks/useKasData';
import {
  compressBusinessImage,
  generateQrisImagePath,
  generateReceiptImagePath,
  type CompressedImageResult,
} from '../../lib/imageCompressor';
import {
  CASH_CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
  exportKasMonthlyCsv,
  formatPeriodMonth,
  formatRupiah,
  formatShortDate,
  formatTransactionTitle,
  getCurrentPeriodMonth,
  getTodayIsoDate,
  INCOME_CATEGORIES,
} from '../../lib/kasHelpers';
import { downloadMonthlyKasPosterPng } from '../../lib/kasReportPoster';
import {
  getRtOptionsForRw,
  getRwAreaHint,
  KELURAHAN_PROFILE,
  RW_OPTIONS,
} from '../../lib/kelurahan';
import { RT_RECEIPTS_BUCKET, supabase } from '../../lib/supabase';
import {
  buildPoliteDuesReminderUrl,
  isValidWhatsAppNumber,
  normalizeWhatsAppNumber,
} from '../../lib/whatsapp';
import type {
  CashTransactionCategory,
  CashTransactionType,
  RtCashTransaction,
  RtDuesPayment,
  RtHousehold,
} from '../../types/database';
import { KasCalendarPicker } from '../kas/KasCalendarPicker';
import { ReceiptPreviewModal } from '../kas/ReceiptPreviewModal';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';

type KasAdminTab = 'iuran' | 'mutasi';
type ModalMode = 'expense' | 'income' | 'household' | 'payment-settings' | null;

const MAX_RECEIPT_BYTES = 524288; // 512 KB

export function KasAdminSection() {
  const [rw, setRw] = useState<string>('04');
  const [rt, setRt] = useState<string>('10');
  const [periodMonth, setPeriodMonth] = useState<string>(() => getCurrentPeriodMonth());
  const [activeSubTab, setActiveSubTab] = useState<KasAdminTab>('iuran');

  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [isAdminCalendarOpen, setIsAdminCalendarOpen] = useState<boolean>(false);
  const [previewReceipt, setPreviewReceipt] = useState<RtCashTransaction | null>(null);
  const [busyHouseholdId, setBusyHouseholdId] = useState<string | null>(null);
  const [busyTxId, setBusyTxId] = useState<string | null>(null);

  // State form transaksi (pengeluaran / pemasukan)
  const [txTitle, setTxTitle] = useState('');
  const [txCategory, setTxCategory] = useState<CashTransactionCategory>('kebersihan_sampah');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(() => getTodayIsoDate());
  const [txNote, setTxNote] = useState('');
  const [receiptFile, setReceiptFile] = useState<CompressedImageResult | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [isCompressingReceipt, setIsCompressingReceipt] = useState(false);
  const [isSavingModal, setIsSavingModal] = useState(false);

  // State form tambah / edit rumah / KK
  const [editingHousehold, setEditingHousehold] = useState<RtHousehold | null>(null);
  const [houseNumber, setHouseNumber] = useState('');
  const [residentLabel, setResidentLabel] = useState('');
  const [householdWa, setHouseholdWa] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [monthlyDues, setMonthlyDues] = useState('50000');

  // State form pengaturan Rekening / QRIS Bendahara
  const [treasurerName, setTreasurerName] = useState('');
  const [treasurerWa, setTreasurerWa] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [qrisFile, setQrisFile] = useState<CompressedImageResult | null>(null);
  const [qrisPreviewUrl, setQrisPreviewUrl] = useState<string | null>(null);

  const receiptInputRef = useRef<HTMLInputElement>(null);
  const qrisInputRef = useRef<HTMLInputElement>(null);
  const hiddenQrWrapperRef = useRef<HTMLDivElement>(null);

  const rtOptions = useMemo(() => getRtOptionsForRw(rw), [rw]);
  const rwHint = getRwAreaHint(rw);

  const {
    households,
    payments,
    paymentSettings,
    periodTransactions,
    totalBalance,
    periodIncome,
    periodExpense,
    paidCount,
    isLoading,
    error,
    isSchemaMissing,
    refetch,
  } = useKasData(rw, rt, periodMonth, 'admin');

  useEffect(() => {
    return () => {
      if (receiptPreviewUrl) {
        URL.revokeObjectURL(receiptPreviewUrl);
      }
    };
  }, [receiptPreviewUrl]);

  useEffect(() => {
    return () => {
      if (qrisPreviewUrl && qrisPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(qrisPreviewUrl);
      }
    };
  }, [qrisPreviewUrl]);

  const publicKasUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/kas?rw=${rw}&rt=${rt}&bulan=${periodMonth}`
      : `/kas?rw=${rw}&rt=${rt}&bulan=${periodMonth}`;

  const paymentByHousehold = useMemo(() => {
    const map = new Map<string, RtDuesPayment>();
    for (const p of payments) {
      map.set(p.household_id, p);
    }
    return map;
  }, [payments]);

  const closeModal = useCallback(() => {
    if (isSavingModal || isCompressingReceipt) return;
    setModalMode(null);
    setEditingHousehold(null);
    setReceiptFile(null);
    setReceiptPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setQrisFile(null);
    setQrisPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
  }, [isCompressingReceipt, isSavingModal]);

  const openTransactionModal = (type: CashTransactionType) => {
    setTxTitle('');
    setTxCategory(type === 'expense' ? 'kebersihan_sampah' : 'donasi_sumbangan');
    setTxAmount('');
    setTxDate(getTodayIsoDate());
    setTxNote('');
    setReceiptFile(null);
    setReceiptPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setModalMode(type);
  };

  const openHouseholdModal = () => {
    setEditingHousehold(null);
    setHouseNumber('');
    setResidentLabel('');
    setHouseholdWa('');
    setAccessCode('');
    setMonthlyDues('50000');
    setModalMode('household');
  };

  const openEditHouseholdModal = (hh: RtHousehold) => {
    setEditingHousehold(hh);
    setHouseNumber(hh.house_number);
    setResidentLabel(hh.resident_label);
    setHouseholdWa(hh.whatsapp_number ?? '');
    setAccessCode(hh.access_code);
    setMonthlyDues(String(hh.monthly_dues_amount));
    setModalMode('household');
  };

  const openPaymentSettingsModal = () => {
    setTreasurerName(paymentSettings?.treasurer_name ?? '');
    setTreasurerWa(paymentSettings?.treasurer_whatsapp ?? '');
    setBankName(paymentSettings?.bank_name ?? '');
    setAccountNumber(paymentSettings?.account_number ?? '');
    setAccountHolder(paymentSettings?.account_holder ?? '');
    setQrisFile(null);
    setQrisPreviewUrl(paymentSettings?.qris_image_url ?? null);
    setModalMode('payment-settings');
  };

  const handleQrisChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;

    setIsCompressingReceipt(true);
    try {
      const result = await compressBusinessImage(selected);
      if (result.file.size > MAX_RECEIPT_BYTES) {
        throw new Error('Ukuran gambar QRIS melebihi 512 KB.');
      }
      const nextUrl = URL.createObjectURL(result.file);
      setQrisPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setQrisFile(result);
      toast.success(`QRIS dikompresi: ${result.compressedSizeKB} KB`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses gambar QRIS.');
    } finally {
      setIsCompressingReceipt(false);
    }
  };

  const handleSavePaymentSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSavingModal || isCompressingReceipt) return;

    const cleanName = treasurerName.trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      toast.error('Nama Bendahara wajib diisi (2–80 karakter).');
      return;
    }

    if (!isValidWhatsAppNumber(treasurerWa)) {
      toast.error('Nomor WhatsApp Bendahara tidak valid (contoh: 081234567890).');
      return;
    }

    setIsSavingModal(true);
    let uploadedNewQrisPath: string | null = null;
    try {
      const oldQrisPath = paymentSettings?.qris_image_path ?? null;
      let nextQrisUrl = paymentSettings?.qris_image_url ?? null;
      let nextQrisPath = oldQrisPath;

      if (qrisFile) {
        const newPath = generateQrisImagePath(qrisFile.file.type);
        const { error: uploadError } = await supabase.storage
          .from(RT_RECEIPTS_BUCKET)
          .upload(newPath, qrisFile.file, {
            cacheControl: '3600',
            contentType: qrisFile.file.type,
          });

        if (uploadError) {
          throw new Error('Gagal mengunggah gambar QRIS ke penyimpanan.');
        }

        uploadedNewQrisPath = newPath;
        const { data: pub } = supabase.storage
          .from(RT_RECEIPTS_BUCKET)
          .getPublicUrl(newPath);
        nextQrisUrl = pub.publicUrl;
        nextQrisPath = newPath;
      }

      const { error: upsertError } = await supabase
        .from('rt_payment_settings')
        .upsert(
          {
            rw,
            rt,
            treasurer_name: cleanName,
            treasurer_whatsapp: normalizeWhatsAppNumber(treasurerWa),
            bank_name: bankName.trim() || null,
            account_number: accountNumber.trim() || null,
            account_holder: accountHolder.trim() || null,
            qris_image_url: nextQrisUrl,
            qris_image_path: nextQrisPath,
          },
          { onConflict: 'rw,rt' }
        );

      if (upsertError) {
        throw new Error(upsertError.message);
      }

      // Hapus file QRIS lama HANYA setelah penyimpanan database berhasil
      if (uploadedNewQrisPath && oldQrisPath && !oldQrisPath.startsWith('seed/')) {
        await supabase.storage.from(RT_RECEIPTS_BUCKET).remove([oldQrisPath]);
      }

      toast.success(`Info Rekening & Bendahara RT ${rt} / RW ${rw} berhasil disimpan!`);
      setModalMode(null);
      setQrisFile(null);
      await refetch();
    } catch (err) {
      // Bersihkan file QRIS baru yang yatim (orphan) bila upsert DB gagal
      if (uploadedNewQrisPath) {
        await supabase.storage.from(RT_RECEIPTS_BUCKET).remove([uploadedNewQrisPath]);
      }
      toast.error(
        err instanceof Error ? err.message : 'Gagal menyimpan info pembayaran RT.'
      );
    } finally {
      setIsSavingModal(false);
    }
  };

  const handleDownloadMonthlyPoster = () => {
    try {
      const qrCanvas = hiddenQrWrapperRef.current?.querySelector('canvas') ?? null;
      downloadMonthlyKasPosterPng({
        rw,
        rt,
        periodMonth,
        totalBalance,
        periodIncome,
        periodExpense,
        paidCount,
        totalHouseholds: households.length,
        periodTransactions,
        qrCanvas,
      });
      toast.success(
        `Poster Laporan Kas ${formatPeriodMonth(periodMonth)} berhasil disimpan! Siap kirim ke Grup WA RT.`
      );
    } catch {
      toast.error('Gagal membuat gambar laporan bulanan.');
    }
  };

  const handleReceiptChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;

    setIsCompressingReceipt(true);
    try {
      const result = await compressBusinessImage(selected);
      if (result.file.size > MAX_RECEIPT_BYTES) {
        throw new Error('Ukuran foto struk melebihi 512 KB. Silakan pilih foto lain.');
      }

      const nextUrl = URL.createObjectURL(result.file);
      setReceiptPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setReceiptFile(result);
      toast.success(
        `Foto struk dikompresi: ${result.originalSizeKB} KB → ${result.compressedSizeKB} KB`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal memproses foto struk belanja.'
      );
    } finally {
      setIsCompressingReceipt(false);
    }
  };

  const handleSaveTransaction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSavingModal || isCompressingReceipt) return;
    if (modalMode !== 'expense' && modalMode !== 'income') return;

    const trimmedTitle = txTitle.trim();
    const numericAmount = Number(txAmount.replace(/\D/g, ''));

    if (trimmedTitle.length < 3 || trimmedTitle.length > 120) {
      toast.error('Keterangan transaksi wajib 3–120 karakter.');
      return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error('Masukkan nominal Rupiah yang valid (lebih dari 0).');
      return;
    }

    if (modalMode === 'expense' && !receiptFile) {
      toast.error('Pengeluaran kas WAJIB melampirkan foto struk belanja agar transparan.');
      return;
    }

    setIsSavingModal(true);
    let uploadedReceiptPath: string | null = null;

    try {
      let receiptUrl: string | null = null;
      let receiptPath: string | null = null;

      if (receiptFile) {
        const path = generateReceiptImagePath(receiptFile.file.type);
        const { error: uploadError } = await supabase.storage
          .from(RT_RECEIPTS_BUCKET)
          .upload(path, receiptFile.file, {
            cacheControl: '3600',
            contentType: receiptFile.file.type,
          });

        if (uploadError) {
          throw new Error('Gagal mengunggah foto struk ke penyimpanan.');
        }

        uploadedReceiptPath = path;
        const { data: pub } = supabase.storage
          .from(RT_RECEIPTS_BUCKET)
          .getPublicUrl(path);
        receiptUrl = pub.publicUrl;
        receiptPath = path;
      }

      const { error: insertError } = await supabase
        .from('rt_cash_transactions')
        .insert({
          rw,
          rt,
          type: modalMode,
          category: txCategory,
          title: trimmedTitle,
          amount: numericAmount,
          transaction_date: txDate || getTodayIsoDate(),
          note: txNote.trim() || null,
          receipt_url: receiptUrl,
          receipt_path: receiptPath,
        });

      if (insertError) {
        throw new Error(insertError.message);
      }

      toast.success(
        modalMode === 'expense'
          ? 'Pengeluaran & foto struk berhasil dicatat!'
          : 'Pemasukan kas berhasil dicatat!'
      );
      setModalMode(null);
      setReceiptFile(null);
      setReceiptPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      await refetch();
    } catch (err) {
      // Hapus foto struk yatim (orphan) di Storage bila penyimpanan database gagal
      if (uploadedReceiptPath) {
        await supabase.storage.from(RT_RECEIPTS_BUCKET).remove([uploadedReceiptPath]);
      }
      toast.error(
        err instanceof Error ? err.message : 'Gagal menyimpan transaksi kas.'
      );
    } finally {
      setIsSavingModal(false);
    }
  };

  const handleSaveHousehold = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSavingModal) return;

    const cleanHouse = houseNumber.trim();
    const cleanLabel = residentLabel.trim();
    const cleanDues = Number(monthlyDues.replace(/\D/g, ''));
    const cleanCode = accessCode.replace(/\D/g, '').trim();
    const cleanWaInput = householdWa.trim();
    let normalizedWa: string | null = null;

    if (cleanHouse.length < 1 || cleanHouse.length > 30) {
      toast.error('Nomor rumah wajib diisi (contoh: No. 14 atau Blok C No. 08).');
      return;
    }

    if (cleanLabel.length < 2 || cleanLabel.length > 80) {
      toast.error('Nama singkat KK wajib diisi (contoh: Kel. Bpk. Hendra).');
      return;
    }

    if (cleanWaInput) {
      if (!isValidWhatsAppNumber(cleanWaInput)) {
        toast.error('Format Nomor WhatsApp KK tidak valid (contoh: 081234567890).');
        return;
      }
      normalizedWa = normalizeWhatsAppNumber(cleanWaInput);
    }

    if (!/^\d{4}$/.test(cleanCode)) {
      toast.error('Kode Akses Rumah wajib 4 digit angka (untuk cek iuran pribadi warga).');
      return;
    }

    if (!Number.isFinite(cleanDues) || cleanDues < 0) {
      toast.error('Nominal iuran bulanan tidak valid.');
      return;
    }

    setIsSavingModal(true);
    try {
      if (editingHousehold) {
        const { error: updateError } = await supabase
          .from('rt_households')
          .update({
            house_number: cleanHouse,
            resident_label: cleanLabel,
            monthly_dues_amount: cleanDues,
            access_code: cleanCode,
            whatsapp_number: normalizedWa,
          })
          .eq('id', editingHousehold.id);

        if (updateError) {
          if (updateError.code === '23505') {
            throw new Error(`Nomor rumah "${cleanHouse}" sudah terdaftar di RT ${rt} / RW ${rw}.`);
          }
          throw new Error(updateError.message);
        }

        toast.success(`Data rumah "${cleanHouse} — ${cleanLabel}" berhasil diperbarui!`);
      } else {
        const { error: insertError } = await supabase.from('rt_households').insert({
          rw,
          rt,
          house_number: cleanHouse,
          resident_label: cleanLabel,
          monthly_dues_amount: cleanDues,
          access_code: cleanCode,
          whatsapp_number: normalizedWa,
        });

        if (insertError) {
          if (insertError.code === '23505') {
            throw new Error(`Nomor rumah "${cleanHouse}" sudah terdaftar di RT ${rt} / RW ${rw}.`);
          }
          throw new Error(insertError.message);
        }

        toast.success(`Rumah "${cleanHouse} — ${cleanLabel}" berhasil ditambahkan!`);
      }

      setModalMode(null);
      setEditingHousehold(null);
      await refetch();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal menyimpan data rumah warga.'
      );
    } finally {
      setIsSavingModal(false);
    }
  };

  const handleMarkPaid = async (household: RtHousehold) => {
    if (busyHouseholdId) return;
    setBusyHouseholdId(household.id);

    try {
      const payAmount = household.monthly_dues_amount > 0 ? household.monthly_dues_amount : 50000;

      const { data: paymentRow, error: payError } = await supabase
        .from('rt_dues_payments')
        .insert({
          household_id: household.id,
          rw,
          rt,
          period_month: periodMonth,
          amount: payAmount,
          note: 'Iuran Sampah, Keamanan & Kas RT',
        })
        .select('id')
        .single();

      if (payError || !paymentRow) {
        throw new Error('Gagal mencatat pelunasan iuran.');
      }

      // Catat otomatis ke buku mutasi kas RT agar saldo langsung sinkron real-time.
      const txDateInPeriod =
        periodMonth === getCurrentPeriodMonth() ? getTodayIsoDate() : `${periodMonth}-01`;

      // PRINSIP PRIVASI: judul mutasi kas publik tidak menyebut nama/no. rumah individu
      const { error: txError } = await supabase.from('rt_cash_transactions').insert({
        rw,
        rt,
        type: 'income',
        category: 'iuran_warga',
        title: `Setoran Iuran Warga — ${formatPeriodMonth(periodMonth)}`,
        amount: payAmount,
        transaction_date: txDateInPeriod,
        note: `Tercatat otomatis dari pelunasan iuran RT ${rt} / RW ${rw}`,
        dues_payment_id: paymentRow.id,
      });

      if (txError) {
        // Rollback atomik: hapus baris pembayaran agar status lunas & saldo kas tidak timpang
        await supabase.from('rt_dues_payments').delete().eq('id', paymentRow.id);
        throw new Error('Gagal mencatat ke buku kas. Status lunas dibatalkan otomatis, silakan coba lagi.');
      }

      toast.success(
        `${household.house_number} (${household.resident_label}) ditandai LUNAS & saldo kas bertambah!`
      );
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menandai lunas.');
    } finally {
      setBusyHouseholdId(null);
    }
  };

  const handleCancelPayment = async (household: RtHousehold, payment: RtDuesPayment) => {
    if (busyHouseholdId) return;
    const ok = window.confirm(
      `Batalkan status LUNAS untuk ${household.house_number} (${household.resident_label}) bulan ${formatPeriodMonth(periodMonth)}? Saldo kas akan otomatis dikurangi.`
    );
    if (!ok) return;

    setBusyHouseholdId(household.id);
    try {
      // ON DELETE CASCADE otomatis menghapus baris mutasi kas terkait dues_payment_id.
      const { error: delError } = await supabase
        .from('rt_dues_payments')
        .delete()
        .eq('id', payment.id);

      if (delError) {
        throw new Error('Gagal membatalkan status lunas.');
      }

      toast.success(`Status lunas ${household.house_number} dibatalkan.`);
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membatalkan pembayaran.');
    } finally {
      setBusyHouseholdId(null);
    }
  };

  const handleDeleteHousehold = async (household: RtHousehold) => {
    if (busyHouseholdId) return;
    const ok = window.confirm(
      `Hapus data rumah "${household.house_number} — ${household.resident_label}" dari RT ${rt} / RW ${rw}?`
    );
    if (!ok) return;

    setBusyHouseholdId(household.id);
    try {
      const { error: delError } = await supabase
        .from('rt_households')
        .delete()
        .eq('id', household.id);

      if (delError) throw new Error('Gagal menghapus data rumah.');
      toast.success(`Rumah ${household.house_number} berhasil dihapus.`);
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus rumah.');
    } finally {
      setBusyHouseholdId(null);
    }
  };

  const handleDeleteTransaction = async (tx: RtCashTransaction) => {
    if (busyTxId) return;
    const ok = window.confirm(
      `Hapus permanen transaksi "${tx.title}" (${formatRupiah(tx.amount)})?`
    );
    if (!ok) return;

    setBusyTxId(tx.id);
    try {
      // Hapus file foto struk asli di Storage jika bukan data seed.
      if (tx.receipt_path && !tx.receipt_path.startsWith('seed/')) {
        await supabase.storage.from(RT_RECEIPTS_BUCKET).remove([tx.receipt_path]);
      }

      // Jika transaksi berasal dari pelunasan iuran, hapus dues_payment agar sinkron.
      if (tx.dues_payment_id) {
        const { error: payDelError } = await supabase
          .from('rt_dues_payments')
          .delete()
          .eq('id', tx.dues_payment_id);
        if (payDelError) throw new Error('Gagal menghapus transaksi iuran terkait.');
      } else {
        const { error: txDelError } = await supabase
          .from('rt_cash_transactions')
          .delete()
          .eq('id', tx.id);
        if (txDelError) throw new Error('Gagal menghapus transaksi kas.');
      }

      toast.success('Transaksi kas berhasil dihapus.');
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus transaksi.');
    } finally {
      setBusyTxId(null);
    }
  };

  const handleCopyPublicLink = async () => {
    const url = `${window.location.origin}/kas?rw=${rw}&rt=${rt}&bulan=${periodMonth}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(
        `Link transparansi RT ${rt} / RW ${rw} disalin! Silakan kirim ke Grup WA RT.`
      );
    } catch {
      toast.error('Gagal menyalin link.');
    }
  };

  const handleExportCsv = () => {
    exportKasMonthlyCsv({
      rw,
      rt,
      periodMonth,
      totalBalance,
      transactions: periodTransactions,
      households,
      payments,
    });
    toast.success(`Laporan Kas RT ${rt} / RW ${rw} (.csv) berhasil diunduh!`);
  };

  const inputClass =
    'h-12 w-full rounded-xl border border-slate-300 bg-surface px-3.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-slate-100';

  return (
    <div className="space-y-4">
      {/* Pemilih RW/RT/Bulan & Tautan Publik */}
      <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-ink-primary">
              Buku Kas &amp; Iuran RT {rt} / RW {rw}
            </h2>
            {rwHint && <p className="text-xs text-ink-secondary">Kawasan: {rwHint}</p>}
          </div>

          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Button
              variant="primary"
              size="sm"
              onClick={handleDownloadMonthlyPoster}
              disabled={isLoading || Boolean(error)}
              leftIcon={<ImageDown className="h-4 w-4" aria-hidden="true" />}
              className="col-span-2 w-full sm:w-auto"
            >
              Poster WA (PNG)
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={openPaymentSettingsModal}
              disabled={isLoading || Boolean(error)}
              leftIcon={<Landmark className="h-4 w-4 text-brand-600" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              Rekening / QRIS
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleCopyPublicLink()}
              leftIcon={<Copy className="h-4 w-4 text-brand-600" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              Salin Link
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportCsv}
              disabled={isLoading || Boolean(error)}
              leftIcon={<FileSpreadsheet className="h-4 w-4 text-brand-600" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              CSV Kas
            </Button>
            <Link
              to={`/kas?rw=${rw}&rt=${rt}&bulan=${periodMonth}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-100 sm:w-auto"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>Halaman Publik</span>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="relative">
            <select
              aria-label="Pilih RW Kas"
              value={rw}
              onChange={(e) => {
                const nextRw = e.target.value;
                setRw(nextRw);
                const allowedRts = getRtOptionsForRw(nextRw);
                if (!allowedRts.includes(rt)) {
                  setRt(allowedRts[0] ?? '01');
                }
              }}
              className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-canvas pr-8 pl-3 text-base font-semibold text-ink-primary focus:border-brand-600 focus:outline-none"
            >
              {RW_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  RW {item}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-ink-secondary" />
          </div>

          <div className="relative">
            <select
              aria-label="Pilih RT Kas"
              value={rt}
              onChange={(e) => setRt(e.target.value)}
              className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-canvas pr-8 pl-3 text-base font-semibold text-ink-primary focus:border-brand-600 focus:outline-none"
            >
              {rtOptions.map((item) => (
                <option key={item} value={item}>
                  RT {item}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-ink-secondary" />
          </div>

          <button
            type="button"
            onClick={() => setIsAdminCalendarOpen(true)}
            aria-label="Buka kalender untuk memilih bulan dan tahun kas"
            className="col-span-2 flex h-12 items-center justify-between gap-2 rounded-xl border border-slate-300 bg-canvas px-3 text-left text-base font-semibold text-ink-primary transition-colors hover:border-brand-600/60 hover:bg-surface sm:col-span-1 cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-2">
              <CalendarDays className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              <span className="truncate">{formatPeriodMonth(periodMonth)}</span>
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
          </button>
        </div>
      </section>

      {isLoading ? (
        <div className="space-y-3" role="status" aria-label="Memuat data kas Bendahara">
          <div className="grid grid-cols-3 gap-2.5">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      ) : error ? (
        <section
          role="alert"
          className="rounded-2xl border border-red-200 bg-surface p-6 text-center shadow-xs"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-rejected-bg text-status-rejected-text">
            {isSchemaMissing ? (
              <Database className="h-6 w-6" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
            )}
          </div>
          <h3 className="mt-3 text-lg font-bold text-ink-primary">
            {isSchemaMissing
              ? 'Jalankan docs/schema_kas_rt.sql di Supabase Terlebih Dahulu'
              : 'Gagal Memuat Data Kas RT'}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">{error}</p>
          <div className="mx-auto mt-4 max-w-xs">
            <Button
              variant="primary"
              fullWidth
              onClick={() => void refetch()}
              leftIcon={<RefreshCw className="h-5 w-5" aria-hidden="true" />}
            >
              Coba Lagi
            </Button>
          </div>
        </section>
      ) : (
        <>
          {/* 3 Kartu KPI Kas RT */}
          <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-200 bg-brand-50/70 p-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 uppercase">
                <Wallet className="h-4 w-4" aria-hidden="true" />
                <span>Saldo Kas Saat Ini</span>
              </p>
              <p className="mt-1.5 text-2xl font-extrabold text-ink-primary">
                {formatRupiah(totalBalance)}
              </p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface p-4">
              <p className="text-xs font-bold text-ink-secondary uppercase">
                Mutasi {formatPeriodMonth(periodMonth)}
              </p>
              <p className="mt-1 text-sm font-bold text-brand-700">
                Masuk: +{formatRupiah(periodIncome)}
              </p>
              <p className="text-sm font-bold text-red-700">
                Keluar: -{formatRupiah(periodExpense)}
              </p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface p-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-secondary uppercase">
                <Users className="h-4 w-4 text-brand-600" aria-hidden="true" />
                <span>Status Iuran Bulan Ini</span>
              </p>
              <p className="mt-1.5 text-2xl font-extrabold text-ink-primary">
                {paidCount} / {households.length}{' '}
                <span className="text-sm font-semibold text-ink-secondary">rumah</span>
              </p>
            </div>
          </section>

          {/* 3 Tombol Aksi Utama Bendahara */}
          <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <Button
              variant="danger"
              fullWidth
              onClick={() => openTransactionModal('expense')}
              leftIcon={<Receipt className="h-5 w-5" aria-hidden="true" />}
            >
              + Catat Pengeluaran (Struk)
            </Button>
            <Button
              variant="primary"
              fullWidth
              onClick={() => openTransactionModal('income')}
              leftIcon={<Plus className="h-5 w-5" aria-hidden="true" />}
            >
              + Pemasukan Lain
            </Button>
            <Button
              variant="secondary"
              fullWidth
              onClick={openHouseholdModal}
              leftIcon={<Home className="h-5 w-5 text-brand-600" aria-hidden="true" />}
            >
              + Tambah Rumah / KK
            </Button>
          </section>

          {/* Sub-Tab Bendahara */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-border-subtle bg-surface p-1.5 shadow-xs">
            <button
              type="button"
              onClick={() => setActiveSubTab('iuran')}
              className={[
                'inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition-colors sm:px-3 sm:text-sm cursor-pointer',
                activeSubTab === 'iuran'
                  ? 'bg-brand-600 text-white'
                  : 'text-ink-secondary hover:bg-slate-100',
              ].join(' ')}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Iuran ({paidCount}/{households.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('mutasi')}
              className={[
                'inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition-colors sm:px-3 sm:text-sm cursor-pointer',
                activeSubTab === 'mutasi'
                  ? 'bg-brand-600 text-white'
                  : 'text-ink-secondary hover:bg-slate-100',
              ].join(' ')}
            >
              <Receipt className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Mutasi ({periodTransactions.length})</span>
            </button>
          </div>

          {activeSubTab === 'iuran' ? (
            households.length === 0 ? (
              <section className="rounded-2xl border border-border-subtle bg-surface p-6 text-center">
                <p className="text-base font-bold text-ink-primary">
                  Belum ada daftar rumah di RT {rt} / RW {rw}
                </p>
                <p className="mt-1 text-sm text-ink-secondary">
                  Tambahkan daftar rumah/KK (misal: No. 01 — Kel. Bpk. Ahmad) agar Bendahara bisa mencentang lunas 1 ketukan setiap bulan.
                </p>
                <div className="mx-auto mt-4 max-w-xs">
                  <Button
                    variant="primary"
                    fullWidth
                    onClick={openHouseholdModal}
                    leftIcon={<Plus className="h-5 w-5" aria-hidden="true" />}
                  >
                    Tambah Rumah Pertama
                  </Button>
                </div>
              </section>
            ) : (
              <div className="space-y-2.5">
                {households.map((hh) => {
                  const payment = paymentByHousehold.get(hh.id);
                  const isBusy = busyHouseholdId === hh.id;

                  return (
                    <article
                      key={hh.id}
                      className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-ink-primary">
                            {hh.house_number} — {hh.resident_label}
                          </h3>
                          {payment ? (
                            <Badge variant="approved">Lunas</Badge>
                          ) : (
                            <Badge variant="pending">Belum Bayar</Badge>
                          )}
                        </div>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-secondary">
                          <span>
                            Iuran:{' '}
                            <strong className="text-ink-primary">
                              {formatRupiah(hh.monthly_dues_amount)}
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-1 font-medium text-brand-700">
                            <KeyRound className="h-3 w-3" aria-hidden="true" />
                            Kode: <strong>{hh.access_code}</strong>
                          </span>
                          {payment && <span>· Dibayar {formatShortDate(payment.paid_at)}</span>}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {payment ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={Boolean(busyHouseholdId)}
                            isLoading={isBusy}
                            onClick={() => void handleCancelPayment(hh, payment)}
                            leftIcon={<Undo2 className="h-4 w-4" aria-hidden="true" />}
                            className="flex-1 sm:flex-none"
                          >
                            Batalkan Lunas
                          </Button>
                        ) : (
                          <>
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={Boolean(busyHouseholdId)}
                              isLoading={isBusy}
                              onClick={() => void handleMarkPaid(hh)}
                              leftIcon={<Check className="h-4 w-4" aria-hidden="true" />}
                              className="flex-1 sm:flex-none"
                            >
                              Tandai Lunas
                            </Button>

                            {hh.whatsapp_number && (
                              <a
                                href={buildPoliteDuesReminderUrl({
                                  phone: hh.whatsapp_number,
                                  residentLabel: hh.resident_label,
                                  houseNumber: hh.house_number,
                                  rt,
                                  rw,
                                  periodLabel: formatPeriodMonth(periodMonth),
                                  amountFormatted: formatRupiah(hh.monthly_dues_amount),
                                  kelurahanName: KELURAHAN_PROFILE.name,
                                })}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-100"
                              >
                                <WhatsAppIcon className="h-4 w-4 shrink-0 text-wa-600" />
                                <span>Ingatkan WA</span>
                              </a>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          disabled={Boolean(busyHouseholdId)}
                          onClick={() => openEditHouseholdModal(hh)}
                          aria-label={`Edit data rumah ${hh.house_number}`}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-surface text-ink-primary hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(busyHouseholdId)}
                          onClick={() => void handleDeleteHousehold(hh)}
                          aria-label={`Hapus data rumah ${hh.house_number}`}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : periodTransactions.length === 0 ? (
            <section className="rounded-2xl border border-border-subtle bg-surface p-6 text-center">
              <p className="text-base font-bold text-ink-primary">
                Belum ada mutasi kas pada {formatPeriodMonth(periodMonth)}
              </p>
              <p className="mt-1 text-sm text-ink-secondary">
                Catat pemasukan atau pengeluaran (dengan foto struk belanja) agar warga langsung bisa memantaunya di halaman publik /kas.
              </p>
            </section>
          ) : (
            <div className="space-y-2.5">
              {periodTransactions.map((tx) => {
                const isIncome = tx.type === 'income';
                const isBusy = busyTxId === tx.id;
                return (
                  <article
                    key={tx.id}
                    className="rounded-2xl border border-border-subtle bg-surface p-3.5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          className={[
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                            isIncome
                              ? 'bg-status-approved-bg text-brand-700'
                              : 'bg-status-rejected-bg text-status-rejected-text',
                          ].join(' ')}
                        >
                          {isIncome ? (
                            <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <h3 className="break-words text-sm font-bold text-ink-primary">
                            {formatTransactionTitle(tx.title)}
                          </h3>
                          <p className="mt-0.5 text-xs text-ink-secondary">
                            {CASH_CATEGORY_LABELS[tx.category]} · {formatShortDate(tx.transaction_date)}
                          </p>
                          {tx.note && (
                            <p className="mt-1 break-words text-xs text-ink-secondary">
                              {tx.note}
                            </p>
                          )}
                        </div>
                      </div>

                      <p
                        className={[
                          'shrink-0 text-sm font-extrabold',
                          isIncome ? 'text-brand-700' : 'text-red-700',
                        ].join(' ')}
                      >
                        {isIncome ? '+' : '-'}
                        {formatRupiah(tx.amount)}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle pt-2.5">
                      {tx.receipt_url && (
                        <button
                          type="button"
                          onClick={() => setPreviewReceipt(tx)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700 hover:bg-brand-100 cursor-pointer"
                        >
                          <Receipt className="h-4 w-4" aria-hidden="true" />
                          <span>Lihat Struk</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={Boolean(busyTxId)}
                        onClick={() => void handleDeleteTransaction(tx)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>Hapus</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Modal Catat Pengeluaran / Pemasukan / Tambah Rumah */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={closeModal}
        >
          <div
            className="animate-sheet-up flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl border border-border-subtle bg-surface shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
              <h3 className="text-lg font-bold text-ink-primary">
                {modalMode === 'expense'
                  ? `Catat Pengeluaran RT ${rt} / RW ${rw}`
                  : modalMode === 'income'
                    ? `Catat Pemasukan Lain RT ${rt} / RW ${rw}`
                    : modalMode === 'payment-settings'
                      ? `Rekening & QRIS Kas RT ${rt} / RW ${rw}`
                      : editingHousehold
                        ? `Edit Rumah ${editingHousehold.house_number}`
                        : `Tambah Rumah / KK di RT ${rt} / RW ${rw}`}
              </h3>
              <button
                type="button"
                disabled={isSavingModal}
                onClick={closeModal}
                aria-label="Tutup form"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-secondary hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {modalMode === 'payment-settings' ? (
              <form
                onSubmit={(e) => void handleSavePaymentSettings(e)}
                className="space-y-4 overflow-y-auto px-5 py-4"
              >
                <div className="space-y-1.5">
                  <label htmlFor="ps-name" className="block text-base font-semibold text-ink-primary">
                    Nama Bendahara RT <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="ps-name"
                    type="text"
                    maxLength={80}
                    value={treasurerName}
                    onChange={(e) => setTreasurerName(e.target.value)}
                    placeholder="Contoh: Ibu Hj. Sulastri (Bendahara RT 10)"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ps-wa" className="block text-base font-semibold text-ink-primary">
                    Nomor WhatsApp Bendahara <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="ps-wa"
                    type="tel"
                    inputMode="tel"
                    value={treasurerWa}
                    onChange={(e) => setTreasurerWa(e.target.value)}
                    placeholder="Contoh: 0812-3456-7890"
                    className={inputClass}
                  />
                  <p className="text-xs text-ink-secondary">
                    Dipakai warga untuk mengirim bukti transfer langsung dari tab Cek Iuran Saya.
                    {treasurerWa.trim() && (
                      <>
                        {' '}
                        Format WA:{' '}
                        <strong
                          className={
                            isValidWhatsAppNumber(treasurerWa)
                              ? 'text-brand-700'
                              : 'text-red-600'
                          }
                        >
                          {normalizeWhatsAppNumber(treasurerWa)}
                        </strong>
                      </>
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="ps-bank" className="block text-base font-semibold text-ink-primary">
                      Nama Bank
                    </label>
                    <input
                      id="ps-bank"
                      type="text"
                      maxLength={50}
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="Contoh: Bank DKI / BCA"
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="ps-acc" className="block text-base font-semibold text-ink-primary">
                      Nomor Rekening
                    </label>
                    <input
                      id="ps-acc"
                      type="text"
                      inputMode="numeric"
                      maxLength={40}
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      placeholder="Contoh: 104200889910"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ps-holder" className="block text-base font-semibold text-ink-primary">
                    Atas Nama Rekening
                  </label>
                  <input
                    id="ps-holder"
                    type="text"
                    maxLength={80}
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    placeholder="Contoh: Kas RT 10 RW 04 Meruya Utara"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="ps-qris" className="block text-base font-semibold text-ink-primary">
                    Gambar QRIS Resmi Kas RT{' '}
                    <span className="text-xs font-normal text-ink-secondary">(Opsional)</span>
                  </label>
                  <input
                    ref={qrisInputRef}
                    id="ps-qris"
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleQrisChange(e)}
                    className="sr-only"
                  />

                  {qrisPreviewUrl ? (
                    <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-brand-50/40 p-3">
                      <img
                        src={qrisPreviewUrl}
                        alt="Pratinjau QRIS Kas RT"
                        className="max-h-44 w-full rounded-xl object-contain bg-slate-100"
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        fullWidth
                        disabled={isSavingModal || isCompressingReceipt}
                        onClick={() => qrisInputRef.current?.click()}
                        leftIcon={<QrCode className="h-4 w-4" aria-hidden="true" />}
                      >
                        Ganti Gambar QRIS
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isSavingModal || isCompressingReceipt}
                      onClick={() => qrisInputRef.current?.click()}
                      className="flex min-h-28 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-slate-300 bg-canvas px-4 py-4 text-center hover:border-brand-600 hover:bg-brand-50/40 cursor-pointer"
                    >
                      <QrCode className="h-7 w-7 text-brand-600" aria-hidden="true" />
                      <span className="text-sm font-semibold text-ink-primary">
                        Ketuk untuk Unggah Foto QRIS Kas RT
                      </span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                  <Button
                    variant="secondary"
                    fullWidth
                    disabled={isSavingModal || isCompressingReceipt}
                    onClick={closeModal}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    fullWidth
                    isLoading={isSavingModal}
                    disabled={isSavingModal || isCompressingReceipt}
                  >
                    Simpan Info
                  </Button>
                </div>
              </form>
            ) : modalMode === 'household' ? (
              <form
                onSubmit={(e) => void handleSaveHousehold(e)}
                className="space-y-4 overflow-y-auto px-5 py-4"
              >
                <div className="space-y-1.5">
                  <label htmlFor="hh-number" className="block text-base font-semibold text-ink-primary">
                    Nomor Rumah / Blok <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="hh-number"
                    type="text"
                    maxLength={30}
                    value={houseNumber}
                    onChange={(e) => setHouseNumber(e.target.value)}
                    placeholder="Contoh: No. 14 atau Blok C No. 08"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="hh-label" className="block text-base font-semibold text-ink-primary">
                    Nama Singkat KK <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="hh-label"
                    type="text"
                    maxLength={80}
                    value={residentLabel}
                    onChange={(e) => setResidentLabel(e.target.value)}
                    placeholder="Contoh: Kel. Bpk. Hendra"
                    className={inputClass}
                  />
                  <p className="text-xs text-ink-secondary">
                    Privasi terjaga: nama rumah hanya tampil di Panel Bendahara dan saat warga mengecek rumahnya sendiri dengan Kode 4 digit (<strong>{houseNumber || 'No. 14'} — {residentLabel || 'Kel. Bpk. Hendra'}</strong>).
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="hh-wa" className="block text-base font-semibold text-ink-primary">
                    Nomor WhatsApp KK{' '}
                    <span className="text-xs font-normal text-ink-secondary">
                      (Opsional — untuk pengingat sopan)
                    </span>
                  </label>
                  <input
                    id="hh-wa"
                    type="tel"
                    inputMode="tel"
                    value={householdWa}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setHouseholdWa(nextVal);
                      const digits = nextVal.replace(/\D/g, '');
                      if (digits.length >= 4 && !accessCode) {
                        setAccessCode(digits.slice(-4));
                      }
                    }}
                    placeholder="Contoh: 0812-3456-7890"
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="hh-code" className="block text-base font-semibold text-ink-primary">
                      Kode Akses (4 Digit) <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="hh-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={accessCode}
                      onChange={(e) =>
                        setAccessCode(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="Misal: 7890"
                      className={inputClass}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="hh-dues" className="block text-base font-semibold text-ink-primary">
                      Iuran Bulanan (Rp) <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="hh-dues"
                      type="text"
                      inputMode="numeric"
                      value={monthlyDues}
                      onChange={(e) => setMonthlyDues(e.target.value.replace(/\D/g, ''))}
                      placeholder="50000"
                      className={inputClass}
                    />
                  </div>
                </div>
                <p className="text-xs text-ink-secondary">
                  Kode Akses 4 digit dipakai warga untuk mengecek status lunas rumahnya sendiri secara privat di <strong>/kas</strong>.
                </p>

                <div className="grid grid-cols-2 gap-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                  <Button variant="secondary" fullWidth disabled={isSavingModal} onClick={closeModal}>
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    fullWidth
                    isLoading={isSavingModal}
                    disabled={isSavingModal}
                  >
                    {editingHousehold ? 'Simpan Perubahan' : 'Simpan Rumah'}
                  </Button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={(e) => void handleSaveTransaction(e)}
                className="space-y-4 overflow-y-auto px-5 py-4"
              >
                <div className="space-y-1.5">
                  <label htmlFor="tx-title" className="block text-base font-semibold text-ink-primary">
                    Keterangan Transaksi <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="tx-title"
                    type="text"
                    maxLength={120}
                    value={txTitle}
                    onChange={(e) => setTxTitle(e.target.value)}
                    placeholder={
                      modalMode === 'expense'
                        ? 'Contoh: Beli 3 Lampu LED Jalan Gang Mawar'
                        : 'Contoh: Saldo Awal Kas / Donasi Warga'
                    }
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="tx-cat" className="block text-base font-semibold text-ink-primary">
                      Kategori <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <select
                        id="tx-cat"
                        value={txCategory}
                        onChange={(e) => setTxCategory(e.target.value as CashTransactionCategory)}
                        className={`${inputClass} appearance-none pr-10`}
                      >
                        {(modalMode === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map(
                          (cat) => (
                            <option key={cat} value={cat}>
                              {CASH_CATEGORY_LABELS[cat]}
                            </option>
                          )
                        )}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-ink-secondary" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="tx-date" className="block text-base font-semibold text-ink-primary">
                      Tanggal <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="tx-date"
                      type="date"
                      value={txDate}
                      onChange={(e) => setTxDate(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tx-amount" className="block text-base font-semibold text-ink-primary">
                    Nominal (Rp) <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="tx-amount"
                    type="text"
                    inputMode="numeric"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value.replace(/\D/g, ''))}
                    placeholder="Contoh: 135000"
                    className={inputClass}
                  />
                  {txAmount && Number(txAmount) > 0 && (
                    <p className="text-xs font-semibold text-brand-700">
                      Terbaca: {formatRupiah(Number(txAmount))}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tx-note" className="block text-base font-semibold text-ink-primary">
                    Catatan Tambahan <span className="text-xs font-normal text-ink-secondary">(Opsional)</span>
                  </label>
                  <textarea
                    id="tx-note"
                    rows={2}
                    maxLength={250}
                    value={txNote}
                    onChange={(e) => setTxNote(e.target.value)}
                    placeholder="Misal: Dibeli di Toko Listrik Meruya Ilir"
                    className="w-full rounded-xl border border-slate-300 bg-surface px-3.5 py-2.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none"
                  />
                </div>

                {/* Upload Foto Struk Belanja (Wajib untuk Pengeluaran) */}
                <div className="space-y-2">
                  <label htmlFor="tx-receipt" className="block text-base font-semibold text-ink-primary">
                    Foto Struk / Bukti Transaksi{' '}
                    {modalMode === 'expense' ? (
                      <span className="text-red-600">* (Wajib)</span>
                    ) : (
                      <span className="text-xs font-normal text-ink-secondary">(Opsional)</span>
                    )}
                  </label>

                  <input
                    ref={receiptInputRef}
                    id="tx-receipt"
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleReceiptChange(e)}
                    className="sr-only"
                  />

                  {receiptPreviewUrl && receiptFile ? (
                    <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-brand-50/40 p-3">
                      <img
                        src={receiptPreviewUrl}
                        alt="Pratinjau foto struk"
                        className="max-h-48 w-full rounded-xl object-contain bg-slate-100"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-xl bg-status-approved-bg px-2.5 py-1 text-xs font-semibold text-status-approved-text">
                          Terkompresi: {receiptFile.compressedSizeKB} KB
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isSavingModal || isCompressingReceipt}
                          onClick={() => receiptInputRef.current?.click()}
                          leftIcon={<Camera className="h-4 w-4" aria-hidden="true" />}
                        >
                          Ganti Struk
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isSavingModal || isCompressingReceipt}
                      onClick={() => receiptInputRef.current?.click()}
                      className="flex min-h-32 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-canvas px-4 py-5 text-center transition-colors hover:border-brand-600 hover:bg-brand-50/40 cursor-pointer"
                    >
                      {isCompressingReceipt ? (
                        <>
                          <Loader2 className="h-7 w-7 animate-spin text-brand-600" aria-hidden="true" />
                          <span className="text-sm font-semibold text-ink-primary">
                            Mengompres foto struk...
                          </span>
                        </>
                      ) : (
                        <>
                          <ImagePlus className="h-7 w-7 text-brand-600" aria-hidden="true" />
                          <span className="text-sm font-semibold text-ink-primary">
                            Ketuk untuk Foto Struk Belanja / Pilih Galeri
                          </span>
                          <span className="text-xs text-ink-secondary">
                            Otomatis dikompresi ringan (&le; 150 KB)
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                  <Button
                    variant="secondary"
                    fullWidth
                    disabled={isSavingModal || isCompressingReceipt}
                    onClick={closeModal}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant={modalMode === 'expense' ? 'danger' : 'primary'}
                    fullWidth
                    isLoading={isSavingModal}
                    disabled={isSavingModal || isCompressingReceipt}
                  >
                    {isSavingModal ? 'Menyimpan...' : 'Simpan Catatan'}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <KasCalendarPicker
        hideTrigger
        isOpen={isAdminCalendarOpen}
        onOpenChange={setIsAdminCalendarOpen}
        periodMonth={periodMonth}
        selectedDate={null}
        transactions={periodTransactions}
        onChange={(nextPeriod) => setPeriodMonth(nextPeriod)}
      />

      <ReceiptPreviewModal
        transaction={previewReceipt}
        onClose={() => setPreviewReceipt(null)}
      />

      {/* QR Code tersembunyi untuk merender Poster Laporan Kas Bulanan PNG */}
      <div ref={hiddenQrWrapperRef} className="sr-only" aria-hidden="true">
        <QRCodeCanvas
          value={publicKasUrl}
          size={220}
          marginSize={4}
          level="M"
          bgColor="#FFFFFF"
          fgColor="#0F172A"
        />
      </div>
    </div>
  );
}
