import { describe, expect, it } from 'vitest';
import {
  calculateDeliveryTariff,
  DEFAULT_DELIVERY_TARIFFS,
  formatRupiah,
  getPaymentStatusLabel,
  inferBusinessType,
} from '../commerce';
import {
  computeBestSellerItems,
  computeCommunitySavings,
  computeProductVsServiceStats,
  computeTopTransactions,
  filterOrdersByPeriod,
  getOpenPoRemaining,
} from '../communityAnalytics';
import { getRtOptionsForRw, KELURAHAN_PROFILE, RW_OPTIONS } from '../kelurahan';
import { slugify } from '../slugify';
import {
  buildMerchantGroupPromoMessage,
  buildOrderWhatsAppUrl,
  buildWhatsAppShareUrl,
  buildWhatsAppUrl,
  isValidWhatsAppNumber,
  normalizeWhatsAppNumber,
} from '../whatsapp';
import type { Business, OrderRecord } from '../../types/database';

describe('Normalisasi & Validasi Nomor WhatsApp Indonesia', () => {
  it('menormalisasi awalan 08, 8, +62, spasi dan tanda strip ke 628...', () => {
    expect(normalizeWhatsAppNumber('0812-3456-7890')).toBe('6281234567890');
    expect(normalizeWhatsAppNumber('+62 812 3456 7890')).toBe('6281234567890');
    expect(normalizeWhatsAppNumber('81234567890')).toBe('6281234567890');
    expect(normalizeWhatsAppNumber('6281234567890')).toBe('6281234567890');
  });

  it('memvalidasi panjang digit nomor WhatsApp sesuai standar Indonesia', () => {
    expect(isValidWhatsAppNumber('081234567890')).toBe(true);
    expect(isValidWhatsAppNumber('+6281200000001')).toBe(true);
    expect(isValidWhatsAppNumber('08123')).toBe(false);
    expect(isValidWhatsAppNumber('abc')).toBe(false);
  });

  it('membentuk tautan wa.me dengan pesan Bahasa Indonesia sopan', () => {
    const url = buildWhatsAppUrl('081200000001', 'Warung Bu Siti', 'Kelurahan Meruya Utara');
    expect(url.startsWith('https://wa.me/6281200000001?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('Warung Bu Siti');
  });

  it('membentuk tautan rincian pesanan WhatsApp terformat', () => {
    const url = buildOrderWhatsAppUrl({
      phone: '081200000001',
      businessName: 'Warung Bu Siti',
      orderCode: 'MU-8010',
      customerName: 'Ibu Rina',
      items: [
        {
          item_name: 'Nasi Uduk Komplit',
          quantity: 2,
          line_total: 30000,
        },
      ],
      fulfillmentType: 'local_delivery',
      deliveryRw: '02',
      deliveryRt: '03',
      deliveryAddress: 'Jl. Meruya Ilir No. 18',
      deliveryFeeFormatted: 'Rp 5.000',
      totalFormatted: 'Rp 35.000',
      paymentMethod: 'qris',
      hasPaymentProof: false,
      trackingUrl: 'https://layanan-warga-meruya-utara.vercel.app/pesanan/MU-8010',
    });
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain('MU-8010');
    expect(decoded).toContain('Nasi Uduk Komplit');
    expect(decoded).toContain('Rp 35.000');
  });
});

describe('Logika Tarif Ojek RW & Pembayaran UMKM', () => {
  it('menghitung tarif Zona 1 (1 RW), Zona 2 (RW tetangga), dan Zona 3 (lintas RW)', () => {
    expect(calculateDeliveryTariff('01', '01', DEFAULT_DELIVERY_TARIFFS).fee).toBe(3000);
    expect(calculateDeliveryTariff('01', '02', DEFAULT_DELIVERY_TARIFFS).fee).toBe(5000);
    expect(calculateDeliveryTariff('01', '04', DEFAULT_DELIVERY_TARIFFS).fee).toBe(5000);
    expect(calculateDeliveryTariff('01', '07', DEFAULT_DELIVERY_TARIFFS).fee).toBe(8000);
  });

  it('memformat rupiah dan membedakan label status bayar QRIS vs Tunai', () => {
    expect(formatRupiah(26000)).toBe('Rp 26.000');
    expect(getPaymentStatusLabel('unpaid', 'qris')).toBe('Menunggu Bayar QRIS');
    expect(getPaymentStatusLabel('unpaid', 'cash')).toBe('Bayar Tunai (COD)');
    expect(getPaymentStatusLabel('paid', 'qris')).toBe('Lunas Terkonfirmasi');
    expect(getPaymentStatusLabel('pending_verification', 'qris')).toBe(
      'Menunggu Cek Bukti QRIS'
    );
  });
});

describe('Profil Kelurahan Meruya Utara & Pembuat Slug', () => {
  it('menyediakan tepat 11 RW resmi Kelurahan Meruya Utara', () => {
    expect(KELURAHAN_PROFILE.totalRw).toBe(11);
    expect(RW_OPTIONS).toHaveLength(11);
    expect(RW_OPTIONS[0]).toBe('01');
    expect(RW_OPTIONS[10]).toBe('11');
    expect(getRtOptionsForRw('01').length).toBeGreaterThan(0);
  });

  it('membuat slug URL bersih dengan akhiran 4 karakter unik', () => {
    const a = slugify('Warung Nasi Uduk & Lontong Bu Siti!');
    const b = slugify('Warung Nasi Uduk & Lontong Bu Siti!');
    expect(a).toMatch(/^warung-nasi-uduk-lontong-bu-siti-[a-z0-9]{4}$/);
    expect(a).not.toBe(b);
  });
});

describe('Analitik Community Dashboard (Produk vs Jasa, Transaksi Terbesar & Best Seller)', () => {
  const sampleBusinesses: Business[] = [
    {
      id: 'biz-prod-1',
      slug: 'warung-bu-siti-dm01',
      name: 'Warung Bu Siti',
      owner_name: 'Ibu Siti',
      category_id: 'cat-1',
      business_type: 'product',
      rw: '01',
      rt: '02',
      address_landmark: 'Sebelah Masjid',
      whatsapp_number: '6281200000001',
      description: 'Nasi uduk enak',
      price_range: 'Rp 10.000',
      open_hours: '06.00 - 12.00',
      image_url: 'https://example.com/1.webp',
      image_path: 'seed/1.webp',
      status: 'approved',
      wa_clicks: 12,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      categories: { id: 'cat-1', name: 'Kuliner & Jajanan', slug: 'kuliner', icon: 'Utensils' },
    },
    {
      id: 'biz-serv-1',
      slug: 'servis-ac-pak-agus-dm02',
      name: 'Servis AC Pak Agus',
      owner_name: 'Pak Agus',
      category_id: 'cat-2',
      // Sengaja tanpa business_type eksplisit untuk menguji fallback otomatis dari slug kategori
      rw: '03',
      rt: '04',
      address_landmark: 'Dekat Pos RW',
      whatsapp_number: '6281200000002',
      description: 'Cuci AC bergaransi',
      price_range: 'Rp 75.000',
      open_hours: '08.00 - 18.00',
      image_url: 'https://example.com/2.webp',
      image_path: 'seed/2.webp',
      status: 'approved',
      wa_clicks: 8,
      created_at: '2026-12-02T00:00:00Z',
      updated_at: '2026-12-02T00:00:00Z',
      categories: { id: 'cat-2', name: 'Jasa & Servis', slug: 'jasa-servis', icon: 'Wrench' },
    },
    {
      id: 'biz-pending',
      slug: 'jahit-ibu-ani-dm03',
      name: 'Jahit Ibu Ani',
      owner_name: 'Ibu Ani',
      category_id: 'cat-3',
      rw: '04',
      rt: '01',
      address_landmark: 'Gang Mawar',
      whatsapp_number: '6281200000003',
      description: 'Permak cepat',
      price_range: null,
      open_hours: null,
      image_url: 'https://example.com/3.webp',
      image_path: 'seed/3.webp',
      status: 'pending',
      wa_clicks: 0,
      created_at: '2026-12-03T00:00:00Z',
      updated_at: '2026-12-03T00:00:00Z',
      categories: { id: 'cat-3', name: 'Jahit & Fashion', slug: 'jahit-fashion', icon: 'Scissors' },
    },
  ];

  const makeOrder = (overrides: Partial<OrderRecord>): OrderRecord => ({
    id: 'ord-base',
    order_code: 'MU-0000',
    business_id: 'biz-prod-1',
    customer_name: 'Warga',
    customer_whatsapp: '6281200000099',
    fulfillment_type: 'pickup',
    delivery_rw: '01',
    delivery_rt: '01',
    delivery_address: null,
    delivery_zone_name: null,
    delivery_fee: 0,
    courier_note: null,
    payment_method: 'cash',
    payment_status: 'paid',
    payment_proof_url: null,
    subtotal: 0,
    total_amount: 0,
    status: 'completed',
    customer_note: null,
    created_at: '2026-12-20T08:00:00Z',
    updated_at: '2026-12-20T08:00:00Z',
    items: [],
    ...overrides,
  });

  const sampleOrders: OrderRecord[] = [
    makeOrder({
      id: 'ord-1',
      order_code: 'MU-8010',
      business_id: 'biz-prod-1',
      customer_name: 'Ibu Rina',
      subtotal: 45000,
      total_amount: 45000,
      status: 'completed',
      created_at: '2026-12-20T08:00:00Z',
      items: [
        {
          id: 'oi-1',
          business_item_id: 'item-nasi',
          item_name: 'Nasi Uduk Komplit',
          unit_price: 15000,
          quantity: 3,
          line_total: 45000,
        },
      ],
    }),
    makeOrder({
      id: 'ord-2',
      order_code: 'MU-8011',
      business_id: 'biz-serv-1',
      customer_name: 'Pak Hendra',
      subtotal: 150000,
      total_amount: 150000,
      status: 'completed',
      created_at: '2026-12-21T09:00:00Z',
      items: [
        {
          id: 'oi-2',
          business_item_id: 'item-ac',
          item_name: 'Cuci AC 1 PK',
          unit_price: 75000,
          quantity: 2,
          line_total: 150000,
        },
      ],
    }),
    makeOrder({
      id: 'ord-3',
      order_code: 'MU-8012',
      business_id: 'biz-prod-1',
      customer_name: 'Pak Budi',
      subtotal: 30000,
      total_amount: 30000,
      status: 'preparing',
      created_at: '2026-12-22T07:00:00Z',
      items: [
        {
          id: 'oi-3',
          business_item_id: 'item-nasi',
          item_name: 'Nasi Uduk Komplit',
          unit_price: 15000,
          quantity: 2,
          line_total: 30000,
        },
      ],
    }),
    makeOrder({
      id: 'ord-cancelled',
      order_code: 'MU-8013',
      business_id: 'biz-serv-1',
      customer_name: 'Batal',
      subtotal: 500000,
      total_amount: 500000,
      status: 'cancelled',
      created_at: '2026-12-22T07:30:00Z',
      items: [
        {
          id: 'oi-4',
          business_item_id: 'item-ac',
          item_name: 'Cuci AC 1 PK',
          unit_price: 50000,
          quantity: 10,
          line_total: 500000,
        },
      ],
    }),
  ];

  it('memisahkan kategori Produk vs Jasa dengan akurat termasuk fallback dari slug', () => {
    expect(inferBusinessType(sampleBusinesses[0])).toBe('product');
    expect(inferBusinessType(sampleBusinesses[1])).toBe('service');
    expect(inferBusinessType(sampleBusinesses[2])).toBe('service');

    const stats = computeProductVsServiceStats(sampleBusinesses, sampleOrders);
    expect(stats.product.total).toBe(1);
    expect(stats.product.approved).toBe(1);
    expect(stats.service.total).toBe(2);
    expect(stats.service.approved).toBe(1);
    expect(stats.service.pending).toBe(1);
    expect(stats.product.percent).toBe(33);
    expect(stats.service.percent).toBe(67);
    expect(stats.product.ordersCount).toBe(2);
    expect(stats.product.revenue).toBe(75000);
    expect(stats.service.ordersCount).toBe(1);
    expect(stats.service.revenue).toBe(150000);
  });

  it('mengurutkan transaksi nominal terbesar sambil mengecualikan pesanan batal', () => {
    const top = computeTopTransactions(sampleOrders, sampleBusinesses, 5);
    expect(top).toHaveLength(3);
    expect(top[0].rank).toBe(1);
    expect(top[0].order.order_code).toBe('MU-8011');
    expect(top[0].order.total_amount).toBe(150000);
    expect(top[0].businessType).toBe('service');
    expect(top[1].order.order_code).toBe('MU-8010');
    expect(top[2].order.order_code).toBe('MU-8012');
  });

  it('menghitung item best seller per jumlah terjual, omzet, dan filter Produk/Jasa', () => {
    const byQty = computeBestSellerItems(sampleOrders, sampleBusinesses, {
      sortBy: 'qty',
    });
    expect(byQty[0].itemName).toBe('Nasi Uduk Komplit');
    expect(byQty[0].totalQtySold).toBe(5);
    expect(byQty[0].totalRevenue).toBe(75000);
    expect(byQty[0].orderCount).toBe(2);

    const byRev = computeBestSellerItems(sampleOrders, sampleBusinesses, {
      sortBy: 'revenue',
    });
    expect(byRev[0].itemName).toBe('Cuci AC 1 PK');
    expect(byRev[0].totalRevenue).toBe(150000);

    const onlyServices = computeBestSellerItems(sampleOrders, sampleBusinesses, {
      typeFilter: 'service',
    });
    expect(onlyServices).toHaveLength(1);
    expect(onlyServices[0].itemName).toBe('Cuci AC 1 PK');
  });

  it('memfilter pesanan berdasarkan periode waktu dengan benar', () => {
    const now = new Date('2026-12-22T10:00:00Z');
    expect(filterOrdersByPeriod(sampleOrders, 'all', now)).toHaveLength(4);
    expect(filterOrdersByPeriod(sampleOrders, 'today', now)).toHaveLength(2);
    expect(filterOrdersByPeriod(sampleOrders, '7d', now)).toHaveLength(4);
  });

  it('menghitung penghematan komisi 0% warga, sisa kuota Open PO, dan pesan Grup WA RT', () => {
    const savings = computeCommunitySavings(1000000, 0.25);
    expect(savings.estimatedCommissionSaved).toBe(250000);
    expect(savings.commissionRatePercent).toBe(25);
    expect(savings.retainedByUmkmPercent).toBe(100);

    expect(
      getOpenPoRemaining({ is_open_po: true, po_quota: 20, po_booked_count: 7 })
    ).toBe(13);
    expect(
      getOpenPoRemaining({ is_open_po: true, po_quota: 10, po_booked_count: 15 })
    ).toBe(0);
    expect(
      getOpenPoRemaining({ is_open_po: false, po_quota: 20, po_booked_count: 7 })
    ).toBeNull();

    const promo = buildMerchantGroupPromoMessage({
      businessName: 'Kue Basah Ibu Wati',
      rt: '03',
      rw: '04',
      addressLandmark: 'Jl. Meruya Utara Raya No. 12',
      isOpen: true,
      isOpenPo: true,
      poSchedule: 'Pengantaran Minggu Pagi · Tutup PO Sabtu 18.00',
      poQuota: 20,
      poBookedCount: 7,
      hasQris: true,
      supportsLocalDelivery: true,
      storeUrl: 'https://layanan-warga-meruya-utara.vercel.app/usaha/kue-basah-dm03',
      items: [
        { name: 'Risoles Mayo (Isi 5)', price: 15000, unit_label: 'kotak', is_available: true },
        { name: 'Kue Lumpur (Habis)', price: 12000, unit_label: 'kotak', is_available: false },
      ],
    });
    expect(promo).toContain('[OPEN PO TETANGGA] Kue Basah Ibu Wati');
    expect(promo).toContain('13 dari 20 slot');
    expect(promo).toContain('Risoles Mayo (Isi 5)');
    expect(promo).not.toContain('Kue Lumpur (Habis)');
    expect(promo).toContain('0% Komisi');
    expect(buildWhatsAppShareUrl(promo).startsWith('https://wa.me/?text=')).toBe(true);
  });
});
