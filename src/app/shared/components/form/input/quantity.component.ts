import { Component, Input, forwardRef } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'app-quantity',
  standalone: true,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => QuantityComponent), multi: true }],
  host: { class: 'block min-w-0' },
  templateUrl: './quantity.component.html',
})
export class QuantityComponent implements ControlValueAccessor {
  @Input() label = 'Cantidad';
  @Input() min = 1;
  @Input() max = 2147483647;
  @Input() asText = false;
  text = '';
  disabled = false;
  private changed = (_value: number | string | null) => {};
  touched = () => {};

  get amount(): number { return Number(this.text); }
  get invalid(): boolean {
    return !!this.text && (!/^\d+$/.test(this.text) || this.amount < this.min || this.amount > this.max);
  }

  writeValue(value: string | number | null): void { this.text = String(value ?? ''); }
  registerOnChange(fn: (value: number | string | null) => void): void { this.changed = fn; }
  registerOnTouched(fn: () => void): void { this.touched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; }

  update(text: string): void {
    if (this.disabled) return;
    this.text = text;
    this.changed(this.asText ? text : /^\d+$/.test(text) ? Number(text) : null);
  }

  step(direction: number): void {
    if (this.disabled || this.max < this.min) return;
    const base = this.text && Number.isInteger(this.amount) ? this.amount : 0;
    this.update(String(Math.max(this.min, Math.min(this.max, base + direction))));
    this.touched();
  }
}
