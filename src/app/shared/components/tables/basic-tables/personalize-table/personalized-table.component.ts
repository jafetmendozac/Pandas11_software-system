import { A11yModule } from '@angular/cdk/a11y';
import { CalendarFieldComponent } from '../../../form/calendar-field.component';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Optional, Component, EventEmitter, Input, Output, TemplateRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent } from '../../../ui/button/button.component';
import { TableDropdownComponent } from '../../../common/table-dropdown/table-dropdown.component';
import { BadgeComponent } from '../../../ui/badge/badge.component';
import { ModalComponent } from '../../../ui/modal/modal.component';
import { CustomSelectComponent } from '../../../form/custom-select/custom-select.component';
import { RadioOptionsComponent } from '../../../form/input/radio-options.component';
export type TableRow = Record<string, unknown>;

export interface TableColumn {
  key: string;
  label: string;
  editable?: boolean;
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  type?: 'text' | 'number' | 'date' | 'time' | 'datetime-local';
  control?: 'radio';
  display?: 'status-indicator' | 'visibility-indicator' | 'date-short' | 'image';
  hideHeader?: boolean;
  createOnly?: boolean;
  options?: Array<{ label: string; value: string }>;
  showWhen?: (formData: TableRow) => boolean;
  formOnly?: boolean;
  wideInCard?: boolean;
}

const DEFAULT_PAGE_SIZES = [10, 15, 20];

export function tablePageSize(value: string | null): number {
  const size = Number(value);
  return DEFAULT_PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZES[0];
}

type PaginationItem = number | 'ellipsis';

@Component({
  selector: 'app-personalized-table',
  imports: [
    A11yModule,
    CalendarFieldComponent,
    CommonModule,
    FormsModule,
    ButtonComponent,
    TableDropdownComponent,
    BadgeComponent,
    ModalComponent,
    CustomSelectComponent,
    RadioOptionsComponent,
  ],
  templateUrl: './personalized-table.component.html',
  styles: ``
})
export class PersonalizedTable {
  constructor(@Optional() readonly cdr?: ChangeDetectorRef) {}
  @Input() serverTotal: number | null = null;
  @Input() saveAction?: (row: TableRow, mode: 'create' | 'update' | 'delete') => Promise<void>;
  @Output() queryChanged = new EventEmitter<{ search: string; page: number; size: number }>();
  pending = false;
  formError = '';
  @Input() title = 'Datos';
  @Input() addLabel = 'Añadir registro';
  @Input() createTitle = 'Añadir registro';
  @Input() editTitle = 'Editar registro';
  @Input() allowCreate = true;
  @Input() allowEdit = true;
  @Input() allowDelete = true;
  @Input() itemsPerPageOptions: number[] = [...DEFAULT_PAGE_SIZES];
  @Input() columns: TableColumn[] = [];
  @Input() tableData: TableRow[] = [];
  @Input() searchKey = '';
  @Input() searchPlaceholder = 'Buscar...';
  @Input() showSearch = true;
  @Input() showPagination = true;
  @Input() cardsOnTablet = false;
  @Input() detailsLabel = '';

  @Input() expandable = false;
  @Input() expandedRowId: string | null = null;
  @Input() expandRowTemplate?: TemplateRef<any>;
  @Input() columnFormatters: Record<string, (value: unknown, item: TableRow) => string> = {};
  @Output() rowToggle = new EventEmitter<string>();

  @Output() rowCreated = new EventEmitter<TableRow>();
  @Output() rowUpdated = new EventEmitter<TableRow>();
  @Output() rowDeleted = new EventEmitter<TableRow>();
  @Output() rowDetails = new EventEmitter<TableRow>();

  @Input() currentPage = 1;
  @Input() itemsPerPage = DEFAULT_PAGE_SIZES[0];
  @Input() searchTerm = '';
  isFormOpen = false;
  editingIndex: number | null = null;
  formData: TableRow = {};

