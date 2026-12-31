import { afterNextRender, computed, Directive, ElementRef, inject, Injector, Input, OnChanges, signal } from '@angular/core';

interface Issue { message: string; location: string; }

/** Una posición vacía corresponde al aviso general de la pantalla. */
export class FormFeedback {
  private readonly issue = signal<Issue>({ message: '', location: '' });
  readonly message = computed(() => this.issue().message);

  set(message: string, location = ''): void {
    this.issue.set({ message, location });
  }

  clearAt(location: string): void {
    if (this.at(location)) this.set('');
  }

  at(location = ''): Issue | null {
    const issue = this.issue();
    return issue.message && issue.location === location ? issue : null;
  }
}

@Directive({
  selector: '[appFormError]',
  standalone: true,
  host: {
    role: 'alert', tabindex: '-1',
    class: 'block w-full min-w-0 wrap-anywhere text-sm font-medium text-error-700 dark:text-error-400',
  },
})
export class FormErrorDirective implements OnChanges {
  @Input({ required: true }) appFormError!: Issue;
  /** Selector local al contenedor del aviso, también para los controles personalizados. */
  @Input() errorControl = '';
  private readonly element: HTMLElement = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly injector = inject(Injector);

  ngOnChanges(): void {
    afterNextRender(() => {
      const alert = this.element;
      if (!alert.isConnected) return;
      const field = this.errorControl && alert.parentElement?.querySelector<HTMLElement>(this.errorControl);
      (field || alert).focus({ preventScroll: true });
      alert.scrollIntoView({ block: 'center', inline: 'nearest' });
    }, { injector: this.injector });
  }
}
