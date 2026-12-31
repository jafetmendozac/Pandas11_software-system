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
      {provide:SalesService,useValue:{products:async()=>({rows:[{...p,quantity:12,balance_version:3}],total:1,categories:[],summary:null})}},{provide:InventoryService,useValue:inventory},
      {provide:AuthorizationService,useValue:{has:(code:string)=>allowed.has(code),validatedUserId:'stock-test'}},
    ]});
    component=TestBed.runInInjectionContext(()=>new ProductosComponent());
    component.balances.set({[p.id]:b});component.stockProduct.set(p);
    component.delta=2;component.stockReason='Reposición';
  });
  afterEach(() => sessionStorage.removeItem('pandas11:inventario:stock-test:product'));
  it('recupera la reposición con su versión original aunque el saldo haya cambiado', async () => {
    inventory.record.and.rejectWith(new Error('Sin respuesta'));
    await component.recordStock();
    const original = inventory.record.calls.first().args[0];
    const restored = TestBed.runInInjectionContext(() => new ProductosComponent());
    await restored.load();
    restored.openStock({...p,id:'otro'});
    expect(restored.pendingMovement).toBeNull();
    restored.openStock(p);
    expect(restored.pendingMovement).toEqual(original);
    expect(restored.delta).toBe(2);
    expect(restored.stockReason).toBe('Reposición');
    expect(inventory.record).toHaveBeenCalledTimes(1);
    inventory.record.and.resolveTo({id:'m'} as InventoryMovement);
    await restored.recordStock();
    expect(inventory.record.calls.mostRecent().args[0]).toEqual(original);
    expect(sessionStorage.getItem('pandas11:inventario:stock-test:product')).toBeNull();
  });
  it('deja consultar el historial pero no envía si la pestaña no puede guardar', async () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('Sin espacio');
    await component.recordStock();
    expect(inventory.record).not.toHaveBeenCalled();
    expect(component.pendingMovement).toBeNull();
    expect(component.stockError()).toContain('almacenamiento');
  });
  it('conserva UUID, versión y payload ante fallo de red ambiguo',async()=>{
    inventory.record.and.rejectWith(new Error('network'));await component.recordStock();
    const first=inventory.record.calls.mostRecent().args[0];
    component.delta=5;component.kind='ADJUSTMENT';component.adjustDirection='OUT';inventory.record.and.resolveTo({id:'movement'} as InventoryMovement);
    await component.recordStock();expect(inventory.record.calls.mostRecent().args[0]).toEqual(first);
    expect(component.pendingMovement).toBeNull();
  });
  it('solo admite costo positivo con dos decimales en una carga inicial',async()=>{
    component.kind='INITIAL'; component.initialCost='2.555';
    await component.recordStock(); expect(inventory.record).not.toHaveBeenCalled();
    component.initialCost='2.55'; inventory.record.and.resolveTo({id:'movement'} as InventoryMovement);
    await component.recordStock();
    expect(inventory.record.calls.mostRecent().args[0].initial_unit_cost).toBe('2.55');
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
  it('retira el historial anterior si falla la consulta del siguiente producto y permite reintentar', async () => {
    const load = spyOn(component, 'loadHistory').and.callThrough();
    const first = {id:'m1', product_id:p.id, reason:'Solo del primero'} as InventoryMovement;
    inventory.history.and.resolveTo({rows:[first], total:11});
    component.openStock(p);
    await load.calls.mostRecent().returnValue;
    expect(component.historyRows()).toEqual([first]);
    component.closeStock();
    inventory.history.and.rejectWith(new Error('Sin red'));
    component.openStock({...p, id:'segundo'});
    expect(component.historyRows()).toEqual([]);
    expect(component.historyTotal).toBe(0);
    await load.calls.mostRecent().returnValue;
    expect(component.historyError()).toContain('Sin red');
    expect(component.historyLoading()).toBeFalse();
    expect(component.historyRows()).toEqual([]);
    const second = {id:'m2', product_id:'segundo'} as InventoryMovement;
    inventory.history.and.resolveTo({rows:[second], total:1});
    await component.loadHistory();
    expect(inventory.history.calls.mostRecent().args[0].productId).toBe('segundo');
    expect(component.historyError()).toBe('');
    expect(component.historyRows()).toEqual([second]);
    expect(component.historyTotal).toBe(1);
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
  it('dirige la corrección al primer dato faltante del movimiento', async () => {
    component.delta = null; component.stockReason = '';
    await component.recordStock();
    expect(component.feedback.at('delta')).toBeTruthy();
    component.delta = 3;
    await component.recordStock();
    expect(component.feedback.at('reason')).toBeTruthy();
    expect(inventory.record).not.toHaveBeenCalled();
  });
});

describe('Formulario y presentación de productos', () => {
  let sales: jasmine.SpyObj<SalesService>;
  const product = {id: 'p', name: 'Champú de prueba', sku: 'CH-01', price: '25', active: true,
    minimum_stock: 2, quantity: 8} as Product;
  beforeEach(() => {
    sales = jasmine.createSpyObj('SalesService', ['products', 'saveCatalog', 'savePhoto']);
    sales.products.and.resolveTo({rows: [product], total: 1, categories: [], summary: null});
    sales.saveCatalog.and.resolveTo(['p']);
    TestBed.configureTestingModule({providers: [
      {provide: SalesService, useValue: sales},
      {provide: InventoryService, useValue: {search: async () => ({rows: [], total: 0, can_adjust: false})}},
      {provide: AuthorizationService, useValue: {validatedUserId: 'catalogo-test', has: (p: string) => p === 'products.manage'}},
    ]});
  });
  afterEach(() => {
    sessionStorage.removeItem('pandas11:catalogo:catalogo-test:');
    sessionStorage.removeItem('pandas11:catalogo:catalogo-test:p');
  });

  it('recupera el alta con stock sin SKU ni categoría y avisa si falta la foto', async () => {
    const open = () => TestBed.runInInjectionContext(() => new ProductosComponent());
    const first = open();
    first.edit();
    first.name = 'Pelota';
    first.reason = 'Apertura';
    spyOn(window, 'createImageBitmap').and.resolveTo({close() {}} as ImageBitmap);
    await first.choosePhoto({files: [new File(['foto'], 'foto.png', {type: 'image/png'})]} as unknown as HTMLInputElement);
    Object.assign(first.variants[0], {price: '9', opening: '3'});
    sales.saveCatalog.and.rejectWith(new Error('Red'));
    await first.save();
    const recovered = open();
    recovered.edit();
    expect(recovered.variants[0].opening).toBe('3');
    expect(recovered.editorError()).toContain('foto');
    expect(sales.saveCatalog).toHaveBeenCalledTimes(1);
    sales.saveCatalog.and.resolveTo(['p']);
    await recovered.save();
    expect(sales.saveCatalog.calls.argsFor(1)).toEqual(sales.saveCatalog.calls.argsFor(0));
    expect(sales.savePhoto).not.toHaveBeenCalled();
    expect(recovered.purchaseNotice()).toContain('foto');
    expect(sessionStorage.getItem('pandas11:catalogo:catalogo-test:')).toBeNull();
  });

  it('reintenta el alta atómica con las variantes, el mínimo y la carga originales', async () => {
    const component = TestBed.runInInjectionContext(() => new ProductosComponent());
    component.edit(); component.name = 'Arnés'; component.category = 'cat';
    component.addVariant('S'); component.addVariant('M');
    Object.assign(component.variants[0], {price: '12', minimum: '1', opening: '3', cost: '6'});
    component.variants[1].price = '16'; component.reason = 'Conteo inicial';
    sales.saveCatalog.and.rejectWith(new Error('Red'));
    await component.save();
    const first = sales.saveCatalog.calls.mostRecent().args[0];
    expect(first.items.length).toBe(2);
    expect(first.items[0]).toEqual(jasmine.objectContaining({initial_quantity: 3, initial_unit_cost: '6', minimum_stock: 1, variant: 'S'}));
    component.closeEditor(); expect(component.editing()).toBeTrue();
    component.variants[0].opening = '50';
    sales.saveCatalog.and.resolveTo(['s','m']); await component.save();
    expect(sales.saveCatalog.calls.mostRecent().args[0]).toEqual(first);
    expect(component.editing()).toBeFalse();
    expect(sales.savePhoto).not.toHaveBeenCalled();
  });
  it('mantiene la búsqueda y la categoría al activar el filtro de stock bajo', async () => {
    TestBed.configureTestingModule({providers: [provideRouter([])]});
    TestBed.overrideProvider(AuthorizationService, {useValue: {validatedUserId:'catalogo-test', has: () => true}});
    const fixture = TestBed.createComponent(ProductosComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    component.search = 'Pelota';
    component.categoryFilter = 'juguetes';
    component.activeFilter = 'active';
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('input[type="checkbox"]').click();
    await fixture.whenStable();
    expect(sales.products.calls.mostRecent().args).toEqual(['Pelota', 1, 10, true, 'juguetes', true]);
  });

  it('evita presentaciones duplicadas y costos sin carga', async () => {
    const component = TestBed.runInInjectionContext(() => new ProductosComponent());
    component.edit(); component.name = 'Pechera'; component.category = 'cat';
    component.addVariant('XS'); component.addVariant('S');
    component.variants.forEach(row => row.price = '10');
    component.variants[1].variant = 'xs';
    await component.save(); expect(sales.saveCatalog).not.toHaveBeenCalled();
    component.variants[1].variant = 'S'; component.variants[0].cost = '1.25';
    await component.save(); expect(sales.saveCatalog).not.toHaveBeenCalled();
  });
  it('un error de foto deja el artículo guardado y explica cómo reintentar', async () => {
    const component = TestBed.runInInjectionContext(() => new ProductosComponent());
    component.edit(product); component.removePhoto = true;
    sales.savePhoto.and.rejectWith(new Error('Storage'));
    await component.save();
    expect(sales.savePhoto).toHaveBeenCalledWith('p', null);
    expect(component.pendingCatalog).toBeNull();
    expect(component.purchaseNotice()).toContain('Editar');
    expect(sales.saveCatalog).toHaveBeenCalledTimes(1);
  });
  it('conserva formulario y nombre ante error de persistencia', async () => {
    const component = TestBed.runInInjectionContext(() => new ProductosComponent());
    component.edit(product); component.name = 'Nombre corregido';
    sales.saveCatalog.and.rejectWith({code:'22023',message:'No guardado'}); await component.save();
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
    expect(sales.saveCatalog).toHaveBeenCalled();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });
  it('envía el precio leído al abrir y conserva los cambios si otro usuario ya lo modificó', async () => {
    const component = TestBed.runInInjectionContext(() => new ProductosComponent());
    component.edit(product);
    component.variants[0].sku = 'CH-02';
    component.rows.set([{ ...product, price: '29' }]);
    sales.saveCatalog.and.rejectWith({code:'40001', message:'El precio cambió.'});
    await component.save();
    expect(sales.saveCatalog.calls.first().args[0].expected_price).toBe('25');
    expect(component.variants[0].sku).toBe('CH-02');
    expect(component.editing()).toBeTrue();
    expect(component.pendingCatalog).toBeNull();
    expect(component.editorError()).toContain('precio cambió');
  });
});
