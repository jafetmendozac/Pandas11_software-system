import { TestBed } from '@angular/core/testing';
import { CajaComponent } from './caja.component';
import { CommercialService } from '../../shared/services/commercial.service';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { CashSession } from '../../shared/services/commercial.models';

describe('Caja',()=>{
  let component:CajaComponent;
  let api:jasmine.SpyObj<CommercialService>;
  const open={id:'session',status:'OPEN',version:1,expected_cash:'10.00'} as CashSession;
  beforeEach(()=>{
    api=jasmine.createSpyObj('CommercialService',['cashOverview','cashSessions','cashMovements','openCash','recordCash','closeCash']);
    api.cashOverview.and.resolveTo(null);api.cashSessions.and.resolveTo({rows:[],total:0});api.cashMovements.and.resolveTo({rows:[],total:0});
    TestBed.configureTestingModule({providers:[{provide:CommercialService,useValue:api},{provide:AuthorizationService,useValue:{has:()=>true}}]});
    component=TestBed.runInInjectionContext(()=>new CajaComponent());
  });
  it('rechaza importes fraccionarios antes de abrir',async()=>{
    component.opening='1.234';await component.open();expect(api.openCash).not.toHaveBeenCalled();
  });
  it('conserva el UUID de apertura tras una red ambigua',async()=>{
    api.openCash.and.rejectWith(new Error('network'));await component.open();
    const request=api.openCash.calls.mostRecent().args[1];
    api.openCash.and.resolveTo(open);await component.open();
    expect(api.openCash.calls.mostRecent().args[1]).toBe(request);
  });
  it('exige contar de nuevo al cerrar una caja y abrir otra, incluso con fondo cero', async () => {
    api.cashOverview.and.resolveTo(open);
    await component.load();
    component.counted = '55.00';
    api.closeCash.and.resolveTo({...open, status:'CLOSED', counted_cash:'55.00'});
    await component.close();
    expect(component.session()?.counted_cash).toBe('55.00');
    const next = {...open, id:'otra', expected_cash:'0.00'};
    api.cashOverview.and.resolveTo(next);
    api.openCash.and.resolveTo(next);
    await component.open();
    expect(component.session()?.id).toBe('otra');
    expect(component.counted).toBe('');
    await component.close();
    expect(api.closeCash).toHaveBeenCalledOnceWith(open, '55.00');
    expect(component.error()).toContain('efectivo contado');
  });
  it('conserva el conteo tras un fallo en la misma sesión y lo descarta si cambia la caja', async () => {
    api.cashOverview.and.resolveTo(open);
    await component.load();
    component.counted = '20.00';
    api.closeCash.and.rejectWith(new Error('Sin respuesta'));
    await component.close();
    await component.load();
    expect(component.counted).toBe('20.00');
    api.cashOverview.and.resolveTo({...open, id:'otra'});
    await component.load();
    expect(component.counted).toBe('');
  });
  it('no permite retiro manual sin motivo',async()=>{
    component.session.set(open);component.amount='2';component.reason=' ';component.source='MANUAL_OUT';
    await component.record();expect(api.recordCash).not.toHaveBeenCalled();
  });
  it('impide cerrar con un movimiento incierto y conserva el reintento solo en su caja', async () => {
    api.cashOverview.and.resolveTo(open); await component.load();
    component.amount = '8'; component.reason = 'Cambio'; component.counted = '18';
    api.recordCash.and.rejectWith(new Error('Sin respuesta'));
    await component.record();
    const original = api.recordCash.calls.first().args[0];
    await component.close(); expect(api.closeCash).not.toHaveBeenCalled();
    api.cashOverview.and.resolveTo({...open, id:'otra'}); await component.load();
    expect(component.pendingMove).toBeNull();
    expect(component.amount).toBe(''); expect(component.reason).toBe('');
    await component.record(); expect(api.recordCash).toHaveBeenCalledTimes(1);
    api.cashOverview.and.resolveTo({...open, status:'CLOSED'}); await component.load();
    expect(component.amount).toBe('8');
    api.recordCash.and.rejectWith({code:'22023',message:'Caja cerrada'});
    await component.record();
    expect(api.recordCash.calls.mostRecent().args[0]).toEqual(original);
    expect(component.pendingMove).toBeNull();
    await component.record(); expect(api.recordCash).toHaveBeenCalledTimes(2);
  });
});
