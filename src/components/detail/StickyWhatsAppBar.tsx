import { useCallback } from 'react';
import { KELURAHAN_PROFILE } from '../../lib/kelurahan';
import { supabase } from '../../lib/supabase';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import type { Business } from '../../types/database';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';

export interface StickyWhatsAppBarProps {
  business: Business;
}

export function StickyWhatsAppBar({ business }: StickyWhatsAppBarProps) {
  const handleWhatsAppClick = useCallback(() => {
    const waUrl = buildWhatsAppUrl(
      business.whatsapp_number,
      business.name,
      KELURAHAN_PROFILE.name
    );

    // Catat klik WhatsApp secara fire-and-forget agar pembukaan WhatsApp di browser mobile tidak terblokir.
    void supabase.rpc('increment_wa_clicks', { target_id: business.id }).then(
      () => undefined,
      () => undefined
    );

    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }, [business.id, business.name, business.whatsapp_number]);

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <button
        type="button"
        onClick={handleWhatsAppClick}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-wa-500 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-wa-600 active:bg-wa-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wa-600 cursor-pointer"
      >
        <WhatsAppIcon className="h-5 w-5 shrink-0" />
        <span>Pesan / Tanya via WhatsApp</span>
      </button>
    </div>
  );
}
