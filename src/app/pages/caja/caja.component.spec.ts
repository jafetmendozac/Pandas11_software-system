import { TestBed } from '@angular/core/testing';
import { CajaComponent } from './caja.component';
import { CommercialService } from '../../shared/services/commercial.service';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { CashSession, CashMovement, Paged } from '../../shared/services/commercial.models';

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
  it('no mezcla páginas tardías ni muestra filas de otra caja tras un error', async () => {
    const row = {id:'m',session_id:open.id} as CashMovement;
    const other: CashSession = {...open,id:'otra',status:'CLOSED'};
    api.cashOverview.and.callFake(async id => id === other.id ? other : open);
    api.cashMovements.and.resolveTo({rows:[row],total:11}); await component.load();
    let finish!: (result: Paged<CashMovement>) => void;
    api.cashMovements.and.returnValue(new Promise(resolve => finish = resolve));
    const oldPage = component.movements(2);
    api.cashMovements.and.rejectWith(new Error('Sin red'));
    await component.load(other.id);
    expect(component.rows()).toEqual([]); expect(component.movementState()).toBe('error');
    const newRow = {...row, id:'n',session_id:other.id};
    api.cashMovements.and.resolveTo({rows:[newRow],total:1}); await component.movements();
    finish({rows:[row],total:11}); await oldPage;
    expect(component.rows()).toEqual([newRow]);
    expect(component.total).toBe(1); expect(component.page).toBe(1);
  });
  it('descarta una cabecera de sesión que llegó después de otra selección', async () => {
    let finish!: (s: CashSession) => void;
    api.cashOverview.and.returnValue(new Promise(resolve=>finish=resolve));
    const old = component.load();
    api.cashOverview.and.resolveTo({...open,id:'nueva'});
    await component.load(); finish(open); await old;
    expect(component.session()?.id).toBe('nueva');
  });
  it('impide cerrar con el resumen anterior tras un movimiento y solicita un nuevo conteo', async () => {
    api.cashOverview.and.resolveTo(open); await component.load();
    component.counted = '10'; component.amount = '8'; component.reason = 'Ingreso';
    api.cashOverview.and.rejectWith(new Error('Sin conexión'));
    await component.record();
    expect(component.overviewState()).toBe('error');
    expect(component.counted).toBe('');
    component.counted = '10'; await component.close();
    expect(api.closeCash).not.toHaveBeenCalled();
    api.cashOverview.and.resolveTo({...open, expected_cash:'18.00'});
    await component.load(); expect(component.counted).toBe('');
    component.counted = '18'; api.closeCash.and.resolveTo({...open,status:'CLOSED'});
    await component.close(); expect(api.closeCash).toHaveBeenCalledTimes(1);
  });
});
