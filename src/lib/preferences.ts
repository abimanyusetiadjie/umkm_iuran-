import { RW_OPTIONS } from './kelurahan';

const SAVED_RTRW_STORAGE_KEY = 'lw_meruya_saved_rtrw_v1';

export interface SavedRtRw {
  rw: string;
  rt: string;
}

export function getSavedRtRw(): SavedRtRw | null {
  try {
    const raw = window.localStorage.getItem(SAVED_RTRW_STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('rw' in parsed) ||
      !('rt' in parsed)
    ) {
      return null;
    }

    const candidate = parsed as { rw: unknown; rt: unknown };
    if (
      typeof candidate.rw === 'string' &&
      typeof candidate.rt === 'string' &&
      RW_OPTIONS.includes(candidate.rw) &&
      /^\d{2}$/.test(candidate.rt)
    ) {
      return { rw: candidate.rw, rt: candidate.rt };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveRtRw(rw: string, rt: string): void {
  try {
    if (!RW_OPTIONS.includes(rw) || !/^\d{2}$/.test(rt)) return;
    window.localStorage.setItem(SAVED_RTRW_STORAGE_KEY, JSON.stringify({ rw, rt }));
  } catch {
    // Abaikan jika browser dalam mode privat.
  }
}

export function getTimeBasedGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return 'Selamat Pagi, Warga!';
  if (hour >= 11 && hour < 15) return 'Selamat Siang, Warga!';
  if (hour >= 15 && hour < 18) return 'Selamat Sore, Warga!';
  return 'Selamat Malam, Warga!';
}
