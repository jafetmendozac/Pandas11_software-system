import { PersonalizedTable, tablePageSize } from './personalized-table.component';
import { TestBed } from '@angular/core/testing';
describe('PersonalizedTable: persistencia confirmada',()=>{
  it('solo restaura tamaños de página disponibles en la tabla', () => {
    expect([null, '15', '20', '0', '-1', '5000', 'texto'].map(tablePageSize)).toEqual([10,15,20,10,10,10,10]);
  });
  let table:PersonalizedTable;
  beforeEach(()=>{table=new PersonalizedTable();table.columns=[{key:'name',label:'Nombre'}];table.tableData=[{id:'1',name:'Antes'}];});
  it('espera confirmación, respeta permisos y evita dos eliminaciones', async () => {
    let resolve!: () => void;
    const save = jasmine.createSpy().and.returnValue(new Promise<void>(done => resolve = done));
    table.saveAction = save;
    const row = table.tableData[0];
    table.handleDelete(row);
    table.cancelDelete();
    await table.confirmDelete();
    expect(save).not.toHaveBeenCalled();
    table.handleDelete(row);
    table.allowDelete = false;
    await table.confirmDelete();
    expect(save).not.toHaveBeenCalled();
    table.allowDelete = true;
    const deleting = table.confirmDelete();
    table.cancelDelete();
    await table.confirmDelete();
    expect(table.deletion?.row).toBe(row);
    expect(save).toHaveBeenCalledOnceWith(row, 'delete');
    resolve();
    await deleting;
    expect(table.deletion).toBeNull();
  });

  it('muestra el error de eliminación en el diálogo y permite cancelar', async () => {
    const fixture = TestBed.createComponent(PersonalizedTable);
    const view = fixture.componentInstance;
    view.columns = table.columns;
    view.saveAction = async () => { throw new Error('Sin permiso'); };
    view.handleDelete(table.tableData[0]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const dialog = root.querySelector('[role="alertdialog"]')!;
    expect(dialog.textContent).toContain('Antes');
    await view.confirmDelete();
    fixture.detectChanges();
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('Sin permiso');
    dialog.querySelector('button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[role="alertdialog"]')).toBeNull();
  });
  it('conserva formulario y datos si el servidor rechaza',async()=>{
    table.saveAction=async()=>{throw new Error('Sin permiso');};table.openEditForm(table.tableData[0]);table.formData['name']='Después';
    await table.saveRow();expect(table.isFormOpen).toBeTrue();expect(table.tableData[0]['name']).toBe('Antes');expect(table.formData['name']).toBe('Después');expect(table.formError).toBe('Sin permiso');
  });
  it('no modifica filas ni cierra hasta confirmar',async()=>{
    let resolve!:()=>void;table.saveAction=()=>new Promise<void>(r=>resolve=r);table.openCreateForm();table.formData['name']='Nueva';
    const pending=table.saveRow();expect(table.pending).toBeTrue();expect(table.tableData.length).toBe(1);expect(table.isFormOpen).toBeTrue();
    resolve();await pending;expect(table.isFormOpen).toBeFalse();expect(table.pending).toBeFalse();
  });
  it('preserva la escritura decimal y envía el peso como número al guardar', async () => {
    table.columns = [{key: 'weight', label: 'Peso', type: 'number'}];
    const save = jasmine.createSpy().and.resolveTo();
    table.saveAction = save;
    table.openCreateForm();
    table.formData['weight'] = '4,1.5';
    await table.saveRow();
    expect(save).not.toHaveBeenCalled();
    expect(table.formData['weight']).toBe('4,1.5');
    table.formData['weight'] = '4,15';
    await table.saveRow();
    expect(save).toHaveBeenCalledOnceWith({weight: 4.15}, 'create');
  });
  it('valida selectores requeridos antes de guardar',async()=>{
    table.columns=[{key:'client',label:'Cliente',options:[{label:'Selecciona',value:''}]}];const save=jasmine.createSpy().and.resolveTo();table.saveAction=save;table.openCreateForm();await table.saveRow();expect(save).not.toHaveBeenCalled();expect(table.formError).toContain('Cliente');
  });
  it('mantiene el contrato de eventos de tablas antiguas',async()=>{
    const emit=spyOn(table.rowCreated,'emit');table.openCreateForm();table.formData['name']='Nueva';await table.saveRow();expect(emit).toHaveBeenCalled();expect(table.isFormOpen).toBeFalse();
  });
  it('emite página y búsqueda al servidor sin filtrar solo filas locales',()=>{
    table.serverTotal=25;table.searchKey='name';table.itemsPerPage=5;const emit=spyOn(table.queryChanged,'emit');table.onSearch("O'Connor");expect(emit).toHaveBeenCalledWith({search:"O'Connor",page:1,size:5});expect(table.currentItems.length).toBe(1);expect(table.totalPages).toBe(5);
  });
});

