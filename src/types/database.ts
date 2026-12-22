export type BusinessStatus = 'pending' | 'approved' | 'rejected';
export type BusinessType = 'product' | 'service';
export type UserRole = 'buyer' | 'seller' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  full_name: string;
  phone: string | null;
  rw: string | null;
  rt: string | null;
  address: string | null;
  created_at?: string;
  updated_at?: string;
}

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
  // Kolom Commerce UMKM (optional di type agar tetap aman bila SQL migrasi belum dijalankan)
  owner_user_id?: string | null;
  business_type?: BusinessType;
  is_open?: boolean;
  qris_image_url?: string | null;
  qris_image_path?: string | null;
  supports_pickup?: boolean;
  supports_local_delivery?: boolean;
  supports_customer_courier?: boolean;
  estimated_prep_minutes?: number;
  rating_avg?: number | null;
  rating_count?: number;
  // Fitur Hyperlocal: Open PO Tetangga (Pre-Order Masakan Rumahan & Jadwal Jasa)
  is_open_po?: boolean;
  po_schedule?: string | null;
  po_quota?: number | null;
  po_booked_count?: number;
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
  owner_user_id?: string | null;
  business_type?: BusinessType;
  is_open?: boolean;
  qris_image_url?: string | null;
  qris_image_path?: string | null;
  supports_pickup?: boolean;
  supports_local_delivery?: boolean;
  supports_customer_courier?: boolean;
  estimated_prep_minutes?: number;
}

export interface BusinessItem {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  price: number;
  unit_label: string;
  image_url: string | null;
  image_path: string | null;
  is_available: boolean;
  sort_order: number;
  rating_avg?: number | null;
  rating_count?: number;
  created_at: string;
  updated_at: string;
}

export type FulfillmentType = 'pickup' | 'local_delivery' | 'customer_courier';
export type OrderPaymentMethod = 'cash' | 'qris';
export type OrderPaymentStatus = 'unpaid' | 'pending_verification' | 'paid';
export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready_or_delivering'
  | 'completed'
  | 'cancelled';

export interface DeliveryTariff {
  id: string;
  zone_code: string;
  zone_name: string;
  description: string;
  min_rw_diff: number;
  max_rw_diff: number;
  fee: number;
  estimated_minutes: number;
  is_active: boolean;
  updated_at?: string;
}

export interface OrderItem {
  id: string;
  order_id?: string;
  business_item_id: string | null;
  item_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderBusinessSummary {
  id: string;
  slug: string;
  name: string;
  owner_name: string;
  rw: string;
  rt: string;
  address_landmark: string;
  whatsapp_number: string;
  qris_image_url: string | null;
  estimated_prep_minutes: number;
  is_open: boolean;
}

export interface OrderReview {
  id: string;
  order_id: string;
  business_id: string;
  reviewer_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface ItemReview {
  id: string;
  order_id: string;
  business_id: string;
  business_item_id: string | null;
  item_name: string;
  reviewer_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface OrderRecord {
  id: string;
  order_code: string;
  business_id: string;
  buyer_user_id?: string | null;
  customer_name: string;
  customer_whatsapp: string;
  fulfillment_type: FulfillmentType;
  delivery_rw: string | null;
  delivery_rt: string | null;
  delivery_address: string | null;
  courier_note: string | null;
  delivery_zone_name: string | null;
  delivery_fee: number;
  subtotal: number;
  total_amount: number;
  payment_method: OrderPaymentMethod;
  payment_status: OrderPaymentStatus;
  payment_proof_url: string | null;
  payment_proof_path?: string | null;
  status: OrderStatus;
  customer_note: string | null;
  cancel_reason?: string | null;
  created_at: string;
  updated_at: string;
  business?: OrderBusinessSummary;
  items: OrderItem[];
  review?: OrderReview | null;
  item_reviews?: ItemReview[];
}

export interface MerchantSessionProfile {
  id: string;
  slug: string;
  name: string;
  owner_name: string;
  rw: string;
  rt: string;
  address_landmark: string;
  whatsapp_number: string;
  open_hours: string | null;
  price_range?: string | null;
  description?: string | null;
  business_type?: BusinessType;
  image_url: string;
  image_path?: string | null;
  status: BusinessStatus;
  is_open: boolean;
  qris_image_url: string | null;
  qris_image_path: string | null;
  supports_pickup: boolean;
  supports_local_delivery: boolean;
  supports_customer_courier: boolean;
  estimated_prep_minutes: number;
  is_open_po?: boolean;
  po_schedule?: string | null;
  po_quota?: number | null;
  po_booked_count?: number;
}
