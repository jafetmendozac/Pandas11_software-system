import { FormFeedback, FormErrorDirective } from '../../shared/components/form/form-error.directive';
import { QuantityComponent } from '../../shared/components/form/input/quantity.component';
import { CustomSelectComponent } from '../../shared/components/form/custom-select/custom-select.component';
import { afterNextRender, Component, ElementRef, inject, Injector, signal, OnDestroy, QueryList, ViewChild, ViewChildren } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { A11yModule } from '@angular/cdk/a11y';
import { InventoryDisposition } from '../../shared/services/inventory.models';
import { SalesService } from '../../shared/services/sales.service';
import { Product, ProductCategory, Sale, SaleDraftInput } from '../../shared/services/sale.models';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { ClientesService, Client } from '../../shared/services/clientes.service';
import { Appointment } from '../../shared/services/appointment.models';
import { PageBreadcrumbComponent } from '../../shared/components/common/page-breadcrumb/page-breadcrumb.component';
import { ComponentCardComponent } from '../../shared/components/common/component-card/component-card.component';
import { decimalLabel } from '../../shared/services/service-pricing.models';
import { CommercialService } from '../../shared/services/commercial.service';
import { SalePayment, SalePaymentSummary } from '../../shared/services/commercial.models';
import { PaymentsService } from '../../shared/services/payments.service';
import { PaymentSummary, PaymentMethod, PAYMENT_METHODS, PAYMENT_STATUSES } from '../../shared/services/payment.models';
import { TabRequest, rejectedRequest } from '../../shared/services/tab-request';

type SalePaymentInput = Parameters<CommercialService['registerSalePayment']>[0];

type DraftAppointment = Pick<Appointment, 'client_name' | 'starts_at' | 'total_price'>;
interface DraftPreview {
  clientName: string;
  appointment: DraftAppointment | null;
  lines: DraftLine[];
}

interface DraftLine {
  product_id: string;
  quantity: number;
  name: string;
  price: string;
  available: number;
}

@Component({standalone:true,selector:'app-ventas',imports: [FormErrorDirective, QuantityComponent, CustomSelectComponent, FormsModule,RouterLink,A11yModule,PageBreadcrumbComponent,ComponentCardComponent],templateUrl:'./ventas.component.html'})
export class VentasComponent implements OnDestroy {
 get categoryOptions() {
   return [{ value: '', label: 'Todas las categorías' },
     ...this.categories().map(c => ({ value: c.id, label: c.name }))];
 }
 readonly paymentOptions = (['CASH', 'YAPE', 'PLIN', 'CARD', 'TRANSFER'] as const)
   .map(value => ({ value, label: PAYMENT_METHODS[value] }));
 readonly dispositionOptions = [
   { value: '', label: 'Selecciona una opción' },
   { value: 'RESTOCK', label: 'Reponer todas las unidades aptas para venta' },
   { value: 'NO_RESTOCK', label: 'No reponer: no se recuperaron o no son aptas' },
 ];

