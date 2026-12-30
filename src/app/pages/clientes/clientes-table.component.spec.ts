import { ActivatedRoute } from '@angular/router';
import { By } from '@angular/platform-browser';
import { PersonalizedTable } from '../../shared/components/tables/basic-tables/personalize-table/personalized-table.component';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { ClientesService } from '../../shared/services/clientes.service';
import { ProfilesService } from '../../shared/services/profiles.service';
import { ClientesTableComponent } from './clientes-table.component';

describe('ClientesTableComponent: ficha por ruta', () => {
  it('conserva el aviso de perfiles y evita editar UUID al fallar las opciones', async () => {
    const getAll = jasmine.createSpy().and.rejectWith(new Error('Sin red'));
    const search = jasmine.createSpy().and.resolveTo({rows:[{id:'1',first_name:'Ana',profile_id:'id-interno'}],total:1});
    TestBed.configureTestingModule({providers:[
      provideRouter([]),
      {provide: AuthorizationService, useValue:{has: () => true}},
      {provide: ProfilesService, useValue:{getAll}},
      {provide: ClientesService, useValue:{search}},
    ]});
    const fixture = TestBed.createComponent(ClientesTableComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const table: PersonalizedTable = fixture.debugElement.query(By.directive(PersonalizedTable)).componentInstance;
    expect(fixture.nativeElement.textContent).toContain('perfiles vinculables');
    expect(fixture.nativeElement.textContent).not.toContain('id-interno');
    expect(table.allowEdit).toBeFalse();
    expect(table.allowCreate).toBeFalse();
    getAll.and.resolveTo([]);
    await fixture.componentInstance.loadProfiles(); fixture.detectChanges();
    expect(table.allowEdit).toBeTrue();
    expect(table.allowCreate).toBeTrue();
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('abre la ficha desde la tarjeta y conserva los permisos de consulta en tablet', async () => {
    const row = {id:'c',first_name:'Lucía',last_name:'Pérez'};
    TestBed.configureTestingModule({providers:[
      provideRouter([]),
      {provide: AuthorizationService, useValue:{has: (p:string) => p === 'clients.read'}},
      {provide: ProfilesService, useValue:{}},
      {provide: ClientesService, useValue:{search:async () => ({rows:[row],total:1})}},
    ]});
    const fixture = TestBed.createComponent(ClientesTableComponent);
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const card = fixture.nativeElement.querySelector('article') as HTMLElement;
    const actions = card.querySelectorAll('button');
    expect(actions.length).toBe(1);
    actions[0].click();
    expect(navigate.calls.mostRecent().args[0]).toEqual(['/clientes', row.id]);
  });

  it('abre la ficha del cliente y conserva el contexto del listado', () => {
    TestBed.configureTestingModule({
      imports: [ClientesTableComponent],
      providers: [
        provideRouter([]),
        { provide: AuthorizationService, useValue: { has: () => true } },
        { provide: ClientesService, useValue: { search: jasmine.createSpy(), own: jasmine.createSpy() } },
        { provide: ProfilesService, useValue: { getAll: jasmine.createSpy() } },
      ],
    });
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(ClientesTableComponent);
    fixture.componentInstance.query = { search: 'Lucía', page: 2, size: 20 };
    fixture.componentInstance.openPets({ id: 'client-1' });

    expect(navigate).toHaveBeenCalledWith(['/clientes', 'client-1'], { queryParams: { q: 'Lucía', page: 2, size: 20, archived: undefined } });
  });
  it('descarta filas y total al cambiar de filtro y conserva la consulta para reintentar', async () => {
    const search = jasmine.createSpy().and.resolveTo({rows:[{id:'anterior'}], total:31});
    TestBed.configureTestingModule({providers:[
      provideRouter([]),
      {provide: AuthorizationService, useValue:{has: () => true}},
      {provide: ProfilesService, useValue:{getAll:async () => []}},
      {provide: ClientesService, useValue:{search}},
    ]});
    const fixture = TestBed.createComponent(ClientesTableComponent);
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
      {provide: ProfilesService, useValue: {getAll: async () => []}},
      {provide: ClientesService, useValue: {search}},
    ]});
    const component = TestBed.createComponent(ClientesTableComponent).componentInstance;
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
      {provide: ProfilesService, useValue: {getAll: async () => []}},
      {provide: ClientesService, useValue: {search}},
    ]});
    spyOn(TestBed.inject(ActivatedRoute).snapshot.queryParamMap,'get').and.callFake(
      key => key === 'q' ? 'Prueba' : key === 'page' ? '2' : key === 'size' ? '20' : key === 'archived' ? '1' : null);
    const fixture = TestBed.createComponent(ClientesTableComponent);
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
