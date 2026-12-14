export interface RwAreaInfo {
  code: string;
  label: string;
  areaHint: string;
  /**
   * Opsional: isi jumlah RT eksak dari data resmi Kantor Kelurahan Meruya Utara
   * (misal `rtCount: 18` untuk RW 04). Jika kosong, dropdown menampilkan RT 01–20.
   */
  rtCount?: number;
}

/**
 * Profil administratif resmi Kelurahan Meruya Utara, Kecamatan Kembangan,
 * Kota Administrasi Jakarta Barat, DKI Jakarta (Kode Pos 11620).
 * Sumber referensi: BPS Kecamatan Kembangan dalam Angka & portal Kelurahan Meruya Utara.
 */
const RAW_ENV_APP_NAME = import.meta.env.VITE_APP_NAME?.trim();

export const KELURAHAN_PROFILE = {
  portalName: 'Layanan Warga',
  appName:
    RAW_ENV_APP_NAME && RAW_ENV_APP_NAME.toLowerCase() !== 'pasar warga'
      ? RAW_ENV_APP_NAME
      : 'UMKM Warga',
  name: import.meta.env.VITE_KELURAHAN_NAME?.trim() || 'Kelurahan Meruya Utara',
  district: 'Kec. Kembangan',
  city: 'Jakarta Barat',
  province: 'DKI Jakarta',
  postalCode: '11620',
  totalRw: 11,
  totalRt: 126,
  areaKm2: '4,33 km²',
  officeAddress: 'Jl. Aries Permai No. 2, RT 02 / RW 06, Meruya Utara, Kembangan, Jakarta Barat 11620',
  officialWebsite: 'kelurahanmeruyautara.com',
} as const;

/**
 * Daftar resmi 11 RW (RW 01 s.d. RW 11) Kelurahan Meruya Utara beserta
 * petunjuk kawasan/jalan utama agar warga lebih cepat mengenali wilayahnya.
 */
export const MERUYA_UTARA_RW_LIST: readonly RwAreaInfo[] = [
  { code: '01', label: 'RW 01', areaHint: 'Kavling DKI & Jl. Meruya Utara' },
  { code: '02', label: 'RW 02', areaHint: 'Taman Meruya Ilir & Sekitar' },
  { code: '03', label: 'RW 03', areaHint: 'Taman Aries / RPTRA Nusa Indah' },
  { code: '04', label: 'RW 04', areaHint: 'Jl. Mawar Putih / Safir / RPTRA Meruya Utara' },
  { code: '05', label: 'RW 05', areaHint: 'Kavling DKI & Jl. Meruya Ilir' },
  { code: '06', label: 'RW 06', areaHint: 'Jl. Aries Permai / Kantor Kelurahan' },
  { code: '07', label: 'RW 07', areaHint: 'Taman Meruya Ilir / Jl. Topas' },
  { code: '08', label: 'RW 08', areaHint: 'Jl. Meruya Ilir Raya & Sekitar' },
  { code: '09', label: 'RW 09', areaHint: 'Taman Aries & Jl. Aries Utama' },
  { code: '10', label: 'RW 10', areaHint: 'Jl. Kecapi / RPTRA Kecapi 72 / Kavling DKI' },
  { code: '11', label: 'RW 11', areaHint: 'Kavling DKI / Jl. Penyelesaian Tomang' },
] as const;

export const RW_OPTIONS: readonly string[] = MERUYA_UTARA_RW_LIST.map((item) => item.code);

/**
 * Mencakup hingga RT 20 karena beberapa RW padat di Meruya Utara (misal RW 04) memiliki hingga RT 18+.
 */
export const RT_OPTIONS: readonly string[] = Array.from({ length: 20 }, (_, index) =>
  String(index + 1).padStart(2, '0')
);

export function getRwAreaHint(rwCode: string | null | undefined): string | null {
  if (!rwCode) return null;
  const found = MERUYA_UTARA_RW_LIST.find((item) => item.code === rwCode);
  return found?.areaHint ?? null;
}

/**
 * Mengembalikan daftar opsi RT untuk RW tertentu.
 * Jika `rtCount` pada RW tersebut diisi, daftar otomatis mengikuti jumlah RT resmi RW tersebut;
 * jika belum diisi, fallback aman ke RT 01–20.
 */
export function getRtOptionsForRw(rwCode: string | null | undefined): readonly string[] {
  if (!rwCode) return RT_OPTIONS;
  const found = MERUYA_UTARA_RW_LIST.find((item) => item.code === rwCode);
  if (!found?.rtCount || found.rtCount < 1) {
    return RT_OPTIONS;
  }
  return Array.from({ length: found.rtCount }, (_, index) =>
    String(index + 1).padStart(2, '0')
  );
}

/**
 * Membangun tautan pencarian Google Maps berbasis patokan alamat + RT/RW + Kelurahan Meruya Utara.
 */
export function buildGoogleMapsSearchUrl(
  addressLandmark: string,
  rt: string,
  rw: string
): string {
  const query = `${addressLandmark.trim()}, RT ${rt}/RW ${rw}, ${KELURAHAN_PROFILE.name}, ${KELURAHAN_PROFILE.district}, ${KELURAHAN_PROFILE.city} ${KELURAHAN_PROFILE.postalCode}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
