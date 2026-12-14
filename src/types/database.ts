export type BusinessStatus = 'pending' | 'approved' | 'rejected';

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string;
  sort_order: number;
  created_at: string;
}

export interface Business {
  id: string;
  slug: string;
  name: string;
  owner_name: string;
  category_id: string;
  rw: string;
  rt: string;
  address_landmark: string;
  whatsapp_number: string;
  description: string;
  price_range: string | null;
  open_hours: string | null;
  image_url: string;
  image_path: string;
  status: BusinessStatus;
  wa_clicks: number;
  created_at: string;
  updated_at: string;
  categories?: Pick<Category, 'id' | 'name' | 'slug' | 'icon'>;
}

export interface NewBusinessPayload {
  slug: string;
  name: string;
  owner_name: string;
  category_id: string;
  rw: string;
  rt: string;
  address_landmark: string;
  whatsapp_number: string;
  description: string;
  price_range: string | null;
  open_hours: string | null;
  image_url: string;
  image_path: string;
  status: 'pending';
  wa_clicks: 0;
}

export type CashTransactionType = 'income' | 'expense';

export type CashTransactionCategory =
  | 'iuran_warga'
  | 'donasi_sumbangan'
  | 'kebersihan_sampah'
  | 'keamanan_ronda'
  | 'operasional_rt'
  | 'sosial_kegiatan'
  | 'perbaikan_fasilitas'
  | 'lainnya';

export interface RtHousehold {
  id: string;
  rw: string;
  rt: string;
  house_number: string;
  resident_label: string;
  monthly_dues_amount: number;
  access_code: string;
  whatsapp_number: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RtDuesParticipation {
  total_households: number;
  paid_households: number;
  total_dues_collected: number;
}

export interface PrivateHouseholdPaymentRecord {
  period_month: string;
  amount: number;
  paid_at: string;
  note: string | null;
}

export interface PrivateHouseholdDuesResult {
  house_number: string;
  resident_label: string;
  monthly_dues_amount: number;
  payments: PrivateHouseholdPaymentRecord[];
}

export interface RtPaymentSettings {
  id: string;
  rw: string;
  rt: string;
  treasurer_name: string;
  treasurer_whatsapp: string;
  bank_name: string | null;
  account_number: string | null;
  account_holder: string | null;
  qris_image_url: string | null;
  qris_image_path: string | null;
  default_dues_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface RtDuesPayment {
  id: string;
  household_id: string;
  rw: string;
  rt: string;
  period_month: string;
  amount: number;
  paid_at: string;
  note: string | null;
  created_at: string;
}

export interface RtCashTransaction {
  id: string;
  rw: string;
  rt: string;
  type: CashTransactionType;
  category: CashTransactionCategory;
  title: string;
  amount: number;
  transaction_date: string;
  note: string | null;
  receipt_url: string | null;
  receipt_path: string | null;
  dues_payment_id: string | null;
  created_at: string;
}
