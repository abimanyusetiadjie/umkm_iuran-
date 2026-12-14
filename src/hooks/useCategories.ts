import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Category } from '../types/database';

let cachedCategories: Category[] | null = null;
let inflightRequest: Promise<Category[]> | null = null;

async function fetchCategoriesFromSupabase(bypassCache: boolean): Promise<Category[]> {
  if (!bypassCache && cachedCategories) {
    return cachedCategories;
  }

  if (!bypassCache && inflightRequest) {
    return inflightRequest;
  }

  const request = (async () => {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, slug, icon, sort_order, created_at')
      .order('sort_order', { ascending: true });

    if (error) {
      throw new Error(error.message || 'Gagal memuat kategori usaha.');
    }

    const list = (data ?? []) as Category[];
    cachedCategories = list;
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
  const [categories, setCategories] = useState<Category[]>(() => cachedCategories ?? []);
  const [isLoading, setIsLoading] = useState<boolean>(() => cachedCategories === null);
  const [error, setError] = useState<string | null>(null);

  const loadCategories = useCallback(async (bypassCache: boolean) => {
    setIsLoading(true);
    setError(null);

    try {
      const data = await fetchCategoriesFromSupabase(bypassCache);
      setCategories(data);
    } catch {
      setError('Gagal memuat daftar kategori usaha. Silakan coba lagi.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (cachedCategories !== null) {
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
        if (!isActive) return;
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
