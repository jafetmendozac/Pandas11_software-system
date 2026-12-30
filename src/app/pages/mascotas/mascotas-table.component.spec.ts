import { ActivatedRoute } from '@angular/router';
import { By } from '@angular/platform-browser';
import { PersonalizedTable } from '../../shared/components/tables/basic-tables/personalize-table/personalized-table.component';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Router } from '@angular/router';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { ClientesService } from '../../shared/services/clientes.service';
import { MascotasService } from '../../shared/services/mascotas.service';
import { PetBreedsService } from '../../shared/services/pet-breeds.service';
import { MascotasTableComponent } from './mascotas-table.component';

describe('MascotasTableComponent: formulario', () => {
  it('valida antes de crear una raza y reutiliza su UUID si falla el alta posterior', async () => {
    const breed = jasmine.createSpy().and.resolveTo({id:'raza-1', name:'Nueva Raza'});
    const create = jasmine.createSpy().and.rejectWith(new Error('Falló el alta'));
    TestBed.configureTestingModule({providers:[
      provideRouter([]),
      {provide: AuthorizationService, useValue: {has: () => true}},
      {provide: ClientesService, useValue: {getAll: async () => []}},
      {provide: PetBreedsService, useValue: {create:breed, getAll: async () => []}},
      {provide: MascotasService, useValue: {create, search:async () => ({rows:[], total:0})}},
    ]});
    const component = TestBed.createComponent(MascotasTableComponent).componentInstance;
    await component.ngOnInit();
    const row = {name:'Luna', client_id:'c', breed_id:'', breed_custom_name:'Nueva Raza'};
    await expectAsync(component.savePet({...row, weight_kg:-1}, 'create')).toBeRejectedWithError('El peso debe ser positivo.');
    expect(breed).not.toHaveBeenCalled();
    await expectAsync(component.savePet({...row}, 'create')).toBeRejectedWithError('Falló el alta');
    create.and.resolveTo(undefined);
    await component.savePet({...row, breed_custom_name:' NUEVA raza '}, 'create');
    expect(breed).toHaveBeenCalledTimes(1);
    expect(create.calls.mostRecent().args[0].breed_id).toBe('raza-1');
  });

  it('mantiene la lista y solo desbloquea los formularios cuyas opciones se recuperan', async () => {
    const clients = jasmine.createSpy().and.rejectWith(new Error('Red'));
    const breeds = jasmine.createSpy().and.rejectWith(new Error('Red'));
    const search = jasmine.createSpy().and.resolveTo({rows:[{id:'1',name:'Luna',client_id:'interno',client_name:'Ana'}],total:1});
    TestBed.configureTestingModule({providers:[
      provideRouter([]),
      {provide: AuthorizationService, useValue:{has: () => true}},
      {provide: ClientesService, useValue:{getAll:clients}},
      {provide: PetBreedsService, useValue:{getAll:breeds}},
      {provide: MascotasService, useValue:{search}},
    ]});
    const fixture = TestBed.createComponent(MascotasTableComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const table: PersonalizedTable = fixture.debugElement.query(By.directive(PersonalizedTable)).componentInstance;
    expect(fixture.nativeElement.textContent).toContain('cargar los clientes');
    expect(fixture.nativeElement.textContent).toContain('cargar las razas');
    expect(fixture.nativeElement.textContent).not.toContain('interno');
    expect(table.allowEdit).toBeFalse();
    expect(table.allowCreate).toBeFalse();
    breeds.and.resolveTo([]);
    await fixture.componentInstance.retryOptions(); fixture.detectChanges();
    expect(table.allowEdit).toBeTrue();
    expect(table.allowCreate).toBeFalse();
    clients.and.resolveTo([{id:'interno',first_name:'Ana'}]);
    await fixture.componentInstance.retryOptions(); fixture.detectChanges();
    expect(table.allowCreate).toBeTrue();
    expect(search).toHaveBeenCalledTimes(1);
    expect(breeds).toHaveBeenCalledTimes(2);
  });

  it('muestra una sola raza y los tres campos booleanos como radio', async () => {
    const pets = { search: jasmine.createSpy().and.resolveTo({ rows: [], total: 0 }) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthorizationService, useValue: { has: () => true } },
        { provide: ClientesService, useValue: { getAll: async () => [] } },
        { provide: PetBreedsService, useValue: { getAll: async () => [{ id: 'breed-1', name: 'Pomerania' }] } },
        { provide: MascotasService, useValue: pets },
      ],
    });
    const fixture = TestBed.createComponent(MascotasTableComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const columns = fixture.componentInstance.columns;
    expect(columns.filter(column => column.label === 'Raza').map(column => column.key)).toEqual(['breed_id']);
    expect(columns.find(column => column.key === 'breed_id')?.options?.[1]).toEqual({ label: 'Pomerania', value: 'breed-1' });
    expect(columns.filter(column => column.control === 'radio').map(column => column.key))
      .toEqual(['allergies', 'bites', 'active']);
    expect(pets.search).toHaveBeenCalledWith({ search: '', page: 1, size: 10 }, false);
  });

  it('mantiene la mascota, el dueño y la acción de editar en la misma tarjeta', async () => {
    const row = {id:'pet',name:'Luna',client_id:'c',client_name:'Ana Prueba',breed_name:'Pastor alemán',client_notes:'Solo por la tarde'};
    TestBed.configureTestingModule({providers:[
      provideRouter([]),
      {provide: AuthorizationService, useValue:{has: () => true}},
      {provide: ClientesService, useValue:{getAll:async () => []}},
      {provide: PetBreedsService, useValue:{getAll:async () => []}},
      {provide: MascotasService, useValue:{search:async () => ({rows:[row],total:1})}},
    ]});
    const fixture = TestBed.createComponent(MascotasTableComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const table: PersonalizedTable = fixture.debugElement.query(By.directive(PersonalizedTable)).componentInstance;
    const card = fixture.nativeElement.querySelector('article') as HTMLElement;
    expect(card.querySelector('h3')?.textContent?.trim()).toBe(row.name);
    expect(card.textContent).toContain(row.client_name);
    expect(card.textContent).toContain(row.client_notes);
    const edit = [...card.querySelectorAll('button')].find(button => button.textContent.trim() === 'Editar')!;
    edit.click();
    expect(table.formData['id']).toBe(row.id);
  });

  it('abre una ficha navegable y conserva el contexto del listado', async () => {
    const pets = { search: jasmine.createSpy().and.resolveTo({ rows: [], total: 0 }) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthorizationService, useValue: { has: () => true } },
        { provide: ClientesService, useValue: { getAll: async () => [] } },
        { provide: PetBreedsService, useValue: { getAll: async () => [] } },
        { provide: MascotasService, useValue: pets },
      ],
    });
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(MascotasTableComponent);
    fixture.componentInstance.query = { search: 'Luna', page: 2, size: 20 };
    fixture.componentInstance.selectPet({ id: 'pet-1' });

    expect(navigate).toHaveBeenCalledWith(['/mascotas', 'pet-1'], { queryParams: { q: 'Luna', page: 2, size: 20, archived: undefined } });
  });
  it('descarta filas y total al cambiar de filtro y conserva la consulta para reintentar', async () => {
    const search = jasmine.createSpy().and.resolveTo({rows:[{id:'anterior'}], total:31});
    TestBed.configureTestingModule({providers:[
      provideRouter([]),
      {provide: AuthorizationService, useValue:{has: () => true}},
      {provide: ClientesService, useValue:{getAll:async () => []}},
      {provide: PetBreedsService, useValue:{getAll:async () => []}},
      {provide: MascotasService, useValue:{search}},
    ]});
    const fixture = TestBed.createComponent(MascotasTableComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const table: PersonalizedTable = fixture.debugElement.query(By.directive(PersonalizedTable)).componentInstance;
    expect(table.currentItems.length).toBe(1);
    search.and.rejectWith(new Error('Sin red'));
    table.onSearch('Nuevo');
    expect(fixture.componentInstance.tableData).toEqual([]);
    await fixture.whenStable(); fixture.detectChanges();
    expect(table.currentItems).toEqual([]);
    expect(table.serverTotal).toBe(0);
    expect(table.allowEdit).toBeFalse();
    expect(table.allowDelete).toBeFalse();
    expect(table.searchTerm).toBe('Nuevo');
    search.and.resolveTo({rows:[{id:'nuevo'}],total:1});
    fixture.nativeElement.querySelector('[role="alert"] button').click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(table.currentItems[0]['id']).toBe('nuevo');
    expect(table.allowEdit).toBeTrue();
    expect(search.calls.mostRecent().args[0]).toEqual({search:'Nuevo',page:1,size:10});
  });
  it('retira las filas archivadas antes de habilitar edición aunque falle la carga de activos', async () => {
    const search = jasmine.createSpy().and.resolveTo({rows:[{id:'archivado'}], total:1});
    TestBed.configureTestingModule({providers:[
      provideRouter([]),
      {provide: AuthorizationService, useValue: {has: () => true}},
      {provide: ClientesService, useValue: {getAll: async () => []}},
      {provide: PetBreedsService, useValue: {getAll: async () => []}},
      {provide: MascotasService, useValue: {search}},
    ]});
    const component = TestBed.createComponent(MascotasTableComponent).componentInstance;
    await component.toggleArchive();
    expect(component.tableData.length).toBe(1);
    search.and.rejectWith(new Error('Sin conexión'));
    const pending = component.toggleArchive();
    expect(component.tableData).toEqual([]);
    await pending;
    expect(component.archived).toBeFalse();
    expect(component.total).toBe(0);
    expect(component.errorMessage).toContain('Sin conexión');
  });
  it('restaura búsqueda, página y tamaño de la ruta y los conserva al avanzar', async () => {
    const search = jasmine.createSpy().and.resolveTo({rows:[], total:51});
    TestBed.configureTestingModule({providers:[
      provideRouter([]),
      {provide: AuthorizationService, useValue: {has: () => true}},
      {provide: ClientesService, useValue: {getAll: async () => []}},
      {provide: PetBreedsService, useValue: {getAll: async () => []}},
      {provide: MascotasService, useValue: {search}},
    ]});
    spyOn(TestBed.inject(ActivatedRoute).snapshot.queryParamMap,'get').and.callFake(
      key => key === 'q' ? 'Prueba' : key === 'page' ? '2' : key === 'size' ? '20' : key === 'archived' ? '1' : null);
    const fixture = TestBed.createComponent(MascotasTableComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const table: PersonalizedTable = fixture.debugElement.query(By.directive(PersonalizedTable)).componentInstance;
    expect(table.searchTerm).toBe('Prueba');
    expect(table.currentPage).toBe(2);
    expect(table.itemsPerPage).toBe(20);
    expect(table.firstItemIndex).toBe(21);
    expect(search).toHaveBeenCalledWith({search:'Prueba',page:2,size:20},true);
    table.goToPage(3);
    expect(search).toHaveBeenCalledWith({search:'Prueba',page:3,size:20},true);
  });
});
