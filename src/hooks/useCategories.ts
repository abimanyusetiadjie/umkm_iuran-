import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import type { Category } from '../types/database';

const SWR_CATEGORIES_KEY = 'umkm_swr_categories_v1';
const SWR_CATEGORIES_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari

let cachedCategories: Category[] | null = null;
let hasFreshNetworkFetch = false;
let inflightRequest: Promise<Category[]> | null = null;

function readInitialCategories(): Category[] | null {
  if (cachedCategories) return cachedCategories;
  const fromDisk = readSwrCache<Category[]>(SWR_CATEGORIES_KEY, SWR_CATEGORIES_MAX_AGE_MS);
  if (Array.isArray(fromDisk) && fromDisk.length > 0) {
    cachedCategories = fromDisk;
    return fromDisk;
  }
  return null;
}

async function fetchCategoriesFromSupabase(bypassCache: boolean): Promise<Category[]> {
  if (!bypassCache && cachedCategories && hasFreshNetworkFetch) {
    return cachedCategories;
  }

  if (!bypassCache && inflightRequest) {
    return inflightRequest;
  }

  const request = (async () => {
    if (!bypassCache && typeof window !== 'undefined' && window.__UMKM_PREFETCH__?.categories) {
      const prefetchedPromise = window.__UMKM_PREFETCH__.categories;
      delete window.__UMKM_PREFETCH__.categories;
      const prefetched = await prefetchedPromise;
      if (Array.isArray(prefetched) && prefetched.length > 0) {
        const list = prefetched as Category[];
        cachedCategories = list;
        hasFreshNetworkFetch = true;
        writeSwrCache(SWR_CATEGORIES_KEY, list);
        return list;
      }
    }

    const { data, error } = await supabase
      .from('categories')
      .select('id, name, slug, icon, sort_order, created_at')
      .order('sort_order', { ascending: true });

    if (error) {
      throw new Error(error.message || 'Gagal memuat kategori usaha.');
    }

    const list = (data ?? []) as Category[];
    cachedCategories = list;
    hasFreshNetworkFetch = true;
    writeSwrCache(SWR_CATEGORIES_KEY, list);
    return list;
  })();

  inflightRequest = request;

  try {
    return await request;
  } finally {
    if (inflightRequest === request) {
      inflightRequest = null;
    }
  }
}

export interface UseCategoriesResult {
  categories: Category[];
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useCategories(): UseCategoriesResult {
  const [categories, setCategories] = useState<Category[]>(() => readInitialCategories() ?? []);
  const [isLoading, setIsLoading] = useState<boolean>(() => readInitialCategories() === null);
  const [error, setError] = useState<string | null>(null);

  const loadCategories = useCallback(async (bypassCache: boolean) => {
    if (!cachedCategories) {
      setIsLoading(true);
    }
    setError(null);

    try {
      const data = await fetchCategoriesFromSupabase(bypassCache);
      setCategories(data);
    } catch {
      if (!cachedCategories) {
        setError('Gagal memuat daftar kategori usaha. Silakan coba lagi.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (cachedCategories !== null && hasFreshNetworkFetch) {
      return;
    }

    let isActive = true;

    fetchCategoriesFromSupabase(false)
      .then((data) => {
        if (!isActive) return;
        setCategories(data);
        setError(null);
      })
      .catch(() => {
        if (!isActive || cachedCategories) return;
        setError('Gagal memuat daftar kategori usaha. Silakan coba lagi.');
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

  const refetch = useCallback(async () => {
    await loadCategories(true);
  }, [loadCategories]);

  return { categories, isLoading, error, refetch };
}
