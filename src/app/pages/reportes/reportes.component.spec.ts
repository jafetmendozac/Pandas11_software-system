import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReportesComponent } from './reportes.component';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { MonthlyReportsService } from '../../shared/services/monthly-reports.service';
import { MonthlyReports } from '../../shared/services/monthly-reports.models';

describe('Reportes sin actividad', () => {
  const role = signal<{ code: string; permissions: string[] } | null>({ code: 'OWNER', permissions: ['analytics.read'] });
  const data: MonthlyReports = {
    timezone: 'America/Lima', from: '', to: '', rows: [],
  };
  let get: jasmine.Spy;

  beforeEach(() => {
    role.set({ code: 'OWNER', permissions: ['analytics.read'] });
    get = jasmine.createSpy('get').and.callFake(async (from: string, to: string) => ({
      ...data, from, to,
      rows: [{ month: to, service_collections: '0.00', product_collections: '0.00',
        total_collections: '0.00', completed_appointments: 0, previous_clients: 0,
        returning_clients: 0, retention_rate: null }],
    }));
    TestBed.configureTestingModule({
      imports: [ReportesComponent],
      providers: [
        { provide: AuthorizationService, useValue: { selectedRole: role } },
        { provide: MonthlyReportsService, useValue: { get } },
      ],
    });
  });

  it('explica el intervalo vacío y conserva las descargas', async () => {
    const fixture = TestBed.createComponent(ReportesComponent);
    fixture.componentInstance.fromMonth.set(fixture.componentInstance.currentMonth);
    fixture.detectChanges();
    await fixture.whenStable(); fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('No hay cobros confirmados ni citas completadas');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('button').length).toBeGreaterThan(2);
  });

  for (const field of ['Desde', 'Hasta']) {
    it(`habilita Consultar al cambiar ${field} durante una carga e ignora la respuesta antigua`, async () => {
      const fixture = TestBed.createComponent(ReportesComponent);
      const component = fixture.componentInstance;
      fixture.detectChanges();
      await fixture.whenStable();
      const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type="submit"]')!;
      let finishOld!: (report: MonthlyReports) => void;
      let finishNew!: (report: MonthlyReports) => void;
      get.and.returnValues(
        new Promise<MonthlyReports>(resolve => finishOld = resolve),
        new Promise<MonthlyReports>(resolve => finishNew = resolve),
      );
      const first = component.load();
      fixture.detectChanges();
      expect(button.disabled).toBeTrue();
      if (field === 'Desde') component.setFrom(component.toMonth());
      else component.setTo(component.fromMonth());
      fixture.detectChanges();
      expect(button.disabled).toBeFalse();
      expect(component.report()).toBeNull();
      const second = component.load();
      finishOld(data);
      await first;
      expect(component.loading()).toBeTrue();
      expect(component.report()).toBeNull();
      const current = {...data, from:component.fromMonth(), to:component.toMonth()};
      finishNew(current);
      await second;
      expect(component.loading()).toBeFalse();
      expect(component.report()).toEqual(current);
    });
  }

  it('retira los reportes al cambiar a un rol sin permiso', async () => {
    const fixture = TestBed.createComponent(ReportesComponent);
    fixture.componentInstance.fromMonth.set(fixture.componentInstance.currentMonth);
    fixture.detectChanges();
    await fixture.whenStable(); fixture.detectChanges();
    role.set({ code: 'STAFF', permissions: [] }); fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('no tiene acceso a reportes');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('button').length).toBe(0);
  });
});
