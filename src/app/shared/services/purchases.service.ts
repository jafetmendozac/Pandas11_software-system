import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
export interface PurchaseInput {
  request_id: string;
  purchased_on: string;
  items: { product_id: string; quantity: number; unit_cost: string }[];
}
export interface PurchaseCosts {
  initial_unit_cost?: string | null;
  product_id: string;
  name: string;
  price: string;
  purchase_count: number;
  average_cost: string | null;
  suggested_price: string | null;
  rows: { id: string; purchased_on: string; quantity: number; unit_cost: string; line_total: string; actor_name: string }[];
}
@Injectable({ providedIn: 'root' })
export class PurchasesService {
  private readonly supabase = inject(SupabaseService);
  private async rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.supabase.client.rpc(name, args);
    if (error) throw error;
    return data as T;
  }
  record(input: PurchaseInput): Promise<string> { return this.rpc('record_purchase', { p_input: input }); }
  costs(id: string, page = 1): Promise<PurchaseCosts> {
    return this.rpc('product_purchase_costs', { p_product_id: id, p_page: page });
  }
  setPrice(id: string, expected: string, price: string): Promise<void> {
    return this.rpc('set_product_sale_price', { p_id: id, p_expected_price: expected, p_price: price });
  }
}