describe('PersonalizedTable: tarjetas móviles', () => {
  it('muestra el nombre una vez y distingue las etiquetas de los valores', () => {
    const fixture = TestBed.createComponent(PersonalizedTable);
    fixture.componentInstance.allowCreate = false;
    fixture.componentInstance.columns = [
      { key: 'name', label: 'Nombre' },
      { key: 'description', label: 'Descripción' },
      { key: 'base_price', label: 'Precio base (S/)' },
    ];
    fixture.componentInstance.tableData = [{ name: 'Baño canino', description: 'Baño y secado', base_price: 45 }];
    fixture.detectChanges();

    const card = (fixture.nativeElement as HTMLElement).querySelector('article');
    expect(card?.querySelector('h3')?.textContent?.trim()).toBe('Baño canino');
    expect(Array.from(card?.querySelectorAll('dt') ?? []).map(label => label.textContent?.trim()))
      .toEqual(['Descripción', 'Precio base (S/)']);
    expect(Array.from(card?.querySelectorAll('dd') ?? []).map(value => value.textContent?.trim()))
      .toEqual(['Baño y secado', '45']);
  });

  it('usa el nombre del cliente como título aunque el perfil relacionado sea la primera columna', () => {
    const fixture = TestBed.createComponent(PersonalizedTable);
    fixture.componentInstance.allowCreate = false;
    fixture.componentInstance.columns = [
      { key: 'profile_id', label: 'Perfil relacionado', options: [{ value: 'p1', label: 'Cuenta vinculada' }] },
      { key: 'first_name', label: 'Nombre' },
      { key: 'last_name', label: 'Apellido' },
    ];
    fixture.componentInstance.tableData = [{ profile_id: 'p1', first_name: 'Lucía', last_name: 'Herrera' }];
    fixture.detectChanges();

    const card = (fixture.nativeElement as HTMLElement).querySelector('article');
    expect(card?.querySelector('h3')?.textContent?.trim()).toBe('Lucía');
    expect(Array.from(card?.querySelectorAll('dt') ?? []).map(label => label.textContent?.trim()))
      .toEqual(['Perfil relacionado', 'Apellido']);
  });
});

describe('PersonalizedTable: opciones de radio', () => {
  it('muestra los valores iniciales y permite cambiarlos antes de guardar', async () => {
    const fixture = TestBed.createComponent(PersonalizedTable);
    const table = fixture.componentInstance;
    table.columns = [
      { key: 'name', label: 'Nombre' },
      { key: 'allergies', label: 'Alergias', control: 'radio', options: [{ label: 'No', value: 'false' }, { label: 'Sí', value: 'true' }] },
      { key: 'active', label: 'Estado', control: 'radio', options: [{ label: 'Activo', value: 'true' }, { label: 'Inactivo', value: 'false' }] },
    ];
    const save = jasmine.createSpy().and.resolveTo();
    table.saveAction = save;
    table.openCreateForm();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector<HTMLInputElement>('input[name="allergies"][value="false"]')?.checked).toBeTrue();
    expect(root.querySelector<HTMLInputElement>('input[name="active"][value="true"]')?.checked).toBeTrue();
    root.querySelector<HTMLInputElement>('input[name="allergies"][value="true"]')?.click();
    expect(table.formData['allergies']).toBe('true');
    table.formData['name'] = 'Luna';
    await table.saveRow();
    expect(save).toHaveBeenCalledWith(jasmine.objectContaining({ allergies: 'true', active: 'true' }), 'create');
  });

  it('marca el valor booleano existente al editar', () => {
    const fixture = TestBed.createComponent(PersonalizedTable);
    const table = fixture.componentInstance;
    table.columns = [{ key: 'bites', label: 'Muerde', control: 'radio', options: [{ label: 'No', value: 'false' }, { label: 'Sí', value: 'true' }] }];
    const row = { bites: true };
    table.tableData = [row];
    table.openEditForm(row);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[name="bites"][value="true"]')?.checked).toBeTrue();
  });
});

