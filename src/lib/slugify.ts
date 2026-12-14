const RANDOM_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const MAX_BASE_SLUG_LENGTH = 60;

/**
 * Mengubah teks menjadi slug URL bersih tanpa akhiran acak.
 */
export function toUrlSlug(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_BASE_SLUG_LENGTH)
    .replace(/-+$/g, '');
}

/**
 * Menghasilkan akhiran acak alfanumerik huruf kecil (default 4 karakter).
 */
export function generateRandomSuffix(length: number = 4): string {
  const safeLength = Math.max(1, length);
  let suffix = '';

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const randomBytes = new Uint8Array(safeLength);
    crypto.getRandomValues(randomBytes);

    for (const byte of randomBytes) {
      suffix += RANDOM_ALPHABET[byte % RANDOM_ALPHABET.length];
    }

    return suffix;
  }

  for (let i = 0; i < safeLength; i += 1) {
    const index = Math.floor(Math.random() * RANDOM_ALPHABET.length);
    suffix += RANDOM_ALPHABET[index];
  }

  return suffix;
}

/**
 * Membuat slug URL bersih dengan akhiran acak 4 karakter agar unik (contoh: `warung-bu-siti-a9x2`).
 */
export function slugify(text: string, suffixLength: number = 4): string {
  const baseSlug = toUrlSlug(text) || 'usaha';
  return `${baseSlug}-${generateRandomSuffix(suffixLength)}`;
}
