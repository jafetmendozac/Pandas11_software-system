import { TestBed } from '@angular/core/testing';
import { CustomSelectComponent } from './custom-select.component';

describe('CustomSelectComponent', () => {
  it('muestra una opción deshabilitada sin permitir seleccionarla', () => {
    const fixture = TestBed.createComponent(CustomSelectComponent);
    const component = fixture.componentInstance;
    component.options = [{ value: 'ocupado', label: 'Ocupado', disabled: true }, { value: 'libre', label: 'Libre' }];
    const emit = spyOn(component.valueChange, 'emit');
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('[role="option"]') as NodeListOf<HTMLButtonElement>;
    expect(buttons[0].disabled).toBeTrue();
    component.selectOption(component.options[0]);expect(emit).not.toHaveBeenCalled();
    buttons[1].click();expect(emit).toHaveBeenCalledWith('libre');
  });
});

describe('Teclado del selector', () => {
  it('busca, salta opciones deshabilitadas, elige con Enter y restaura el foco', () => {
    const fixture = TestBed.createComponent(CustomSelectComponent);
    const component = fixture.componentInstance;
    component.searchable = true;
    component.options = [
      {value: 'a', label: 'Arnés XL', disabled: true},
      {value: 'b', label: 'Arnés S'},
      {value: 'c', label: 'Juguete'},
    ];
    const change = jasmine.createSpy();
    component.registerOnChange(change);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector('button')!;
    trigger.click();
    fixture.detectChanges();
    const search = root.querySelector('input')!;
    search.value = 'arn';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelectorAll('[role=option]').length).toBe(2);
    search.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    expect(change).toHaveBeenCalledOnceWith('b');
    expect(document.activeElement).toBe(trigger);
    expect(component.searchTerm).toBe('');
  });

  it('Escape cierra solo el selector y respeta el valor anterior', () => {
    const fixture = TestBed.createComponent(CustomSelectComponent);
    const component = fixture.componentInstance;
    component.options = [{value: 0, label: 'Sin descuento'}];
    component.writeValue(0);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector('button')!.click();
    fixture.detectChanges();
    const key = new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true});
    root.querySelector('[role=option]')!.dispatchEvent(key);
    expect(key.defaultPrevented).toBeTrue();
    expect(component.isOpen).toBeFalse();
    expect(component.selectedLabel).toBe('Sin descuento');
  });
});
