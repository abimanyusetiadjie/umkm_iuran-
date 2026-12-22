import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Clock,
  ExternalLink,
  MapPin,
  Pencil,
  Phone,
  Power,
  QrCode,
  Store,
  Tag,
  Trash2,
  User,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { BUSINESS_TYPE_META, inferBusinessType } from '../../lib/commerce';
import type { Business, BusinessStatus } from '../../types/database';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';

export type ModerationAction = 'approve' | 'reject' | 'delete' | 'toggle_open';

export interface ModerationCardProps {
  business: Business;
  activeAction: ModerationAction | null;
  onApprove: (business: Business) => void;
  onEdit: (business: Business) => void;
  onManageMenu?: (business: Business) => void;
  onReject: (business: Business) => void;
  onToggleOpen: (business: Business) => void;
  onDelete: (business: Business) => Promise<void>;
}

const STATUS_LABELS: Record<BusinessStatus, string> = {
  pending: 'Menunggu ACC',
  approved: 'Tayang',
  rejected: 'Ditolak',
};

function formatSubmittedAt(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export function ModerationCard({
  business,
  activeAction,
  onApprove,
  onEdit,
  onManageMenu,
  onReject,
  onToggleOpen,
  onDelete,
}: ModerationCardProps) {
  const [imageError, setImageError] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const isBusy = activeAction !== null;
  const isStoreOpen = business.is_open !== false;
  const categoryName = business.categories?.name ?? 'UMKM Warga';
  const businessType = inferBusinessType(business);
  const businessTypeMeta = BUSINESS_TYPE_META[businessType];

  const handleConfirmDelete = async () => {
    await onDelete(business);
    setShowDeleteConfirm(false);
  };

  return (
    <>
      <article className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs">
        <div className="flex items-start gap-3 sm:gap-3.5">
          <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-28 sm:w-36">
            {!imageError && business.image_url ? (
              <img
                src={business.image_url}
                alt={business.name}
                loading="lazy"
                onError={() => setImageError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-400">
                <Store className="h-8 w-8" aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={business.status}>{STATUS_LABELS[business.status]}</Badge>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                  isStoreOpen
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {isStoreOpen ? 'BUKA' : 'TUTUP'}
              </span>
              {business.qris_image_url && (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-800">
                  <QrCode className="h-3 w-3" aria-hidden="true" />
                  <span>QRIS</span>
                </span>
              )}
              <Badge variant="category">{categoryName}</Badge>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-extrabold ${
                  businessType === 'service'
                    ? 'bg-indigo-50 text-indigo-800'
                    : 'bg-emerald-50 text-emerald-800'
                }`}
              >
                {businessTypeMeta.label}
              </span>
              <Badge variant="location">
                RT {business.rt} / RW {business.rw}
              </Badge>
            </div>

            <div>
              <h3 className="break-words text-lg font-bold leading-snug text-ink-primary">
                {business.name}
              </h3>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-secondary">
                <User className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                <span className="truncate">{business.owner_name}</span>
              </p>
            </div>

            <p className="text-xs text-ink-secondary">
              Didaftarkan: {formatSubmittedAt(business.created_at)}
            </p>
          </div>
        </div>

        <div className="mt-3.5 space-y-2 rounded-xl bg-canvas p-3 text-sm text-ink-secondary">
          <p className="flex items-start gap-2 text-ink-primary">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
            <span className="min-w-0 break-words">{business.address_landmark}</span>
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink-primary">
              <Phone className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              <span>+{business.whatsapp_number}</span>
            </span>

            <Badge
              variant="whatsapp"
              icon={<WhatsAppIcon className="h-3.5 w-3.5 text-wa-600" />}
            >
              {business.wa_clicks.toLocaleString('id-ID')} klik WA
            </Badge>

            {business.price_range && (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-ink-primary">
                <Tag className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                <span className="break-words">{business.price_range}</span>
              </span>
            )}

            {business.open_hours && (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Clock className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
                <span className="break-words">{business.open_hours}</span>
              </span>
            )}
          </div>

          <p className="break-words border-t border-border-subtle pt-2 leading-relaxed text-slate-700">
            {business.description}
          </p>
        </div>

        {business.status === 'approved' && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link
              to={`/usaha/${business.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-50 px-3.5 py-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-100"
            >
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Lihat Halaman Toko</span>
            </Link>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => onToggleOpen(business)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-bold transition-colors cursor-pointer ${
                isStoreOpen
                  ? 'border-slate-300 bg-surface text-ink-primary hover:bg-slate-50'
                  : 'border-emerald-300 bg-emerald-50 text-brand-700 hover:bg-emerald-100'
              }`}
            >
              <Power className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {activeAction === 'toggle_open'
                  ? 'Menyimpan...'
                  : isStoreOpen
                    ? 'Tutup Toko'
                    : 'Buka Toko'}
              </span>
            </button>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2.5">
          {business.status !== 'approved' && (
            <Button
              variant="primary"
              size="sm"
              disabled={isBusy}
              isLoading={activeAction === 'approve'}
              onClick={() => onApprove(business)}
              leftIcon={<Check className="h-4 w-4" aria-hidden="true" />}
              className="min-h-12 w-full sm:w-auto sm:flex-1"
            >
              {activeAction === 'approve' ? 'Menyetujui...' : 'Setujui (ACC)'}
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={() => onEdit(business)}
            leftIcon={<Pencil className="h-4 w-4" aria-hidden="true" />}
            className="min-h-12 flex-1"
          >
            Edit
          </Button>

          {onManageMenu && (
            <Button
              variant="secondary"
              size="sm"
              disabled={isBusy}
              onClick={() => onManageMenu(business)}
              leftIcon={<UtensilsCrossed className="h-4 w-4 text-brand-600" aria-hidden="true" />}
              className="min-h-12 flex-1"
            >
              Menu
            </Button>
          )}

          {business.status !== 'rejected' && (
            <Button
              variant="secondary"
              size="sm"
              disabled={isBusy}
              isLoading={activeAction === 'reject'}
              onClick={() => onReject(business)}
              leftIcon={<XCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />}
              className="min-h-12 flex-1 border-amber-300 text-amber-800 hover:bg-amber-50"
            >
              {activeAction === 'reject' ? 'Menolak...' : 'Tolak'}
            </Button>
          )}

          <Button
            variant="danger"
            size="sm"
            disabled={isBusy}
            isLoading={activeAction === 'delete'}
            onClick={() => setShowDeleteConfirm(true)}
            leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
            className="min-h-12 w-full sm:w-auto sm:flex-1"
          >
            Hapus Permanen
          </Button>
        </div>
      </article>

      {showDeleteConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={`delete-title-${business.id}`}
          onClick={() => {
            if (activeAction !== 'delete') {
              setShowDeleteConfirm(false);
            }
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-border-subtle bg-surface p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-status-rejected-bg text-status-rejected-text">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h4
                  id={`delete-title-${business.id}`}
                  className="text-lg font-bold text-ink-primary"
                >
                  Hapus Usaha Permanen?
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                  Data <strong className="font-semibold text-ink-primary">{business.name}</strong>{' '}
                  beserta file fotonya di penyimpanan akan dihapus secara permanen dan tidak dapat dikembalikan.
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button
                variant="secondary"
                fullWidth
                disabled={activeAction === 'delete'}
                onClick={() => setShowDeleteConfirm(false)}
              >
                Batal
              </Button>
              <Button
                variant="danger"
                fullWidth
                disabled={activeAction === 'delete'}
                isLoading={activeAction === 'delete'}
                onClick={() => void handleConfirmDelete()}
              >
                {activeAction === 'delete' ? 'Menghapus...' : 'Ya, Hapus'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
