import { TestBed } from '@angular/core/testing';
import { RecordDetailsComponent } from './record-details.component';
import { RecordsService } from '../../../services/records.service';
import { AuthorizationService } from '../../../services/authorization.service';

describe('RecordDetailsComponent: separación de información', () => {
  let records: { saveDeworming: jasmine.Spy; dewormings: jasmine.Spy; note: jasmine.Spy; saveNote: jasmine.Spy };
  let permissions: string[];
  beforeEach(() => {
    permissions = [];
    records = {
      saveDeworming: jasmine.createSpy().and.resolveTo(),
      dewormings: jasmine.createSpy().and.resolveTo([]),
      note: jasmine.createSpy().and.resolveTo({ notes: 'Detalle reservado', updated_by: 'owner', updated_at: '2026-10-17' }),
      saveNote: jasmine.createSpy().and.resolveTo(),
    };
    TestBed.configureTestingModule({ imports: [RecordDetailsComponent], providers: [
      { provide: RecordsService, useValue: records },
      { provide: AuthorizationService, useValue: { has: (permission: string) => permissions.includes(permission) } },
    ] });
  });
  it('cliente consulta desparasitaciones y observaciones sin solicitar notas internas', async () => {
    const fixture = TestBed.createComponent(RecordDetailsComponent);
    fixture.componentRef.setInput('pet', { id: 'pet', name: 'Toby', client_notes: 'Visible', allergies: true });
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(records.dewormings).toHaveBeenCalledWith('pet');
    expect(records.note).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Visible');
    expect(fixture.nativeElement.textContent).not.toContain('Detalle reservado');
    expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
  });
  it('filtra desparasitaciones por producto o tratamiento y recupera las filas al limpiar', async () => {
    records.dewormings.and.resolveTo([
      {id:'1',treatment:'Marca Luna',applied_on:'2026-12-01'},
      {id:'2',treatment:'Marca Max',applied_on:'2026-12-02'},
    ]);
    const fixture = TestBed.createComponent(RecordDetailsComponent);
    fixture.componentRef.setInput('pet', {id:'pet'});
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); await fixture.whenStable();
    const table: HTMLElement = fixture.nativeElement.querySelector('app-personalized-table');
    const input = table.querySelector<HTMLInputElement>('input[name="search"]')!;
    const search = (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    search('  mAX ');
    expect(table.textContent).toContain('Marca Max');
    expect(table.textContent).not.toContain('Marca Luna');
    search('sin coincidencias');
    expect(table.textContent).not.toContain('Marca Max');
    search('');
    expect(table.textContent).toContain('Marca Luna');
    expect(table.textContent).toContain('Marca Max');
    expect(records.dewormings).toHaveBeenCalledTimes(1);
  });
  it('personal de consulta ve notas pero no puede editarlas', async () => {
    permissions = ['internal.read'];
    const fixture = TestBed.createComponent(RecordDetailsComponent);
    fixture.componentRef.setInput('client', { id: 'client', first_name: 'María' });
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(records.note).toHaveBeenCalledWith('client', 'client');
    expect(fixture.nativeElement.querySelector('textarea').readOnly).toBeTrue();
    await fixture.componentInstance.saveNotes();
    expect(records.saveNote).not.toHaveBeenCalled();
  });
  it('archivo mantiene solo lectura aunque el usuario tenga permiso de escritura', async () => {
    permissions = ['internal.read', 'internal.manage'];
    const fixture = TestBed.createComponent(RecordDetailsComponent);
    fixture.componentRef.setInput('client', { id: 'client', first_name: 'María' });
    fixture.componentRef.setInput('archived', true);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    await fixture.componentInstance.saveNotes();
    expect(records.saveNote).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('textarea').readOnly).toBeTrue();
  });
  it('conserva la nota existente y bloquea el alta si falla la primera consulta del historial', async () => {
    permissions = ['internal.read', 'internal.manage', 'dewormings.manage'];
    records.dewormings.and.rejectWith(new Error('Sin respuesta'));
    const fixture = TestBed.createComponent(RecordDetailsComponent);
    fixture.componentRef.setInput('pet', {id:'pet'});
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const c = fixture.componentInstance;
    // ngModel escribe en el textarea después de crear la sección de notas.
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('textarea').value).toBe('Detalle reservado');
    expect(fixture.nativeElement.querySelector('app-personalized-table')).toBeNull();
    expect(c.historyError).not.toContain('guardada');
    await expectAsync(c.saveDeworming({}, 'create')).toBeRejected();
    expect(records.saveDeworming).not.toHaveBeenCalled();
    c.notes = 'Nueva nota';
    records.dewormings.and.resolveTo([]);
    await c.refreshDewormings();
    await c.saveNotes();
    expect(records.saveNote).toHaveBeenCalledOnceWith('pet','pet','Nueva nota',true);
    expect(records.note).toHaveBeenCalledTimes(1);
  });
  it('mantiene el historial y evita insertar una nota antes de poder leerla', async () => {
    permissions = ['internal.read', 'internal.manage'];
    records.note.and.rejectWith(new Error('Sin respuesta'));
    const fixture = TestBed.createComponent(RecordDetailsComponent);
    fixture.componentRef.setInput('pet', {id:'pet'});
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const c = fixture.componentInstance;
    expect(fixture.nativeElement.querySelector('app-personalized-table')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
    await c.saveNotes();
    expect(records.saveNote).not.toHaveBeenCalled();
    records.note.and.resolveTo({notes:'Anterior'});
    await c.refreshNotes();
    expect(c.notes).toBe('Anterior');
    expect(records.dewormings).toHaveBeenCalledTimes(1);
    c.notes = 'Corrección'; await c.saveNotes();
    expect(records.saveNote).toHaveBeenCalledOnceWith('pet','pet','Corrección',true);
  });
  it('reintenta solo la lectura cuando una desparasitación ya se guardó', async () => {
    permissions = ['dewormings.manage'];
    const fixture = TestBed.createComponent(RecordDetailsComponent);
    fixture.componentRef.setInput('pet', {id:'pet', name:'Toby'});
    fixture.detectChanges(); await fixture.whenStable();
    const component = fixture.componentInstance;
    const row = {treatment:'Tratamiento', applied_on:'2026-12-01'};
    records.dewormings.and.rejectWith(new Error('Sin conexión'));
    await component.saveDeworming(row, 'create'); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Desparasitación guardada');
    expect(fixture.nativeElement.querySelector('app-personalized-table')).toBeNull();
    await expectAsync(component.saveDeworming(row, 'create')).toBeRejected();
    records.dewormings.and.resolveTo([row]);
    await component.refreshDewormings(); fixture.detectChanges();
    expect(component.dewormings.length).toBe(1);
    expect(component.historyError).toBe('');
    expect(records.saveDeworming).toHaveBeenCalledTimes(1);
  });
  for (const kind of ['client', 'pet'] as const) {
    it('actualiza la primera nota de ' + kind + ' sin depender de una recarga posterior', async () => {
      permissions = ['internal.read', 'internal.manage'];
      records.note.and.resolveTo(null);
      const fixture = TestBed.createComponent(RecordDetailsComponent);
      fixture.componentRef.setInput(kind, {id:'registro'});
      fixture.detectChanges(); await fixture.whenStable();
      const c = fixture.componentInstance;
      records.note.and.rejectWith(new Error('Sin conexión'));
      c.notes = 'Primera'; await c.saveNotes();
      c.notes = 'Segunda'; await c.saveNotes();
      expect(records.saveNote.calls.allArgs()).toEqual([
        [kind, 'registro', 'Primera', false], [kind, 'registro', 'Segunda', true],
      ]);
      expect(records.note).toHaveBeenCalledTimes(1);
      expect(c.error).toBe('');
    });
  }
});
