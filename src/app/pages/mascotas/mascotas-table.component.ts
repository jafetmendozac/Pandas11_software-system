import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ComponentCardComponent } from '../../shared/components/common/component-card/component-card.component';
import { PageBreadcrumbComponent } from '../../shared/components/common/page-breadcrumb/page-breadcrumb.component';
import { PersonalizedTable, TableColumn, TableRow, tablePageSize } from '../../shared/components/tables/basic-tables/personalize-table/personalized-table.component';
import { ClientesService, PageQuery } from '../../shared/services/clientes.service';
import { MascotasService, Pet } from '../../shared/services/mascotas.service';
import { PetBreedsService } from '../../shared/services/pet-breeds.service';
import { AuthorizationService } from '../../shared/services/authorization.service';
@Component({ selector: 'app-mascotas-table', standalone: true,
    imports: [ComponentCardComponent, PageBreadcrumbComponent, PersonalizedTable], templateUrl: './mascotas-table.component.html' })
export class MascotasTableComponent implements OnInit {
    readonly authorization = inject(AuthorizationService);
    private readonly cdr = inject(ChangeDetectorRef);
    private readonly pets = inject(MascotasService);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly clients = inject(ClientesService);
    private readonly petBreeds = inject(PetBreedsService);
    tableData: Pet[] = [];
    total = 0;
    archived = false;
    errorMessage = '';
    clientsState: 'loading' | 'ready' | 'error' = 'loading';
    breedsState: 'loading' | 'ready' | 'error' = 'loading';
    readonly names = {
        client_id: (_value: unknown, row: TableRow) => String(row['client_name'] || 'Sin información'),
        breed_id: (_value: unknown, row: TableRow) => String(row['breed_name'] || 'Sin raza indicada'),
    };
    loading = false;
    query: PageQuery = { search: '', page: 1, size: 10 };
    private revision = 0;
    columns: TableColumn[] = [
        { key: 'photo_signed_url', label: 'Foto', editable: false, display: 'image', hideHeader: true },
        {
            key: 'name',
            label: 'Nombre',
            placeholder: 'Ej. Max',
            helpText: 'Escribe el nombre de la mascota.',
        },
        {
            key: 'client_id', createOnly: true,
            label: 'Cliente',
            helpText: 'Selecciona el dueño de la mascota.',
            options: [],
        },
        {
            key: 'pet_sex',
            label: 'Sexo',
            helpText: 'Define el sexo de la mascota.',
            required: false,
            options: [
                { label: 'No especificado', value: '' },
                { label: 'Macho', value: 'MALE' },
                { label: 'Hembra', value: 'FEMALE' },
                { label: 'Desconocido', value: 'UNKNOWN' },
            ],
        },
        {
            key: 'pet_size',
            label: 'Tamaño',
            helpText: 'Define el tamaño de la mascota.',
            required: false,
            options: [
                { label: 'No especificado', value: '' },
                { label: 'Toy', value: 'TOY' },
                { label: 'Pequeño', value: 'SMALL' },
                { label: 'Mediano', value: 'MEDIUM' },
                { label: 'Mediano grande', value: 'LARGE' },
                { label: 'Grande - extra', value: 'EXTRA_LARGE' },
            ],
        },
        {
            key: 'breed_id',
            label: 'Raza',
            helpText: 'Selecciona la raza de la mascota.',
            required: false,
            options: [],
        },
        {
            key: 'breed_custom_name',
            label: 'Otra raza',
            helpText: 'Escribe el nombre de la raza si no está en la lista.',
            placeholder: 'Ej. Shitzu, Poodle, Labrador',
            required: false,
            showWhen: (row: TableRow) => row['breed_id'] === '' && this.authorization.has('service_prices.manage'),
            formOnly: true,
        },
        {
            key: 'weight_kg',
            label: 'Peso (kg)',
            type: 'number',
            placeholder: 'Ej. 4.5',
            helpText: 'Ingresa el peso en kilogramos.',
            required: false,
        },
        {
            key: 'allergies',
            label: 'Alergias',
            control: 'radio',
            options: [{ label: 'No', value: 'false' }, { label: 'Sí', value: 'true' }],
            helpText: 'Indica si tiene alergias. Los detalles se registran en notas internas.',
            required: false,
        },
        {
            key: 'bites',
            label: 'Muerde',
            control: 'radio',
            helpText: 'Indica si la mascota tiende a morder.',
            required: false,
            options: [
                { label: 'No', value: 'false' },
                { label: 'Sí', value: 'true' },
            ],
        },
        {
            key: 'client_notes', wideInCard: true,
            label: 'Notas del cliente',
            placeholder: 'Ej. No usar secadora',
            helpText: 'Indicaciones que deja el dueño.',
            required: false,
        },
        {
            key: 'birth_date',
            label: 'Fecha de nacimiento',
            type: 'date',
            helpText: 'Fecha de nacimiento de la mascota.',
            required: false,
        },
        {
            key: 'death_date',
            label: 'Fecha de fallecimiento',
            type: 'date',
            helpText: 'Completa solo si la mascota falleció.',
            required: false,
        },
        {
            key: 'active',
            label: 'Estado',
            control: 'radio',
            display: 'status-indicator',
            helpText: 'Define si la mascota sigue activa en el negocio.',
            options: [
                { label: 'Activo', value: 'true' },
                { label: 'Inactivo', value: 'false' },
            ],
        },
        {
            key: 'created_at',
            label: 'Creado el',
            display: 'date-short',
            editable: false,
        },
    ];
    async ngOnInit(): Promise<void> {
        const page = Number(this.route.snapshot.queryParamMap.get('page'));
        this.archived = this.route.snapshot.queryParamMap.get('archived') === '1';
        this.query = {
            search: this.route.snapshot.queryParamMap.get('q') ?? '',
            page: Number.isInteger(page) && page > 0 ? page : 1,
            size: tablePageSize(this.route.snapshot.queryParamMap.get('size')),
        };
        await Promise.all([this.loadClientOptions(), this.reloadBreedOptions(), this.loadPets()]);
    }
    private async loadClientOptions(): Promise<void> {
        if (!this.authorization.has('pets.manage')) return;
        this.clientsState = 'loading';
        try {
            const clients = await this.clients.getAll();
            this.columns = this.columns.map(c => c.key === 'client_id' ? { ...c, options: [
                { label: 'Selecciona un cliente', value: '' },
                ...clients.map(client => ({ label: `${client.first_name} ${client.last_name ?? ''}`, value: client.id })),
            ] } : c);
            this.clientsState = 'ready';
        } catch {
            this.clientsState = 'error';
        } finally {
            this.cdr.markForCheck();
        }
    }
    async retryOptions(): Promise<void> {
        await Promise.all([
            this.clientsState === 'error' ? this.loadClientOptions() : undefined,
            this.breedsState === 'error' ? this.reloadBreedOptions() : undefined,
        ]);
    }
    async loadPets(query = this.query): Promise<void> {
        this.query = query;
        const revision = ++this.revision;
        this.tableData = [];
        this.total = 0;
        this.loading = true;
        this.errorMessage = '';
        try {
            const result = await this.pets.search(query, this.archived);
            if (revision === this.revision) {
                this.tableData = result.rows;
                this.total = result.total;
            }
        }
        catch (error) {
            if (revision === this.revision)
                this.errorMessage = error instanceof Error ? error.message : 'No se pudieron cargar las mascotas.';
        }
        finally {
            if (revision === this.revision)
                this.loading = false;
            this.cdr.markForCheck();
        }
    }
    async toggleArchive(): Promise<void> {
        this.archived = !this.archived;
        await this.loadPets({ ...this.query, page: 1 });
    }
    selectPet(row: TableRow): void {
        const pet = row as Pet;
        void this.router.navigate(['/mascotas', pet.id], { queryParams: { q: this.query.search || undefined, page: this.query.page, size: this.query.size, archived: this.archived ? '1' : undefined } });
    }
    readonly savePet = async (row: TableRow, mode: 'create' | 'update' | 'delete'): Promise<void> => {
        if (this.archived || !this.authorization.has('pets.manage'))
            throw new Error('Operación no permitida.');
        if (mode === 'create' || mode === 'update') {
            if (this.breedsState !== 'ready' || (mode === 'create' && this.clientsState !== 'ready'))
                throw new Error('Carga las opciones del formulario antes de guardar.');
            const breedId = row['breed_id'] ?? '';
            const customName = this.formatName(String(row['breed_custom_name'] ?? ''));
            if (!breedId && customName) {
                MascotasService.payload(row, mode === 'create');
                const options = this.columns.find(c => c.key === 'breed_id')?.options ?? [];
                const existing = options.find(o => o.value && o.label.trim().toLowerCase() === customName.toLowerCase());
                if (existing) {
                    row['breed_id'] = existing.value;
                } else {
                    if (!this.authorization.has('service_prices.manage'))
                        throw new Error('Selecciona una raza existente. No tienes permiso para crear razas.');
                    try {
                        const created = await this.petBreeds.create({ name: customName, active: true });
                        row['breed_id'] = created.id;
                        // El formulario reintenta con otra copia de la fila si falla la escritura de la mascota.
                        this.columns = this.columns.map(c => c.key === 'breed_id'
                            ? { ...c, options: [...options, { label: customName, value: created.id }] } : c);
                    }
                    catch {
                        throw new Error('No se pudo crear la raza. Inténtalo de nuevo.');
                    }
                }
            }
            delete row['breed_custom_name'];
        }
        await (mode === 'create' ? this.pets.create(row) : mode === 'update' ? this.pets.update(row) : this.pets.remove(row));
        if (mode !== 'update') {
            this.query = { ...this.query, page: 1 };
        }
        await this.loadPets();
        await this.reloadBreedOptions();
    };

    private async reloadBreedOptions(): Promise<void> {
        this.breedsState = 'loading';
        try {
            const breedRows = await this.petBreeds.getAll();
            this.columns = this.columns.map(c => c.key === 'breed_id' ? { ...c, options: [{ label: 'Otro', value: '' }, ...breedRows.map(b => ({ label: b.name, value: b.id }))] } : c);
            this.breedsState = 'ready';
        } catch {
            this.breedsState = 'error';
        } finally {
            this.cdr.markForCheck();
        }
    }

    private formatName(value: string): string {
        return value.trim().split(/\s+/).map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
    }
}
