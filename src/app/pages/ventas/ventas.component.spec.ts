import { TestBed } from '@angular/core/testing';
import { VentasComponent } from './ventas.component';
import { SalesService } from '../../shared/services/sales.service';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { ClientesService } from '../../shared/services/clientes.service';
import { Product, Sale } from '../../shared/services/sale.models';
import { CommercialService } from '../../shared/services/commercial.service';
import { Paged, SalePayment, SalePaymentSummary } from '../../shared/services/commercial.models';
import { PaymentsService } from '../../shared/services/payments.service';
import { PaymentSummary } from '../../shared/services/payment.models';
import { provideRouter } from '@angular/router';

describe('Registro de ventas', () => {
 let component: VentasComponent;
 let api: jasmine.SpyObj<SalesService>;
 let commercial: jasmine.SpyObj<CommercialService>;
 let payments: jasmine.SpyObj<PaymentsService>;
 const appointment: PaymentSummary = {
   appointment_id:'appointment', client_name:'Cliente de prueba', status:'COMPLETED', source:'INTERNAL',
   total:'45.00', confirmed:'20.00', pending:'5.25', outstanding:'25.00', requires_resolution:false,
 };
 const summary = (id: string): SalePaymentSummary => ({
   sale_id:id, status:'CONFIRMED', sale_total:'8', service_total:'0', product_total:'8',
   product_paid:'0', product_pending:'0', product_outstanding:'8', appointment_paid:'0',
 });
 const sale = {id:'sale',version:1,status:'DRAFT',appointment_id:'appointment',items:[{kind:'SERVICE'}]} as Sale;
 beforeEach(() => {
  api=jasmine.createSpyObj('SalesService',['search','products','appointments','completedAppointmentsForClient','createDraft','confirm','cancel','get']);
  api.products.and.resolveTo({rows:[],total:0,categories:[],summary:null});
  api.search.and.resolveTo({rows:[],total:0});
  commercial=jasmine.createSpyObj('CommercialService',['saleSummary','salePayments','registerSalePayment','verifySalePayment','rejectSalePayment']);
  commercial.saleSummary.and.resolveTo({sale_id:'sale',status:'DRAFT',sale_total:'0',service_total:'0',product_total:'0',product_paid:'0',product_pending:'0',product_outstanding:'0',appointment_paid:'0'});
  commercial.salePayments.and.resolveTo({rows:[],total:0});
  payments = jasmine.createSpyObj<PaymentsService>('PaymentsService', ['summary']);
  payments.summary.and.resolveTo(appointment);
  TestBed.configureTestingModule({providers:[provideRouter([]),{provide:PaymentsService,useValue:payments},{provide:SalesService,useValue:api},{provide:CommercialService,useValue:commercial},{provide:AuthorizationService,useValue:{has:()=>true,validatedUserId:'ventas-test'}},{provide:ClientesService,useValue:{search:async()=>({rows:[],total:0})}}]});
  component=TestBed.runInInjectionContext(()=>new VentasComponent());
 });
 it('descarta cobros antiguos y nunca verifica ni rechaza cobros de otra venta', async () => {
   const oldPayment = {id:'p-A', sale_id:'A'} as SalePayment;
   const currentPayment = {id:'p-B', sale_id:'B'} as SalePayment;
   let finish!: (page: Paged<SalePayment>) => void;
   const delayed = new Promise<Paged<SalePayment>>(resolve => finish = resolve);
   api.get.and.callFake(async id => ({...sale, id, status:'CONFIRMED', items:[{kind:'PRODUCT'}]} as Sale));
   commercial.saleSummary.and.callFake(async id => summary(id));
   commercial.salePayments.and.callFake(async (id, page) => page === 2 ? delayed
     : {rows:[id === 'A' ? oldPayment : currentPayment], total:11});
   await component.detail({...sale, id:'A'});
   const oldPage = component.loadPayments('A', 2);
   component.close();
   await component.detail({...sale, id:'B'});
   finish({rows:[oldPayment], total:12});
   await oldPage;
   expect(component.paymentRows()).toEqual([currentPayment]);
   expect(component.paymentSummary()?.sale_id).toBe('B');
   expect(component.paymentPage).toBe(1);
   expect(component.paymentTotal).toBe(11);
   component.rejectionReasons[oldPayment.id] = 'Prueba';
   await component.decidePayment(oldPayment, true);
   await component.decidePayment(oldPayment, false);
   expect(commercial.verifySalePayment).not.toHaveBeenCalled();
   expect(commercial.rejectSalePayment).not.toHaveBeenCalled();
 });
 it('ignora errores de paginación al cerrar y reabrir la misma venta', async () => {
   component.selected.set(sale);
   commercial.salePayments.and.rejectWith(new Error('Error anterior'));
   const previous = component.loadPayments(sale.id, 2);
   component.close();
   component.selected.set(sale);
   await previous;
   expect(component.error()).toBe('');
 });
 afterEach(() => sessionStorage.removeItem('pandas11:borrador:ventas-test:'));
 it('reabre el borrador con su vista original, sin reenviar ni guardar notas de la cita', async () => {
   component.clientId = 'client';
   component.clientName = 'Cliente de prueba';
   component.chooseAppointment({id: 'appointment', client_name: component.clientName, starts_at: '2026-12-30T14:00:00Z',
     total_price: '40', client_notes: 'nota privada'} as Parameters<VentasComponent['chooseAppointment']>[0]);
   component.add({id:'s', name:'Arnés', price:'10.15', quantity:2, active:true} as Product);
   api.createDraft.and.rejectWith(new Error('Red'));
   await component.create();
   const recovered = TestBed.runInInjectionContext(() => new VentasComponent());
   recovered.start();
   expect(sessionStorage.getItem('pandas11:borrador:ventas-test:')).not.toContain('nota privada');
   expect(recovered.appointmentSelected?.total_price).toBe('40');
   expect(recovered.previewTotal(recovered.lines)).toBe('S/ 10.15');
   expect(recovered.creating()).toBeTrue();
   expect(api.createDraft).toHaveBeenCalledTimes(1);
   api.createDraft.and.resolveTo(sale);
   await recovered.create();
   expect(api.createDraft.calls.argsFor(1)).toEqual(api.createDraft.calls.argsFor(0));
   expect(sessionStorage.getItem('pandas11:borrador:ventas-test:')).toBeNull();
 });
 it('conserva UUID y contenido después de una respuesta de red ambigua',async()=>{
  component.clientId='client';component.appointmentId='appointment';
  api.createDraft.and.rejectWith(new Error('network'));await component.create();
  const sent=api.createDraft.calls.mostRecent().args[0];
  component.clientId='changed';api.createDraft.and.resolveTo(sale);await component.create();
  expect(api.createDraft.calls.mostRecent().args[0]).toEqual(sent);
  expect(component.pending).toBeNull();
 });
 it('deja el reintento fuera del bloqueo del formulario y reenvía la misma solicitud al pulsarlo', async () => {
   const fixture = TestBed.createComponent(VentasComponent);
   const view = fixture.componentInstance;
   fixture.detectChanges();
   await fixture.whenStable();
   view.start();
   view.add({id:'s', name:'Arnés S', price:'10.15', quantity:2, active:true} as Product);
   api.createDraft.and.rejectWith(new Error('Sin respuesta'));
   await view.create();
   fixture.detectChanges();
   const root = fixture.nativeElement as HTMLElement;
   const button = (label: string) => [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === label)!;
   expect(button('Cancelar').matches(':disabled')).toBeTrue();
   expect(button('Elegir cliente').matches(':disabled')).toBeTrue();
   const retry = button('Reintentar mismo envío');
   expect(retry.matches(':disabled')).toBeFalse();
   const first = api.createDraft.calls.first().args[0];
   api.createDraft.and.resolveTo({...sale, created_at:'2026-12-29T16:00:00Z', items:[], total:'10.15',
     service_total:'0', product_total:'10.15', confirmed_appointment_payments:'0', appointment_id:null});
   retry.click();
   await fixture.whenStable();
   expect(api.createDraft).toHaveBeenCalledTimes(2);
   expect(api.createDraft.calls.mostRecent().args[0]).toEqual(first);
   expect(view.pending).toBeNull();
   expect(view.creating()).toBeFalse();
   fixture.destroy();
 });
 it('no inicia otro borrador mientras el envío anterior no está resuelto',async()=>{
  component.clientId='client';component.appointmentId='appointment';api.createDraft.and.rejectWith(new Error('network'));
  await component.create();const pending=component.pending;component.start();expect(component.pending).toBe(pending);
 });
 it('permite solicitar confirmación de productos y deja la validación de stock al servidor',()=>{
  expect(component.canConfirm({...sale,items:[{kind:'PRODUCT'}] as Sale['items']})).toBeTrue();
  expect(component.canConfirm(sale)).toBeTrue();
 });
 it('mantiene la venta confirmada y su historial si la pestaña no permite leer cobros pendientes', async () => {
   const confirmed = {...sale, status:'CONFIRMED', items:[{kind:'PRODUCT'}]} as Sale;
   const storage = spyOn(Storage.prototype, 'getItem').and.throwError('Bloqueado');
   component.selected.set(sale);
   api.confirm.and.resolveTo(confirmed);
   api.get.and.resolveTo(confirmed);
   await component.action();
   expect(component.selected()?.status).toBe('CONFIRMED');
   expect(component.paymentRecoveryError()).toContain('almacenamiento');
   expect(commercial.salePayments).toHaveBeenCalled();
   component.paymentAmount = '8';
   await component.registerPayment();
   expect(commercial.registerSalePayment).not.toHaveBeenCalled();
   component.close();
   expect(component.selected()).toBeNull();
   storage.and.callThrough();
   await component.detail(confirmed);
   expect(component.paymentRecoveryError()).toBe('');
 });
 it('bloquea escrituras tras conflicto hasta recargar',async()=>{
  component.selected.set(sale);api.confirm.and.rejectWith({code:'40001',message:'Recarga'});
  await component.action();await component.action();expect(api.confirm).toHaveBeenCalledTimes(1);
  api.get.and.resolveTo({...sale,version:2});await component.reloadDetail();expect(component.conflict).toBeFalse();
 });
 it('busca citas completadas del cliente antes de paginar y usa el total filtrado',async()=>{
  const appointment={id:'target-appointment',client_id:'client',source:'INTERNAL',status:'COMPLETED'} as never;
  api.completedAppointmentsForClient.and.resolveTo({rows:[appointment],total:1});
  component.clientId='client';await component.options('appointments',1);
  expect(api.completedAppointmentsForClient).toHaveBeenCalledOnceWith('client','',1,10);
  expect(component.appointments()).toEqual([appointment]);
  expect(component.optionTotal).toBe(1);
 });
 it('limpia el término al cambiar de sección y lo conserva dentro de la sección',async()=>{
  const appointment={id:'target-appointment',client_id:'client',source:'INTERNAL',status:'COMPLETED'} as never;
  api.completedAppointmentsForClient.and.resolveTo({rows:[appointment],total:1});
  component.clientId='client';component.optionSearch='Lucía';
  await component.options('appointments',1);
  expect(component.optionSearch).toBe('');
  expect(api.completedAppointmentsForClient).toHaveBeenCalledOnceWith('client','',1,10);
  component.optionSearch='Max';
  await component.options('appointments',2);
  expect(component.optionSearch).toBe('Max');
  expect(api.completedAppointmentsForClient.calls.mostRecent().args).toEqual(['client','Max',2,10]);
 });
 it('identifica qué artículo se quita y mantiene las demás unidades del borrador', async () => {
   const fixture = TestBed.createComponent(VentasComponent);
   const view = fixture.componentInstance;
   fixture.detectChanges();
   view.start();
   await fixture.whenStable();
   const first = {id:'a',name:'Arnés de paseo con una presentación muy larga',price:'7.20',quantity:4,active:true} as Product;
   const second = {...first,id:'b',name:'Pelota'};
   view.add(first); view.add(second); view.add(second);
   fixture.detectChanges();
   const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
   const remove = buttons.find(b => b.getAttribute('aria-label') === 'Quitar ' + first.name)!;
   remove.click();
   fixture.detectChanges();
   expect(view.lines.map(l => l.product_id)).toEqual(['b']);
   expect(view.previewTotal(view.lines)).toBe('S/ 14.40');
   expect(view.counter).toBeTrue();
 });

 it('vende sin crear un cliente, con unidades y centavos exactos',async()=>{
   component.start();
   expect(component.counter).toBeTrue();
   const p={id:'s',name:'Arnés S',price:'10.15',quantity:2,active:true} as Product;
   component.add(p); component.add(p); component.add(p);
   expect(component.lines.length).toBe(1);
   expect(component.previewTotal(component.lines)).toBe('S/ 20.30');
   api.createDraft.and.resolveTo(sale);await component.create();
   expect(api.createDraft.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
     client_id:null,appointment_id:null,products:[{product_id:'s',quantity:2}],
   }));
 });
 it('impide seleccionar agotados y enviar más que lo disponible',async()=>{
   const p={id:'s',name:'Arnés S',price:'10.15',quantity:0,active:true} as Product;
   component.add(p); expect(component.lines).toEqual([]);
   component.add({...p,quantity:1}); component.lines[0].quantity=2;
   await component.create();expect(api.createDraft).not.toHaveBeenCalled();
 });
 it('mostrador quita la cita y conserva los productos',()=>{
   component.clientId='c'; component.appointmentId='a';
   component.add({id:'s',price:'1',quantity:2,active:true} as Product);
   component.useCounter();
   expect(component.appointmentId).toBe('');expect(component.clientId).toBe('');
   expect(component.lines.length).toBe(1);
 });
 it('rechaza citas sin cliente',async()=>{
   component.appointmentId='a'; await component.create();
   expect(api.createDraft).not.toHaveBeenCalled();
 });
 it('rechaza cantidades fraccionarias antes de enviar',async()=>{
  component.clientId='client';component.lines=[{product_id:'product',name:'Producto',price:'0.10',available:2,quantity:1.5}];await component.create();
  expect(api.createDraft).not.toHaveBeenCalled();
 });
 it('exige otra decisión de stock al confirmar un borrador nuevo tras cerrar una venta', async () => {
   const draft = {...sale, id:'nueva', appointment_id:null, items:[{kind:'PRODUCT'}]} as Sale;
   const confirmed = {...draft, status:'CONFIRMED', can_cancel_products:true} as Sale;
   component.selected.set({...confirmed, id:'anterior'});
   component.reason = 'Anular la anterior';
   component.disposition = 'RESTOCK';
   component.conflict = true;
   component.close();
   component.start();
   component.add({id:'s', name:'Arnés S', price:'10.15', quantity:2, active:true} as Product);
   api.createDraft.and.resolveTo(draft);
   api.confirm.and.resolveTo(confirmed);
   await component.create();
   await component.action();
   expect(component.selected()).toEqual(confirmed);
   expect(component.reason).toBe('');
   expect(component.disposition).toBe('');
   component.reason = 'Nuevo motivo';
   await component.action(true);
   expect(api.cancel).not.toHaveBeenCalled();
   expect(component.error()).toContain('mercadería');
 });
 it('exige motivo para anular',async()=>{
  component.selected.set(sale);await component.action(true);expect(api.cancel).not.toHaveBeenCalled();
 });
 it('exige disposición explícita al anular productos confirmados',async()=>{
  const confirmed={...sale,status:'CONFIRMED',items:[{kind:'PRODUCT'}],can_cancel_products:true} as Sale;
  component.selected.set(confirmed);component.reason='Devolución';
  await component.action(true);expect(api.cancel).not.toHaveBeenCalled();
  component.disposition='RESTOCK';api.cancel.and.resolveTo({...confirmed,status:'CANCELLED'});
  await component.action(true);expect(api.cancel).toHaveBeenCalledWith(confirmed,'Devolución','RESTOCK');
 });
 it('ADMIN no ve anulación de productos confirmados aunque no tengan pagos',()=>{
  expect(component.canCancel({...sale,status:'CONFIRMED',items:[{kind:'PRODUCT'}],can_cancel_products:false} as Sale)).toBeFalse();
 });
 it('abre otra venta sin los datos de un cobro sin enviar', async () => {
   component.selected.set({...sale, id:'anterior'});
   component.paymentAmount = '4.50';
   component.paymentMethod = 'YAPE';
   component.operationCode = 'Operación anterior';
   component.externalRef = 'Referencia anterior';
   component.rejectionReasons['p1'] = 'Motivo anterior';
   component.close();
   api.get.and.resolveTo(sale);
   await component.detail(sale);
   expect(component.paymentAmount).toBe('');
   expect(component.paymentMethod).toBe('CASH');
   expect(component.operationCode).toBe('');
   expect(component.externalRef).toBe('');
   expect(component.rejectionReasons).toEqual({});
   await component.registerPayment();
   expect(commercial.registerSalePayment).not.toHaveBeenCalled();
 });
 it('pide el motivo del cobro elegido y conserva el de los demás', async () => {
   component.selected.set({...sale, status:'CONFIRMED'});
   const target = {id:'p2', sale_id:sale.id, status:'PENDING'} as SalePayment;
   component.rejectionReasons['p1'] = 'Otro motivo';
   await component.decidePayment(target, false);
   expect(commercial.rejectSalePayment).not.toHaveBeenCalled();
   component.rejectionReasons['p2'] = '  Operación incorrecta  ';
   api.get.and.resolveTo(sale);
   commercial.rejectSalePayment.and.resolveTo(target);
   await component.decidePayment(target, false);
   expect(commercial.rejectSalePayment).toHaveBeenCalledOnceWith(target, 'Operación incorrecta');
   expect(component.rejectionReasons).toEqual({p1:'Otro motivo'});
 });
 it('impide anular o cambiar cobros hasta resolver un registro sin respuesta', async () => {
   const fixture = TestBed.createComponent(VentasComponent);
   fixture.detectChanges();
   await fixture.whenStable();
   const view = fixture.componentInstance;
   view.selected.set({...sale, status:'CONFIRMED', appointment_id:null, created_at:'2026-12-29T16:00:00Z',
     total:'8', service_total:'0', product_total:'8', confirmed_product_payments:'0',
     confirmed_appointment_payments:'0', can_cancel_products:true,
     items:[{kind:'PRODUCT', unit_price:'8', line_total:'8', quantity:1}]} as Sale);
   view.reason = 'Devolución';
   view.disposition = 'RESTOCK';
   view.paymentAmount = '4.50';
   commercial.registerSalePayment.and.rejectWith(new Error('Sin respuesta'));
   await view.registerPayment();
   const original = view.pendingPayment;
   fixture.detectChanges();
   const root = fixture.nativeElement as HTMLElement;
   const button = (label: string) => [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === label)!;
   expect(button('Anular venta').disabled).toBeTrue();
   expect(button('Reintentar mismo cobro').disabled).toBeFalse();
   button('Cerrar').dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
   expect(view.selected()?.id).toBe(sale.id);
   expect(view.pendingPayment).toBe(original);
   expect(view.error()).toContain('Reintenta el mismo envío');
   await view.action(true);
   await view.reloadDetail();
   await view.decidePayment({id:'otra', sale_id:sale.id} as SalePayment, true);
   expect(api.cancel).not.toHaveBeenCalled();
   expect(api.get).not.toHaveBeenCalled();
   expect(commercial.verifySalePayment).not.toHaveBeenCalled();
   expect(view.selected()?.status).toBe('CONFIRMED');
   commercial.registerSalePayment.and.resolveTo({id:'pago'} as SalePayment);
   button('Reintentar mismo cobro').click();
   await fixture.whenStable();
   fixture.detectChanges();
   expect(commercial.registerSalePayment.calls.mostRecent().args[0]).toEqual(original!);
   expect(view.pendingPayment).toBeNull();
   expect(button('Anular venta').disabled).toBeFalse();
   view.close();
   expect(view.selected()).toBeNull();
   fixture.destroy();
 });
 afterEach(() => sessionStorage.removeItem('pandas11:cobro-venta:ventas-test:sale'));
 it('recupera el mismo cobro al reabrir su venta después de una recarga', async () => {
   const confirmed = {...sale, status:'CONFIRMED', items:[{kind:'PRODUCT'}]} as Sale;
   api.get.and.callFake(async id => ({...confirmed, id}));
   commercial.saleSummary.and.callFake(async id => summary(id));
   await component.detail(confirmed);
   component.paymentAmount = '4.25'; component.paymentMethod = 'YAPE';
   component.operationCode = '123'; component.externalRef = 'ref';
   commercial.registerSalePayment.and.rejectWith(new Error('Sin respuesta'));
   await component.registerPayment();
   const original = commercial.registerSalePayment.calls.first().args[0];
   const restored = TestBed.runInInjectionContext(() => new VentasComponent());
   await restored.detail({...confirmed, id:'otra'});
   expect(restored.pendingPayment).toBeNull();
   restored.close();
   await restored.detail(confirmed);
   expect(restored.pendingPayment).toEqual(original);
   expect([restored.paymentAmount, restored.paymentMethod, restored.operationCode, restored.externalRef])
     .toEqual(['4.25','YAPE','123','ref']);
   expect(commercial.registerSalePayment).toHaveBeenCalledTimes(1);
   await restored.action(true);
   expect(api.cancel).not.toHaveBeenCalled();
   commercial.registerSalePayment.and.resolveTo({id:'pago'} as SalePayment);
   await restored.registerPayment();
   expect(commercial.registerSalePayment.calls.mostRecent().args[0]).toEqual(original);
   restored.close();
   await restored.detail(confirmed);
   expect(restored.pendingPayment).toBeNull();
 });
 it('reintenta cobro de productos con el mismo UUID ante red ambigua',async()=>{
  component.selected.set({...sale,status:'CONFIRMED',items:[{kind:'PRODUCT'}]} as Sale);
  component.paymentAmount='4.25';commercial.registerSalePayment.and.rejectWith(new Error('network'));
  await component.registerPayment();const first=commercial.registerSalePayment.calls.mostRecent().args[0];
  component.close();component.start();
  expect(component.selected()).not.toBeNull();
  expect(component.pendingPayment?.request_id).toBe(first.request_id);
  expect(component.creating()).toBeFalse();
  expect(component.error()).toContain('Reintenta el mismo envío');
  component.paymentAmount='9.99';commercial.registerSalePayment.and.resolveTo({id:'payment'} as never);
  await component.registerPayment();expect(commercial.registerSalePayment.calls.mostRecent().args[0]).toEqual(first);
  expect(component.pendingPayment).toBeNull();
 });

 it('ordena el borrador por cliente, cita opcional, productos y revisión y mantiene visibles las selecciones',async()=>{
  const fixture=TestBed.createComponent(VentasComponent);
  fixture.detectChanges();await fixture.whenStable();
  const view=fixture.componentInstance;
  view.creating.set(true);view.clientId='client';view.clientName='María Pérez';view.appointmentId='appointment';
  view.appointmentSelected={id:'appointment',client_id:'client',client_name:'María Pérez',starts_at:'2026-11-30T15:00:00Z',ends_at:'2026-11-30T16:00:00Z',status:'COMPLETED',source:'INTERNAL',version:1,total_price:'45.00',deposit_required:'0.00',pickup_fee:'0.00',pickup_type:'NONE',client_notes:null,cancel_reason:null,created_by:'owner',needs_attention:false,items:[]} as never;
  view.lines=[{product_id:'product',name:'Champú',price:'8',available:3,quantity:2}];view.optionKind='products';view.appointments.set([]);fixture.detectChanges();
  const root=fixture.nativeElement as HTMLElement;
  const steps=[...root.querySelectorAll('section[aria-labelledby] h3')].map(heading=>heading.textContent?.trim());
  expect(steps).toEqual(['1. Cliente','2. Cita opcional','3. Productos','4. Revisar']);
  expect(root.textContent).toContain('María Pérez');
  expect(root.textContent).toContain('Cita completada');
  expect(root.textContent).toContain('Champú');
  expect(root.querySelector('#sale-client-search')).toBeNull();
  expect(root.textContent).toContain('Cambiar cliente');
  view.showClients();fixture.detectChanges();
  expect(root.querySelector('#sale-client-search')).not.toBeNull();
  view.chooseClient({id:'another-client',first_name:'Ana',last_name:'Rojas'} as never);
  expect(view.appointmentId).toBe('');
  expect(view.appointmentSelected).toBeNull();
  fixture.destroy();
 });

 it('omite el resumen de cita en mostrador y cuando falta el permiso de pagos', async () => {
   api.get.and.resolveTo({...sale, appointment_id:null});
   await component.detail(sale);
   expect(payments.summary).not.toHaveBeenCalled();
   spyOn(component.auth, 'has').and.callFake(permission => permission !== 'payments.read');
   api.get.and.resolveTo(sale);
   await component.detail(sale);
   expect(payments.summary).not.toHaveBeenCalled();
   expect(component.appointmentSummary()).toBeNull();
 });
 it('recupera el saldo de cita de forma independiente tras confirmar una venta mixta', async () => {
   const draft = {...sale, items:[{kind:'SERVICE'}, {kind:'PRODUCT'}]} as Sale;
   api.confirm.and.resolveTo({...draft, status:'CONFIRMED'});
   commercial.saleSummary.and.resolveTo(summary(sale.id));
   payments.summary.and.rejectWith(new Error('Sin conexión'));
   component.selected.set(draft);
   await component.action();
   expect(component.appointmentSummary()).toBeNull();
   expect(component.appointmentError()).toContain('saldo de la cita');
   expect(component.paymentSummary()?.product_outstanding).toBe('8');
   payments.summary.and.resolveTo(appointment);
   await component.loadAppointmentSummary();
   expect(component.appointmentError()).toBe('');
   expect(component.appointmentSummary()).toEqual(appointment);
   expect(api.confirm).toHaveBeenCalledTimes(1);
   component.close();
   expect(component.appointmentSummary()).toBeNull();
 });
 it('separa en el detalle los cobros de cita del saldo de productos',async()=>{
  const fixture=TestBed.createComponent(VentasComponent);
  fixture.detectChanges();await fixture.whenStable();
  const view=fixture.componentInstance;
  api.get.and.resolveTo({...sale,status:'CONFIRMED',client_name:'María Pérez',created_at:'2026-11-30T15:00:00Z',appointment_id:'appointment',total:'51.00',service_total:'45.00',product_total:'6.00',confirmed_appointment_payments:'20.00',confirmed_product_payments:'0.00',items:[{id:'item',kind:'PRODUCT',description:'Champú',quantity:2,unit_price:'3.00',line_total:'6.00'}]} as Sale);
  commercial.saleSummary.and.resolveTo({sale_id:'sale',status:'CONFIRMED',sale_total:'51.00',service_total:'45.00',product_total:'6.00',product_paid:'0.00',product_pending:'1.50',product_outstanding:'6.00',appointment_paid:'20.00'});
  await view.detail(sale);
  expect(payments.summary).toHaveBeenCalledOnceWith('appointment');
  fixture.detectChanges();
  const root=fixture.nativeElement as HTMLElement;
  expect(root.querySelector('#sale-appointment-payments-title')?.textContent).toContain('Servicios y cobros de cita');
  expect(root.querySelector('#sale-product-payments-title')?.textContent).toContain('Cobros de productos');
  const services = root.querySelector('[aria-labelledby="sale-appointment-payments-title"]')!.textContent!;
  const products = root.querySelector('[aria-labelledby="sale-product-payments-title"]')!.textContent!;
  expect(services).toContain('S/ 45.00');
  expect(services).toContain('S/ 20.00');
  expect(services).toContain('S/ 5.25');
  expect(services).toContain('Saldo de la cita');
  expect(services).toContain('S/ 25.00');
  expect(products).toContain('Subtotal de productos: S/ 6.00');
  expect(products).toContain('Pendiente de verificar: S/ 1.50');
  expect(products).not.toContain('S/ 5.25');
  expect(root.textContent).toContain('Saldo de productos');
  expect(root.textContent).toContain('S/ 6.00');
  expect(root.textContent).toContain('Los pagos de la cita se consultan y registran por separado');
  fixture.destroy();
 });

 it('una venta anulada muestra el histórico y solo permite rechazar cobros pendientes', async () => {
   const fixture = TestBed.createComponent(VentasComponent);
   const view = fixture.componentInstance;
   const cancelled = {...sale, status:'CANCELLED', appointment_id:null, created_at:'2026-12-29T16:00:00Z',
     total:'8', service_total:'0', product_total:'8', confirmed_product_payments:'0', confirmed_appointment_payments:'0',
     items:[{kind:'PRODUCT', unit_price:'8', line_total:'8', quantity:1}]} as Sale;
   const pending = {id:'p', sale_id:sale.id, status:'PENDING', amount:'8', method:'CASH',
     created_at:cancelled.created_at} as SalePayment;
   api.get.and.resolveTo(cancelled);
   commercial.saleSummary.and.resolveTo({...summary(sale.id),status:'CANCELLED'});
   commercial.salePayments.and.resolveTo({rows:[pending],total:1});
   await view.detail(cancelled);
   fixture.detectChanges();
   const section = fixture.nativeElement.querySelector('[aria-labelledby="sale-product-payments-title"]');
   expect(section.textContent).toContain('Rechazar');
   expect(section.textContent).not.toContain('Verificar');
   expect(section.textContent).not.toContain('Saldo de productos');
   expect(section.textContent).not.toContain('Registrar cobro');
   view.paymentAmount = '8';
   await view.registerPayment();
   await view.decidePayment(pending, true);
   expect(commercial.registerSalePayment).not.toHaveBeenCalled();
   expect(commercial.verifySalePayment).not.toHaveBeenCalled();
   view.rejectionReasons[pending.id] = 'Anulada';
   await view.decidePayment(pending, false);
   expect(commercial.rejectSalePayment).toHaveBeenCalledOnceWith(pending, 'Anulada');
 });
 it('distingue cobros del mismo importe y método antes de verificarlos', async () => {
   const fixture = TestBed.createComponent(VentasComponent);
   fixture.detectChanges(); await fixture.whenStable();
   const view = fixture.componentInstance;
   api.get.and.resolveTo({...sale, status:'CONFIRMED', appointment_id:null, created_at:'2026-12-29T16:00:00Z',
     total:'24', service_total:'0', product_total:'24', confirmed_product_payments:'0', confirmed_appointment_payments:'0',
     items:[{kind:'PRODUCT', unit_price:'24', line_total:'24', quantity:1}]} as Sale);
   const rows = ['1','2'].map(n => ({id:n, sale_id:sale.id, amount:'12', method:'YAPE', status:'PENDING',
     operation_code:'OP-'+n, external_ref:'REF-'+n, created_at:'2026-12-29T1'+n+':00:00Z'} as SalePayment));
   commercial.salePayments.and.resolveTo({rows,total:2});
   await view.detail(sale); fixture.detectChanges();
   const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('[aria-labelledby="sale-product-payments-title"] article');
   expect(cards.length).toBe(2);
   rows.forEach((p,i) => {
     const card = cards[i].textContent!;
     expect(card).toContain(view.date(p.created_at));
     expect(card).toContain(p.operation_code!);
     expect(card).toContain(p.external_ref!);
     expect(card).toContain('Verificar');
   });
 });
 it('oculta saldos y acciones obsoletos si falla la consulta tras verificar un cobro', async () => {
   const confirmed = {...sale,status:'CONFIRMED',items:[{kind:'PRODUCT'}]} as Sale;
   const pending = {id:'p',sale_id:sale.id,status:'PENDING',amount:'4'} as SalePayment;
   const paid: SalePayment = {...pending,status:'PAID'};
   api.get.and.resolveTo(confirmed);
   commercial.salePayments.and.resolveTo({rows:[pending],total:1});
   commercial.saleSummary.and.resolveTo(summary(sale.id));
   await component.detail(sale);
   commercial.verifySalePayment.and.resolveTo(paid);
   commercial.salePayments.and.rejectWith(new Error('Sin conexión'));
   await component.decidePayment(pending, true);
   expect(component.paymentState()).toBe('error');
   expect(component.paymentRows()).toEqual([]);
   expect(component.paymentSummary()).toBeNull();
   await component.decidePayment(pending, true);
   expect(commercial.verifySalePayment).toHaveBeenCalledTimes(1);
   commercial.salePayments.and.resolveTo({rows:[paid],total:1});
   commercial.saleSummary.and.resolveTo({...summary(sale.id),product_paid:'4',product_outstanding:'4'});
   await component.loadPayments(sale.id);
   expect(component.paymentState()).toBe('idle');
   expect(component.paymentSummary()?.product_outstanding).toBe('4');
   expect(component.paymentRows()[0].status).toBe('PAID');
 });
 it('permite retomar la selección tras añadir productos y exige resolver el cambio de cliente', async () => {
   const fixture=TestBed.createComponent(VentasComponent);
   fixture.detectChanges(); await fixture.whenStable();
   const c=fixture.componentInstance;
   c.start(); c.showClients(); await c.options('products');
   c.add({id:'p',name:'Pelota',price:'4',quantity:2,active:true} as Product);
   fixture.detectChanges();
   const root=fixture.nativeElement as HTMLElement;
   const resume=()=>[...root.querySelectorAll('button')].find(b=>b.textContent?.trim()==='Volver a elegir cliente')!;
   resume().click(); fixture.detectChanges();
   expect(root.querySelector('#sale-client-search')).not.toBeNull();
   c.chooseClient({id:'a',first_name:'Ana'} as never);
   c.showClients(); await c.options('products'); fixture.detectChanges();
   await c.create(); expect(api.createDraft).not.toHaveBeenCalled();
   resume().click(); c.chooseClient({id:'b',first_name:'Luis'} as never);
   api.createDraft.and.resolveTo(sale); await c.create();
   expect(api.createDraft.calls.first().args[0].client_id).toBe('b');
   expect(api.createDraft.calls.first().args[0].products).toEqual([{product_id:'p',quantity:1}]);
 });
 it('lleva al buscador si se intenta guardar sin líneas y conserva la venta', async () => {
   const fixture = TestBed.createComponent(VentasComponent);
   const view = fixture.componentInstance;
   view.start(); await fixture.whenStable();
   await view.create(); fixture.detectChanges(); await fixture.whenStable();
   expect(document.activeElement?.id).toBe('sale-product-search');
   expect(fixture.nativeElement.querySelector('[aria-labelledby="sale-products-step"] [role=alert]').textContent).toContain('producto');
   expect(view.creating()).toBeTrue();
   expect(api.createDraft).not.toHaveBeenCalled();
 });
 it('omite la cita en mostrador y devuelve el foco a la venta al pulsar Escape', async () => {
   const draft = {...sale, appointment_id:null, created_at:'2026-12-29T16:00:00Z',
     total:'8', service_total:'0', product_total:'8', client_name:'Venta de mostrador',
     items:[{kind:'PRODUCT', description:'Pelota', unit_price:'8', line_total:'8', quantity:1}]} as Sale;
   api.search.and.resolveTo({rows:[draft],total:1});
   api.get.and.resolveTo(draft);
   const f = TestBed.createComponent(VentasComponent);
   const view = f.componentInstance;
   await view.detail(draft); f.detectChanges(); TestBed.tick();
   const root = f.nativeElement as HTMLElement;
   const dialog = root.querySelector<HTMLElement>('[role=dialog]')!;
   expect(dialog.querySelector('#sale-appointment-payments-title')).toBeNull();
   expect(dialog.textContent).toContain('S/ 8.00');
   expect(payments.summary).not.toHaveBeenCalled();
   const escape = () => dialog.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape', bubbles:true}));
   view.busy.set(true); escape();
   expect(view.selected()).toBe(draft);
   view.busy.set(false); escape(); f.detectChanges(); TestBed.tick();
   expect(view.selected()).toBeNull();
   expect(document.activeElement).toBe(root.querySelector('[data-sale-id="sale"]'));
 });
});
