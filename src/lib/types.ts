export type ShopType = 'small' | 'regular';
export type ShopStatus = 'active' | 'inactive';
export type PaymentMethod = 'cash' | 'jazzcash' | 'easypaisa' | 'bank_transfer' | 'udhar';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface Shop { id: string; name: string; shop_type: ShopType; address: string | null; status: ShopStatus; created_at: string; }
export interface FishType { id: string; name: string; default_purchase_price: number; default_sell_price: number; is_active: boolean; }
export interface Staff { id: string; full_name: string; phone: string | null; role_title: string | null; default_shop_id: string | null; is_active: boolean; }
export interface Customer { id: string; name: string; phone: string | null; address: string | null; notes: string | null; is_active: boolean; is_archived?: boolean; }
export interface Sale { id: string; shop_id: string; customer_id: string | null; staff_id: string | null; sale_date: string; total_amount: number; amount_paid: number; amount_due: number; payment_status: PaymentStatus; notes: string | null; }
export interface SaleItem { id: string; sale_id: string; fish_type_id: string; qty_kg: number; rate_per_kg: number; line_total: number; cost_per_kg_at_sale: number; cost_total: number; }
export interface Payment { id: string; sale_id: string | null; customer_id: string | null; shop_id: string; payment_date: string; method: PaymentMethod; amount: number; reference: string | null; notes: string | null; }
export interface Expense { id: string; shop_id: string; category: string; amount: number; expense_date: string; payment_method: PaymentMethod; description: string | null; }
export interface Purchase { id: string; shop_id: string; fish_type_id: string; purchase_date: string; qty_kg: number; price_per_kg: number; total_cost: number; supplier_name: string | null; notes: string | null; }
export interface StockMovement { id: string; shop_id: string; fish_type_id: string; movement_type: string; qty_kg: number; unit_cost: number; movement_date: string; notes: string | null; transfer_ref: string | null; related_shop_id: string | null; }

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'jazzcash', label: 'JazzCash' },
  { value: 'easypaisa', label: 'Easypaisa' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'udhar', label: 'Udhar (Credit)' },
];
export const EXPENSE_CATEGORIES = ['transport','ice','electricity','rent','salaries','labour','food','other'] as const;
