import { useEffect, useState } from 'react';
import { Bike, Info, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useDeliveryTariffs } from '../../hooks/useDeliveryTariffs';
import { formatRupiah } from '../../lib/commerce';
import { supabase } from '../../lib/supabase';
import type { DeliveryTariff } from '../../types/database';
import { Button } from '../ui/Button';

export function AdminTariffsSection() {
  const { tariffs, isLoading, refetch } = useDeliveryTariffs(true);
  const [drafts, setDrafts] = useState<Record<string, { fee: string; minutes: string; active: boolean }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    const next: Record<string, { fee: string; minutes: string; active: boolean }> = {};
    for (const t of tariffs) {
      next[t.id] = {
        fee: String(t.fee),
        minutes: String(t.estimated_minutes),
        active: t.is_active,
      };
    }
    setDrafts(next);
  }, [tariffs]);

  const handleSaveZone = async (tariff: DeliveryTariff) => {
    const draft = drafts[tariff.id];
    if (!draft) return;

    const numericFee = Number.parseInt(draft.fee.replace(/\D/g, ''), 10);
    const numericMin = Number.parseInt(draft.minutes.replace(/\D/g, ''), 10);

    if (!Number.isFinite(numericFee) || numericFee < 0) {
      toast.error('Nominal tarif tidak valid.');
      return;
    }

    if (tariff.id.startsWith('default-')) {
      toast.error(
        'Jalankan docs/schema_umkm_commerce.sql di Supabase SQL Editor dulu agar perubahan tarif tersimpan ke database.'
      );
      return;
    }

    setSavingId(tariff.id);
    try {
      const { error } = await supabase
        .from('delivery_tariffs')
        .update({
          fee: numericFee,
          estimated_minutes: Math.max(5, Math.min(180, numericMin || 15)),
          is_active: draft.active,
          updated_at: new Date().toISOString(),
        })
        .eq('id', tariff.id);

      if (error) throw new Error(error.message);
      toast.success(`Tarif "${tariff.zone_name}" disimpan (${formatRupiah(numericFee)})!`);
      await refetch();
    } catch {
      toast.error('Gagal menyimpan perubahan tarif.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-brand-50/70 p-4 text-sm text-emerald-950">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-extrabold">Pengaturan Tarif Antar / Ojek Warga Meruya Utara</p>
          <p className="text-xs leading-relaxed">
            Saat warga memilih opsi <strong>Antar Ojek / Kurir Warga</strong> di checkout, sistem
            menghitung selisih nomor RW toko dan RW tujuan lalu menerapkan tarif di bawah ini secara
            otomatis dan transparan.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {tariffs.map((tariff) => {
          const draft = drafts[tariff.id] ?? {
            fee: String(tariff.fee),
            minutes: String(tariff.estimated_minutes),
            active: tariff.is_active,
          };

          return (
            <section
              key={tariff.id}
              className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <Bike className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-base font-extrabold text-ink-primary">
                      {tariff.zone_name}
                    </h3>
                    <p className="text-xs text-slate-600">{tariff.description}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-extrabold text-brand-700 tabular-nums">
                  {formatRupiah(Number(draft.fee) || 0)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-ink-primary">
                    Tarif Ongkir (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={isLoading || savingId === tariff.id}
                    value={draft.fee}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [tariff.id]: { ...draft, fee: e.target.value.replace(/\D/g, '') },
                      }))
                    }
                    className="h-12 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base font-bold text-ink-primary focus:border-brand-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-ink-primary">
                    Estimasi Antar (Menit)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={isLoading || savingId === tariff.id}
                    value={draft.minutes}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [tariff.id]: { ...draft, minutes: e.target.value.replace(/\D/g, '') },
                      }))
                    }
                    className="h-12 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base font-bold text-ink-primary focus:border-brand-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-ink-primary">
                  <input
                    type="checkbox"
                    checked={draft.active}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [tariff.id]: { ...draft, active: e.target.checked },
                      }))
                    }
                    className="h-5 w-5 accent-brand-600"
                  />
                  <span>Zona aktif</span>
                </label>

                <Button
                  variant="primary"
                  size="sm"
                  disabled={savingId === tariff.id}
                  isLoading={savingId === tariff.id}
                  onClick={() => void handleSaveZone(tariff)}
                  leftIcon={<Save className="h-4 w-4" />}
                >
                  Simpan Tarif
                </Button>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
