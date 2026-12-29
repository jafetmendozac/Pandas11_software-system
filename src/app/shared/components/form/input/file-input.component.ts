import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-file-input',
  standalone: true,
  template: `
    <label class="pandas-control cursor-pointer justify-start! focus-within:ring-2 focus-within:ring-brand-500 {{className}}">
      <input type="file" class="sr-only" (change)="onChange($event)" />
      <span class="shrink-0 font-medium text-brand-700 dark:text-brand-300">Elegir archivo</span>
      <span class="truncate text-gray-500 dark:text-gray-400">{{fileName || 'Sin archivo'}}</span>
    </label>
  `,
})
export class FileInputComponent {
  @Input() className = '';
  @Output() change = new EventEmitter<Event>();
  fileName = '';

  onChange(event: Event): void {
    this.fileName = (event.target as HTMLInputElement).files?.[0]?.name ?? '';
    this.change.emit(event);
  }
}
