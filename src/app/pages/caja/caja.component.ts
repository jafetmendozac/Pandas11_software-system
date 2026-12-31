import { FormFeedback, FormErrorDirective } from '../../shared/components/form/form-error.directive';
import { TabRequest, rejectedRequest } from '../../shared/services/tab-request';
import { CustomSelectComponent } from '../../shared/components/form/custom-select/custom-select.component';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommercialService } from '../../shared/services/commercial.service';
import { CashMovement, CashMovementInput, CashSession } from '../../shared/services/commercial.models';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { PageBreadcrumbComponent } from '../../shared/components/common/page-breadcrumb/page-breadcrumb.component';
import { ComponentCardComponent } from '../../shared/components/common/component-card/component-card.component';
import { decimalLabel } from '../../shared/services/service-pricing.models';
import { limaDateTime } from '../../shared/services/work-calendar.service';
import { PAYMENT_METHODS } from '../../shared/services/payment.models';

@Component({ standalone:true, selector:'app-caja', imports: [FormErrorDirective, CustomSelectComponent, FormsModule,PageBreadcrumbComponent,ComponentCardComponent], templateUrl:'./caja.component.html' })
export class CajaComponent {
  readonly api=inject(CommercialService); readonly auth=inject(AuthorizationService);
  readonly money=decimalLabel; readonly date=limaDateTime;
  readonly paymentMethods=PAYMENT_METHODS;
  readonly field='w-full rounded-lg border border-gray-300 p-3 dark:border-gray-700 dark:bg-gray-900 dark:text-white';
  readonly button='rounded-lg border border-gray-300 px-4 py-2 disabled:opacity-50 dark:border-gray-700';
  readonly session=signal<CashSession|null>(null); readonly rows=signal<CashMovement[]>([]);
  readonly sessions=signal<CashSession[]>([]); readonly hasOpen=signal(false);
  readonly feedback = new FormFeedback();
  readonly error = this.feedback.message; readonly busy=signal(false);
  page=1; total=0; sessionPage=1; sessionTotal=0; opening='0'; counted=''; amount=''; reason=''; source:'MANUAL_IN'|'MANUAL_OUT'='MANUAL_IN';
  pendingOpen:string|null=null;
  private readonly request = new TabRequest<CashMovementInput>('movimiento');
  private readonly pendingMoves = new Map<string, CashMovementInput>();
  get pendingMove(): CashMovementInput | null {
    return this.pendingMoves.get(this.session()?.id ?? '') ?? null;
  }
  hasPendingMove(id: string): boolean { return this.pendingMoves.has(id); }
  private overviewRevision = 0;
  private movementRevision = 0;
  private historyRevision = 0;
  readonly overviewState = signal<'loading' | 'ready' | 'error'>('loading');
  readonly movementState = signal<'loading' | 'ready' | 'error'>('ready');
  constructor(){void this.load();}
  message(e:unknown){return (e as {message?:string})?.message||'No se pudo completar la operación.';}
  validMoney(value:string,positive=false){return /^\d+(\.\d{1,2})?$/.test(value)&&Number.isFinite(Number(value))&&(!positive||Number(value)>0);}
  readonly recoveryError = signal('');
  private restoreMove(id: string): void {
    if (!this.auth.has('cash.move') || this.pendingMoves.has(id)) return;
    try {
      const input = this.request.read(id)?.input;
      if (!input) return;
      if (input.session_id !== id) throw new Error('No se pudo identificar la caja del movimiento pendiente.');
      this.pendingMoves.set(id, input);
    } catch (e) {
      if (id === this.session()?.id) this.recoveryError.set(this.message(e));
    }
  }
  private selectSession(session: CashSession | null): void {
    const changed = session?.id !== this.session()?.id;
    this.session.set(session);
    this.recoveryError.set('');
    if (session) this.restoreMove(session.id);
    if (session?.status !== 'OPEN' || changed || this.pendingMove) {
      this.counted = '';
      const pending = session && this.pendingMoves.get(session.id);
      this.source = pending?.source ?? 'MANUAL_IN';
      this.amount = pending?.amount ?? '';
      this.reason = pending?.reason ?? '';
    }
  }
  async load(id: string | null = null): Promise<void> {
    const revision = ++this.overviewRevision;
    this.overviewState.set('loading');
    this.feedback.set('');
    try {
      const latest = await this.api.cashOverview();
      if (revision !== this.overviewRevision) return;
      const selected = id ? await this.api.cashOverview(id) : latest;
      if (revision !== this.overviewRevision) return;
      this.hasOpen.set(latest?.status === 'OPEN');
      if (selected?.version !== this.session()?.version || selected?.expected_cash !== this.session()?.expected_cash) this.counted = '';
      this.selectSession(selected);
      this.overviewState.set('ready');
      await this.movements();
      if (revision === this.overviewRevision) await this.loadSessions(this.sessionPage);
    } catch (e) {
      if (revision === this.overviewRevision) {
        this.overviewState.set('error');
        this.feedback.set(this.message(e));
      }
    }
  }
  async loadSessions(page = 1): Promise<void> {
    const revision = ++this.historyRevision;
    try {
      const r = await this.api.cashSessions(page);
      if (revision !== this.historyRevision) return;
      for (const row of r.rows) if (row.id !== this.session()?.id) this.restoreMove(row.id);
      this.sessions.set(r.rows); this.sessionPage = page; this.sessionTotal = r.total;
    } catch (e) {
      if (revision === this.historyRevision) this.feedback.set(this.message(e));
    }
  }
  async movements(page = 1): Promise<void> {
    const session = this.session();
    const revision = ++this.movementRevision;
    this.rows.set([]); this.total = 0; this.page = page;
    if (!session) { this.movementState.set('ready'); return; }
    const current = () => revision === this.movementRevision && session.id === this.session()?.id;
    this.movementState.set('loading');
    try {
      const result = await this.api.cashMovements(session.id, page);
      if (!current()) return;
      if (result.rows.some(row => row.session_id !== session.id)) {
        this.movementState.set('error');
        return;
      }
      this.rows.set(result.rows); this.total = result.total;
      this.movementState.set('ready');
    } catch {
      if (current()) this.movementState.set('error');
    }
  }
  async open(){if(this.busy()||!this.auth.has('cash.open'))return;if(!this.validMoney(this.opening)){this.feedback.set('Indica un fondo inicial válido en PEN.', 'opening');return;}
    this.pendingOpen ??= crypto.randomUUID();this.busy.set(true);this.feedback.set('');try{await this.api.openCash(this.opening,this.pendingOpen);this.pendingOpen=null;await this.load();}
    catch(e){if((e as {code?:string}).code?.match(/^(22|23|40|42)/))this.pendingOpen=null;this.feedback.set(this.message(e), 'open');}finally{this.busy.set(false);}}
  async record(): Promise<void> {
    const s = this.session();
    if (!s || this.recoveryError() || this.overviewState() !== 'ready' || this.busy() || !this.auth.has('cash.move')) return;
    let input = this.pendingMoves.get(s.id);
    if (!input) {
      if (s.status !== 'OPEN') return;
      if (!this.validMoney(this.amount, true)) {
        this.feedback.set('Indica un importe positivo con hasta dos decimales.', 'amount');
        return;
      }
      if (!this.reason.trim() || this.reason.trim().length > 500) {
        this.feedback.set('Indica un motivo de hasta 500 caracteres.', 'reason');
        return;
      }
      input = {session_id:s.id, source:this.source, amount:this.amount, reason:this.reason.trim(), request_id:crypto.randomUUID()};
    }
    this.busy.set(true); this.feedback.set('');
    try {
      this.request.save(input, s.id);
      this.pendingMoves.set(s.id, input);
      await this.api.recordCash(input);
      this.request.clear(input, s.id);
      this.pendingMoves.delete(s.id);
      if (this.session()?.id === s.id) {
        this.amount = ''; this.reason = ''; this.counted = '';
        await this.load(s.id);
      }
    } catch (e) {
      if (rejectedRequest(e)) {
        this.request.clear(input, s.id);
        this.pendingMoves.delete(s.id);
      }
      this.feedback.set(this.message(e), 'move');
    } finally { this.busy.set(false); }
  }
  async close(): Promise<void> {
    const s = this.session();
    if (this.recoveryError() || this.overviewState() !== 'ready' || s?.status !== 'OPEN' || this.pendingMove || this.busy() || !this.auth.has('cash.close')) return;
    if (!this.validMoney(this.counted)) { this.feedback.set('Indica el efectivo contado en PEN.', 'counted'); return; }
    this.busy.set(true); this.feedback.set('');
    try {
      const closed = await this.api.closeCash(s, this.counted);
      this.overviewRevision++;
      this.selectSession(closed);
      this.hasOpen.set(false);
      await this.movements();
      await this.loadSessions(this.sessionPage);
    } catch (e) {
      if ((e as {code?:string})?.code === '40001') {
        this.counted = '';
        await this.load(s.id);
        if (this.overviewState() === 'ready') {
          this.feedback.set(this.session()?.status === 'OPEN'
            ? 'La caja cambió. Revisa los movimientos y vuelve a contar el efectivo antes de cerrar.'
            : 'La caja ya se cerró. Revisa el resumen del cierre.', this.session()?.status === 'OPEN' ? 'counted' : '');
        }
      } else this.feedback.set(this.message(e), 'close');
    } finally { this.busy.set(false); }
  }
  label(source:CashMovement['source']){return {APPOINTMENT_PAYMENT:'Cobro de cita',SALE_PAYMENT:'Cobro de productos',MANUAL_IN:'Ingreso manual',MANUAL_OUT:'Retiro manual'}[source];}
}
