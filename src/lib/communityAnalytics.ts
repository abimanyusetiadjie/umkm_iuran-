import type { Business, BusinessType, OrderRecord } from '../types/database';
import { inferBusinessType } from './commerce';

export type AnalyticsPeriod = 'all' | '30d' | '7d' | 'today';

export interface BusinessTypeBreakdown {
  product: {
    total: number;
    approved: number;
    pending: number;
    percent: number;
    ordersCount: number;
    revenue: number;
  };
  service: {
    total: number;
    approved: number;
    pending: number;
    percent: number;
    ordersCount: number;
    revenue: number;
  };
  byCategory: Array<{
    name: string;
    businessType: BusinessType;
    total: number;
    approved: number;
  }>;
}

export interface TopTransactionEntry {
  rank: number;
  order: OrderRecord;
  businessName: string;
  businessType: BusinessType;
  businessRw: string;
  itemCount: number;
}

export interface BestSellerItemEntry {
  rank: number;
  key: string;
  businessItemId: string | null;
  itemName: string;
  businessId: string;
  businessName: string;
  businessType: BusinessType;
  businessRw: string;
  totalQtySold: number;
  totalRevenue: number;
  orderCount: number;
}

export interface CommunitySavingsSummary {
  totalGmv: number;
  estimatedCommissionSaved: number;
  commissionRatePercent: number;
  retainedByUmkmPercent: number;
}

/**
 * Menghitung estimasi komisi platform yang berhasil dihemat oleh pelaku UMKM warga
 * karena aplikasi menerapkan 0% komisi (dibanding rata-rata potongan 25% aplikator besar).
 */
export function computeCommunitySavings(
  totalGmv: number,
  commercialCommissionRate = 0.25
): CommunitySavingsSummary {
  const safeGmv = Math.max(0, Math.round(totalGmv));
  const safeRate = Math.max(0, Math.min(1, commercialCommissionRate));
  return {
    totalGmv: safeGmv,
    estimatedCommissionSaved: Math.round(safeGmv * safeRate),
    commissionRatePercent: Math.round(safeRate * 100),
    retainedByUmkmPercent: 100,
  };
}

/**
 * Menghitung sisa kuota Open PO Tetangga (mengembalikan null jika tanpa batas kuota / bukan Open PO).
 */
export function getOpenPoRemaining(
  business: Pick<Business, 'is_open_po' | 'po_quota' | 'po_booked_count'>
): number | null {
  if (!business.is_open_po) return null;
  if (typeof business.po_quota !== 'number' || business.po_quota <= 0) return null;
  const booked = Math.max(0, business.po_booked_count ?? 0);
  return Math.max(0, business.po_quota - booked);
}

/**
 * Menyaring daftar pesanan berdasarkan rentang waktu Community Dashboard.
 */
export function filterOrdersByPeriod(
  orders: OrderRecord[],
  period: AnalyticsPeriod,
  now: Date = new Date()
): OrderRecord[] {
  if (period === 'all') return orders;

  if (period === 'today') {
    const todayKey = now.toISOString().slice(0, 10);
    return orders.filter((o) => o.created_at.slice(0, 10) === todayKey);
  }

  const days = period === '7d' ? 7 : 30;
  const cutoffMs = now.getTime() - days * 24 * 60 * 60 * 1000;
  return orders.filter((o) => {
    const t = Date.parse(o.created_at);
    return Number.isFinite(t) && t >= cutoffMs;
  });
}

/**
 * Menghitung statistik pelaku usaha & omzet yang dipisah eksplisit antara Produk dan Jasa.
 */
export function computeProductVsServiceStats(
  businesses: Business[],
  orders: OrderRecord[]
): BusinessTypeBreakdown {
  const bizTypeById = new Map<string, BusinessType>();
  const categoryMap = new Map<
    string,
    { name: string; businessType: BusinessType; total: number; approved: number }
  >();

  let prodTotal = 0;
  let prodApproved = 0;
  let prodPending = 0;
  let servTotal = 0;
  let servApproved = 0;
  let servPending = 0;

  for (const b of businesses) {
    const type = inferBusinessType(b);
    bizTypeById.set(b.id, type);

    if (type === 'product') {
      prodTotal += 1;
      if (b.status === 'approved') prodApproved += 1;
      else if (b.status === 'pending') prodPending += 1;
    } else {
      servTotal += 1;
      if (b.status === 'approved') servApproved += 1;
      else if (b.status === 'pending') servPending += 1;
    }

    const catName = b.categories?.name ?? 'Lainnya';
    const catKey = `${type}:${catName}`;
    const existing = categoryMap.get(catKey) ?? {
      name: catName,
      businessType: type,
      total: 0,
      approved: 0,
    };
    existing.total += 1;
    if (b.status === 'approved') existing.approved += 1;
    categoryMap.set(catKey, existing);
  }

  let prodOrders = 0;
  let prodRevenue = 0;
  let servOrders = 0;
  let servRevenue = 0;

  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    const type = bizTypeById.get(o.business_id) ?? 'product';
    if (type === 'product') {
      prodOrders += 1;
      prodRevenue += o.total_amount;
    } else {
      servOrders += 1;
      servRevenue += o.total_amount;
    }
  }

  const grandTotal = prodTotal + servTotal;
  const prodPct = grandTotal > 0 ? Math.round((prodTotal / grandTotal) * 100) : 0;
  const servPct = grandTotal > 0 ? 100 - prodPct : 0;

  return {
    product: {
      total: prodTotal,
      approved: prodApproved,
      pending: prodPending,
      percent: prodPct,
      ordersCount: prodOrders,
      revenue: prodRevenue,
    },
    service: {
      total: servTotal,
      approved: servApproved,
      pending: servPending,
      percent: servPct,
      ordersCount: servOrders,
      revenue: servRevenue,
    },
    byCategory: Array.from(categoryMap.values()).sort((a, b) => b.total - a.total),
  };
}

