import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-disclosure',
  standalone: true,
  host: { class: 'block min-w-0' },
  template: `
    <button type="button" class="flex min-h-10 w-full items-center justify-between gap-2 rounded-md text-start text-sm font-medium text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-brand-300"
      [attr.aria-expanded]="expanded" (click)="expanded = !expanded">
      {{titleText}}
      <svg class="size-4 shrink-0 transition-transform" [class.rotate-180]="expanded" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m5 8 5 5 5-5" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <div [hidden]="!expanded"><ng-content /></div>
  `,
})
export class DisclosureComponent {
  @Input({ required: true }) titleText = '';
  expanded = false;
}
