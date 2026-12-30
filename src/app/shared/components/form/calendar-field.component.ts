import { Component, ElementRef, EventEmitter, HostListener, Injector, Input, OnDestroy, Output, ViewChild, afterNextRender, forwardRef, inject, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import flatpickr from 'flatpickr';
import { Spanish } from 'flatpickr/dist/esm/l10n/es';
import { AnchoredPanelDirective } from './anchored-panel.directive';

type CalendarMode = 'date' | 'time' | 'datetime-local' | 'month';

@Component({
  selector: 'app-calendar-field',
  standalone: true,
  imports: [AnchoredPanelDirective],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CalendarFieldComponent), multi: true }],
  host: { class: 'block min-w-0' },
  templateUrl: './calendar-field.component.html',
})
export class CalendarFieldComponent implements ControlValueAccessor, OnDestroy {
  @Input() mode: CalendarMode = 'date';
  @Input() inputId = '';
  @Input() ariaLabel = 'Fecha';
  @Input() max = '';
  @Input() seconds = false;
  @Input() value = '';
  @Output() valueChange = new EventEmitter<string>();
  @ViewChild('trigger') private trigger!: ElementRef<HTMLButtonElement>;
  @ViewChild('panel') private panel?: ElementRef<HTMLElement>;
  @ViewChild('calendar') private calendar?: ElementRef<HTMLInputElement>;
  private injector = inject(Injector);
  private picker?: flatpickr.Instance;
  private changed = (_value: string) => {};
  touched = () => {};
  readonly months = Spanish.months.longhand;
  readonly draftDate = signal('');
  readonly timeLabels = ['Hora', 'Minutos', 'Segundos'];
  time: string[] = [];
  year = 0;
  disabled = false;
  open = false;

  writeValue(value: string | null): void { this.value = value ?? ''; }
  registerOnChange(fn: (value: string) => void): void { this.changed = fn; }
  registerOnTouched(fn: () => void): void { this.touched = fn; }
  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled) this.close();
  }

  get display(): string {
    if (!this.value) return this.mode === 'time' ? 'Elegir hora' : 'Elegir fecha';
    if (this.mode === 'time') return this.value;
    const [date, time] = this.value.split('T');
    const [year, month, day] = date.split('-');
    if (this.mode === 'month') return this.months[Number(month) - 1] + ' ' + year;
    return [day, month, year].join('/') + (time ? ' · ' + time : '');
  }

  get hasTime(): boolean { return this.mode === 'time' || this.mode === 'datetime-local'; }

  get validTime(): boolean {
    return this.time.every((part, i) => /^\d{1,2}$/.test(part) && Number(part) <= (i === 0 ? 23 : 59));
  }

  monthValue(index: number): string {
    return String(this.year).padStart(4, '0') + '-' + String(index + 1).padStart(2, '0');
  }

  toggle(): void {
    if (this.open) return this.close();
    if (this.disabled) return;
    this.open = true;
    this.year = Number((this.value || this.max).slice(0, 4)) || new Date().getFullYear();
    const [date, time] = this.value.split('T');
    this.draftDate.set(this.mode === 'time' ? '' : date);
    const parts = (this.mode === 'time' ? this.value : time)?.split(':') ?? [];
    this.time = this.timeLabels.slice(0, this.seconds ? 3 : 2).map((_, index) => parts[index] || '00');
    afterNextRender(() => {
      if (!this.open) return;
      if (this.calendar) this.initCalendar(this.calendar.nativeElement);
      const panel = this.panel?.nativeElement;
      const active = panel?.querySelector<HTMLElement>('[aria-pressed="true"], .flatpickr-day.selected, .flatpickr-day.today, .time-part');
      (active ?? panel)?.focus({ preventScroll: true });
    }, { injector: this.injector });
  }

  private initCalendar(input: HTMLInputElement): void {
    this.picker = flatpickr(input, {
      inline: true, disableMobile: true, locale: Spanish, monthSelectorType: 'static',
      dateFormat: 'Y-m-d', defaultDate: this.draftDate() || undefined, maxDate: this.max || undefined,
      onChange: (_, date) => {
        if (this.hasTime) this.draftDate.set(date);
        else this.choose(date);
      },
      onReady: (_, __, instance) => {
        for (const [button, label] of [[instance.prevMonthNav, 'Mes anterior'], [instance.nextMonthNav, 'Mes siguiente']] as const) {
          button.tabIndex = 0;
          button.setAttribute('role', 'button');
          button.setAttribute('aria-label', label);
          button.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              event.stopPropagation();
              button.click();
            }
          });
        }
      },
    });
  }

  applyTime(): void {
    if (!this.validTime || (this.mode === 'datetime-local' && !this.draftDate())) return;
    const time = this.time.map(part => part.padStart(2, '0')).join(':');
    this.choose(this.mode === 'time' ? time : this.draftDate() + 'T' + time);
  }

  choose(value: string): void {
    if (this.disabled || this.trigger.nativeElement.matches(':disabled') || (this.max && value > this.max)) return;
    this.value = value;
    this.changed(value);
    this.valueChange.emit(value);
    this.close(true);
  }

  @HostListener('keydown.escape', ['$event'])
  escape(event: Event): void {
    if (!this.open) return;
    event.stopPropagation();
    event.preventDefault();
    this.close(true);
  }

  close(restoreFocus = false): void {
    if (!this.open) return;
    this.open = false;
    this.picker?.destroy();
    this.picker = undefined;
    this.touched();
    if (restoreFocus) this.trigger.nativeElement.focus({ preventScroll: true });
  }

  ngOnDestroy(): void { this.picker?.destroy(); }
}