/**
 * Menyusun Laporan Transaksi dengan Nominal Terbesar (mengabaikan pesanan yang dibatalkan).
 */
export function computeTopTransactions(
  orders: OrderRecord[],
  businesses: Business[],
  limit = 10
): TopTransactionEntry[] {
  const bizMap = new Map<string, Business>();
  for (const b of businesses) bizMap.set(b.id, b);

  return orders
    .filter((o) => o.status !== 'cancelled')
    .sort((a, b) => {
      if (b.total_amount !== a.total_amount) return b.total_amount - a.total_amount;
      return Date.parse(b.created_at) - Date.parse(a.created_at);
    })
    .slice(0, limit)
    .map((order, idx) => {
      const biz = bizMap.get(order.business_id);
      const itemCount = order.items.reduce((sum, it) => sum + it.quantity, 0);
      return {
        rank: idx + 1,
        order,
        businessName: biz?.name ?? order.business?.name ?? 'UMKM Warga',
        businessType: biz ? inferBusinessType(biz) : 'product',
        businessRw: biz?.rw ?? order.business?.rw ?? '-',
        itemCount,
      };
    });
}

/**
 * Menyusun Laporan Item / Produk & Jasa Paling Banyak Terjual (Best Seller) dari `order_items`.
 */
export function computeBestSellerItems(
  orders: OrderRecord[],
  businesses: Business[],
  options: {
    typeFilter?: 'all' | BusinessType;
    sortBy?: 'qty' | 'revenue';
    limit?: number;
  } = {}
): BestSellerItemEntry[] {
  const { typeFilter = 'all', sortBy = 'qty', limit = 10 } = options;

  const bizMap = new Map<string, Business>();
  for (const b of businesses) bizMap.set(b.id, b);

  const aggMap = new Map<
    string,
    Omit<BestSellerItemEntry, 'rank'> & { orderIds: Set<string> }
  >();

  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    const biz = bizMap.get(order.business_id);
    const bType: BusinessType = biz ? inferBusinessType(biz) : 'product';
    if (typeFilter !== 'all' && bType !== typeFilter) continue;

    for (const item of order.items) {
      const key = item.business_item_id
        ? `id:${item.business_item_id}`
        : `name:${order.business_id}:${item.item_name.trim().toLowerCase()}`;

      const existing = aggMap.get(key);
      if (existing) {
        existing.totalQtySold += item.quantity;
        existing.totalRevenue += item.line_total;
        existing.orderIds.add(order.id);
        existing.orderCount = existing.orderIds.size;
      } else {
        aggMap.set(key, {
          key,
          businessItemId: item.business_item_id ?? null,
          itemName: item.item_name,
          businessId: order.business_id,
          businessName: biz?.name ?? order.business?.name ?? 'UMKM Warga',
          businessType: bType,
          businessRw: biz?.rw ?? order.business?.rw ?? '-',
          totalQtySold: item.quantity,
          totalRevenue: item.line_total,
          orderCount: 1,
          orderIds: new Set([order.id]),
        });
      }
    }
  }

  return Array.from(aggMap.values())
    .sort((a, b) => {
      if (sortBy === 'revenue') {
        if (b.totalRevenue !== a.totalRevenue) return b.totalRevenue - a.totalRevenue;
        return b.totalQtySold - a.totalQtySold;
      }
      if (b.totalQtySold !== a.totalQtySold) return b.totalQtySold - a.totalQtySold;
      return b.totalRevenue - a.totalRevenue;
    })
    .slice(0, limit)
    .map(({ orderIds: _unused, ...rest }, idx) => ({
      ...rest,
      rank: idx + 1,
    }));
}
