import { getRwAreaHint, KELURAHAN_PROFILE, RW_OPTIONS } from './kelurahan';
import { supabase } from './supabase';
import type { Business, Category } from '../types/database';

export interface AssistantActionLink {
  label: string;
  to: string;
}

export interface AssistantReply {
  text: string;
  businesses?: Business[];
  actionLink?: AssistantActionLink;
  quickReplies?: string[];
}

type CategorySummary = Pick<Category, 'id' | 'name' | 'slug' | 'icon'>;

interface RawAssistantBusiness extends Omit<Business, 'categories'> {
  categories?: CategorySummary | CategorySummary[] | null;
}

function normalizeRow(row: RawAssistantBusiness): Business {
  const categoryRelation = Array.isArray(row.categories)
    ? row.categories[0]
    : (row.categories ?? undefined);
  return { ...row, categories: categoryRelation };
}

function sanitizeOrKeyword(input: string): string {
  return input
    .replace(/[,()\\*%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CATEGORY_KEYWORD_MAP: Array<{ slug: string; keywords: string[] }> = [
  {
    slug: 'kuliner',
    keywords: [
      'kuliner',
      'makan',
      'makanan',
      'jajanan',
      'jajan',
      'nasi',
      'lontong',
      'ayam',
      'kue',
      'roti',
      'katering',
      'catering',
      'snack',
      'bakso',
      'mie',
      'kopi',
      'minuman',
      'sarapan',
      'gorengan',
    ],
  },
  {
    slug: 'jasa-servis',
    keywords: [
      'servis',
      'service',
      'jasa',
      'ac',
      'kulkas',
      'mesin cuci',
      'tukang',
      'bengkel',
      'listrik',
      'elektronik',
      'cuci ac',
      'perbaikan',
      'laundry',
    ],
  },
  {
    slug: 'warung-sembako',
    keywords: [
      'sembako',
      'warung',
      'beras',
      'galon',
      'gas',
      'lpg',
      'elpiji',
      'minyak',
      'telur',
      'kelontong',
      'air minum',
    ],
  },
  {
    slug: 'jahit-fashion',
    keywords: [
      'jahit',
      'penjahit',
      'permak',
      'baju',
      'celana',
      'kebaya',
      'gamis',
      'fashion',
      'resleting',
      'seragam',
      'busana',
    ],
  },
  {
    slug: 'kesehatan-les',
    keywords: [
      'les',
      'bimbel',
      'calistung',
      'privat',
      'guru',
      'matematika',
      'pijat',
      'urut',
      'kesehatan',
      'bekam',
      'herbal',
    ],
  },
];

const STOP_WORDS = new Set([
  'cari',
  'carikan',
  'tolong',
  'ada',
  'gak',
  'ga',
  'tidak',
  'di',
  'ke',
  'yang',
  'dekat',
  'sekitar',
  'area',
  'wilayah',
  'mau',
  'butuh',
  'ingin',
  'beli',
  'pesan',
  'usaha',
  'umkm',
  'toko',
  'warga',
  'meruya',
  'utara',
  'kelurahan',
  'dong',
  'ya',
  'nih',
  'rekomendasi',
  'info',
  'mana',
  'siapa',
  'apa',
  'saja',
  'dan',
  'atau',
]);

function extractRw(lower: string): string | null {
  const match = lower.match(/\brw\s*0?([0-9]{1,2})\b/);
  if (!match) return null;
  const padded = match[1].padStart(2, '0');
  return RW_OPTIONS.includes(padded) ? padded : null;
}

function extractRt(lower: string): string | null {
  const match = lower.match(/\brt\s*0?([0-9]{1,2})\b/);
  if (!match) return null;
  const num = Number(match[1]);
  if (num < 1 || num > 20) return null;
  return String(num).padStart(2, '0');
}

function detectCategorySlug(lower: string): string | null {
  for (const entry of CATEGORY_KEYWORD_MAP) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      return entry.slug;
    }
  }
  return null;
}

function extractSearchKeywords(lower: string): string {
  const withoutRtrw = lower
    .replace(/\brw\s*0?[0-9]{1,2}\b/g, ' ')
    .replace(/\brt\s*0?[0-9]{1,2}\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ');

  const meaningful = withoutRtrw
    .split(/\s+/)
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));

  return meaningful.slice(0, 3).join(' ');
}

export const INITIAL_QUICK_REPLIES = [
  'Cari Open PO hari ini',
  'Cari kuliner & jajanan',
  'Tarif antar & ojek warga',
  'Kelola buka/tutup toko',
  'Cara daftar usaha',
];

