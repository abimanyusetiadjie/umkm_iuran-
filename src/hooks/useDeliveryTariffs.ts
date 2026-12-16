import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_DELIVERY_TARIFFS } from '../lib/commerce';
import { supabase } from '../lib/supabase';
import type { DeliveryTariff } from '../types/database';

let cachedTariffs: DeliveryTariff[] | null = null;

export function useDeliveryTariffs(includeInactive = false) {
  const [tariffs, setTariffs] = useState<DeliveryTariff[]>(
    () => (includeInactive ? DEFAULT_DELIVERY_TARIFFS : (cachedTariffs ?? DEFAULT_DELIVERY_TARIFFS))
  );
  const [isLoading, setIsLoading] = useState<boolean>(!cachedTariffs || includeInactive);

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
    void fetchTariffs();
  }, [fetchTariffs]);

  return { tariffs, isLoading, refetch: fetchTariffs };
}
