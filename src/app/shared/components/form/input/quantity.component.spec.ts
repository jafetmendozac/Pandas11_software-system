import { TestBed } from '@angular/core/testing';
import { QuantityComponent } from './quantity.component';

describe('Cantidades', () => {
  it('limita los botones al stock y conserva la entrada inválida para corregirla', () => {
    const fixture = TestBed.createComponent(QuantityComponent);
    const control = fixture.componentInstance;
    const emit = jasmine.createSpy();
    control.registerOnChange(emit);
    control.max = 2;
    control.writeValue(1);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const buttons = root.querySelectorAll('button');
    expect(buttons[0].disabled).toBeTrue();
    buttons[1].click();
    fixture.detectChanges();
    expect(emit).toHaveBeenCalledOnceWith(2);
    expect(buttons[1].disabled).toBeTrue();
    const field = root.querySelector('input')!;
    field.value = '1.5';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(field.value).toBe('1.5');
    expect(emit).toHaveBeenCalledWith(null);
    expect(root.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('distingue cero de vacío y respeta el bloqueo de un envío', () => {
    const control = new QuantityComponent();
    const emit = jasmine.createSpy();
    control.registerOnChange(emit);
    control.asText = true;
    control.min = 0;
    control.update('0');
    control.update('');
    control.setDisabledState(true);
    control.step(1);
    expect(emit.calls.allArgs()).toEqual([['0'], ['']]);
  });
});
