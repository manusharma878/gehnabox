// Hand-written types mirroring supabase/schema.sql.
// (Can be replaced later by `supabase gen types typescript`.)

export type UserRole = "user" | "admin";
export type Metal = "gold" | "silver" | "fashion";
export type PricedMetal = Exclude<Metal, "fashion">;
export type Category = "ring" | "earring" | "necklace" | "bangle" | "bracelet" | "set";
export type Occasion = "daily" | "party" | "wedding";
export type OrderStatus = "placed" | "shipped" | "delivered" | "cancelled";

export type Profile = {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
  created_at: string;
}

export type MetalRate = {
  metal: PricedMetal;
  rate_per_gram: number;
  updated_at: string;
  updated_by: string | null;
}

export type Product = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  category: Category;
  metal: Metal;
  weight_grams: number;
  purity: string;
  making_charge: number;
  fixed_price: number | null;
  image: string;
  occasion: Occasion;
  stock: number;
  is_active: boolean;
  created_at: string;
}

export type RingSize = {
  id: string;
  product_id: string;
  size: number;
  stock: number;
}

export type CartItem = {
  id: string;
  user_id: string;
  product_id: string;
  ring_size_id: string | null;
  quantity: number;
  created_at: string;
}

export type Order = {
  id: string;
  user_id: string;
  status: OrderStatus;
  subtotal: number;
  gift_wrap: boolean;
  gift_wrap_fee: number;
  gift_message: string | null;
  total: number;
  gold_rate_snapshot: number | null;
  silver_rate_snapshot: number | null;
  created_at: string;
}

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  metal: Metal;
  purity: string;
  weight_grams: number;
  making_charge: number;
  rate_per_gram: number | null;
  ring_size: number | null;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export type Review = {
  id: string;
  product_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

type Table<Row, Insert = Partial<Row>> = { Row: Row; Insert: Insert; Update: Partial<Row>; Relationships: [] };

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile>;
      metal_rates: Table<MetalRate>;
      products: Table<Product>;
      ring_sizes: Table<RingSize>;
      cart_items: Table<CartItem>;
      orders: Table<Order>;
      order_items: Table<OrderItem>;
      reviews: Table<Review>;
    };
    Views: Record<string, never>;
    Functions: {
      place_order: {
        Args: { p_gift_wrap?: boolean; p_gift_message?: string | null };
        Returns: string;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
