export type UserRole = 'customer' | 'owner' | 'delivery';

export type OrderStatus =
  | 'placed'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'assigned'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  restaurant_id: number | null;
  profile_image_url: string | null;
  created_at: string;
}

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: User;
}

export interface Restaurant {
  id: number;
  owner_id: number;
  name: string;
  description: string;
  address: string;
  contact_number: string;
  image_url: string;
  is_open: boolean;
  average_rating?: number;
  review_count?: number;
  dish_count?: number;
  created_at: string;
}

export interface MenuItem {
  id: number;
  restaurant_id: number;
  name: string;
  description: string;
  price: number;
  image_url: string;
  is_available: boolean;
  created_at: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  menu_item_id: number | null;
  item_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface Order {
  id: number;
  customer_id: number;
  restaurant_id: number;
  delivery_partner_id: number | null;
  delivery_address: string;
  status: OrderStatus;
  subtotal: number;
  payment_status: 'pending' | 'paid' | 'refunded' | 'failed';
  return_status: 'none' | 'requested' | 'approved' | 'rejected';
  return_reason: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  restaurant_name?: string;
  restaurant_address?: string;
  customer_name?: string;
  delivery_partner_name?: string | null;
  has_review?: boolean;
  review_rating?: number | null;
}

export interface Review {
  id: number;
  order_id: number;
  customer_id: number;
  restaurant_id: number;
  rating: number;
  comment: string;
  created_at: string;
  customer_name?: string;
}

export interface PaymentLedgerEntry {
  id: number;
  order_id: number;
  transaction_type: 'payment' | 'refund';
  amount: number;
  transaction_status: string;
  transaction_reference: string;
  created_at: string;
}

export interface OwnerStats {
  restaurant_id: number;
  total_orders: number;
  pending_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  gross_revenue: number;
  refunded_amount: number;
  net_revenue: number;
  pending_refund_requests: number;
}

export interface AdminReminder {
  id: number;
  restaurant_id: number;
  order_id: number;
  reminder_type: 'pending_order' | 'pending_refund';
  message: string;
  status: 'open' | 'resolved';
  created_at: string;
  resolved_at: string | null;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export interface AIOrderAnalysis {
  type: 'summary' | 'insights';
  orders_analyzed: number;
  remaining_quota?: number;
  metrics?: {
    gross_order_value_inr: number;
    refunded_total_inr: number;
    net_spending_inr: number;
    average_gross_order_value_inr: number;
    average_net_order_value_inr: number;
  };
  response: string;
}

export interface AIRecommendedDish {
  menu_item: MenuItem;
  restaurant: Restaurant;
  reason: string;
}

export interface AIRecommendResponse {
  summary: string;
  recommended_restaurant: Restaurant;
  recommended_restaurant_reason: string;
  recommendations: AIRecommendedDish[];
  remaining_quota?: number;
}

export interface CartEntry {
  menuItem: MenuItem;
  restaurant: Restaurant;
  quantity: number;
}
