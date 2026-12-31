import { FormFeedback, FormErrorDirective } from '../../shared/components/form/form-error.directive';
import { TabRequest, rejectedRequest } from '../../shared/services/tab-request';
import { DisclosureComponent } from '../../shared/components/ui/disclosure.component';
import { QuantityComponent } from '../../shared/components/form/input/quantity.component';
import { CalendarFieldComponent } from '../../shared/components/form/calendar-field.component';
import { CustomSelectComponent } from '../../shared/components/form/custom-select/custom-select.component';
import { CategoriesComponent } from './categories.component';
import { PurchaseDialogComponent } from '../../shared/components/products/purchase-dialog/purchase-dialog.component';
import { Component, inject, signal, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { InventoryService } from '../../shared/services/inventory.service';
import { InventoryBalance, InventoryInput, InventoryMovement, InventoryHistoryQuery, INVENTORY_LABELS } from '../../shared/services/inventory.models';
import { limaDateTime } from '../../shared/services/work-calendar.service';
import { SalesService } from '../../shared/services/sales.service';
import { CatalogInput, CatalogSummary, Product, ProductCategory } from '../../shared/services/sale.models';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { PageBreadcrumbComponent } from '../../shared/components/common/page-breadcrumb/page-breadcrumb.component';
import { NgTemplateOutlet } from '@angular/common';
import { decimalLabel } from '../../shared/services/service-pricing.models';
interface VariantRow {
  variant: string;
  sku: string;
  price: string;
  minimum: string;
  opening: string;
  cost: string;
}

function blankRow(variant = ''): VariantRow {
  return { variant, sku: '', price: '', minimum: '', opening: '', cost: '' };
}

@Component({ standalone:true, selector:'app-productos', imports: [FormErrorDirective, DisclosureComponent, QuantityComponent, CalendarFieldComponent, CustomSelectComponent, CategoriesComponent,FormsModule,A11yModule,PageBreadcrumbComponent,NgTemplateOutlet,PurchaseDialogComponent], templateUrl:'./productos.component.html' })
export class ProductosComponent implements OnDestroy {
 private categoryOptions(edit: boolean) {
   return this.categories()
     .filter(c => !edit || c.active || c.id === this.originalCategory)
     .map(c => ({ value: c.id, label: c.name + (c.active ? '' : ' (inactiva)') }));
 }

 get categoryFilters() {
   return [{ value: '', label: 'Todas' }, ...this.categoryOptions(false)];
 }

 get editorCategories() {
   return [{ value: '', label: 'Sin categoría', disabled: this.variants.length > 1 }, ...this.categoryOptions(true)];
 }

 movementOptions(id: string) {
   const options = [];
   if (this.auth.has('inventory.receive')) {
     if (this.balances()[id]?.version === 1 || this.pendingMovement?.kind === 'INITIAL') options.push({ value: 'INITIAL', label: 'Carga inicial' });
     options.push({ value: 'RECEIPT', label: 'Reposición' });
   }
   if (this.canAdjust()) options.push({ value: 'ADJUSTMENT', label: 'Ajuste de existencias' });
   return options;
 }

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
 readonly button = 'inline-flex max-md:min-h-11 items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800';
 readonly primaryButton = 'inline-flex max-md:min-h-11 items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50';
search = ''; lowOnly = false; page = 1; total = 0; private revision = 0;
ngOnDestroy() { this.revision++; this.historyRevision++; this.resetPhoto(); }
get pages(): number[] {
 const start = Math.max(1, Math.min(this.page - 2, this.totalPages - 4));
 return Array.from({length: Math.min(5, this.totalPages)}, (_, index) => start + index);
}
get totalPages(): number { return Math.ceil(this.total / 10) || 1; }
 message(e: unknown) { return (e as {message?:string})?.message || 'No se pudo completar la operación.'; }
 rows = signal<Product[]>([]); editing = signal(false);
 readonly categories = signal<ProductCategory[]>([]);
 readonly summary = signal<CatalogSummary | null>(null);
 readonly photos = signal<Record<string, string>>({});
 readonly editorError = signal('');
 readonly showCategories = signal(false);
 readonly checkingPhoto = signal(false);
 categoryFilter = '';
 activeFilter = '';
 category = '';
 private originalPrice: string | null = null;
 originalCategory = '';
 brand = '';
 id: string | null = null;
 name = '';
 active = true;
 variants: VariantRow[] = [];
 reason = '';
 private readonly catalogRequest = new TabRequest<CatalogInput>('catalogo');
 private reattachPhoto = false;
 pendingCatalog: CatalogInput | null = null;
 private editorOpener: HTMLElement | null = null;
 private photoFile: File | null = null;
 private photoRevision = 0;
 preview = '';
 removePhoto = false;

 ngOnInit(): void { void this.load(); }

 async load(page = 1): Promise<void> {
   const rev = ++this.revision;
   this.page = page;
   this.loading.set(true);
   this.error.set('');
   try {
     const active = this.activeFilter === '' ? null : this.activeFilter === 'active';
     const r = await this.api.products(this.search, page, 10, active, this.categoryFilter, this.lowOnly);
     if (rev !== this.revision) return;
     if (!r.rows.length && r.total && page > 1) return this.load(1);
     this.rows.set(r.rows);
     this.total = r.total;
     this.summary.set(r.summary);
     this.categories.set(r.categories);
     this.balances.set(Object.fromEntries(r.rows.flatMap(p =>
       p.quantity == null || !p.balance_version ? [] : [[p.id, {
         product_id: p.id, name: p.name, sku: p.sku, active: p.active,
         quantity: p.quantity, version: p.balance_version, initial_loaded: !!p.initial_loaded,
       }]])));
     this.canAdjust.set(this.auth.has('inventory.adjust'));
     this.photos.set({});
     const ids = r.rows.filter(p => p.has_photo).map(p => p.id);
     if (ids.length) {
       this.loading.set(false);
       try {
         const urls = await this.api.productPhotos(ids);
         if (rev === this.revision) this.photos.set(urls);
       } catch {
         if (rev === this.revision) this.error.set('No se pudieron cargar las fotos. Puedes seguir usando el catálogo.');
       }
     }
   } catch(e) { if (rev === this.revision) this.error.set(this.message(e)); }
   finally { if (rev === this.revision) this.loading.set(false); }
 }

 edit(p?: Product): void {
   if (this.busy() || this.pendingMovement || this.pendingCatalog || !this.auth.has('products.manage')) return;
   this.editorOpener = document.activeElement as HTMLElement;
   this.id = p?.id ?? null;
   this.originalPrice = p?.price ?? null;
   this.name = p?.model ?? p?.name ?? '';
   this.active = p?.active ?? true;
   this.brand = p?.brand ?? '';
   this.originalCategory = p?.category_id ?? '';
   this.category = p ? this.originalCategory : this.categories().find(c => c.id === this.categoryFilter && c.active)?.id ?? '';
   this.variants = [{ ...blankRow(p?.variant ?? ''), sku: p?.sku ?? '', price: p?.price ?? '', minimum: p?.minimum_stock?.toString() ?? '' }];
   this.reason = '';
   this.resetPhoto();
   this.editorError.set('');
   this.reattachPhoto = false;
   try {
     const saved = this.catalogRequest.read(this.id ?? '');
     if (saved) {
       const input = saved.input;
       this.variants = input.items.map(row => ({
         variant: row.variant ?? '', sku: row.sku ?? '', price: row.price,
         minimum: row.minimum_stock?.toString() ?? '', opening: row.initial_quantity ? String(row.initial_quantity) : '',
         cost: row.initial_unit_cost ?? '',
       }));
       this.originalPrice = input.expected_price;
       this.name = input.name;
       this.active = input.active;
       this.brand = input.brand ?? '';
       this.category = input.category_id ?? '';
       this.reason = input.reason ?? '';
       this.removePhoto = saved.labels?.includes('quitar') ?? false;
       this.reattachPhoto = saved.labels?.includes('foto') ?? false;
       this.pendingCatalog = input;
       this.editorError.set('Hay un envío sin confirmar. Reintenta con los datos originales.' +
         (this.reattachPhoto ? ' Después, vuelve a seleccionar la foto desde Editar.' : ''));
     }
   } catch (e) {
     this.error.set(this.message(e));
     return;
   }
   this.editing.set(true);
 }

 closeEditor(): void {
   if (this.busy() || this.pendingCatalog) return;
   this.resetPhoto();
   this.editing.set(false);
   this.editorOpener?.focus();
 }

 get suggestions(): string[] {
   return this.categories().find(c => c.id === this.category)?.presentations ?? [];
 }

 get hasOpening(): boolean { return this.variants.some(row => Number(row.opening) > 0); }

 hasVariant(value: string): boolean {
   return this.variants.some(row => row.variant.trim().toLowerCase() === value.toLowerCase());
 }

 addVariant(value = ''): void {
   if (this.id || !this.category || this.variants.length >= 50) return;
   if (value) {
     if (this.hasVariant(value)) return;
     const empty = this.variants.find(row => !row.variant.trim());
     if (empty) { empty.variant = value; return; }
   }
   this.variants.push(blankRow(value));
 }

 resetPhoto(): void {
   this.photoRevision++;
   this.checkingPhoto.set(false);
   if (this.preview) URL.revokeObjectURL(this.preview);
   this.preview = '';
   this.photoFile = null;
   this.removePhoto = false;
 }

 async choosePhoto(input: HTMLInputElement): Promise<void> {
   const file = input.files?.[0];
   input.value = '';
   if (!file) return;
   const rev = ++this.photoRevision;
   this.editorError.set('');
   this.checkingPhoto.set(true);
   try {
     if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5242880) throw new Error();
     const bitmap = await createImageBitmap(file);
     bitmap.close();
     if (rev !== this.photoRevision) return;
     this.resetPhoto();
     this.photoFile = file;
     this.preview = URL.createObjectURL(file);
   } catch {
     if (rev === this.photoRevision) this.editorError.set('Selecciona un JPG, PNG o WebP válido de hasta 5 MB.');
   } finally { if (rev === this.photoRevision) this.checkingPhoto.set(false); }
 }

 private buildInput(): CatalogInput {
   const variants = new Set<string>();
   const knownMoney = /^\d{1,12}(\.\d{1,2})?$/;
   const units = (s: string) => !s || (/^\d{1,10}$/.test(s) && Number(s) <= 2147483647);
   if (!this.name.trim() || (this.hasOpening && !this.reason.trim())) throw new Error('Completa el nombre y el motivo de la carga inicial.');
   const items = this.variants.map((row, index) => {
     const label = row.variant.trim();
     if ((this.variants.length > 1 && !label) || (label && !this.category) || variants.has(label.toLowerCase())) {
       throw new Error('Selecciona categoría y escribe una presentación distinta en cada fila.');
     }
     variants.add(label.toLowerCase());
     if (!knownMoney.test(row.price) || !units(row.minimum) || !units(row.opening) ||
       (row.cost && (!knownMoney.test(row.cost) || Number(row.cost) <= 0 || !Number(row.opening))) ||
       (!this.active && Number(row.opening))) {
       throw new Error('Fila ' + (index + 1) + '. Revisa el precio, las unidades y el mínimo. El costo requiere existencias iniciales y un artículo activo.');
     }
     return {
       sku: row.sku.trim() || null, variant: label || null, price: row.price,
       minimum_stock: row.minimum ? Number(row.minimum) : null,
       initial_quantity: Number(row.opening), initial_unit_cost: row.cost || null,
     };
   });
   return {
     request_id: crypto.randomUUID(), id: this.id, expected_price: this.originalPrice, category_id: this.category || null,
     brand: this.brand.trim() || null, name: this.name.trim(), active: this.active,
     reason: this.hasOpening ? this.reason.trim() : null, items,
   };
 }

 async save(): Promise<void> {
   if (this.busy() || this.checkingPhoto() || !this.auth.has('products.manage')) return;
   this.busy.set(true);
   this.editorError.set('');
   try {
     const input = this.pendingCatalog ?? this.buildInput();
     const photo = this.photoFile ? ['foto'] : this.removePhoto ? ['quitar'] : undefined;
     this.catalogRequest.save(input, input.id ?? '', photo);
     this.pendingCatalog = input;
     const ids = await this.api.saveCatalog(input);
     this.catalogRequest.clear(input, input.id ?? '');
     this.pendingCatalog = null;
     let notice = ids.length === 1 ? 'Producto guardado.' : ids.length + ' presentaciones guardadas.';
     if (this.reattachPhoto) notice += ' Vuelve a seleccionar la foto desde Editar.';
     if (this.photoFile || this.removePhoto) {
       const uploads = await Promise.allSettled(ids.map(id => this.api.savePhoto(id, this.photoFile)));
       const failed = uploads.filter(result => result.status === 'rejected').length;
       if (failed) notice += ' No se actualizaron ' + failed + ' fotos. Reintenta desde Editar sin volver a registrar el producto.';
     }
     this.resetPhoto();
     this.editing.set(false);
     this.editorOpener?.focus();
     this.purchaseNotice.set(notice);
     await this.load(this.id ? this.page : 1);
   } catch (e) {
     if (this.pendingCatalog && rejectedRequest(e)) {
       this.catalogRequest.clear(this.pendingCatalog, this.pendingCatalog.id ?? '');
       this.pendingCatalog = null;
     }
     this.editorError.set(this.message(e) + (this.pendingCatalog ? ' Reintenta el mismo envío para comprobar si se guardó.' : ''));
   } finally { this.busy.set(false); }
 }
 stockQuantity(p:Product):number|null {return this.balances()[p.id]?.quantity??p.quantity??null;}
 isLow(p:Product):boolean {const q=this.stockQuantity(p);return p.minimum_stock!==null&&q!==null&&q<=p.minimum_stock;}
 readonly inventory = inject(InventoryService);
 readonly balances = signal<Record<string, InventoryBalance>>({});
 readonly canAdjust = signal(false);
 readonly stockProduct = signal<Product | null>(null);
 readonly historyRows = signal<InventoryMovement[]>([]);
 readonly historyLoading = signal(false);
 readonly historyError = signal('');
 readonly feedback = new FormFeedback();
  readonly stockError = this.feedback.message;
 readonly historyOptions = [{ value: '', label: 'Todos' },
   ...Object.entries(INVENTORY_LABELS).map(([value, label]) => ({ value, label }))];
 readonly kindLabels = INVENTORY_LABELS;
 readonly date = limaDateTime;
 kind: InventoryInput['kind'] = 'RECEIPT';
 delta: number | null = null;
 adjustDirection: 'IN' | 'OUT' = 'IN';
 stockReason = '';
 initialCost = '';
 private readonly movementRequest = new TabRequest<InventoryInput>('inventario');
 pendingMovement: InventoryInput | null = null;
 movementBlocked = false;
 historyQuery: InventoryHistoryQuery = {productId:null,kind:'',from:'',until:'',saleId:'',page:1};
 historyTotal = 0;
 private historyRevision = 0;
 private opener: HTMLElement | null = null;
 openStock(p: Product): void {
   if (this.busy() || this.pendingMovement || !this.auth.has('inventory.read')) return;
   this.opener = document.activeElement as HTMLElement;
   this.stockProduct.set(p);
   this.kind = !this.auth.has('inventory.receive') && this.canAdjust() ? 'ADJUSTMENT'
     : this.balances()[p.id]?.version === 1 ? 'INITIAL' : 'RECEIPT';
   this.delta = null; this.initialCost = ''; this.adjustDirection = 'IN'; this.stockReason = ''; this.pendingMovement = null; this.feedback.set('');
   this.movementBlocked = false;
   try {
     const saved = this.movementRequest.read(p.id)?.input;
     if (saved) {
       if (saved.product_id !== p.id || !(saved.kind === 'ADJUSTMENT' ? this.canAdjust() : this.auth.has('inventory.receive'))) {
         throw new Error('No se puede recuperar el movimiento pendiente con los permisos actuales.');
       }
       this.pendingMovement = saved;
       this.kind = saved.kind;
       this.delta = Math.abs(saved.delta);
       this.adjustDirection = saved.delta < 0 ? 'OUT' : 'IN';
       this.initialCost = saved.initial_unit_cost ?? '';
       this.stockReason = saved.reason;
     }
   } catch (error) {
     this.movementBlocked = true;
     this.feedback.set(this.message(error));
   }
   this.historyQuery = {productId:p.id,kind:'',from:'',until:'',saleId:'',page:1};
   void this.loadHistory();
 }
 closeStock(): void {
   if (this.busy() || this.pendingMovement) return;
   this.historyRevision++; this.stockProduct.set(null); this.opener?.focus();
 }
 async loadHistory(page = 1): Promise<void> {
   const rev = ++this.historyRevision;
   this.historyQuery.page = page;
   this.historyLoading.set(true);
   this.historyError.set('');
   this.historyRows.set([]);
   this.historyTotal = 0;
   try {
     const r = await this.inventory.history({...this.historyQuery});
     if (rev === this.historyRevision) { this.historyRows.set(r.rows); this.historyTotal = r.total; }
   } catch(e) { if (rev === this.historyRevision) this.historyError.set(this.message(e)); }
   finally { if (rev === this.historyRevision) this.historyLoading.set(false); }
 }
 async refreshStock(): Promise<void> {
   if (this.busy() || this.pendingMovement) return;
   try {
     await this.load(this.page);
     if (this.error()) { this.feedback.set(this.error()); return; }
     const updated = this.rows().find(p => p.id === this.stockProduct()?.id);
     if (!updated) { this.closeStock(); return; }
     this.stockProduct.set(updated);
     if (this.kind === 'INITIAL' && updated.balance_version !== 1) {
       this.kind = 'RECEIPT';
       this.initialCost = '';
       this.delta = null;
       this.stockReason = '';
       this.feedback.set('La carga inicial ya se registró. Revisa el historial antes de ingresar más unidades.');
       return;
     }
     this.feedback.set('');
   }
   catch(e) { this.feedback.set(this.message(e)); }
 }
 async recordStock(): Promise<void> {
   const p = this.stockProduct();
   if (!p || this.busy() || this.movementBlocked) return;
   let input = this.pendingMovement;
   if (!input) {
     const balance = this.balances()[p.id];
     const permitted = this.kind === 'ADJUSTMENT' ? this.canAdjust() : this.auth.has('inventory.receive');
     if (!p.active || !permitted || !balance) return;
     if (this.delta === null || !Number.isInteger(this.delta) || this.delta < 1 || this.delta > 2147483647) {
       this.feedback.set('Indica una cantidad entera positiva.', 'delta'); return;
     }
     if (this.kind === 'INITIAL' && this.initialCost && (!/^\d{1,12}(\.\d{1,2})?$/.test(this.initialCost) || Number(this.initialCost) <= 0)) {
       this.feedback.set('Escribe un costo unitario positivo con hasta dos decimales.', 'cost'); return;
     }
     if (!this.stockReason.trim() || this.stockReason.trim().length > 500) {
       this.feedback.set('Indica un motivo de hasta 500 caracteres.', 'reason'); return;
     }
     const signedDelta = this.kind === 'ADJUSTMENT' && this.adjustDirection === 'OUT' ? -this.delta : this.delta;
     input = {product_id:p.id,kind:this.kind,delta:signedDelta,reason:this.stockReason.trim(),
       ...(this.kind === 'INITIAL' && this.initialCost ? {initial_unit_cost: this.initialCost} : {}),
       expected_version:balance.version,request_id:crypto.randomUUID()};
   }
   this.busy.set(true); this.feedback.set('');
   try {
     this.movementRequest.save(input, p.id);
     this.pendingMovement = input;
     await this.inventory.record(input);
     this.movementRequest.clear(input, p.id);
     this.pendingMovement = null; this.delta = null; this.initialCost = ''; this.adjustDirection = 'IN'; this.stockReason = '';
     await this.load(this.page);
     if (this.error()) {
       this.stockProduct.set(null);
       this.purchaseNotice.set('Movimiento registrado. Recarga el catálogo para ver el saldo actualizado.');
       return;
     }
     if (!this.rows().some(row=>row.id===p.id)) this.stockProduct.set(null);
     this.kind = 'RECEIPT'; if(this.stockProduct()) await this.loadHistory();
   } catch(e) {
     if (rejectedRequest(e)) {
       this.movementRequest.clear(input, p.id);
       this.pendingMovement = null;
     }
     this.feedback.set(this.message(e)+(this.pendingMovement ? ' Reintenta el mismo envío para resolver el resultado.' : ' Recarga el stock antes de continuar.'), 'movement');
   } finally { this.busy.set(false); }
 }

}
