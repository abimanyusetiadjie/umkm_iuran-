import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { BusinessItem } from '../types/database';

export function useBusinessItems(businessId?: string) {
  const [items, setItems] = useState<BusinessItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(businessId));
  const [isSchemaMissing, setIsSchemaMissing] = useState<boolean>(false);

  const fetchItems = useCallback(async () => {
    if (!businessId) {
      setItems([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setIsSchemaMissing(false);
    try {
      const { data, error } = await supabase
        .from('business_items')
        .select('*')
        .eq('business_id', businessId)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

      if (error) {
        const msg = error.message.toLowerCase();
        if (
          error.code === '42P01' ||
          error.code === 'PGRST205' ||
          msg.includes('could not find the table') ||
          msg.includes('does not exist')
        ) {
          setIsSchemaMissing(true);
        }
        setItems([]);
        return;
      }

      setItems((data ?? []) as BusinessItem[]);
    } catch {
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  return { items, isLoading, isSchemaMissing, refetch: fetchItems };
}
