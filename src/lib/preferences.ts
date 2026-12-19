import { RW_OPTIONS } from './kelurahan';

const SAVED_RTRW_STORAGE_KEY = 'lw_meruya_saved_rtrw_v1';
const BUYER_PROFILE_KEY = 'umkm_meruya_buyer_profile_v1';
const FAVORITES_KEY = 'umkm_meruya_favorites_v1';
const RECENT_SEARCHES_KEY = 'umkm_meruya_recent_searches_v1';
const CART_STORAGE_PREFIX = 'umkm_meruya_cart_v1_';

export const FAVORITES_CHANGED_EVENT = 'umkm-favorites-changed';

export interface SavedRtRw {
  rw: string;
  rt: string;
}

export interface SavedBuyerProfile {
  name: string;
  whatsapp: string;
  rw: string;
  rt: string;
  address: string;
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

/**
 * Profil Pembeli 0-Login (Nama, WA, RW/RT, Alamat) tersimpan lokal di HP warga
 * agar pesanan ke-2 dan seterusnya cukup 2 ketukan tanpa mengetik ulang.
 */
export function getSavedBuyerProfile(): SavedBuyerProfile | null {
  try {
    const raw = window.localStorage.getItem(BUYER_PROFILE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const p = parsed as Partial<Record<keyof SavedBuyerProfile, unknown>>;
    const name = typeof p.name === 'string' ? p.name : '';
    const whatsapp = typeof p.whatsapp === 'string' ? p.whatsapp : '';
    const rw = typeof p.rw === 'string' && RW_OPTIONS.includes(p.rw) ? p.rw : '';
    const rt = typeof p.rt === 'string' && /^\d{2}$/.test(p.rt) ? p.rt : '';
    const address = typeof p.address === 'string' ? p.address : '';
    if (!name && !whatsapp && !address) return null;
    return { name, whatsapp, rw, rt, address };
  } catch {
    return null;
  }
}

export function saveBuyerProfile(profile: Partial<SavedBuyerProfile>): void {
  try {
    const current = getSavedBuyerProfile() ?? {
      name: '',
      whatsapp: '',
      rw: '',
      rt: '',
      address: '',
    };
    const merged: SavedBuyerProfile = {
      name: profile.name?.trim() || current.name,
      whatsapp: profile.whatsapp?.trim() || current.whatsapp,
      rw: profile.rw && RW_OPTIONS.includes(profile.rw) ? profile.rw : current.rw,
      rt: profile.rt && /^\d{2}$/.test(profile.rt) ? profile.rt : current.rt,
      address: profile.address?.trim() || current.address,
    };
    window.localStorage.setItem(BUYER_PROFILE_KEY, JSON.stringify(merged));
    if (merged.rw && merged.rt) {
      saveRtRw(merged.rw, merged.rt);
    }
  } catch {
    // Abaikan bila localStorage dibatasi
  }
}

export function clearSavedBuyerProfile(): void {
  try {
    window.localStorage.removeItem(BUYER_PROFILE_KEY);
  } catch {
    // Abaikan
  }
}

/**
 * Daftar UMKM Favorit / Langganan Warga (0-Login, disimpan di HP warga).
 */
export function getFavoriteBusinessIds(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function toggleFavoriteBusinessId(businessId: string): {
  isFavorite: boolean;
  ids: string[];
} {
  const current = getFavoriteBusinessIds();
  const exists = current.includes(businessId);
  const next = exists
    ? current.filter((id) => id !== businessId)
    : [businessId, ...current].slice(0, 50);

  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(FAVORITES_CHANGED_EVENT, { detail: next }));
  } catch {
    // Abaikan
  }
  return { isFavorite: !exists, ids: next };
}

/**
 * Riwayat kata kunci pencarian terakhir warga (maks 5 kata kunci).
 */
export function getRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string').slice(0, 5);
  } catch {
    return [];
  }
}

export function addRecentSearch(keyword: string): string[] {
  const clean = keyword.trim();
  if (clean.length < 2) return getRecentSearches();
  const current = getRecentSearches().filter(
    (item) => item.toLowerCase() !== clean.toLowerCase()
  );
  const next = [clean, ...current].slice(0, 5);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Abaikan
  }
  return next;
}

export function clearRecentSearches(): void {
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Abaikan
  }
}

/**
 * Keranjang belanja persisten per toko agar item tidak hilang saat pindah halaman atau refresh.
 */
export function getStoredCart(businessId: string): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(`${CART_STORAGE_PREFIX}${businessId}`);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const clean: Record<string, number> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'number' && Number.isInteger(val) && val > 0 && val <= 99) {
        clean[key] = val;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveStoredCart(businessId: string, quantities: Record<string, number>): void {
  try {
    const keys = Object.keys(quantities);
    if (keys.length === 0) {
      window.localStorage.removeItem(`${CART_STORAGE_PREFIX}${businessId}`);
    } else {
      window.localStorage.setItem(`${CART_STORAGE_PREFIX}${businessId}`, JSON.stringify(quantities));
    }
  } catch {
    // Abaikan
  }
}

export function clearStoredCart(businessId: string): void {
  try {
    window.localStorage.removeItem(`${CART_STORAGE_PREFIX}${businessId}`);
  } catch {
    // Abaikan
  }
}

export function getTimeBasedGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return 'Selamat Pagi, Warga!';
  if (hour >= 11 && hour < 15) return 'Selamat Siang, Warga!';
  if (hour >= 15 && hour < 18) return 'Selamat Sore, Warga!';
  return 'Selamat Malam, Warga!';
}