  get totalPages(): number {
    if (!this.showPagination) return 1;
    return Math.ceil((this.serverTotal ?? this.filteredTableData.length) / this.itemsPerPage);
  }
  rowId(item: TableRow): string { return typeof item['id'] === 'string' ? item['id'] : ''; }

  get filteredTableData(): TableRow[] {
    if (this.serverTotal !== null) return this.tableData;
    const term = this.searchTerm.trim().toLocaleLowerCase();
    if (!term || !this.searchKey) return this.tableData;

    return this.tableData.filter((row) =>
      String(row[this.searchKey] ?? '').toLocaleLowerCase().includes(term),
    );
  }

  get paginationItems(): PaginationItem[] {
    if (this.totalPages <= 7) {
      return Array.from({ length: this.totalPages }, (_, index) => index + 1);
    }
    if (this.currentPage <= 4) {
      return [1, 2, 3, 4, 5, 'ellipsis', this.totalPages];
    }
    if (this.currentPage >= this.totalPages - 3) {
      return [1, 'ellipsis', this.totalPages - 4, this.totalPages - 3, this.totalPages - 2, this.totalPages - 1, this.totalPages];
    }
    return [1, 'ellipsis', this.currentPage - 1, this.currentPage, this.currentPage + 1, 'ellipsis', this.totalPages];
  }

  get currentItems(): TableRow[] {
    if (!this.showPagination) return this.filteredTableData;
    if (this.serverTotal !== null) return this.tableData;
    const start = (this.currentPage - 1) * this.itemsPerPage;
    return this.filteredTableData.slice(start, start + this.itemsPerPage);
  }

  get firstItemIndex(): number {
    return (this.serverTotal ?? this.filteredTableData.length) === 0 ? 0 : (this.currentPage - 1) * this.itemsPerPage + 1;
  }

  get lastItemIndex(): number {
    return Math.min(this.currentPage * this.itemsPerPage, this.serverTotal ?? this.filteredTableData.length);
  }

  onSearch(term: string): void {
    this.searchTerm = term;
    this.currentPage = 1;
    this.emitQuery();
  }

  get editableColumns(): TableColumn[] {
    return this.columns.filter((column) => column.editable !== false && !(column.createOnly && this.editingIndex !== null));
  }

  get hasStatusColumn(): boolean {
    return this.columns.some((column) => column.key === 'status');
  }

  get mobileTitleColumn(): TableColumn | undefined {
    return this.columns.find((column) => column.key === 'name' || column.key === 'first_name') ?? this.columns[0];
  }

  getCellValue(row: TableRow, key: string, column?: TableColumn): string {
    const value = row[key];
    if (this.columnFormatters?.[key]) {
      return this.columnFormatters[key](value, row);
    }
    if (column?.options?.length) {
      const selectedOption = column.options.find((option) => String(option.value) === String(value ?? ''));
      return selectedOption?.label ?? String(value ?? '');
    }
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    if (column?.type === 'time' && value) return String(value).replace(/:\d{2}$/, '');
    return String(value ?? '');
  }

  get visibleColumnsCount(): number {
    return this.columns.filter((column) => !column.formOnly).length;
  }

  get mobileImageColumn(): TableColumn | undefined {
    return this.columns.find((column) => column.display === 'image');
  }

  getImageTitle(row: TableRow): string {
    const title = this.getCellValue(row, this.mobileTitleColumn?.key || '');
    return title || 'mascota';
  }

  getImageInitial(row: TableRow): string {
    return this.getImageTitle(row).slice(0, 1).toUpperCase();
  }

  getFormValue(key: string): string {
    return String(this.formData[key] ?? '');
  }

  isTruthy(value: unknown): boolean {
    return value === true || value === 'true';
  }

  formatShortDate(value: unknown): string {
    if (!value) return '';
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat('es-PE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date).replace('.', '');
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) { this.currentPage = page; this.emitQuery(); }
  }

  onItemsPerPageChange(value: string | number | null): void {
    if (value !== null) {
      this.itemsPerPage = Number(value);
      this.currentPage = 1;
      this.emitQuery();
    }
  }

