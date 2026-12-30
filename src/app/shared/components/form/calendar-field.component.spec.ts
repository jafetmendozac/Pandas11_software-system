import { TestBed } from '@angular/core/testing';
import { CalendarFieldComponent } from './calendar-field.component';

describe('Calendario compartido', () => {
  function open(mode: CalendarFieldComponent['mode'], value: string, max = '') {
    const fixture = TestBed.createComponent(CalendarFieldComponent);
    const control = fixture.componentInstance;
    control.mode = mode;
    control.max = max;
    control.seconds = true;
    control.writeValue(value);
    const changed = jasmine.createSpy();
    control.registerOnChange(changed);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector('button')!.click();
    fixture.detectChanges();
    return { fixture, root, control, changed };
  }

  it('muestra los meses en español y empieza la semana en lunes', () => {
    const {root} = open('date', '2026-04-10');
    expect(root.querySelector('.cur-month')?.textContent?.trim()).toBe('Abril');
    expect(root.querySelector('.flatpickr-weekday')?.textContent?.trim()).toBe('Lun');
  });

  it('respeta el último mes permitido y conserva el año al retroceder', () => {
    const {fixture, root, changed} = open('month', '2026-04', '2026-05');
    expect(root.querySelectorAll<HTMLButtonElement>('[aria-pressed]')[5].disabled).toBeTrue();
    root.querySelector<HTMLButtonElement>('[aria-label="Año anterior"]')!.click();
    fixture.detectChanges();
    root.querySelectorAll<HTMLButtonElement>('[aria-pressed]')[5].click();
    expect(changed).toHaveBeenCalledOnceWith('2025-06');
  });

  it('presenta días locales, impide fechas futuras y permite limpiar', () => {
    const {root, control, changed} = open('date', '2024-02-28', '2024-02-28');
    expect(control.display).toBe('28/02/2024');
    expect(root.querySelector('.flatpickr-day.selected')?.textContent).toBe('28');
    expect(root.querySelector('.flatpickr-day.selected + .flatpickr-disabled')?.textContent).toBe('29');
    root.querySelector<HTMLButtonElement>('[role="dialog"] button')!.click();
    expect(changed).toHaveBeenCalledOnceWith('');
  });

  it('aplica fecha y hora local sin redondear los segundos', () => {
    const {root, changed} = open('datetime-local', '2026-01-05T23:59:41');
    const seconds = root.querySelectorAll<HTMLInputElement>('.time-part')[2];
    seconds.value = '57';
    seconds.dispatchEvent(new Event('input'));
    seconds.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    expect(changed).toHaveBeenCalledOnceWith('2026-01-05T23:59:57');
  });

  it('rechaza horas fuera de rango y Escape descarta la edición', () => {
    const {root, control, changed} = open('time', '09:35:21');
    control.time[0] = '24';
    control.applyTime();
    root.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    expect(changed).not.toHaveBeenCalled();
    expect(control.open).toBeFalse();
    expect(control.value).toBe('09:35:21');
  });
});
