import { A11yModule } from '@angular/cdk/a11y';
import { Component, EventEmitter, inject, Input, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProductCategory } from '../../shared/services/sale.models';
import { SalesService } from '../../shared/services/sales.service';

@Component({
  standalone: true,
  selector: 'app-product-categories',
  imports: [FormsModule, A11yModule],
  templateUrl: './categories.component.html',
})
export class CategoriesComponent {
  @Input() categories: ProductCategory[] = [];
  @Output() closed = new EventEmitter<void>();
  @Output() changed = new EventEmitter<ProductCategory[]>();
  readonly api = inject(SalesService);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly field = 'mt-1 block w-full rounded-lg border border-gray-300 bg-white p-2.5 text-sm dark:border-gray-700 dark:bg-gray-900';
  id: string | null = null;
  name = '';
  options = '';
  active = true;

  edit(category?: ProductCategory): void {
    this.id = category?.id ?? null;
    this.name = category?.name ?? '';
    this.options = category?.presentations.join(', ') ?? '';
    this.active = category?.active ?? true;
    this.error.set('');
    this.notice.set('');
    document.getElementById('category-name')?.focus();
  }

  async save(): Promise<void> {
    if (this.busy()) return;
    const labels = this.options.split(',').map(value => value.trim()).filter(Boolean);
    if (!this.name.trim() || labels.length > 50 || labels.some(value => value.length > 60) ||
        new Set(labels.map(value => value.toLowerCase())).size !== labels.length) {
      this.error.set('Escribe un nombre y hasta 50 presentaciones distintas de 60 caracteres como máximo.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      this.id = await this.api.saveCategory(this.id, this.name.trim(), labels, this.active);
      this.categories = await this.api.categories();
      this.changed.emit(this.categories);
      this.edit();
      this.notice.set('Categoría guardada.');
    } catch (e) {
      this.error.set((e as Error).message || 'No se pudo guardar la categoría.');
    } finally { this.busy.set(false); }
  }
}
