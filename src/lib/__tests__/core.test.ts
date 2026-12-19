import { describe, expect, it } from 'vitest';
import {
  calculateDeliveryTariff,
  DEFAULT_DELIVERY_TARIFFS,
  formatRupiah,
  getPaymentStatusLabel,
} from '../commerce';
import { getRtOptionsForRw, KELURAHAN_PROFILE, RW_OPTIONS } from '../kelurahan';
import { slugify } from '../slugify';
import {
  buildOrderWhatsAppUrl,
  buildWhatsAppUrl,
  isValidWhatsAppNumber,
  normalizeWhatsAppNumber,
} from '../whatsapp';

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
