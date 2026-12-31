import { TestBed } from '@angular/core/testing';
import { PurchaseDialogComponent } from './purchase-dialog.component';
import { PurchasesService, PurchaseCosts } from '../../../services/purchases.service';
import { SalesService } from '../../../services/sales.service';
import { AuthorizationService } from '../../../services/authorization.service';
import { Product } from '../../../services/sale.models';

describe('Compras y precio de venta', () => {
  let component: PurchaseDialogComponent;
  let api: jasmine.SpyObj<PurchasesService>;
  beforeEach(() => {
    api = jasmine.createSpyObj('PurchasesService', ['record', 'costs', 'setPrice']);
    TestBed.configureTestingModule({providers: [
      {provide: PurchasesService, useValue: api}, {provide: SalesService, useValue: {}},
      {provide: AuthorizationService, useValue: {has: () => true, validatedUserId: 'compras-test'}},
    ]});
    component = TestBed.runInInjectionContext(() => new PurchaseDialogComponent());
    component.lines = [{key: 0, product_id: 'p', quantity: 2, unit_cost: '10'}];
  });
  afterEach(() => sessionStorage.removeItem('pandas11:compra:compras-test:'));
  it('recupera la misma compra tras recargar, incluso fuera de la página de productos', async () => {
    component.products.set([{id:'p', name:'Champú'} as Product]);
    api.record.and.rejectWith(new Error('Sin respuesta'));
    await component.savePurchase();
    const input = api.record.calls.first().args[0];
    Object.assign(TestBed.inject(SalesService), {products: async () => ({rows:[], categories:[], total:0})});
    const reopen = () => TestBed.runInInjectionContext(() => new PurchaseDialogComponent());
    const restored = reopen();
    await restored.ngOnInit();
    expect(restored.pending).toEqual(input);
    expect(restored.total()).toBe('20.00');
    expect(restored.productOptions('p')).toContain({value:'p', label:'Champú'});
    expect(api.record).toHaveBeenCalledTimes(1);
    api.record.and.resolveTo('ok');
    await restored.savePurchase();
    expect(api.record.calls.mostRecent().args[0]).toEqual(input);
    const next = reopen();
    await next.ngOnInit();
    expect(next.pending).toBeNull();
  });
  it('no envía una compra si no puede conservar la solicitud o cambió la sesión', async () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('Sin espacio');
    await component.savePurchase();
    expect(component.error()).toContain('almacenamiento');
    Object.assign(TestBed.inject(AuthorizationService), {validatedUserId:'otro'});
    await component.savePurchase();
    expect(component.error()).toContain('sesión');
    expect(api.record).not.toHaveBeenCalled();
  });
  it('muestra costos y permite cerrar con Escape', async () => {
    api.costs.and.resolveTo({product_id: 'p', name: 'Champú', price: '25', purchase_count: 3,
      average_cost: '14.33', suggested_price: '28.67', rows: []});
    const fixture = TestBed.createComponent(PurchaseDialogComponent);
    fixture.componentRef.setInput('product', {id: 'p', name: 'Champú'} as Product);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('14.33'); expect(root.textContent).toContain('28.67');
    const closed = spyOn(fixture.componentInstance.closed, 'emit');
    root.querySelector('section')!.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    expect(closed).toHaveBeenCalled();
    fixture.destroy();
  });
  it('mantiene el nombre en pantalla al cambiar la categoría desde los desplegables', async () => {
    const categories = [{id: 'otra', name: 'Juguetes'}];
    const products = jasmine.createSpy().and.returnValues(
      Promise.resolve({rows: [{id: 'p', name: 'Champú'}], categories, total: 1}),
      Promise.resolve({rows: [], categories, total: 0}),
    );
    Object.assign(TestBed.inject(SalesService), {products});
    const fixture = TestBed.createComponent(PurchaseDialogComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const chooseSecond = async (name: string) => {
      root.querySelector<HTMLButtonElement>('button[aria-label="' + name + '"]')!.click();
      fixture.detectChanges();
      root.querySelectorAll<HTMLButtonElement>('[role="option"]')[1].click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await chooseSecond('Producto de la compra');
    await chooseSecond('Categoría de productos');
    expect(products).toHaveBeenCalledWith('', 1, 20, true, 'otra');
    expect(fixture.componentInstance.lines[0].product_id).toBe('p');
    expect(root.querySelector('button[aria-label="Producto de la compra"]')!.textContent).toContain('Champú');
  });
  it('conserva el artículo seleccionado al filtrar otra categoría',async()=>{
    const item={id:'p',name:'Shampoo 250 ml'} as Product;
    component.products.set([item]); component.remember('p');
    const products=jasmine.createSpy().and.resolveTo({rows:[],total:0,categories:[],summary:null});
    Object.assign(TestBed.inject(SalesService), {products});
    component.category='otra'; component.search='soga'; await component.findProducts();
    expect(products).toHaveBeenCalledWith('soga',1,20,true,'otra');
    expect(component.optionsFor('p')).toEqual([item]);
    expect(component.lines[0].unit_cost).toBe('10');
  });
  it('calcula importes grandes con centavos exactos', () => {
    component.lines = [{key: 0, product_id: 'p', quantity: 1000000, unit_cost: '999999999999.99'}];
    expect(component.total()).toBe('999999999999990000.00');
  });
  it('conserva solicitud completa y UUID ante resultado incierto', async () => {
    api.record.and.rejectWith(new Error('network'));
    await component.savePurchase();
    const input = api.record.calls.mostRecent().args[0];
    component.lines[0].unit_cost = '15';
    api.record.and.resolveTo('purchase');
    await component.savePurchase();
    expect(api.record.calls.mostRecent().args[0]).toEqual(input);
    expect(component.pending).toBeNull();
  });
  it('rechaza duplicados y costos con más de dos decimales', async () => {
    component.lines.push({key: 1, product_id: 'p', quantity: 4, unit_cost: '15'});
    await component.savePurchase();
    expect(component.feedback.at('product-1')).toBeTruthy();
    component.lines.pop(); component.lines[0].unit_cost = '1.555';
    await component.savePurchase();
    expect(api.record).not.toHaveBeenCalled();
  });
  it('no cambia precio al consultar costos ni al elegir sugerido', async () => {
    component.product = {id: 'p'} as Product;
    api.costs.and.resolveTo({price: '25', suggested_price: '28.67'} as PurchaseCosts);
    await component.loadCosts(); component.useSuggested();
    expect(component.price).toBe('28.67');
    expect(api.setPrice).not.toHaveBeenCalled();
  });
  it('conserva el envío de precio pendiente y solo permite el mismo reintento', async () => {
    component.product = {id: 'p'} as Product;
    component.costs.set({price: '25'} as PurchaseCosts); component.price = '29';
    api.setPrice.and.rejectWith(new Error('network'));
    await component.savePrice(); component.price = '40';
    api.setPrice.and.resolveTo(); api.costs.and.resolveTo({price: '29'} as PurchaseCosts);
    await component.savePrice();
    expect(api.setPrice.calls.mostRecent().args).toEqual(['p', '25', '29']);
    expect(component.pendingPrice).toBeNull();
  });
  it('conserva líneas y libera formulario ante error definitivo', async () => {
    api.record.and.rejectWith({code: '22023', message: 'Producto inactivo'});
    await component.savePurchase();
    expect(component.pending).toBeNull(); expect(component.lines[0].quantity).toBe(2);
  });
  it('conserva el precio escrito al paginar y avisa si cambia el precio vigente', async () => {
    component.product = {id:'p'} as Product;
    const costs: PurchaseCosts = {product_id:'p', name:'Champú', price:'29', purchase_count:12,
      average_cost:'15', suggested_price:'30', rows:[]};
    api.costs.and.resolveTo(costs);
    await component.loadCosts(); component.price = '32.50';
    await component.loadCosts(2);
    expect(component.page).toBe(2);
    expect(component.price).toBe('32.50');
    api.costs.and.resolveTo({...costs, price:'30'});
    await component.loadCosts(1);
    expect(component.price).toBe('32.50');
    expect(component.costs()?.price).toBe('30');
    expect(component.error()).toContain('precio vigente cambió');
    expect(api.setPrice).not.toHaveBeenCalled();
    api.costs.and.resolveTo({...costs, price:'32.50'});
    await component.savePrice();
    expect(api.setPrice).toHaveBeenCalledOnceWith('p','30','32.50');
  });
});
