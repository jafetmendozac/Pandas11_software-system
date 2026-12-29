import { Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, Output, ViewChild, afterNextRender, Injector, inject, forwardRef } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { AnchoredPanelDirective } from '../anchored-panel.directive';

export interface CustomSelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

type SelectValue = CustomSelectOption['value'] | null;

@Component({
  selector: 'app-custom-select',
  standalone: true,
  imports: [AnchoredPanelDirective],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CustomSelectComponent), multi: true }],
  host: { class: 'block min-w-0' },
  templateUrl: './custom-select.component.html',
})
export class CustomSelectComponent implements OnChanges, ControlValueAccessor {
  @Input() options: readonly CustomSelectOption[] = [];
  @Input() placeholder = 'Selecciona una opción';
  @Input() className = '';
  @Input() defaultValue: SelectValue = null;
  @Input() value: SelectValue = null;
  @Input() disabled = false;
  @Input() ariaLabel = 'Seleccionar una opción';
  @Input() searchable = false;
  @Input() searchPlaceholder = 'Buscar…';
  @Output() valueChange = new EventEmitter<SelectValue>();
  @ViewChild('trigger') private trigger!: ElementRef<HTMLButtonElement>;
  @ViewChild('panel') private panel?: ElementRef<HTMLElement>;

  private static nextId = 0;
  readonly labelId = 'pandas-select-' + CustomSelectComponent.nextId++;
  isOpen = false;
  searchTerm = '';
  private injector = inject(Injector);
  private changed = (_value: SelectValue) => {};
  touched = () => {};

  ngOnChanges(): void {
    if (this.disabled) this.close();
  }

  writeValue(value: SelectValue): void { this.value = value; }
  registerOnChange(fn: (value: SelectValue) => void): void { this.changed = fn; }
  registerOnTouched(fn: () => void): void { this.touched = fn; }
  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled) this.close();
  }

  get selectedLabel(): string {
    return this.options.find(o => o.value === this.value)?.label
      ?? this.options.find(o => o.value === this.defaultValue)?.label
      ?? this.placeholder;
  }

  get visibleOptions(): readonly CustomSelectOption[] {
    const term = this.searchTerm.trim().toLocaleLowerCase();
    if (!term || !this.searchable) return this.options;
    const digits = term.replace(/\D/g, '');
    return this.options.filter(option => option.label.toLocaleLowerCase().includes(term)
      || (digits.length > 0 && option.label.replace(/\D/g, '').includes(digits)));
  }

  toggleDropdown(): void {
    if (this.disabled) return;
    if (this.isOpen) return this.close();
    this.isOpen = true;
    afterNextRender(() => {
      const panel = this.panel?.nativeElement;
      panel?.querySelector<HTMLElement>('input, [aria-selected="true"]:enabled')?.focus();
      if (panel && !panel.contains(document.activeElement)) this.focusOption(0);
    }, { injector: this.injector });
  }

  selectOption(option: CustomSelectOption): void {
    if (this.disabled || option.disabled || this.trigger?.nativeElement.matches(':disabled')) return;
    this.value = option.value;
    this.changed(option.value);
    this.valueChange.emit(option.value);
    this.close(true);
  }

  close(restoreFocus = false): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.searchTerm = '';
    this.touched();
    if (restoreFocus) this.trigger.nativeElement.focus({ preventScroll: true });
  }

  private focusOption(index: number): void {
    const options = this.panel?.nativeElement.querySelectorAll<HTMLButtonElement>('button:enabled');
    if (options?.length) options[(index + options.length) % options.length].focus();
  }

  @HostListener('keydown', ['$event'])
  navigate(event: KeyboardEvent): void {
    const key = event.key;
    const input = event.target instanceof HTMLInputElement;
    if (this.isOpen && key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
    } else if (this.isOpen && key === 'Tab') {
      this.close(true);
    } else if (this.isOpen && key === 'Enter' && event.target instanceof HTMLButtonElement && event.target.role === 'option') {
      event.preventDefault();
      event.target.click();
    } else if (input && key === 'Enter') {
      event.preventDefault();
      const first = this.visibleOptions.find(o => !o.disabled);
      if (first) this.selectOption(first);
    } else if (key === 'ArrowDown' || key === 'ArrowUp' || (this.isOpen && !input && ['Home', 'End'].includes(key))) {
      event.preventDefault();
      if (!this.isOpen) return this.toggleDropdown();
      const options = this.panel?.nativeElement.querySelectorAll<HTMLButtonElement>('button:enabled');
      const current = Array.from(options ?? []).findIndex(o => o === event.target);
      if (key === 'Home' || (current < 0 && key === 'ArrowDown')) this.focusOption(0);
      else if (key === 'End' || current < 0) this.focusOption(-1);
      else if (key === 'ArrowUp' && current === 0 && this.searchable) this.panel?.nativeElement.querySelector('input')?.focus();
      else this.focusOption(current + (key === 'ArrowDown' ? 1 : -1));
    }
  }
}
