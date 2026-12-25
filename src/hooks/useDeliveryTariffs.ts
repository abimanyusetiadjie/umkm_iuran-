import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_DELIVERY_TARIFFS } from '../lib/commerce';
import { supabase } from '../lib/supabase';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import type { DeliveryTariff } from '../types/database';

const SWR_TARIFFS_KEY = 'umkm_swr_tariffs_v1';
const SWR_TARIFFS_MAX_AGE_MS = 24 * 60 * 60 * 1000;

let cachedTariffs: DeliveryTariff[] | null = null;

function readInitialTariffs(): DeliveryTariff[] | null {
  if (cachedTariffs) return cachedTariffs;
  const fromDisk = readSwrCache<DeliveryTariff[]>(SWR_TARIFFS_KEY, SWR_TARIFFS_MAX_AGE_MS);
  if (Array.isArray(fromDisk) && fromDisk.length > 0) {
    cachedTariffs = fromDisk;
    return fromDisk;
  }
  return null;
}

export function useDeliveryTariffs(includeInactive = false, enabled = true) {
  const [tariffs, setTariffs] = useState<DeliveryTariff[]>(
    () =>
      includeInactive
        ? DEFAULT_DELIVERY_TARIFFS
        : (readInitialTariffs() ?? DEFAULT_DELIVERY_TARIFFS)
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    enabled && (!readInitialTariffs() || includeInactive)
  );

  const fetchTariffs = useCallback(async () => {
    setIsLoading(true);
    try {
      let query = supabase
        .from('delivery_tariffs')
        .select('*')
        .order('min_rw_diff', { ascending: true });

      if (!includeInactive) {
        query = query.eq('is_active', true);
      }

      const { data, error } = await query;
      if (!error && data && data.length > 0) {
        const list = data as DeliveryTariff[];
        if (!includeInactive) {
          cachedTariffs = list;
          writeSwrCache(SWR_TARIFFS_KEY, list);
        }
        setTariffs(list);
      } else {
        setTariffs(DEFAULT_DELIVERY_TARIFFS);
      }
    } catch {
      setTariffs(DEFAULT_DELIVERY_TARIFFS);
    } finally {
      setIsLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    if (!enabled) return;
    void fetchTariffs();
  }, [enabled, fetchTariffs]);

  return { tariffs, isLoading, refetch: fetchTariffs };
}
