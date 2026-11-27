import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { ProductosComponent } from './productos.component';
import { SalesService } from '../../shared/services/sales.service';
import { InventoryService } from '../../shared/services/inventory.service';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { Product } from '../../shared/services/sale.models';
import { InventoryBalance, InventoryMovement } from '../../shared/services/inventory.models';

describe('Inventario en productos', () => {
  let component: ProductosComponent;
  let inventory: jasmine.SpyObj<InventoryService>;
  let allowed: Set<string>;
  const p = {id:'product',name:'Champú',active:true} as Product;
  const b = {product_id:p.id,quantity:10,version:2,initial_loaded:true} as InventoryBalance;
  beforeEach(() => {
    allowed = new Set(['inventory.read','inventory.receive']);
    inventory = jasmine.createSpyObj('InventoryService',['search','record','history']);
    inventory.search.and.resolveTo({rows:[b],total:1,can_adjust:false});
    inventory.history.and.resolveTo({rows:[],total:0});
    TestBed.configureTestingModule({providers:[
      {provide:SalesService,useValue:{}},{provide:InventoryService,useValue:inventory},
      {provide:AuthorizationService,useValue:{has:(code:string)=>allowed.has(code)}},
    ]});
    component=TestBed.runInInjectionContext(()=>new ProductosComponent());
    component.balances.set({[p.id]:b});component.stockProduct.set(p);
    component.delta=2;component.stockReason='Reposición';
  });
  it('conserva UUID, versión y payload ante fallo de red ambiguo',async()=>{
    inventory.record.and.rejectWith(new Error('network'));await component.recordStock();
    const first=inventory.record.calls.mostRecent().args[0];
    component.delta=5;component.kind='ADJUSTMENT';component.adjustDirection='OUT';inventory.record.and.resolveTo({id:'movement'} as InventoryMovement);
    await component.recordStock();expect(inventory.record.calls.mostRecent().args[0]).toEqual(first);
    expect(component.pendingMovement).toBeNull();
  });
  it('rechaza fracciones y entradas negativas antes de enviar',async()=>{
    component.delta=1.5;await component.recordStock();component.delta=-1;await component.recordStock();
    expect(inventory.record).not.toHaveBeenCalled();
  });
  it('no permite ajuste sin capacidad OWNER verificada',async()=>{
    component.kind='ADJUSTMENT';await component.recordStock();expect(inventory.record).not.toHaveBeenCalled();
  });
  it('permite ajuste negativo con capacidad y conserva motivo',async()=>{
    component.canAdjust.set(true);component.kind='ADJUSTMENT';component.adjustDirection='OUT';component.delta=2;
    inventory.record.and.resolveTo({id:'movement'} as InventoryMovement);
    await component.recordStock();expect(inventory.record.calls.mostRecent().args[0].delta).toBe(-2);
  });
  it('aumentar stock por ajuste conserva unidades positivas',async()=>{
    component.canAdjust.set(true);component.kind='ADJUSTMENT';component.adjustDirection='IN';component.delta=3;
    inventory.record.and.resolveTo({id:'movement'} as InventoryMovement);
    await component.recordStock();expect(inventory.record.calls.mostRecent().args[0].delta).toBe(3);
  });
  it('conflicto libera el formulario para recargar, sin reintento automático',async()=>{
    inventory.record.and.rejectWith({code:'40001',message:'Recarga'});await component.recordStock();
    expect(component.pendingMovement).toBeNull();expect(component.stockError()).toContain('Recarga');
    expect(inventory.record).toHaveBeenCalledTimes(1);
  });
  it('ignora una página de historial que llega después de la nueva búsqueda',async()=>{
    let resolve!: (v:{rows:InventoryMovement[];total:number})=>void;
    inventory.history.and.returnValue(new Promise(r=>resolve=r));
    const first=component.loadHistory();inventory.history.and.resolveTo({rows:[],total:0});
    await component.loadHistory();resolve({rows:[{id:'old'} as InventoryMovement],total:1});await first;
    expect(component.historyRows()).toEqual([]);
  });
  it('no registra entradas manuales sobre productos inactivos',async()=>{
    component.stockProduct.set({...p,active:false});await component.recordStock();expect(inventory.record).not.toHaveBeenCalled();
  });
  it('señala el mínimo exacto y respeta umbral desactivado',()=>{
    expect(component.isLow({...p,minimum_stock:10})).toBeTrue();
    expect(component.isLow({...p,minimum_stock:9})).toBeFalse();
    expect(component.isLow({...p,minimum_stock:null})).toBeFalse();
  });
});

describe('Formulario y presentación de productos', () => {
  let sales: jasmine.SpyObj<SalesService>;
  const product = {id: 'p', name: 'Champú de prueba', sku: 'CH-01', price: '25', active: true,
    minimum_stock: 2, quantity: 8} as Product;
  beforeEach(() => {
    sales = jasmine.createSpyObj('SalesService', ['products', 'saveProduct', 'setMinimum']);
    sales.products.and.resolveTo({rows: [product], total: 1});
    sales.saveProduct.and.resolveTo(product); sales.setMinimum.and.resolveTo(product);
    TestBed.configureTestingModule({providers: [
      {provide: SalesService, useValue: sales},
      {provide: InventoryService, useValue: {search: async () => ({rows: [], total: 0, can_adjust: false})}},
      {provide: AuthorizationService, useValue: {has: (p: string) => p === 'products.manage'}},
    ]});
  });
  it('conserva ID tras creación si falla el mínimo y reintenta como edición', async () => {
    const component = TestBed.runInInjectionContext(() => new ProductosComponent());
    component.edit(); component.name = 'Champú de prueba'; component.price = '25';
    sales.setMinimum.and.rejectWith(new Error('No se guardó el mínimo'));
    await component.save();
    expect(component.editing()).toBeTrue(); expect(component.id).toBe('p');
    expect(component.editorError()).toContain('mínimo');
    sales.setMinimum.and.resolveTo(product); await component.save();
    expect(sales.saveProduct.calls.mostRecent().args[0].id).toBe('p');
    expect(component.editing()).toBeFalse();
  });
  it('conserva formulario y nombre ante error de persistencia', async () => {
    const component = TestBed.runInInjectionContext(() => new ProductosComponent());
    component.edit(product); component.name = 'Nombre corregido';
    sales.saveProduct.and.rejectWith(new Error('No guardado')); await component.save();
    expect(component.editing()).toBeTrue(); expect(component.name).toBe('Nombre corregido');
    expect(component.editorError()).toBe('No guardado');
  });
  it('presenta búsqueda y abre formulario editable desde la acción normal', async () => {
    TestBed.configureTestingModule({providers: [provideRouter([])]});
    const fixture = TestBed.createComponent(ProductosComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('input[type="search"]')?.getAttribute('placeholder')).toContain('nombre o SKU');
    expect(root.querySelectorAll('input[type="checkbox"]').length).toBe(0);
    root.querySelector<HTMLButtonElement>('button[aria-label="Editar Champú de prueba"]')!.click();
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(root.querySelector<HTMLInputElement>('input[name="productName"]')?.value).toBe(product.name);
    const form = root.querySelector('section[role="dialog"] form')!;
    form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    await fixture.whenStable(); fixture.detectChanges();
    expect(sales.saveProduct).toHaveBeenCalled();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });
});