 readonly api = inject(SalesService); readonly auth = inject(AuthorizationService);
 readonly commercial = inject(CommercialService);
 private readonly payments = inject(PaymentsService);
 readonly appointmentSummary = signal<PaymentSummary | null>(null);
 readonly appointmentError = signal('');
 private appointmentRevision = 0;
 readonly feedback = new FormFeedback();
  readonly error = this.feedback.message; readonly loading = signal(false); readonly busy = signal(false);
 readonly money = decimalLabel;
 readonly paymentMethods = PAYMENT_METHODS;
 readonly paymentStatuses = PAYMENT_STATUSES;
 readonly field = 'w-full rounded-lg border border-gray-300 p-3 dark:border-gray-700 dark:bg-gray-900 dark:text-white';
 readonly button = 'rounded-lg border border-gray-300 px-4 py-2 disabled:opacity-50 dark:border-gray-700';
 search = ''; page = 1; total = 0; private revision = 0;
 private paymentRevision = 0;
 ngOnDestroy() { this.revision++; this.optionRevision++; this.paymentRevision++; this.appointmentRevision++; }
 message(e: unknown) { return (e as {message?:string})?.message || 'No se pudo completar la operación.'; }
 readonly clientsApi=inject(ClientesService);
 rows=signal<Sale[]>([]); selected=signal<Sale|null>(null); creating=signal(false);
 clients=signal<Client[]>([]); appointments=signal<Appointment[]>([]); products=signal<Product[]>([]);
 optionSearch=''; optionPage=1; optionTotal=0; optionKind: 'clients'|'appointments'|'products'='clients'; clientPickerOpen=false; private optionRevision=0;
 clientId=''; clientName=''; appointmentId=''; appointmentSelected:DraftAppointment|null=null; lines: DraftLine[] = [];
 readonly categories = signal<ProductCategory[]>([]);
 readonly productPhotos = signal<Record<string, string>>({});
 category = '';
 get counter(): boolean { return !this.clientId && !this.clientPickerOpen; }
 disposition: InventoryDisposition | '' = '';
 private readonly draftRequest = new TabRequest<SaleDraftInput, DraftPreview>('borrador');
 reason=''; pending:SaleDraftInput|null=null; conflict=false;
 readonly paymentSummary=signal<SalePaymentSummary|null>(null);
 readonly paymentState = signal<'idle' | 'loading' | 'error'>('idle');
 readonly paymentRows=signal<SalePayment[]>([]);
 paymentPage=1; paymentTotal=0;
 paymentAmount=''; paymentMethod:PaymentMethod='CASH'; operationCode=''; externalRef='';
 rejectionReasons: Record<string, string> = {};
 private readonly paymentRequest = new TabRequest<SalePaymentInput>('cobro-venta');
 readonly paymentRecoveryError = signal('');
 pendingPayment: SalePaymentInput | null = null;
 private readonly injector = inject(Injector);
 @ViewChild('newSale') private newSale?: ElementRef<HTMLButtonElement>;
 @ViewChildren('saleDetail') private details?: QueryList<ElementRef<HTMLButtonElement>>;
 private readonly saleDateFormatter=new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
 constructor(){void this.load();}
 async load(page=1){const rev=++this.revision;this.page=page;this.loading.set(true);this.feedback.set('');try{const r=await this.api.search(this.search,page);if(rev===this.revision){this.rows.set(r.rows);this.total=r.total;}}catch(e){if(rev===this.revision)this.feedback.set(this.message(e));}finally{if(rev===this.revision)this.loading.set(false);}}
 private selectSale(sale: Sale | null): void {
   this.resetPayments();
   this.paymentRecoveryError.set('');
   this.appointmentRevision++;
   this.appointmentSummary.set(null);
   this.appointmentError.set('');
   if (!this.pendingPayment) {
     this.paymentAmount = '';
     this.paymentMethod = 'CASH';
     this.operationCode = '';
     this.externalRef = '';
   }
   this.rejectionReasons = {};
   this.reason = '';
   this.disposition = '';
   this.conflict = false;
   this.selected.set(sale);
 }
 async detail(s: Sale): Promise<void> {
   if (this.busy()) return;
   if (this.pendingPayment) {
     this.feedback.set('Resuelve el cobro pendiente antes de volver a cargar una venta.');
     return;
   }
   this.busy.set(true);
   this.feedback.set('');
   try {
     await this.showSale(await this.api.get(s.id));
   } catch (e) {
     this.feedback.set(this.message(e));
   } finally {
     this.busy.set(false);
   }
 }
 private async showSale(sale: Sale): Promise<void> {
   this.selectSale(sale);
   if (sale.status === 'CONFIRMED' && this.hasProducts(sale) && this.auth.has('sale_payments.create')) {
     try {
       const pending = this.paymentRequest.read(sale.id)?.input;
       if (pending) {
         if (pending.sale_id !== sale.id) throw new Error('El cobro pendiente no corresponde a esta venta.');
         this.pendingPayment = pending;
         this.paymentAmount = pending.amount;
         this.paymentMethod = pending.method;
         this.operationCode = pending.operation_code ?? '';
         this.externalRef = pending.external_ref ?? '';
       }
     } catch (e) {
       this.paymentRecoveryError.set(this.message(e));
     }
   }
   await Promise.all([
     this.loadAppointmentSummary(),
     sale.status !== 'DRAFT' && this.hasProducts(sale) ? this.loadPayments(sale.id) : undefined,
   ]);
 }
 async loadAppointmentSummary(): Promise<void> {
   const sale = this.selected();
   if (!sale?.appointment_id || !this.auth.has('payments.read')) return;
   const revision = ++this.appointmentRevision;
   this.appointmentError.set('');
   try {
     const summary = await this.payments.summary(sale.appointment_id);
     if (revision !== this.appointmentRevision || !this.auth.has('payments.read')) return;
     if (summary.appointment_id !== sale.appointment_id) throw new Error('Cita incorrecta');
     this.appointmentSummary.set(summary);
   } catch {
     if (revision === this.appointmentRevision) {
       this.appointmentError.set('No se pudo consultar el saldo de la cita.');
     }
   }
 }
 private resetPayments(): void {
   this.paymentRevision++;
   this.paymentState.set('idle');
   this.paymentSummary.set(null);
   this.paymentRows.set([]);
   this.paymentPage = 1;
   this.paymentTotal = 0;
 }
 async loadPayments(id: string, page = 1): Promise<void> {
   if (this.selected()?.id !== id || this.pendingPayment || !this.auth.has('sale_payments.read')) return;
   this.resetPayments();
   this.paymentState.set('loading');
   const revision = this.paymentRevision;
   const current = () => revision === this.paymentRevision && this.selected()?.id === id;
   try {
     const [summary, list] = await Promise.all([
       this.commercial.saleSummary(id), this.commercial.salePayments(id, page),
     ]);
     if (!current()) return;
     if (summary.sale_id !== id || list.rows.some(payment => payment.sale_id !== id)) {
       throw new Error('Los cobros recibidos no corresponden a esta venta. Vuelve a consultarla.');
     }
     this.paymentSummary.set(summary);
     this.paymentRows.set(list.rows);
     this.paymentPage = page;
     this.paymentTotal = list.total;
     this.paymentState.set('idle');
   } catch {
     if (current()) this.paymentState.set('error');
   }
 }
 async registerPayment(): Promise<void> {
   const s = this.selected();
   if (!s || this.paymentRecoveryError() || s.status !== 'CONFIRMED' || !this.hasProducts(s) || this.busy() || this.paymentState() !== 'idle' || !this.auth.has('sale_payments.create')) return;
   if (this.pendingPayment && this.pendingPayment.sale_id !== s.id) return;
   if (!this.pendingPayment && (!/^\d+(\.\d{1,2})?$/.test(this.paymentAmount) || Number(this.paymentAmount) <= 0 ||
       this.operationCode.length > 120 || this.externalRef.length > 120)) {
     this.feedback.set('Importe positivo con máximo dos decimales y referencias de hasta 120 caracteres.');
     return;
   }
   const input = this.pendingPayment ?? {
     sale_id:s.id, amount:this.paymentAmount, method:this.paymentMethod, request_id:crypto.randomUUID(),
     operation_code:this.operationCode.trim() || null, external_ref:this.externalRef.trim() || null,
   };
   this.busy.set(true);
   this.feedback.set('');
   try {
     this.paymentRequest.save(input, s.id);
     this.pendingPayment = input;
     await this.commercial.registerSalePayment(input);
     this.paymentRequest.clear(input, s.id);
     this.pendingPayment = null;
     this.paymentAmount = ''; this.operationCode = ''; this.externalRef = '';
     await this.loadPayments(s.id);
   } catch (e) {
     if (rejectedRequest(e)) {
       this.paymentRequest.clear(input, s.id);
       this.pendingPayment = null;
     }
     this.feedback.set(this.message(e));
   } finally { this.busy.set(false); }
 }
 async decidePayment(p: SalePayment, verify: boolean): Promise<void> {
   const s = this.selected();
   if (!s || this.paymentRecoveryError() || this.paymentState() !== 'idle' || p.sale_id !== s.id || this.pendingPayment || this.busy() || !this.auth.has('sale_payments.verify')) return;
   if (s.status === 'DRAFT' || (verify && s.status !== 'CONFIRMED') || p.status !== 'PENDING') return;
   const reason = this.rejectionReasons[p.id]?.trim();
   if (!verify && !reason) {
     this.feedback.set('Escribe el motivo del rechazo.');
     return;
   }
   this.busy.set(true);
   this.feedback.set('');
   try {
     if (verify) await this.commercial.verifySalePayment(p);
     else await this.commercial.rejectSalePayment(p, reason);
     delete this.rejectionReasons[p.id];
     await this.loadPayments(s.id);
     this.selected.set(await this.api.get(s.id));
   } catch (e) {
     this.feedback.set(this.message(e));
   } finally {
     this.busy.set(false);
   }
 }
 close(): void {
   const sale = this.selected();
   if (this.busy() || !sale) return;
   if (this.pendingPayment) {
     this.feedback.set('El resultado del cobro no se confirmó. Reintenta el mismo envío desde esta venta antes de cerrarla.');
     return;
   }
   this.selectSale(null);
   // El botón de guardar desaparece al crear el borrador y la lista puede haberse recargado.
   afterNextRender(() => {
     if (this.selected()) return;
     const detail = this.details?.find(ref => ref.nativeElement.dataset['saleId'] === sale.id);
     (detail ?? this.newSale)?.nativeElement.focus();
   }, { injector: this.injector });
 }
 start(): void {
   if (this.busy() || this.pending || this.pendingPayment || !this.auth.has('sales.manage')) return;
   try {
     const saved = this.draftRequest.read();
     if (saved) {
       if (!saved.context) throw new Error('No se pudo recuperar el detalle del borrador. Revisa el historial.');
       this.optionRevision++;
       this.clientPickerOpen = false;
       this.clientId = saved.input.client_id ?? '';
       this.clientName = saved.context.clientName;
       this.appointmentId = saved.input.appointment_id ?? '';
       this.appointmentSelected = saved.context.appointment;
       this.lines = saved.context.lines;
       this.pending = saved.input;
       this.creating.set(true);
       this.feedback.set('Hay un borrador sin confirmar. Reintenta el mismo envío para comprobar si se guardó.', 'draft');
       return;
     }
   } catch (e) {
     this.feedback.set(this.message(e));
     return;
   }
   this.lines = [];
   this.optionSearch = '';
   this.category = '';
   this.creating.set(true);
   this.useCounter();
 }
 useCounter(): void {
   this.clientId = '';
   this.clientName = '';
   this.clientPickerOpen = false;
   this.clearAppointment();
   void this.options('products');
 }
 async options(kind = this.optionKind, page = 1): Promise<void> {
   if (kind !== this.optionKind) this.optionSearch = '';
   const rev = ++this.optionRevision;
   this.optionKind = kind;
   this.optionPage = page;
   this.feedback.set('');
   this.clients.set([]);
   this.appointments.set([]);
   this.products.set([]);
   this.productPhotos.set({});
   try {
     if (kind === 'clients') {
       const r = await this.clientsApi.search({search: this.optionSearch, page, size: 10});
       if (rev === this.optionRevision) { this.clients.set(r.rows); this.optionTotal = r.total; }
     } else if (kind === 'appointments') {
       if (!this.clientId) return;
       const r = await this.api.completedAppointmentsForClient(this.clientId, this.optionSearch, page, 10);
       if (rev === this.optionRevision) { this.appointments.set(r.rows); this.optionTotal = r.total; }
     } else {
       const r = await this.api.products(this.optionSearch, page, 10, true, this.category);
       if (rev !== this.optionRevision) return;
       this.products.set(r.rows);
       this.categories.set(r.categories);
       this.optionTotal = r.total;
       for (const line of this.lines) {
         const p = r.rows.find(item => item.id === line.product_id);
         if (p) { line.available = p.quantity ?? 0; line.price = p.price; line.name = p.name; }
       }
       const ids = r.rows.filter(p => p.has_photo).map(p => p.id);
       if (ids.length) {
         const photos = await this.api.productPhotos(ids);
         if (rev === this.optionRevision) this.productPhotos.set(photos);
       }
     }
   } catch (e) { if (rev === this.optionRevision) this.feedback.set(this.message(e)); }
 }
 chooseClient(c:Client){this.clientId=c.id;this.clientName=c.first_name+' '+(c.last_name||'');this.clientPickerOpen=false;this.clearAppointment();}
 showClients(){this.clientPickerOpen=true;void this.options('clients',1);}
 chooseAppointment(a:Appointment){this.appointmentSelected=a;this.appointmentId=a.id;}
 clearAppointment(){this.appointmentSelected=null;this.appointmentId='';}
 canAdd(p: Product): boolean {
   const selected = this.lines.find(line => line.product_id === p.id);
   return p.active && (p.quantity ?? 0) > (selected?.quantity ?? 0);
 }
 add(p: Product): void {
   if (!this.canAdd(p)) return;
   this.feedback.clearAt('products');
   const existing = this.lines.find(line => line.product_id === p.id);
   if (existing) existing.quantity++;
   else this.lines.push({product_id: p.id, quantity: 1, name: p.name, price: p.price, available: p.quantity!});
 }
 validQuantity(line: DraftLine): boolean {
   return Number.isInteger(line.quantity) && line.quantity > 0 && line.quantity <= Math.min(line.available, 1000000);
 }
 previewTotal(lines: DraftLine[]): string {
   let cents = 0n;
   for (const line of lines) {
     if (!this.validQuantity(line)) return '—';
     const [whole, fraction = ''] = line.price.split('.');
     cents += (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))) * BigInt(line.quantity);
   }
   return 'S/ ' + (cents / 100n) + '.' + String(cents % 100n).padStart(2, '0');
 }
 async create(){
 if(this.busy() || this.pendingPayment || !this.auth.has('sales.manage'))return;
 if(!this.pending){
   if (this.clientPickerOpen || (!this.clientId && this.appointmentId)) {
     this.feedback.set('Selecciona un cliente o elige Venta de mostrador para vender solo productos.'); return;
   }
   if (!this.appointmentId && !this.lines.length) { this.feedback.set('Añade al menos un producto o vincula una cita completada.', 'products'); return; }
   const invalid = this.lines.find(line => !this.validQuantity(line));
   if (invalid) {
     this.feedback.set('Revisa la cantidad y las existencias disponibles.', invalid.product_id); return;
   }
 }
 const input = this.pending ?? {request_id: crypto.randomUUID(), client_id: this.clientId || null,
     appointment_id: this.appointmentId || null, products: this.lines.map(({product_id,quantity})=>({product_id,quantity}))};
 const appointment = this.appointmentSelected;
 this.busy.set(true);
 this.feedback.set('');
 try {
   this.draftRequest.save(input, '', undefined, {
     clientName: this.clientName, lines: this.lines,
     appointment: appointment && {
       client_name: appointment.client_name, starts_at: appointment.starts_at, total_price: appointment.total_price,
     },
   });
   this.optionRevision++;
   this.pending = input;
   const draft = await this.api.createDraft(this.pending);
   this.draftRequest.clear(this.pending);
   this.creating.set(false);
   this.pending = null;
   await Promise.all([this.load(), this.showSale(draft)]);
 } catch (e) {
   if (this.pending && rejectedRequest(e)) {
     this.draftRequest.clear(this.pending);
     this.pending = null;
   }
   this.feedback.set(this.message(e) + (this.pending ? ' Reintenta el mismo envío para comprobar si se guardó.' : ''), 'draft');
 } finally { this.busy.set(false); }
 }
 hasProducts(s: Sale) { return s.items.some(i => i.kind === 'PRODUCT'); }
 needsDisposition(s: Sale) { return s.status === 'CONFIRMED' && this.hasProducts(s); }
 canCancel(s: Sale) {
   const paid = s.confirmed_appointment_payments && !/^0(?:\.0+)?$/.test(s.confirmed_appointment_payments);
   return (!this.needsDisposition(s) && !paid) || s.can_cancel_products;
 }
 canConfirm(s:Sale){return s.status==='DRAFT' && s.items.length>0;}
 async action(cancel=false){const s=this.selected();if(!s||this.busy()||this.paymentRecoveryError()||this.pendingPayment||this.conflict||!this.auth.has('sales.manage'))return;
 if(cancel && this.needsDisposition(s) && !this.disposition){this.feedback.set('Selecciona si la mercadería vuelve al inventario.');return;}
 if(cancel&&!this.reason.trim()){this.feedback.set('Escribe el motivo de anulación.');return;}
 this.busy.set(true);
 this.feedback.set('');
 try {
   const updated = cancel
     ? await this.api.cancel(s, this.reason.trim(), this.needsDisposition(s) ? this.disposition as InventoryDisposition : null)
     : await this.api.confirm(s);
   await Promise.all([this.load(this.page), this.showSale(updated)]);
 } catch (e) {
   this.conflict = (e as {code?:string}).code === '40001';
   this.feedback.set(this.message(e));
 } finally { this.busy.set(false); }
 }
 async reloadDetail(){const s=this.selected();if(s)await this.detail(s);}
 label(s:Sale){return {DRAFT:'Borrador',CONFIRMED:'Confirmada',CANCELLED:'Anulada'}[s.status];}
 date(value:string){return this.saleDateFormatter.format(new Date(value));}
}
