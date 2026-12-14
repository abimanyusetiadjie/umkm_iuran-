import imageCompression, { type Options } from 'browser-image-compression';

export interface CompressedImageResult {
  file: File;
  originalSizeKB: number;
  compressedSizeKB: number;
}

const WEBP_OPTIONS: Options = {
  maxSizeMB: 0.15,
  maxWidthOrHeight: 1024,
  useWebWorker: true,
  fileType: 'image/webp',
  initialQuality: 0.8,
};

const JPEG_FALLBACK_OPTIONS: Options = {
  maxSizeMB: 0.2,
  maxWidthOrHeight: 1024,
  useWebWorker: true,
  fileType: 'image/jpeg',
  initialQuality: 0.8,
};

function toKilobytes(bytes: number): number {
  return Math.max(1, Math.round(bytes / 1024));
}

function replaceExtension(filename: string, extension: string): string {
  const baseName = filename.replace(/\.[^.]+$/, '') || 'foto-usaha';
  return `${baseName}.${extension}`;
}

function buildOutputFile(blob: Blob, originalName: string, mimeType: 'image/webp' | 'image/jpeg'): File {
  const extension = mimeType === 'image/webp' ? 'webp' : 'jpg';
  return new File([blob], replaceExtension(originalName, extension), {
    type: mimeType,
    lastModified: Date.now(),
  });
}

/**
 * Mengompres foto UMKM di sisi browser ke format WebP (target <= 150 KB, maks 1024px)
 * dengan fallback otomatis ke JPEG (target <= 200 KB) jika browser gagal mengonversi ke WebP.
 */
export async function compressBusinessImage(inputFile: File): Promise<CompressedImageResult> {
  if (inputFile.type && !inputFile.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).');
  }

  const originalSizeKB = toKilobytes(inputFile.size);

  try {
    const webpCompressed = await imageCompression(inputFile, WEBP_OPTIONS);

    if (webpCompressed.type === 'image/webp') {
      const file = buildOutputFile(webpCompressed, inputFile.name, 'image/webp');
      return {
        file,
        originalSizeKB,
        compressedSizeKB: toKilobytes(file.size),
      };
    }
  } catch {
    // Lanjut ke fallback JPEG untuk browser lama yang tidak mendukung encode WebP.
  }

  try {
    const jpegCompressed = await imageCompression(inputFile, JPEG_FALLBACK_OPTIONS);
    const file = buildOutputFile(jpegCompressed, inputFile.name, 'image/jpeg');
    return {
      file,
      originalSizeKB,
      compressedSizeKB: toKilobytes(file.size),
    };
  } catch {
    // Fallback terakhir tanpa Web Worker untuk WebView/browser mobile tertentu.
    const jpegMainThread = await imageCompression(inputFile, {
      ...JPEG_FALLBACK_OPTIONS,
      useWebWorker: false,
    });
    const file = buildOutputFile(jpegMainThread, inputFile.name, 'image/jpeg');
    return {
      file,
      originalSizeKB,
      compressedSizeKB: toKilobytes(file.size),
    };
  }
}

/**
 * Membuat path penyimpanan unik di folder `uploads/` agar tidak pernah menimpa file warga lain.
 */
export function generateUploadImagePath(mimeType: string = 'image/webp'): string {
  const extension = mimeType === 'image/jpeg' ? 'jpg' : 'webp';
  const randomId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10).padEnd(8, '0');

  return `uploads/${Date.now()}-${randomId}.${extension}`;
}

/**
 * Membuat path penyimpanan unik di folder `receipts/` untuk foto struk pengeluaran kas RT.
 */
export function generateReceiptImagePath(mimeType: string = 'image/webp'): string {
  const extension = mimeType === 'image/jpeg' ? 'jpg' : 'webp';
  const randomId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10).padEnd(8, '0');

  return `receipts/${Date.now()}-${randomId}.${extension}`;
}

/**
 * Membuat path penyimpanan unik di folder `qris/` untuk gambar QRIS resmi Kas RT.
 */
export function generateQrisImagePath(mimeType: string = 'image/webp'): string {
  const extension = mimeType === 'image/jpeg' ? 'jpg' : 'webp';
  const randomId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10).padEnd(8, '0');

  return `qris/${Date.now()}-${randomId}.${extension}`;
}
