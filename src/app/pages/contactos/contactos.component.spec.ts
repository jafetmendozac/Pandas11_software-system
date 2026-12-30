import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { ContactCandidate, ContactQueueService } from '../../shared/services/contact-queue.service';
import { ContactosComponent } from './contactos.component';

const row: ContactCandidate = {
  client_id: 'client-1', appointment_id: 'appointment-1', kind: 'APPOINTMENT_REMINDER',
  due_at: '2026-10-30T15:00:00Z', client_name: 'María Pérez', pet_names: 'Max',
  phone: '999888777', whatsapp: '999888777', whatsapp_allowed: false, attempted: false,
};

describe('Lista por contactar', () => {
  let list: jasmine.Spy;
  let record: jasmine.Spy;
  let consent: jasmine.Spy;
  let permissions: string[];

  beforeEach(() => {
    permissions = ['contacts.read', 'contacts.record'];
    list = jasmine.createSpy('list').and.resolveTo({ rows: [{ ...row }], total: 1, today: '2026-10-29' });
    record = jasmine.createSpy('record').and.resolveTo(undefined);
    consent = jasmine.createSpy('consent').and.resolveTo(undefined);
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      { provide: AuthorizationService, useValue: {
        validatedUserId: 'contacto-test',
        has: (code: string) => permissions.includes(code),
        hasInSelectedRole: (code: string) => permissions.includes(code),
      } },
      { provide: ContactQueueService, useValue: { list, record, consent } },
    ] });
  });

  it('muestra candidatos reales y no ofrece WhatsApp sin consentimiento verificable', async () => {
    const fixture = TestBed.createComponent(ContactosComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(list).toHaveBeenCalledOnceWith(null, '', 1);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('María Pérez');
    component.choose(row); fixture.detectChanges();
    expect(component.whatsappUrl(row)).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('a[href^="https://wa.me/"]')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Registrar consentimiento');
  });

  const storageKey = 'pandas11:contacto:contacto-test:APPOINTMENT_REMINDER:appointment-1';
  afterEach(() => sessionStorage.removeItem(storageKey));

  it('recupera Sin respuesta tras recargar sin guardar números ni repetir el contacto', async () => {
    const first = TestBed.createComponent(ContactosComponent).componentInstance;
    first.choose({...row, whatsapp_allowed:true});
    first.result = 'NO_ANSWER';
    first.note = 'Revisar por la tarde';
    record.and.rejectWith(new Error('Red'));
    await first.saveAttempt();
    expect(sessionStorage.getItem(storageKey)).not.toContain(row.phone!);
    const fixture = TestBed.createComponent(ContactosComponent);
    const recovered = fixture.componentInstance;
    recovered.choose({...row, appointment_id:'otra'});
    expect(recovered.pendingRequest).toBeNull();
    recovered.choose(row);
    fixture.detectChanges();
    expect(recovered.result).toBe('NO_ANSWER');
    expect(recovered.note).toBe(first.note);
    expect(record).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('a[href^="https://wa.me/"]')).toBeNull();
    record.and.resolveTo(undefined);
    await recovered.saveAttempt();
    expect(record.calls.argsFor(1)).toEqual(record.calls.argsFor(0));
    expect(sessionStorage.getItem(storageKey)).toBeNull();
  });

  it('reintenta una respuesta incierta con el mismo identificador', async () => {
    const fixture = TestBed.createComponent(ContactosComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const component = fixture.componentInstance;
    component.choose(row);
    component.channel = 'PHONE';
    component.result = 'CONTACTED';
    record.and.returnValues(Promise.reject(new Error('Sin conexión')), Promise.resolve(undefined));
    await component.saveAttempt();
    const first = record.calls.first().args[0].requestId;
    expect(component.pendingRequest).toBe(first);
    await component.saveAttempt();
    expect(record.calls.mostRecent().args[0].requestId).toBe(first);
    expect(component.pendingRequest).toBeNull();
  });

  it('forma un enlace peruano solo cuando WhatsApp está autorizado', async () => {
    const fixture = TestBed.createComponent(ContactosComponent);
    fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.componentInstance.whatsappUrl({ ...row, whatsapp_allowed: true })).toBe('https://wa.me/51999888777');
  });

  it('explica la lista vacía y distingue una función de base de datos ausente', async () => {
    list.and.resolveTo({ rows: [], total: 0, today: '2026-11-25' });
    const fixture = TestBed.createComponent(ContactosComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('La lista no incluye todos los clientes');
    list.and.rejectWith({ code: 'PGRST202' });
    await fixture.componentInstance.load(); fixture.detectChanges();
    const content = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(content).toContain('La función de contactos no está disponible');
    expect(content).not.toContain('No hay contactos pendientes con estos filtros');
  });

  it('abre un panel con resultado sin seleccionar y conserva el consentimiento como opción avanzada', async () => {
    permissions.push('contacts.consent');
    const fixture = TestBed.createComponent(ContactosComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const manage = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
      .find(button => button.textContent?.includes('Gestionar contacto'))!;
    manage.click(); fixture.detectChanges();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('María Pérez');
    expect(dialog?.querySelector('button[aria-pressed="true"]')).toBeNull();
    expect(dialog?.querySelector('#contact-consent-options')).toBeNull();
    expect(dialog?.querySelectorAll('app-custom-select').length).toBe(1);
    expect((fixture.nativeElement as HTMLElement).querySelector('select')).toBeNull();
    expect(record).not.toHaveBeenCalled();
    dialog?.querySelector<HTMLButtonElement>('button[aria-controls="contact-consent-options"]')?.click();
    fixture.detectChanges();
    expect(dialog?.querySelectorAll('app-custom-select').length).toBe(2);
    expect(dialog?.querySelector('select')).toBeNull();
    const channelSelect = dialog?.querySelector<HTMLElement>('app-custom-select');
    channelSelect?.querySelector('button')?.click(); fixture.detectChanges();
    expect(channelSelect?.querySelector('[role="listbox"]')).not.toBeNull();
    channelSelect?.querySelector('button')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]')).not.toBeNull();
    expect(channelSelect?.querySelector('[role="listbox"]')).toBeNull();
    dialog?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges(); await Promise.resolve();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(manage);
  });

  it('permite seleccionar y deseleccionar cada resultado con otro clic', async () => {
    const fixture = TestBed.createComponent(ContactosComponent);
    fixture.detectChanges(); await fixture.whenStable();
    fixture.componentInstance.choose(row); fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const save = [...root.querySelectorAll('button')].find(button => button.textContent?.includes('Guardar resultado'))!;
    expect(save.disabled).toBeTrue();
    for (const label of ['Contactado', 'Sin respuesta', 'Omitir este contacto']) {
      const option = [...root.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')]
        .find(button => button.textContent?.trim() === label)!;
      option.click(); fixture.detectChanges();
      expect(option.getAttribute('aria-pressed')).toBe('true');
      expect(save.disabled).toBeFalse();
      option.click(); fixture.detectChanges();
      expect(option.getAttribute('aria-pressed')).toBe('false');
      expect(save.disabled).toBeTrue();
    }
    expect(record).not.toHaveBeenCalled();
  });

  it('usa los selectores personalizados para filtro, canal y origen', async () => {
    permissions.push('contacts.consent');
    const fixture = TestBed.createComponent(ContactosComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const filter = root.querySelector<HTMLElement>('app-custom-select')!;
    filter.querySelector('button')!.click(); fixture.detectChanges();
    [...filter.querySelectorAll<HTMLButtonElement>('[role="option"]')]
      .find(option => option.textContent?.trim() === 'Seguimiento')!.click(); fixture.detectChanges();
    expect(fixture.componentInstance.kind).toBe('FOLLOW_UP');
    const manage = [...root.querySelectorAll('button')]
      .find(button => button.textContent?.includes('Gestionar contacto'))!;
    manage.click(); fixture.detectChanges();
    const panel = root.querySelector<HTMLElement>('[role="dialog"]')!;
    const channel = panel.querySelector<HTMLElement>('app-custom-select')!;
    channel.querySelector('button')!.click(); fixture.detectChanges();
    [...channel.querySelectorAll<HTMLButtonElement>('[role="option"]')]
      .find(option => option.textContent?.trim() === 'Llamada telefónica')!.click(); fixture.detectChanges();
    expect(fixture.componentInstance.channel).toBe('PHONE');
    panel.querySelector<HTMLButtonElement>('button[aria-controls="contact-consent-options"]')!.click(); fixture.detectChanges();
    const source = panel.querySelectorAll<HTMLElement>('app-custom-select')[1];
    source.querySelector('button')!.click(); fixture.detectChanges();
    [...source.querySelectorAll<HTMLButtonElement>('[role="option"]')]
      .find(option => option.textContent?.trim() === 'Declaración escrita')!.click(); fixture.detectChanges();
    expect(fixture.componentInstance.source).toBe('WRITTEN');
    expect(root.querySelector('select')).toBeNull();
  });
  it('retira WhatsApp de todas las citas del cliente al revocar aunque falle la recarga', async () => {
    permissions.push('contacts.consent');
    const allowed = { ...row, whatsapp_allowed: true };
    list.and.resolveTo({ rows: [allowed, { ...allowed, appointment_id: 'otra' },
      { ...allowed, client_id: 'otro', appointment_id: 'tercera' }], total: 3, today: '2026-10-29' });
    const fixture = TestBed.createComponent(ContactosComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const component = fixture.componentInstance;
    component.choose(allowed); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href^="https://wa.me/"]')).not.toBeNull();
    list.and.rejectWith(new Error('Sin conexión'));
    await component.saveConsent(false); fixture.detectChanges();
    expect(component.rows().map(item => item.whatsapp_allowed)).toEqual([false, false, true]);
    expect(component.channel).toBe('PHONE');
    expect(fixture.nativeElement.querySelector('a[href^="https://wa.me/"]')).toBeNull();
    expect(component.error()).toContain('Sin conexión');
  });
  it('libera el panel si otra persona ya cerró el contacto, incluso si falla la recarga', async () => {
    const fixture = TestBed.createComponent(ContactosComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const component = fixture.componentInstance;
    component.choose(row); component.result = 'CONTACTED'; component.note = 'Llamada';
    record.and.rejectWith({code:'23505', message:'Contacto ya cerrado'});
    list.and.rejectWith(new Error('Sin conexión'));
    await component.saveAttempt();
    expect(component.pendingRequest).toBeNull();
    expect(component.note).toBe('Llamada');
    expect(component.error()).toContain('Contacto ya cerrado');
    expect(component.error()).not.toContain('Reintenta este mismo registro');
    component.closePanel(); expect(component.selected).toBeNull();
    expect(record).toHaveBeenCalledTimes(1);
  });
  it('bloquea WhatsApp desde la solicitud de revocación hasta volver a consultar el consentimiento', async () => {
    permissions.push('contacts.consent');
    const allowed = {...row, whatsapp_allowed: true};
    list.and.resolveTo({rows:[allowed], total:1, today:'2026-10-29'});
    const fixture = TestBed.createComponent(ContactosComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const component = fixture.componentInstance;
    component.choose(allowed);
    consent.and.rejectWith(new Error('Conexión interrumpida'));
    const result = component.saveConsent(false);
    expect(component.whatsappUrl(component.selected!)).toBeNull();
    await result; fixture.detectChanges();
    expect(component.rows()[0].whatsapp_allowed).toBeFalse();
    expect(fixture.nativeElement.querySelector('a[href^="https://wa.me/"]')).toBeNull();
    expect(component.error()).toContain('revocación');
    await component.load();
    expect(component.selected?.whatsapp_allowed).toBeTrue();
  });
  it('cierra un intento confirmado sin respuesta aunque falle la actualización de la lista', async () => {
    const fixture = TestBed.createComponent(ContactosComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const c = fixture.componentInstance;
    c.choose(row); c.result = 'NO_ANSWER'; c.note = 'Primer intento';
    list.and.rejectWith(new Error('Sin red'));
    await c.saveAttempt(); fixture.detectChanges();
    expect(c.success()).toBe('Intento registrado.');
    expect(c.error()).toContain('Buscar');
    expect(c.result).toBe(''); expect(c.selected).toBeNull();
    await c.saveAttempt(); expect(record).toHaveBeenCalledTimes(1);
    list.and.resolveTo({rows:[{...row,attempted:true}], total:1, today:'2026-10-29'});
    await c.load(); c.choose(c.rows()[0]);
    expect(c.note).toBe(''); expect(c.result).toBe('');
  });
});
