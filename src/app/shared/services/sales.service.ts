import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { CatalogInput, ProductCategory, ProductPage, Sale, SaleDraftInput, SalePage } from './sale.models';

@Injectable({ providedIn: 'root' })
export class SalesService {
  private readonly supabase = inject(SupabaseService);

  // Consulta autorizada de agenda, sin cargar todas las páginas.
  appointments(search = '', page = 1): Promise<import('./clientes.service').PageResult<import('./appointment.models').Appointment>> {
    return this.rpc('search_appointments', { p_from: '2000-01-01T00:00:00Z', p_until: '2100-01-01T00:00:00Z', p_page: page, p_size: 10, p_status: 'COMPLETED', p_search: search });
  }
  completedAppointmentsForClient(clientId: string, search = '', page = 1, size = 10): Promise<import('./clientes.service').PageResult<import('./appointment.models').Appointment>> {
    return this.rpc('search_completed_appointments_for_client', {
      p_client: clientId, p_search: search, p_page: page, p_size: size,
    });
  }
  private async rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.supabase.client.rpc(name, args);
    if (error) throw error;
    return data as T;
  }

  saveCatalog(input: CatalogInput): Promise<string[]> {
    return this.rpc('save_catalog_products', { p_input: input });
  }

  saveCategory(id: string | null, name: string, presentations: string[], active: boolean): Promise<string> {
    return this.rpc('save_product_category', { p_id: id, p_name: name, p_presentations: presentations, p_active: active });
  }

  async categories(): Promise<ProductCategory[]> {
    const { data, error } = await this.supabase.client.from('product_categories')
      .select('id,name,presentations,active').order('name');
    if (error) throw error;
    return data;
  }

  products(search = '', page = 1, size = 10, active: boolean | null = null,
           category = '', low = false): Promise<ProductPage> {
    return this.rpc('search_product_catalog', {
      p_search: search, p_page: page, p_size: size, p_active: active, p_category: category || null, p_low: low,
    });
  }

  async productPhotos(ids: string[]): Promise<Record<string, string>> {
    if (!ids.length) return {};
    const { data, error } = await this.supabase.client.storage.from('product-photos')
      .createSignedUrls(ids.map(id => id + '/photo'), 900);
    if (error) throw error;
    const urls: Record<string, string> = {};
    for (const row of data) {
      if (row.signedUrl && row.path) urls[row.path.split('/')[0]] = row.signedUrl;
    }
    return urls;
  }

  async savePhoto(id: string, file: File | null): Promise<void> {
    const bucket = this.supabase.client.storage.from('product-photos');
    const path = id + '/photo';
    const { error } = file
      ? await bucket.upload(path, file, { upsert: true, contentType: file.type, cacheControl: '0' })
      : await bucket.remove([path]);
    if (error) throw error;
  }

  createDraft(input: SaleDraftInput): Promise<Sale> { return this.rpc('create_sale_draft', { p_input: input }); }
  get(id: string): Promise<Sale> { return this.rpc('get_sale', { p_id: id }); }
  search(search = '', page = 1, size = 10): Promise<SalePage> {
    return this.rpc('search_sales', { p_search: search, p_page: page, p_size: size });
  }
  confirm(sale: Sale): Promise<Sale> {
    return this.rpc('confirm_sale', { p_id: sale.id, p_expected_version: sale.version });
  }
  cancel(sale: Sale, reason: string, disposition: import('./inventory.models').InventoryDisposition | null = null): Promise<Sale> {
    return this.rpc('cancel_sale', { p_id: sale.id, p_expected_version: sale.version, p_reason: reason, p_disposition: disposition });
  }
}
