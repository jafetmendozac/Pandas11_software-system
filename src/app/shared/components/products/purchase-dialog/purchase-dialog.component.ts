import { FormFeedback, FormErrorDirective } from '../../form/form-error.directive';
import { TabRequest, rejectedRequest } from '../../../services/tab-request';
import { QuantityComponent } from '../../form/input/quantity.component';
import { CalendarFieldComponent } from '../../form/calendar-field.component';
import { CustomSelectComponent } from '../../form/custom-select/custom-select.component';
import { Component, EventEmitter, Input, Output, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { Temporal } from 'temporal-polyfill';
import { PurchasesService, PurchaseCosts, PurchaseInput } from '../../../services/purchases.service';
import { SalesService } from '../../../services/sales.service';
import { Product, ProductCategory } from '../../../services/sale.models';
import { AuthorizationService } from '../../../services/authorization.service';
import { decimalLabel } from '../../../services/service-pricing.models';
interface PurchaseLine { key: number; product_id: string; quantity: number | null; unit_cost: string; }
@Component({
  selector: 'app-purchase-dialog', standalone: true, imports: [FormErrorDirective, QuantityComponent, CalendarFieldComponent, CustomSelectComponent, FormsModule, A11yModule],
  templateUrl: './purchase-dialog.component.html',
})
export class PurchaseDialogComponent implements OnInit, OnDestroy {
 get categoryOptions() {
   return [{ value: '', label: 'Todas las categorías' },
     ...this.categories().map(c => ({ value: c.id, label: c.name }))];
 }
  private readonly restoredLabels = new Map<string, string>();
  productOptions(id: string) {
    const label = this.restoredLabels.get(id);
    const fallback = label && !this.optionsFor(id).some(p => p.id === id) ? [{value: id, label}] : [];
    return [{ value: '', label: 'Selecciona un producto' },
      ...fallback, ...this.optionsFor(id).map(p => ({ value: p.id, label: p.name + (p.sku ? ' · ' + p.sku : '') }))];
  }

  @Input() product: Product | null = null;
  @Output() closed = new EventEmitter<void>();
  @Output() changed = new EventEmitter<string>();
  readonly auth = inject(AuthorizationService);
  private readonly request = new TabRequest<PurchaseInput>('compra');
  private readonly api = inject(PurchasesService);
  private readonly sales = inject(SalesService);
  readonly products = signal<Product[]>([]);
  readonly categories = signal<ProductCategory[]>([]);
  private readonly selected = new Map<string, Product>();
  search = '';
  category = '';
  productPage = 1;
  productTotal = 0;
  readonly costs = signal<PurchaseCosts | null>(null);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly feedback = new FormFeedback();
  readonly error = this.feedback.message;
  readonly notice = signal('');
  readonly money = decimalLabel;
  readonly field = 'mt-1 w-full rounded-lg border border-gray-300 bg-white p-2.5 text-sm text-gray-900 outline-none focus:border-brand-500 focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white';
  readonly button = 'inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800';
  readonly primaryButton = 'inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50';
  readonly today = Temporal.Now.plainDateISO('America/Lima').toString();
  purchasedOn = this.today;
  lines: PurchaseLine[] = [{ key: 0, product_id: '', quantity: 1, unit_cost: '' }];
  private nextKey = 1;
  pending: PurchaseInput | null = null;
  pendingPrice: { expected: string; price: string } | null = null;
  price = '';
  page = 1;
  private revision = 0;
  private opener: HTMLElement | null = null;
  async ngOnInit(): Promise<void> {
    this.opener = document.activeElement as HTMLElement;
    if (this.product) { await this.loadCosts(); return; }
    if (this.auth.has('inventory.receive')) {
      try {
        const saved = this.request.read();
        if (saved) {
          const {input, labels} = saved;
          this.lines = input.items.map((item, key) => {
            this.restoredLabels.set(item.product_id, labels?.[key] || 'Producto de la compra pendiente');
            return {...item, key};
          });
          this.nextKey = this.lines.length;
          this.purchasedOn = input.purchased_on;
          this.pending = input;
        }
      } catch (e) {
        this.feedback.set(this.message(e));
        return;
      }
    }
    await this.findProducts();
  }
  async findProducts(page = 1): Promise<void> {
    const revision = ++this.revision;
    this.loading.set(true);
    this.feedback.set('');
    try {
      const result = await this.sales.products(this.search, page, 20, true, this.category);
      if (revision !== this.revision) return;
      this.products.set(result.rows);
      this.productPage = page;
      this.productTotal = result.total;
      this.categories.set(result.categories);
    } catch (e) {
      if (revision === this.revision) this.feedback.set(this.message(e));
    } finally {
      if (revision === this.revision) this.loading.set(false);
    }
  }
  remember(id: string): void {
    const product = this.products().find(p => p.id === id);
    if (product) this.selected.set(id, product);
  }
  optionsFor(id: string): Product[] {
    const current = this.selected.get(id);
    return current && !this.products().some(p => p.id === id) ? [current, ...this.products()] : this.products();
  }
  ngOnDestroy(): void { this.revision++; this.opener?.focus(); }
  close(): void { if (!this.busy() && !this.pending && !this.pendingPrice) this.closed.emit(); }
  addLine(): void {
    if (this.lines.length < 100) this.lines.push({key: this.nextKey++, product_id: '', quantity: 1, unit_cost: ''});
  }
  removeLine(key: number): void { this.lines = this.lines.filter(line => line.key !== key); }
  private lineCents(line: PurchaseLine): bigint {
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(line.unit_cost) || !Number.isInteger(line.quantity) || line.quantity! < 1) return 0n;
    const [whole, fraction = ''] = line.unit_cost.split('.');
    return (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))) * BigInt(line.quantity!);
  }
  private decimal(cents: bigint): string { return `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`; }
  subtotal(line: PurchaseLine): string { return this.decimal(this.lineCents(line)); }
  total(): string { return this.decimal(this.lines.reduce((sum, line) => sum + this.lineCents(line), 0n)); }
  private message(e: unknown): string { return (e as {message?: string})?.message || 'No se pudo completar la operación.'; }
  async savePurchase(): Promise<void> {
    if (this.busy() || !this.auth.has('inventory.receive')) return;
    let input = this.pending;
    if (!input) {
      if (!this.purchasedOn || this.purchasedOn > this.today) {
        this.feedback.set('Elige una fecha de compra hasta hoy.', 'date'); return;
      }
      if (!this.lines.length) { this.feedback.set('Añade un producto.', 'purchase'); return; }
      const selected = new Set<string>();
      for (const line of this.lines) {
        if (!line.product_id || selected.has(line.product_id)) {
          this.feedback.set(line.product_id ? 'El producto ya está en otra línea.' : 'Selecciona un producto.', 'product-' + line.key);
          return;
        }
        selected.add(line.product_id);
        if (!Number.isInteger(line.quantity) || line.quantity! < 1 || line.quantity! > 1000000) {
          this.feedback.set('Indica entre 1 y 1 000 000 unidades enteras.', 'quantity-' + line.key);
          return;
        }
        if (!/^\d{1,12}(\.\d{1,2})?$/.test(line.unit_cost) || Number(line.unit_cost) <= 0) {
          this.feedback.set('Indica un costo positivo con hasta dos decimales.', 'cost-' + line.key);
          return;
        }
      }
      input = {request_id: crypto.randomUUID(), purchased_on: this.purchasedOn,
        items: this.lines.map(line => ({product_id: line.product_id, quantity: line.quantity!, unit_cost: line.unit_cost}))};
    }
    this.busy.set(true); this.feedback.set('');
    try {
      const labels = this.lines.map(line =>
        this.productOptions(line.product_id).find(p => p.value === line.product_id)?.label ?? '');
      this.request.save(input, '', labels);
      this.pending = input;
      await this.api.record(input);
      this.request.clear(input);
      this.pending = null;
      this.changed.emit('Compra registrada e inventario actualizado.'); this.closed.emit();
    } catch (e) {
      if (rejectedRequest(e)) {
        this.request.clear(input);
        this.pending = null;
      }
      this.feedback.set(this.message(e), 'purchase');
    } finally { this.busy.set(false); }
  }
  async loadCosts(page = 1): Promise<void> {
    if (!this.product || this.pendingPrice) return;
    const revision = ++this.revision;
    this.loading.set(true); this.feedback.set('');
    try {
      const result = await this.api.costs(this.product.id, page);
      if (revision !== this.revision) return;
      const previous = this.costs();
      const editing = previous && previous.product_id === result.product_id && this.price !== previous.price;
      if (!editing) {
        this.price = result.price;
      } else if (previous.price !== result.price) {
        this.feedback.set('El precio vigente cambió. Conservamos tu importe. Revisa ambos precios antes de guardar.');
      }
      this.costs.set(result); this.page = page;
    } catch (e) { if (revision === this.revision) this.feedback.set(this.message(e)); }
    finally { if (revision === this.revision) this.loading.set(false); }
  }
  useSuggested(): void { this.price = this.costs()?.suggested_price ?? this.price; }
  async savePrice(): Promise<void> {
    const costs = this.costs();
    if (!this.product || !costs || this.busy() || this.loading() || !this.auth.has('products.manage')) return;
    if (!this.pendingPrice) {
      if (!/^\d{1,12}(\.\d{1,2})?$/.test(this.price)) { this.feedback.set('Indica un precio con hasta dos decimales.'); return; }
      this.pendingPrice = {expected: costs.price, price: this.price};
    }
    this.busy.set(true); this.feedback.set(''); this.notice.set('');
    try {
      await this.api.setPrice(this.product.id, this.pendingPrice.expected, this.pendingPrice.price);
      this.price = this.pendingPrice.price;
      this.costs.set({...costs, price: this.price});
      this.pendingPrice = null; this.changed.emit('Precio de venta guardado.'); await this.loadCosts(this.page);
      this.notice.set('Precio de venta guardado.');
    } catch (e) {
      if (rejectedRequest(e)) this.pendingPrice = null;
      this.feedback.set(this.message(e));
    } finally { this.busy.set(false); }
  }
}
