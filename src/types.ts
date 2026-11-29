export type Unit = 'kg' | 'packet' | 'piece';

export type Product = {
  id: string;
  name: string;
  brand: string;
  aliases: string[];
  custom_aliases?: string;
  price: number; // paise
  stock: number; // grams for kg, count otherwise
  unit: Unit | string;
  photo: string;
};

export type Line = {
  id: string;
  quantity: number;
  unitPrice?: number; // optional per-bill custom rate in paise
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
  products: Product[];
  today: number; // paise
  hasGeminiKey?: boolean;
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