  private emitQuery(): void {
    if (this.serverTotal !== null) this.queryChanged.emit({ search: this.searchTerm, page: this.currentPage, size: this.itemsPerPage });
  }

  openCreateForm(): void {
    if (this.pending || !this.allowCreate) return;
    this.formError = '';
    this.editingIndex = null;
    this.formData = this.createEmptyRow();
    this.isFormOpen = true;
  }

  openEditForm(row: TableRow): void {
    if (this.pending || !this.allowEdit) return;
    this.formError = '';
    this.editingIndex = this.tableData.indexOf(row);
    this.formData = { ...row };
    this.isFormOpen = true;
  }

  closeForm(): void {
    if (!this.pending) this.isFormOpen = false;
  }

  async saveRow(): Promise<void> {
    if (this.pending) return;
    if (this.editingIndex === null ? !this.allowCreate : !this.allowEdit) return;
    this.formError = '';
    const row = { ...this.formData };
    for (const column of this.editableColumns) {
      const value = row[column.key];
      if (column.required !== false && !String(value ?? '').trim()) { this.formError = `Completa ${column.label}.`; return; }
      if (column.type === 'number' && value != null && value !== '') {
        const decimal = String(value).trim().replace(',', '.');
        if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(decimal) || !Number.isFinite(Number(decimal))) {
          this.formError = 'Revisa ' + column.label + '.';
          return;
        }
        row[column.key] = Number(decimal);
      }
    }
    if (this.saveAction) {
      this.pending = true;
      try { await this.saveAction(row, this.editingIndex === null ? 'create' : 'update'); this.isFormOpen = false; }
      catch (error) { this.formError = error instanceof Error ? error.message : 'No se pudo guardar.'; }
      finally { this.pending = false; this.cdr?.markForCheck(); }
      return;
    }
    if (this.editingIndex === null) {
      this.tableData = [row, ...this.tableData];
      this.currentPage = 1;
      this.rowCreated.emit(row);
    } else {
      this.tableData[this.editingIndex] = row;
      this.rowUpdated.emit(row);
    }
    this.closeForm();
  }

  deletion: { row: TableRow; label: string } | null = null;

  handleDelete(row: TableRow, trigger?: HTMLButtonElement): void {
    if (this.pending || !this.allowDelete || this.deletion) return;
    const column = this.mobileTitleColumn;
    const times = this.columns.filter(c => c.type === 'time' || c.type === 'datetime-local')
      .map(c => String(row[c.key] ?? '').replace('T', ' ')).filter(Boolean);
    const name = column && this.getCellValue(row, column.key, column);
    const label = [name || 'este registro', times.join(' – ')].filter(Boolean).join(' · ');
    trigger?.focus({ preventScroll: true });
    this.formError = '';
    this.deletion = { row, label };
  }

  cancelDelete(): void {
    if (this.pending) return;
    this.deletion = null;
    this.formError = '';
  }

  async confirmDelete(): Promise<void> {
    if (!this.deletion || this.pending || !this.allowDelete) return;
    const { row } = this.deletion;
    this.pending = true;
    this.formError = '';
    try {
      if (this.saveAction) {
        await this.saveAction(row, 'delete');
      } else {
        this.tableData = this.tableData.filter(item => item !== row);
        this.currentPage = Math.min(this.currentPage, this.totalPages || 1);
        this.rowDeleted.emit(row);
      }
      this.deletion = null;
    } catch (error) {
      this.formError = error instanceof Error ? error.message : 'No se pudo retirar.';
    } finally {
      this.pending = false;
      this.cdr?.markForCheck();
    }
  }

  getBadgeColor(value: unknown): 'success' | 'warning' | 'error' {
    if (value === 'Success' || value === 'Active' || value === true) return 'success';
    if (value === 'Pending') return 'warning';
    return 'error';
  }

  private createEmptyRow(): TableRow {
    return this.columns.reduce((row, column) => {
      if (column.showWhen) {
        row[column.key] = null;
      } else {
        row[column.key] = column.options?.[0]?.value ?? '';
      }
      return row;
    }, {} as TableRow);
  }
}
