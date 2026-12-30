import { ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthorizationService } from '../../../services/authorization.service';
import { RecordsService, Deworming } from '../../../services/records.service';
import { Client } from '../../../services/clientes.service';
import { Pet, petSizeLabel } from '../../../services/mascotas.service';
import { PersonalizedTable, TableColumn, TableRow } from '../../tables/basic-tables/personalize-table/personalized-table.component';
@Component({
    selector: 'app-record-details', standalone: true, imports: [FormsModule, PersonalizedTable],
    template: `
  <section class="my-5 space-y-4 rounded-xl border border-gray-200 bg-white p-5 text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90">
    <h3 class="text-lg font-semibold">{{ title || (showPetSummary ? 'Ficha de ' + (pet?.name || client?.first_name) : 'Antecedentes') }}</h3>
    @if (archived) { <p>Archivo: consulta de antecedentes, sin edición.</p> }
    @if (error) { <p role="alert" class="text-error-600 dark:text-error-400">{{ error }}</p> }
    @if (loading) { <p role="status">Cargando antecedentes…</p> } @else {
      @if (pet) {
        @if (showPetSummary) { <dl class="grid grid-cols-2 gap-2 text-sm">
          <dt>Raza</dt><dd>{{ pet.breed_name || 'No indicada' }}</dd>
          <dt>Tamaño</dt><dd>{{ sizeLabel(pet.pet_size) }}</dd>
          <dt>Peso (kg)</dt><dd>{{ pet.weight_kg ?? 'No indicado' }}</dd>
          <dt>Alergias</dt><dd>{{ pet.allergies ? 'Sí' : 'No' }}</dd>
          <dt>Muerde</dt><dd>{{ pet.bites ? 'Sí' : 'No' }}</dd>
          <dt>Nacimiento</dt><dd>{{ pet.birth_date || 'No indicado' }}</dd>
          <dt>Fallecimiento</dt><dd>{{ pet.death_date || 'No indicado' }}</dd>
        </dl> }
        <h4 class="font-medium">Observaciones visibles al cliente</h4><p class="whitespace-pre-wrap">{{ pet.client_notes || 'Sin observaciones.' }}</p>
        <h4 class="font-medium">Desparasitaciones</h4>
        @if (historyError) {
          <p role="alert">{{ historyError }}</p>
          <button type="button" class="rounded-lg border border-gray-300 px-4 py-2 disabled:opacity-50 dark:border-gray-700"
            (click)="refreshDewormings()" [disabled]="refreshingHistory">Actualizar historial</button>
        } @else {
        <app-personalized-table [tableData]="dewormings" [columns]="dewormingColumns"
          searchKey="treatment" searchPlaceholder="Buscar producto o tratamiento"
          [allowCreate]="!archived && authorization.has('dewormings.manage')"
          [allowEdit]="!archived && authorization.has('dewormings.manage')" [allowDelete]="false"
          [saveAction]="saveDeworming" addLabel="Registrar desparasitación" createTitle="Registrar desparasitación" editTitle="Corregir desparasitación" />
        }
      }
      @if (authorization.has('internal.read')) {
        <h4 class="font-medium">Notas internas · solo personal autorizado</h4>
        <p class="text-sm">Incluye aquí detalles de alergias y antecedentes internos. Esta nota no es visible para el cliente.</p>
        @if (noteError) {
          <p role="alert">{{ noteError }}</p>
          <button type="button" class="rounded-lg border border-gray-300 px-4 py-2 disabled:opacity-50 dark:border-gray-700"
            (click)="refreshNotes()" [disabled]="refreshingNotes">Actualizar nota interna</button>
        } @else if (notesLoaded) {
          <label class="block">Observaciones internas
            <textarea [(ngModel)]="notes" [readOnly]="archived || saving || !authorization.has('internal.manage')"
              class="mt-2 min-h-28 w-full rounded-lg border border-gray-300 p-3 dark:border-gray-700 dark:bg-gray-800 dark:text-white"></textarea>
          </label>
          @if (!archived && authorization.has('internal.manage')) {
            <button type="button" (click)="saveNotes()" [disabled]="saving" class="rounded-lg bg-brand-500 px-4 py-2 text-white disabled:opacity-50">Guardar nota interna</button>
          }
          @if (notice) { <p role="status">{{ notice }}</p> }
        }
      }
    }
  </section>`,
})
export class RecordDetailsComponent implements OnChanges {
    @Input()
    client: Client | null = null;
    @Input()
    pet: Pet | null = null;
    @Input()
    archived = false;
    @Input()
    showPetSummary = true;
    @Input()
    title = '';
    readonly sizeLabel = petSizeLabel;
    readonly authorization = inject(AuthorizationService);
    private readonly cdr = inject(ChangeDetectorRef);
    private readonly service = inject(RecordsService);
    private revision = 0;
    loading = false;
    saving = false;
    error = '';
    notice = '';
    notes = '';
    private noteExists = false;
    notesLoaded = false;
    refreshingNotes = false;
    noteError = '';
    dewormings: Deworming[] = [];
    historyError = '';
    refreshingHistory = false;
    dewormingColumns: TableColumn[] = [
        { key: 'treatment', label: 'Producto o tratamiento' }, { key: 'applied_on', label: 'Aplicada el', type: 'date' },
        { key: 'next_due_on', label: 'Próxima fecha', type: 'date', required: false },
    ];
    ngOnChanges(): void { void this.load(); }
    private async load(): Promise<void> {
        const revision = ++this.revision;
        const id = this.pet?.id ?? this.client?.id;
        this.loading = true;
        this.error = '';
        this.notice = '';
        this.notes = '';
        this.noteExists = false;
        this.notesLoaded = false;
        this.refreshingNotes = false;
        this.noteError = '';
        this.dewormings = [];
        this.historyError = '';
        this.refreshingHistory = false;
        if (!id) {
            this.loading = false;
            return;
        }
        await Promise.all([this.refreshDewormings(), this.refreshNotes()]);
        if (revision === this.revision) {
            this.loading = false;
            this.cdr.markForCheck();
        }
    }
    async refreshNotes(): Promise<void> {
        const id = this.pet?.id ?? this.client?.id;
        if (!id || this.refreshingNotes || this.notesLoaded || !this.authorization.has('internal.read')) return;
        const revision = this.revision;
        this.refreshingNotes = true;
        try {
            const note = await this.service.note(this.pet ? 'pet' : 'client', id);
            if (revision !== this.revision) return;
            this.noteExists = !!note;
            this.notes = note?.notes ?? '';
            this.notesLoaded = true;
            this.noteError = '';
        } catch {
            if (revision === this.revision)
                this.noteError = 'No se pudo consultar la nota interna. Actualízala antes de editar.';
        } finally {
            if (revision === this.revision) this.refreshingNotes = false;
            this.cdr.markForCheck();
        }
    }
    readonly saveDeworming = async (row: TableRow, mode: 'create' | 'update' | 'delete'): Promise<void> => {
        if (this.loading || this.historyError || this.refreshingHistory) throw new Error('Actualiza el historial antes de registrar otra desparasitación.');
        if (!this.pet || this.archived || !this.authorization.has('dewormings.manage') || mode === 'delete')
            throw new Error('Operación no permitida.');
        const id = this.pet.id, revision = this.revision;
        await this.service.saveDeworming(id, row, mode === 'update');
        // La escritura ya se confirmó. Cerrar el formulario incluso si la lectura falla.
        if (revision === this.revision) await this.refreshDewormings(true);
    };
    async refreshDewormings(afterSave = false): Promise<void> {
        if (!this.pet || this.refreshingHistory) return;
        const revision = this.revision;
        this.refreshingHistory = true;
        try {
            const rows = await this.service.dewormings(this.pet.id);
            if (revision === this.revision) {
                this.dewormings = rows;
                this.historyError = '';
            }
        } catch {
            if (revision === this.revision)
                this.historyError = afterSave
                    ? 'Desparasitación guardada. Actualiza el historial para consultar los registros.'
                    : 'No se pudo consultar el historial de desparasitaciones. Actualízalo antes de registrar.';
        } finally {
            if (revision === this.revision) this.refreshingHistory = false;
            this.cdr.markForCheck();
        }
    }
    async saveNotes(): Promise<void> {
        const id = this.pet?.id ?? this.client?.id;
        if (!id || !this.notesLoaded || this.saving || this.archived ||
            !this.authorization.has('internal.read') || !this.authorization.has('internal.manage'))
            return;
        const revision = this.revision;
        const kind = this.pet ? 'pet' : 'client';
        this.saving = true;
        this.error = '';
        this.notice = '';
        try {
            // saveNote verifica la fila devuelta por la escritura, sin depender de una segunda consulta.
            await this.service.saveNote(kind, id, this.notes, this.noteExists);
            if (revision === this.revision) {
                this.noteExists = true;
                this.notice = 'Nota guardada.';
            }
        }
        catch (error) {
            if (revision === this.revision)
                this.error = error instanceof Error ? error.message : 'No se guardó la nota.';
        }
        finally {
            this.saving = false;
            this.cdr.markForCheck();
        }
    }
}
