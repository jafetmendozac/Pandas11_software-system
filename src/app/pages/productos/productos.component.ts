import { PurchaseDialogComponent } from '../../shared/components/products/purchase-dialog/purchase-dialog.component';
import { Component, inject, signal, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { InventoryService } from '../../shared/services/inventory.service';
import { InventoryBalance, InventoryInput, InventoryMovement, InventoryHistoryQuery, INVENTORY_LABELS } from '../../shared/services/inventory.models';
import { limaDateTime } from '../../shared/services/work-calendar.service';
import { SalesService } from '../../shared/services/sales.service';
import { Product } from '../../shared/services/sale.models';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { PageBreadcrumbComponent } from '../../shared/components/common/page-breadcrumb/page-breadcrumb.component';
import { NgTemplateOutlet } from '@angular/common';
import { decimalLabel } from '../../shared/services/service-pricing.models';
@Component({ standalone:true, selector:'app-productos', imports:[FormsModule,A11yModule,PageBreadcrumbComponent,NgTemplateOutlet,PurchaseDialogComponent], templateUrl:'./productos.component.html' })
export class ProductosComponent implements OnDestroy {
 readonly purchaseNotice = signal('');
 purchaseChanged(message: string): void { this.purchaseNotice.set(message); void this.load(this.page); }
 readonly purchaseDialog = signal(false);
 readonly costProduct = signal<Product | null>(null);
 openPurchase(product: Product | null = null): void {
   if (this.busy() || this.pendingMovement) return;
   this.costProduct.set(product); this.purchaseDialog.set(true);
 }
 readonly api = inject(SalesService); readonly auth = inject(AuthorizationService);
 readonly error = signal(''); readonly loading = signal(false); readonly busy = signal(false);
 readonly money = decimalLabel;
 readonly field = 'mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-brand-500 focus:ring-3 focus:ring-brand-500/10 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-white';
 readonly button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800';
 readonly primaryButton = 'inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50';
search = ''; lowOnly = false; page = 1; total = 0; private revision = 0;
ngOnDestroy() { this.revision++; this.historyRevision++; }
get pages(): number[] {
 const start = Math.max(1, Math.min(this.page - 2, this.totalPages - 4));
 return Array.from({length: Math.min(5, this.totalPages)}, (_, index) => start + index);
}
get totalPages(): number { return Math.ceil(this.total / 10) || 1; }
 message(e: unknown) { return (e as {message?:string})?.message || 'No se pudo completar la operación.'; }
 rows = signal<Product[]>([]); editing = signal(false);
 id: string | null = null; name = ''; sku = ''; price = ''; active = true; minimum = '';
 ngOnInit() { void this.load(); }
 async load(page = 1) { const rev = ++this.revision; this.page=page; this.loading.set(true); this.error.set('');
 try { const r=this.lowOnly ? await this.api.lowStock(this.search,page) : await this.api.products(this.search,page); if(rev===this.revision){this.rows.set(r.rows);this.total=r.total;
   if(this.lowOnly){this.balances.set(Object.fromEntries(r.rows.map(p=>[p.id,{product_id:p.id,name:p.name,sku:p.sku,active:p.active,quantity:p.quantity??0,initial_loaded:p.initial_loaded??false,version:p.balance_version??1}])));this.canAdjust.set(this.auth.has('inventory.adjust'));}
   else await this.loadStock(rev);
 } }
 catch(e){if(rev===this.revision)this.error.set(this.message(e));} finally{if(rev===this.revision)this.loading.set(false);} }
 readonly editorError = signal('');
 private editorOpener: HTMLElement | null = null;
 edit(p?: Product): void {
   if (this.busy() || this.pendingMovement || !this.auth.has('products.manage')) return;
   this.editorOpener = document.activeElement as HTMLElement;
   this.id = p?.id ?? null; this.name = p?.name ?? ''; this.sku = p?.sku ?? '';
   this.price = p?.price ?? ''; this.active = p?.active ?? true;
   this.minimum = p?.minimum_stock?.toString() ?? '';
   this.editorError.set(''); this.editing.set(true);
 }
 closeEditor(): void {
   if (this.busy()) return;
   this.editing.set(false); this.editorOpener?.focus();
 }
 async save(): Promise<void> {
   if (this.busy() || !this.auth.has('products.manage')) return;
   if (!this.name.trim() || this.name.trim().length > 120 || this.sku.length > 60 ||
     !/^\d+(\.\d{1,2})?$/.test(this.price) ||
     (this.minimum !== '' && (!/^\d+$/.test(this.minimum) || !Number.isSafeInteger(Number(this.minimum)) || Number(this.minimum) > 2147483647))) {
     this.editorError.set('Revisa nombre, código, precio y mínimo entero no negativo.'); return;
   }
   this.busy.set(true); this.editorError.set('');
   try {
     const product = await this.api.saveProduct({id: this.id, name: this.name.trim(), sku: this.sku.trim() || null, price: this.price, active: this.active});
     // Conservar el ID si guardar el mínimo falla después de crear el producto.
     this.id = product.id;
     await this.api.setMinimum(product.id, this.minimum === '' ? null : Number(this.minimum));
     this.editing.set(false); this.editorOpener?.focus();
     this.purchaseNotice.set('Producto guardado.');
     await this.load(this.page);
   } catch (e) { this.editorError.set(this.message(e)); }
   finally { this.busy.set(false); }
 }
 stockQuantity(p:Product):number|null {return this.balances()[p.id]?.quantity??p.quantity??null;}
 isLow(p:Product):boolean {const q=this.stockQuantity(p);return p.minimum_stock!==null&&q!==null&&q<=p.minimum_stock;}
 readonly inventory = inject(InventoryService);
 readonly balances = signal<Record<string, InventoryBalance>>({});
 readonly canAdjust = signal(false);
 readonly stockProduct = signal<Product | null>(null);
 readonly historyRows = signal<InventoryMovement[]>([]);
 readonly historyLoading = signal(false);
 readonly stockError = signal('');
 readonly kinds = Object.entries(INVENTORY_LABELS);
 readonly kindLabels = INVENTORY_LABELS;
 readonly date = limaDateTime;
 kind: InventoryInput['kind'] = 'RECEIPT';
 delta: number | null = null;
 adjustDirection: 'IN' | 'OUT' = 'IN';
 stockReason = '';
 pendingMovement: InventoryInput | null = null;
 historyQuery: InventoryHistoryQuery = {productId:null,kind:'',from:'',until:'',saleId:'',page:1};
 historyTotal = 0;
 private historyRevision = 0;
 private opener: HTMLElement | null = null;
 async loadStock(rev = this.revision): Promise<void> {
   if (!this.auth.has('inventory.read')) { this.balances.set({}); return; }
   const r = await this.inventory.search(this.search, this.page);
   if (rev !== this.revision) return;
   this.balances.set(Object.fromEntries(r.rows.map(b => [b.product_id, b])));
   this.canAdjust.set(r.can_adjust);
 }
 openStock(p: Product): void {
   if (this.busy() || !this.auth.has('inventory.read')) return;
   this.opener = document.activeElement as HTMLElement;
   this.stockProduct.set(p);
   this.kind = !this.auth.has('inventory.receive') && this.canAdjust() ? 'ADJUSTMENT'
     : this.balances()[p.id]?.version === 1 ? 'INITIAL' : 'RECEIPT';
   this.delta = null; this.adjustDirection = 'IN'; this.stockReason = ''; this.pendingMovement = null; this.stockError.set('');
   this.historyQuery = {productId:p.id,kind:'',from:'',until:'',saleId:'',page:1};
   void this.loadHistory();
 }
 closeStock(): void {
   if (this.busy() || this.pendingMovement) return;
   this.historyRevision++; this.stockProduct.set(null); this.opener?.focus();
 }
 async loadHistory(page = 1): Promise<void> {
   const rev = ++this.historyRevision;
   this.historyQuery.page = page; this.historyLoading.set(true); this.stockError.set('');
   try {
     const r = await this.inventory.history({...this.historyQuery});
     if (rev === this.historyRevision) { this.historyRows.set(r.rows); this.historyTotal = r.total; }
   } catch(e) { if (rev === this.historyRevision) this.stockError.set(this.message(e)); }
   finally { if (rev === this.historyRevision) this.historyLoading.set(false); }
 }
 async refreshStock(): Promise<void> {
   if (this.busy() || this.pendingMovement) return;
   try { await this.loadStock(); this.stockError.set(''); }
   catch(e) { this.stockError.set(this.message(e)); }
 }
 async recordStock(): Promise<void> {
   const p = this.stockProduct();
   if (!p || this.busy()) return;
   if (!this.pendingMovement) {
     const balance = this.balances()[p.id];
     const permitted = this.kind === 'ADJUSTMENT' ? this.canAdjust() : this.auth.has('inventory.receive');
     if (!p.active || !permitted || !balance) return;
     if (this.delta === null || !Number.isInteger(this.delta) || this.delta < 1 || this.delta > 2147483647 ||
       !this.stockReason.trim() || this.stockReason.trim().length>500) {
       this.stockError.set('Indica una cantidad entera positiva y un motivo de hasta 500 caracteres.'); return;
     }
     const signedDelta = this.kind === 'ADJUSTMENT' && this.adjustDirection === 'OUT' ? -this.delta : this.delta;
     this.pendingMovement = {product_id:p.id,kind:this.kind,delta:signedDelta,reason:this.stockReason.trim(),
       expected_version:balance.version,request_id:crypto.randomUUID()};
   }
   this.busy.set(true); this.stockError.set('');
   try {
     await this.inventory.record(this.pendingMovement);
     this.pendingMovement = null; this.delta = null; this.adjustDirection = 'IN'; this.stockReason = '';
     if (this.lowOnly) { await this.load(this.page); if (!this.rows().some(row=>row.id===p.id)) this.stockProduct.set(null); }
     else await this.loadStock();
     this.kind = 'RECEIPT'; if(this.stockProduct()) await this.loadHistory();
   } catch(e) {
     const code = (e as {code?:string}).code;
     if (code && /^(22|23|40|42)/.test(code)) this.pendingMovement = null;
     this.stockError.set(this.message(e)+(this.pendingMovement ? ' Reintenta el mismo envío para resolver el resultado.' : ' Recarga el stock antes de continuar.'));
   } finally { this.busy.set(false); }
 }

}
