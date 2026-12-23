export type Unit = 'kg' | 'packet' | 'piece' | 'plate' | 'half' | 'full' | 'cup' | 'bottle' | 'bowl' | 'combo';

export type ShopInfo = {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  tagline: string;
};

export type Product = {
  id: string;
  shop_id?: string;
  name: string;
  brand: string;
  category?: string;
  available?: boolean;
  aliases: string[];
  custom_aliases?: string;
  price: number; // paise
  stock: number; // grams for kg, count otherwise
  unit: Unit | string;
  photo: string;
};

export type OfferRecord = {
  id: string;
  title: string;
  offer_type: 'combo' | 'bogo' | 'threshold' | 'percent';
  description: string;
  price: number;
  discount_paise: number;
  discount_percent: number;
  min_order_paise: number;
  items: string[];
  active: boolean;
};

export type Line = {
  id: string;
  quantity: number;
  unitPrice?: number; // optional per-bill custom rate in paise
  served?: boolean; // true once served in Order Book (price remains in total)
};

export type OrderRecord = {
  id: string;
  token_no: number;
  label: string;
  status: 'preparing' | 'ready' | 'settled' | 'cancelled';
  lines: Line[];
  discount: number;
  customer_id: string;
  payment_mode: string;
  day: string;
  created_at: string;
  updated_at: string;
};

export type CustomerRecord = {
  id: string;
  tag_id?: string;
  name: string;
  phone: string;
  points: number;
  notes: string;
  created_at: string;
};

export type DraftBill = {
  id: string;
  lines: Line[];
  discount?: number; // optional overall bill discount in paise
};

export type SaleRecord = {
  id: string;
  day: string;
  total: number; // paise
  discount?: number;
  lines: Line[];
};

export type ShopState = {
  shop?: ShopInfo;
  products: Product[];
  offers?: OfferRecord[];
  orders?: OrderRecord[];
  today: number; // paise
  activeProvider?: string;
  geminiModel?: string;
  hasGeminiKey?: boolean;
};

export type AdminConfig = {
  shop: ShopInfo | null;
  shops: ShopInfo[];
  active_provider: string;
  gemini_model: string;
  gemini_live_model: string;
  has_gemini_key: boolean;
  gemini_key_preview: string;
  has_sarvam_key: boolean;
  sarvam_key_preview: string;
  has_groq_key: boolean;
  groq_key_preview: string;
  groq_model: string;
  colab_url: string;
  colab_stt_url: string;
  colab_model: string;
};

export type ReportPeriodSummary = {
  total: number;
  count: number;
};

export type TopProductStat = {
  id: string;
  name: string;
  brand?: string;
  unit: string;
  quantity: number;
  revenue: number;
};

export type BrandBreakdownStat = {
  brand: string;
  revenue: number;
  itemsSold: number;
};

export type LowStockItem = {
  id: string;
  name: string;
  brand: string;
  unit: string;
  available: number;
  price: number;
};

export type ReportsData = {
  today: ReportPeriodSummary;
  week: ReportPeriodSummary;
  month: ReportPeriodSummary;
  avgBill: number;
  totalProducts: number;
  lowStockCount: number;
  daily: { day: string; total: number; count: number }[];
  topProducts: TopProductStat[];
  brandBreakdown: BrandBreakdownStat[];
  lowStock: LowStockItem[];
};

export type ToolActivity = {
  id: string;
  label: string;
  status: 'running' | 'done' | 'error';
};

export type GenerativeCard =
  | { type: 'sales_summary'; data: ReportsData; focus?: 'summary' | 'top_products' }
  | { type: 'recent_bills'; data: SaleRecord[] }
  | { type: 'low_stock'; data: LowStockItem[] }
  | { type: 'stock_lookup'; data: { query: string; matches: Product[] } }
  | { type: 'inventory_updated'; data: { operation: string; item?: Partial<Product> | null; quantity?: number } };