describe('PersonalizedTable: formulario largo', () => {
  it('mantiene las acciones visibles y permite llegar al último campo sin taparlo', () => {
    const fixture = TestBed.createComponent(PersonalizedTable);
    const table = fixture.componentInstance;
    table.columns = Array.from({ length: 24 }, (_, index) => ({ key: `field_${index}`, label: `Campo ${index}` }));
    table.openCreateForm();
    fixture.detectChanges();

    const modal = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('app-modal .modal > .relative');
    expect(modal).not.toBeNull();
    expect(modal?.clientHeight).toBeLessThan(window.innerHeight);
    if (modal) {
      expect(modal.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
      expect(modal.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
      const fields = modal.querySelector<HTMLElement>('form > div:first-of-type');
      const footer = modal.querySelector<HTMLElement>('form > div:last-child');
      const saveButton = modal.querySelector<HTMLButtonElement>('button[type="submit"]');
      const cancelButton = Array.from(modal.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Cancelar');
      expect(fields?.scrollHeight).toBeGreaterThan(fields?.clientHeight ?? 0);
      expect(saveButton?.getBoundingClientRect().bottom).toBeLessThanOrEqual(modal.getBoundingClientRect().bottom);
      expect(cancelButton?.getBoundingClientRect().bottom).toBeLessThanOrEqual(modal.getBoundingClientRect().bottom);
      if (fields) {
        fields.scrollTop = fields.scrollHeight;
        expect(fields.scrollTop).toBeGreaterThan(0);
      }
      const lastField = Array.from(fields?.querySelectorAll<HTMLInputElement>('input') ?? []).at(-1);
      expect(lastField?.getBoundingClientRect().bottom).toBeLessThanOrEqual(footer?.getBoundingClientRect().top ?? 0);
      expect(saveButton?.textContent?.trim()).toBe('Guardar');
      expect(saveButton?.getBoundingClientRect().bottom).toBeLessThanOrEqual(modal.getBoundingClientRect().bottom);
    }
  });
  it('mantiene el foco en el diálogo de edición y lo devuelve al cerrar', async () => {
    const f = TestBed.createComponent(PersonalizedTable);
    const view = f.componentInstance;
    view.columns = [{key: 'name', label: 'Nombre'}];
    view.editTitle = 'Editar mascota';
    view.tableData = [{id:'test', name:'Luna'}];
    f.detectChanges();
    const origin = f.nativeElement.querySelector('input[name=search]');
    origin.focus();
    f.nativeElement.querySelector('article button').click();
    f.detectChanges(); TestBed.tick(); await f.whenStable();
    const dialog = f.nativeElement.querySelector('[role=dialog]');
    expect(dialog.getAttribute('aria-label')).toBe('Editar mascota');
    expect(dialog.contains(document.activeElement)).toBeTrue();
    dialog.querySelector('[aria-label="Cerrar formulario"]').click();
    f.detectChanges(); await f.whenStable();
    expect(document.activeElement).toBe(origin);
  });
  it('mantiene la página y la búsqueda al elegir una tarjeta de tablet', () => {
    const f = TestBed.createComponent(PersonalizedTable);
    const view = f.componentInstance;
    view.cardsOnTablet = true;
    view.columns = [{key:'name', label:'Nombre'}];
    view.tableData = [{id:'pet-11', name:'Luna'}];
    view.searchTerm = 'Lun';
    view.serverTotal = 11;
    view.currentPage = 2;
    f.detectChanges();
    f.nativeElement.querySelector('article button').click();
    expect(view.formData['id']).toBe('pet-11');
    expect(view.currentPage).toBe(2);
    expect(view.searchTerm).toBe('Lun');
  });
  it('identifica las flechas y respeta los límites con varias páginas', () => {
    const f = TestBed.createComponent(PersonalizedTable);
    const view = f.componentInstance;
    view.serverTotal = 204;
    f.detectChanges();
    const nav = f.nativeElement.querySelector('nav[aria-label="Paginación de registros"]');
    const [prev, next] = nav.querySelectorAll('app-button button');
    expect(prev.disabled).toBeTrue();
    expect(prev.textContent.trim()).toBe('Anterior');
    expect(next.textContent.trim()).toBe('Siguiente');
    next.click(); f.detectChanges();
    expect(view.currentPage).toBe(2);
    expect(prev.disabled).toBeFalse();
    nav.querySelector('[aria-label="Página 21"]').click(); f.detectChanges();
    expect(next.disabled).toBeTrue();
    expect(nav.querySelector('[aria-live]').textContent).toContain('21 de 21');
  });
});