/**
 * Menjawab pertanyaan warga secara instan menggunakan data resmi Kelurahan Meruya Utara
 * dan pencarian real-time ke tabel `businesses` (status `approved`) di Supabase.
 */
export async function getAssistantReply(
  rawMessage: string,
  categories: Category[]
): Promise<AssistantReply> {
  const message = rawMessage.trim();
  const lower = message.toLowerCase();

  if (!message) {
    return {
      text: `Halo warga ${KELURAHAN_PROFILE.name}! Ketik nama produk, jasa, atau nomor RW (misal: "nasi uduk", "servis AC", atau "usaha di RW 04") untuk saya bantu carikan.`,
      quickReplies: INITIAL_QUICK_REPLIES,
    };
  }

  // 0A. Intent: Open PO Tetangga & 0% Komisi
  if (/\b(open po|pre order|preorder|po tetangga|komisi|biaya aplikasi|potongan)\b/.test(lower)) {
    try {
      const { data: poData } = await supabase
        .from('businesses')
        .select('*, categories(id, name, slug, icon)')
        .eq('status', 'approved')
        .eq('is_open_po', true)
        .limit(4);

      const poStores = ((poData ?? []) as RawAssistantBusiness[]).map(normalizeRow);
      if (poStores.length > 0) {
        return {
          text:
            `Saat ini ada ${poStores.length} UMKM warga yang sedang membuka *Open PO Tetangga* (0% komisi, harga asli warung). Ketuk toko di bawah untuk cek jadwal & sisa kuota PO:`,
          businesses: poStores,
          quickReplies: ['Tarif antar & ojek warga', 'Cari kuliner & jajanan', 'Cara daftar usaha'],
        };
      }
    } catch {
      // Lanjut ke jawaban informasi umum
    }

    return {
      text:
        'UMKM Warga Meruya Utara bebas potongan (*0% komisi platform* — 100% harga masuk ke pelaku usaha) dan mendukung fitur *Open PO Tetangga* lengkap dengan jadwal tutup PO & sisa kuota. Ketuk chip *Open PO* di halaman Beranda untuk melihat toko yang sedang membuka Pre-Order!',
      actionLink: {
        label: 'Lihat Open PO di Beranda',
        to: '/?po=1',
      },
      quickReplies: ['Cari kuliner & jajanan', 'Tarif antar & ojek warga', 'Cara daftar usaha'],
    };
  }

  // 0. Intent: Tarif Antar, Ojek, Jemput Sendiri & Cara Pesan / QRIS
  if (
    /\b(tarif|ongkir|ojek|antar|jemput|kirim ojek|gosend|grab|qris|cara pesan|beli|checkout|lacak)\b/.test(
      lower
    )
  ) {
    return {
      text:
        'Alur pemesanan di UMKM Warga Meruya Utara sangat praktis:\n\n' +
        '1. Pilih toko yang berstatus *BUKA*, tambahkan menu/produk ke keranjang.\n' +
        '2. Pilih metode pengambilan/pengantaran:\n' +
        '   • *Ambil Sendiri ke Toko* — Gratis (Rp 0).\n' +
        '   • *Antar Ojek Warga* — Tarif otomatis per zona RW (Satu RW Rp 3.000 · RW Tetangga Rp 5.000 · Lintas RW Rp 8.000).\n' +
        '   • *Kirim Ojek Sendiri (GoSend/Grab/Ojek)* — Anda kirim driver ke toko.\n' +
        '3. Bayar via *Tunai (COD)* atau scan *QRIS Asli Toko*, lalu pantau status pesanan secara real-time!',
      actionLink: {
        label: 'Lihat & Lacak Pesanan Saya',
        to: '/pesanan',
      },
      quickReplies: ['Cari kuliner & jajanan', 'Kelola buka/tutup toko', 'Cara daftar usaha'],
    };
  }

  // 0B. Intent: Kelola Toko (Buka/Tutup Toko, Menu, Open PO & QRIS)
  if (/\b(buka toko|tutup toko|kelola toko|pin toko|pemilik toko|dashboard penjual|mitra|sebar wa)\b/.test(lower)) {
    return {
      text:
        'Pemilik UMKM memiliki *Dashboard Penjual* khusus (bisa masuk pakai Akun Email Penjual, atau No. WA + PIN 6 angka untuk warung tanpa email):\n\n' +
        '• Sakelar 1-ketuk *Buka / Tutup Toko* & tombol *Sebar Menu ke Grup WA RT*.\n' +
        '• Kelola daftar menu, foto produk, harga, dan stok habis.\n' +
        '• Aktifkan *Mode Open PO Tetangga* (jadwal & kuota) dan unggah *QRIS Asli*.\n' +
        '• Terima & perbarui status pesanan masuk secara real-time.',
      actionLink: {
        label: 'Buka Dashboard Penjual',
        to: '/toko',
      },
      quickReplies: ['Cara daftar usaha', 'Cari Open PO hari ini', 'Tarif antar & ojek warga'],
    };
  }

  // 1. Intent: Cara Daftar Usaha
  if (
    /\b(cara daftar|daftar usaha|daftarkan|tambah usaha|mau jualan|promosi usaha|pasang iklan)\b/.test(
      lower
    )
  ) {
    return {
      text:
        `Mendaftarkan usaha di ${KELURAHAN_PROFILE.appName} ${KELURAHAN_PROFILE.name} 100% GRATIS dan 0% komisi:\n\n` +
        '1. Buka halaman *Daftarkan Usaha* (atau buat Akun Penjual dulu lewat menu *Akun → Daftar Akun*).\n' +
        '2. Isi data usaha (3 langkah ringkas): Info Usaha & RW/RT, Nomor WA + PIN 6 angka & menu awal, lalu unggah foto usaha + QRIS asli.\n' +
        '3. Setelah diverifikasi Pengurus RT/RW, toko Anda langsung tayang dan siap menerima pesanan!',
      actionLink: {
        label: 'Buka Formulir Daftar Usaha',
        to: '/daftar',
      },
      quickReplies: ['Kelola buka/tutup toko', 'Cari Open PO hari ini', 'Info Kantor Kelurahan & RPTRA'],
    };
  }

  // 2. Intent: QRIS Pembayaran Asli Toko
  if (/\b(barcode|poster|stiker|cetak|bayar non tunai|scan qris)\b/.test(lower)) {
    return {
      text:
        'Pembayaran di UMKM Warga mendukung *QRIS Pembayaran Asli* milik masing-masing toko!\n\n' +
        '• Pembeli dapat langsung memperbesar, menyimpan, dan scan QRIS resmi toko saat memesan lalu mengirim bukti bayar.\n' +
        '• Pemilik toko dapat mengunggah gambar QRIS resmi & mencetak *Poster QR Warung* kapan saja di *Dashboard Penjual → Tab Toko*.',
      actionLink: {
        label: 'Buka Dashboard Penjual',
        to: '/toko',
      },
      quickReplies: ['Cara pesan & bayar QRIS', 'Kelola buka/tutup toko', 'Cari kuliner & jajanan'],
    };
  }

  // 3. Intent: Info Resmi Kelurahan Meruya Utara & RPTRA
  if (
    /\b(kantor kelurahan|alamat kelurahan|kode pos|berapa rw|jumlah rw|jumlah rt|info kelurahan|jakpreneur|batas wilayah)\b/.test(
      lower
    ) ||
    (lower.includes('rptra') && !lower.includes('cari') && !lower.includes('usaha'))
  ) {
    return {
      text:
        `Profil Singkat ${KELURAHAN_PROFILE.name} (${KELURAHAN_PROFILE.district}, ${KELURAHAN_PROFILE.city}):\n\n` +
        `• Wilayah: ${KELURAHAN_PROFILE.totalRw} RW (RW 01–11) & ${KELURAHAN_PROFILE.totalRt} RT · Kode Pos ${KELURAHAN_PROFILE.postalCode}\n` +
        `• Kantor Kelurahan: ${KELURAHAN_PROFILE.officeAddress}\n` +
        '• 3 RPTRA Utama:\n' +
        '  - RPTRA Meruya Utara (Jl. Mawar Putih, RT 10/RW 04)\n' +
        '  - RPTRA Nusa Indah (Jl. Teknologi VIII, RT 09/RW 03)\n' +
        '  - RPTRA Kecapi 72 (Jl. Kecapi II, RT 05/RW 10)\n' +
        '• Pembinaan UMKM lokal terintegrasi dengan komunitas Jakpreneur Meruya Utara.',
      quickReplies: ['Usaha di RW 04', 'Usaha di RW 06', 'Cara daftar usaha'],
    };
  }

  // 4. Intent: Sapaan murni
  if (
    /^(halo|hai|hi|hello|pagi|siang|sore|malam|assalamualaikum|assalamu'alaikum|permisi|bantuan|help|menu)[\s!.?]*$/.test(
      lower
    )
  ) {
    return {
      text: `Halo Bapak/Ibu warga ${KELURAHAN_PROFILE.name}! Saya Asisten ${KELURAHAN_PROFILE.appName}. Mau cari kuliner, jasa servis, sembako, atau info pendaftaran UMKM? Silakan pilih tombol cepat di bawah atau langsung ketik kebutuhan Anda.`,
      quickReplies: INITIAL_QUICK_REPLIES,
    };
  }

  // 5. Intent: Pencarian Real-Time ke Database UMKM Supabase
  const rw = extractRw(lower);
  const rt = extractRt(lower);
  const categorySlug = detectCategorySlug(lower);
  const matchedCategory = categorySlug
    ? categories.find((item) => item.slug === categorySlug)
    : undefined;
  const keywords = extractSearchKeywords(lower);

  try {
    let query = supabase
      .from('businesses')
      .select('*, categories(id, name, slug, icon)')
      .eq('status', 'approved')
      .order('wa_clicks', { ascending: false })
      .limit(4);

    if (rw) query = query.eq('rw', rw);
    if (rt) query = query.eq('rt', rt);
    if (matchedCategory) query = query.eq('category_id', matchedCategory.id);

    // Jika kata kunci bukan semata nama kategori yang sudah difilter, cari juga di teks usaha.
    const cleanKeywords = sanitizeOrKeyword(keywords);
    const shouldApplyTextSearch =
      cleanKeywords.length > 0 &&
      (!matchedCategory ||
        !CATEGORY_KEYWORD_MAP.some(
          (entry) =>
            entry.slug === matchedCategory.slug &&
            entry.keywords.includes(cleanKeywords)
        ));

    if (shouldApplyTextSearch) {
      query = query.or(
        `name.ilike.%${cleanKeywords}%,description.ilike.%${cleanKeywords}%,address_landmark.ilike.%${cleanKeywords}%`
      );
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(error.message);
    }

    let results = ((data ?? []) as RawAssistantBusiness[]).map(normalizeRow);

    // Fallback lembut jika filter terlalu sempit (misal kata kunci spesifik + kategori tidak ketemu).
    if (results.length === 0 && (matchedCategory || rw)) {
      let relaxedQuery = supabase
        .from('businesses')
        .select('*, categories(id, name, slug, icon)')
        .eq('status', 'approved')
        .order('wa_clicks', { ascending: false })
        .limit(3);

      if (rw) {
        relaxedQuery = relaxedQuery.eq('rw', rw);
      } else if (matchedCategory) {
        relaxedQuery = relaxedQuery.eq('category_id', matchedCategory.id);
      }

      const relaxed = await relaxedQuery;
      if (!relaxed.error && relaxed.data && relaxed.data.length > 0) {
        results = (relaxed.data as RawAssistantBusiness[]).map(normalizeRow);
        const contextDesc = rw
          ? `wilayah RW ${rw} (${getRwAreaHint(rw) ?? KELURAHAN_PROFILE.name})`
          : `kategori ${matchedCategory?.name ?? 'tersebut'}`;

        return {
          text: `Pencarian persis untuk "${message}" belum ditemukan, namun berikut usaha warga di ${contextDesc} yang bisa Anda hubungi:`,
          businesses: results,
          quickReplies: ['Cari kuliner & jajanan', 'Cari servis AC & jasa', 'Cara daftar usaha'],
        };
      }
    }

    if (results.length > 0) {
      const parts: string[] = [];
      if (matchedCategory) parts.push(`kategori ${matchedCategory.name}`);
      if (rw) parts.push(`RW ${rw}`);
      if (rt) parts.push(`RT ${rt}`);
      const contextLabel = parts.length > 0 ? ` (${parts.join(', ')})` : '';

      return {
        text: `Saya menemukan ${results.length} usaha warga${contextLabel} yang cocok. Silakan ketuk Detail atau langsung Chat WA:`,
        businesses: results,
        quickReplies: ['Cari kuliner & jajanan', 'Cari sembako & galon', 'Cara daftar usaha'],
      };
    }

    return {
      text: `Belum ada usaha yang cocok dengan "${message}" di katalog ${KELURAHAN_PROFILE.name} saat ini. Coba kata kunci lain seperti "kuliner", "servis AC", "sembako", atau daftarkan usaha tetangga Anda secara gratis!`,
      actionLink: {
        label: 'Daftarkan Usaha Warga Gratis',
        to: '/daftar',
      },
      quickReplies: INITIAL_QUICK_REPLIES,
    };
  } catch {
    return {
      text: 'Maaf, Asisten sedang kesulitan mengakses daftar usaha. Periksa koneksi internet Anda lalu coba kirim pertanyaan kembali.',
      quickReplies: ['Cara daftar usaha', 'Info Kantor Kelurahan & RPTRA'],
    };
  }
}
