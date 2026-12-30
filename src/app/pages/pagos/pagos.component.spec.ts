import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PagosComponent } from './pagos.component';
import { PaymentRpcError, PaymentsService } from '../../shared/services/payments.service';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { Payment, PaymentSummary } from '../../shared/services/payment.models';
describe('Pagos: permisos, modales y recuperación de errores', () => {
  let fixture: ComponentFixture<PagosComponent>; let component: PagosComponent;
  let service: jasmine.SpyObj<PaymentsService>; let granted: Set<string>;
  const summary: PaymentSummary = { appointment_id: 'a', client_name: 'Cliente fixture', status: 'COMPLETED', source: 'INTERNAL', total: '100.35', confirmed: '0', pending: '20.10', outstanding: '100.35', requires_resolution: false };
  const payment: Payment = { id: 'p', appointment_id: 'a', client_id: 'c', client_name: 'Cliente fixture', appointment_status: 'COMPLETED', appointment_starts_at: '2026-10-18T12:00:00Z', type: 'BALANCE', method: 'CASH', status: 'PENDING', amount: '20.10', operation_code: null, external_ref: '<script>fixture</script>', created_by: 'admin', verified_by: null, paid_at: null, created_at: '2026-10-18T12:00:00Z', version: 1, rejection_reason: null };
  afterEach(() => sessionStorage.removeItem('pandas11:cobro:admin-test'));
  beforeEach(async () => {
    granted = new Set(['payments.read', 'payments.create']);
    service = jasmine.createSpyObj<PaymentsService>('PaymentsService', ['search', 'summary', 'candidates', 'register', 'verify', 'reject', 'get']);
    service.search.and.resolveTo({ rows: [payment], total: 1 }); service.summary.and.resolveTo(summary); service.candidates.and.resolveTo({ rows: [], total: 0 }); service.get.and.resolveTo(payment);
    await TestBed.configureTestingModule({ imports: [PagosComponent], providers: [provideRouter([]), { provide: PaymentsService, useValue: service }, { provide: AuthorizationService, useValue: { validatedUserId: 'admin-test', has: (p: string) => granted.has(p) } }] }).compileComponents();
    fixture = TestBed.createComponent(PagosComponent); component = fixture.componentInstance; fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
  });
  it('ADMIN consulta evidencia como texto, sin acciones de verificación', async () => {
    await component.openReview(payment); fixture.detectChanges(); await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('<script>fixture</script>'); expect(element.querySelector('script')).toBeNull();
    expect(element.textContent).not.toContain('Confirmar recepción del dinero');
    await component.decide(true); expect(service.verify).not.toHaveBeenCalled();
  });
  it('presenta el cobro y deja los identificadores técnicos en auditoría plegada', async () => {
    await component.openReview(payment); fixture.detectChanges(); await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[aria-label="Cobro seleccionado"]')?.textContent).toContain('S/ 20.10');
    expect(element.querySelector('[aria-label="Resumen de la cita"]')?.textContent).toContain('Saldo por cobrar');
    const audit = element.querySelector('[role="dialog"] app-disclosure');
    expect(audit?.querySelector('button')?.getAttribute('aria-expanded')).toBe('false');
    expect(audit?.textContent).toContain('Registrado por (ID)');
  });
  it('conserva importe y clave de reintento cuando se pierde la respuesta', async () => {
    component.summary.set(summary); await component.openCreate(); component.amount = '20.10'; service.register.and.rejectWith(new Error('Red interrumpida'));
    await component.register(); const first = service.register.calls.mostRecent().args[0];
    expect(component.modal()).toBe('create'); expect(component.amount).toBe('20.10'); expect(component.formError()).toContain('Red interrumpida');
    await component.register(); expect(service.register.calls.mostRecent().args[0].request_id).toBe(first.request_id);
    component.amount = '21'; await component.register(); expect(service.register).toHaveBeenCalledTimes(2);
  });
  it('OWNER no confirma dos veces mientras espera respuesta', async () => {
    granted.add('payments.verify'); await component.openReview(payment);
    let finish!: (p: Payment) => void; service.verify.and.returnValue(new Promise(resolve => { finish = resolve; }));
    const first = component.decide(true); await component.decide(true); component.close();
    expect(service.verify).toHaveBeenCalledTimes(1); expect(component.modal()).toBe('review');
    finish({ ...payment, status: 'PAID', version: 2 }); await first; expect(component.selected()?.status).toBe('PAID');
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role=dialog]')?.contains(document.activeElement)).toBeTrue();
  });
  it('exige motivo de rechazo y permite recargar tras conflicto', async () => {
    granted.add('payments.verify'); await component.openReview(payment); await component.decide(false); expect(service.reject).not.toHaveBeenCalled();
    service.verify.and.rejectWith(new Error('Versión cambió')); await component.decide(true); expect(component.formError()).toContain('Recarga');
    service.get.and.resolveTo({ ...payment, status: 'FAILED', version: 2 }); await component.reloadReview(); expect(component.selected()?.status).toBe('FAILED');
  });
  it('descarta la respuesta de una lista anterior', async () => {
    let finish!: (r: { rows: Payment[]; total: number }) => void;
    service.search.and.returnValue(new Promise(resolve => { finish = resolve; })); const older = component.load();
    service.search.and.resolveTo({ rows: [], total: 0 }); await component.load(); finish({ rows: [payment], total: 1 }); await older;
    expect(component.rows()).toEqual([]); expect(component.total()).toBe(0);
  });
  it('no registra importes inválidos y no cierra el formulario', async () => {
    component.summary.set(summary); await component.openCreate(); component.amount = '0'; await component.register();
    expect(service.register).not.toHaveBeenCalled(); expect(component.modal()).toBe('create'); expect(component.formError()).toContain('mayor que cero');
  });
  it('permite corregir importe cuando SQL rechaza definitivamente el cobro', async () => {
    component.summary.set(summary); await component.openCreate(); component.amount = '120';
    service.register.and.rejectWith(new PaymentRpcError('Supera saldo', '22023'));
    await component.register(); component.amount = '20.10'; service.register.and.resolveTo(payment);
    await component.register(); expect(service.register).toHaveBeenCalledTimes(2); expect(component.modal()).toBeNull();
  });

  it('retoma el mismo registro tras cerrar y volver a abrir con otro filtro de cita', async () => {
    component.summary.set(summary); await component.openCreate();
    component.method = 'YAPE'; component.operation = 'OP-20'; component.amount = '20.10';
    service.register.and.rejectWith(new Error('Sin respuesta'));
    await component.register();
    const original = service.register.calls.first().args[0];
    component.close(); component.summary.set({ ...summary, appointment_id: 'otra' });
    await component.openCreate(); fixture.detectChanges();
    expect(component.modalSummary()?.appointment_id).toBe('a');
    expect(fixture.nativeElement.querySelector('fieldset').disabled).toBeTrue();
    service.register.and.resolveTo(payment); await component.register();
    expect(service.register.calls.mostRecent().args[0]).toEqual(original);
    await component.openCreate();
    expect(component.submitted).toBeNull();
    expect(component.amount).toBe('');
  });
  it('retira el saldo anterior y actualiza el listado aunque falle la consulta posterior a verificar', async () => {
    granted.add('payments.verify');
    await component.openReview(payment);
    const paid: Payment = { ...payment, status: 'PAID', version: 2 };
    service.verify.and.resolveTo(paid);
    service.search.and.resolveTo({rows:[payment], total:1}); // Página anterior a la verificación.
    service.summary.and.rejectWith(new Error('Sin red'));
    await component.decide(true);
    expect(component.selected()?.status).toBe('PAID');
    expect(component.rows()[0].status).toBe('PAID');
    expect(component.modalSummary()).toBeNull();
    expect(component.formError()).toContain('se guardó');
    await component.decide(true);
    expect(service.verify).toHaveBeenCalledTimes(1);
    service.get.and.resolveTo(paid);
    service.summary.and.resolveTo({...summary, confirmed:'20.10', pending:'0', outstanding:'80.25'});
    await component.reloadReview();
    expect(component.modalSummary()?.outstanding).toBe('80.25');
  });
  it('retira un pago rechazado del filtro pendiente si el listado aún devuelve la versión anterior', async () => {
    granted.add('payments.verify'); component.query.status = 'PENDING';
    await component.openReview(payment);
    component.reason = 'Referencia incorrecta';
    service.reject.and.resolveTo({...payment, status:'FAILED', version:2});
    await component.decide(false);
    expect(component.rows()).toEqual([]);
    expect(component.total()).toBe(0);
    await component.reloadReview();
    expect(component.selected()?.status).toBe('FAILED');
  });
  it('recupera el mismo envío después de navegar y solo lo ofrece a su autor', async () => {
    component.summary.set(summary); await component.openCreate();
    component.amount = '20.10'; component.method = 'YAPE'; component.operation = 'OP-1';
    service.register.and.rejectWith(new Error('Sin respuesta'));
    await component.register();
    const first = service.register.calls.first().args[0];
    fixture.destroy();
    const auth = TestBed.inject(AuthorizationService) as { validatedUserId: string };
    auth.validatedUserId = 'otro-test';
    const other = TestBed.createComponent(PagosComponent); other.detectChanges();
    expect(other.componentInstance.submitted).toBeNull(); other.destroy();
    auth.validatedUserId = 'admin-test';
    fixture = TestBed.createComponent(PagosComponent); fixture.detectChanges();
    component = fixture.componentInstance;
    expect(component.submitted).toEqual(first);
    await component.openCreate();
    service.register.and.resolveTo(payment);
    await component.register();
    expect(service.register.calls.mostRecent().args[0]).toEqual(first);
    expect(sessionStorage.getItem('pandas11:cobro:admin-test')).toBeNull();
  });
});
