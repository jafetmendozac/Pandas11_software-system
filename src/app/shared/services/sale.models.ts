export type SaleStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED';
export type SaleItemKind = 'SERVICE' | 'PRODUCT';

export interface ProductCategory {
  id: string;
  name: string;
  presentations: string[];
  active: boolean;
}

export interface CatalogSummary {
  products: number;
  units: number;
  empty: number;
  low: number;
}

export interface CatalogInput {
  expected_price: string | null;
  request_id: string;
  id: string | null;
  category_id: string | null;
  name: string;
  brand: string | null;
  active: boolean;
  reason: string | null;
  items: {
    variant: string | null;
    sku: string | null;
    price: string;
    minimum_stock: number | null;
    initial_quantity: number;
    initial_unit_cost: string | null;
  }[];
}

export interface Product {
  category_id?: string | null;
  category_name?: string | null;
  group_id?: string | null;
  model?: string;
  variant?: string | null;
  brand?: string | null;
  has_photo?: boolean;
  id: string;
  name: string;
  sku: string | null;
  unit: 'UNIT';
  price: string;
  active: boolean;
  minimum_stock: number | null;
  quantity?: number;
  balance_version?: number;
  initial_loaded?: boolean;
  created_at: string;
  updated_at: string;
}

export interface SaleItem {
  id: string;
  sale_id: string;
  kind: SaleItemKind;
  appointment_item_id: string | null;
  service_id: string | null;
  product_id: string | null;
  description: string;
  unit: 'UNIT';
  quantity: number;
  unit_price: string;
  line_total: string;
}

export interface Sale {
  id: string;
  client_id: string | null;
  client_name: string;
  appointment_id: string | null;
  status: SaleStatus;
  currency: 'PEN';
  total: string;
  confirmed_appointment_payments: string;
  confirmed_product_payments: string;
  service_total: string;
  product_total: string;
  requires_resolution: boolean;
  inventory_disposition: import('./inventory.models').InventoryDisposition | null;
  can_cancel_products: boolean;
  items: SaleItem[];
  created_by: string;
  created_at: string;
  updated_at: string;
  version: number;
  cancelled_by: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
}

export interface SaleDraftInput {
  request_id: string;
  client_id: string | null;
  appointment_id?: string | null;
  products: Array<{ product_id: string; quantity: number }>;
}

export interface SalePage { rows: Sale[]; total: number; }
export interface ProductPage {
  rows: Product[];
  total: number;
  categories: ProductCategory[];
  summary: CatalogSummary | null;
}
