import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { PageBreadcrumbComponent } from '../../shared/components/common/page-breadcrumb/page-breadcrumb.component';
import { ComponentCardComponent } from '../../shared/components/common/component-card/component-card.component';
import { CustomSelectComponent, CustomSelectOption } from '../../shared/components/form/custom-select/custom-select.component';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { TabRequest, rejectedRequest } from '../../shared/services/tab-request';
import { ContactAttemptInput, ContactCandidate, ContactChannel, ContactKind, ContactQueueService, ContactResult, ConsentSource } from '../../shared/services/contact-queue.service';
import { limaDateTime } from '../../shared/services/work-calendar.service';

type PendingAttempt = Omit<ContactAttemptInput, 'requestId'> & {request_id: string};

@Component({
  standalone: true,
  selector: 'app-contactos',
  imports: [FormsModule, A11yModule, PageBreadcrumbComponent, ComponentCardComponent, CustomSelectComponent],
  templateUrl: './contactos.component.html',
})
export class ContactosComponent implements OnDestroy {
  readonly auth = inject(AuthorizationService);
  private readonly service = inject(ContactQueueService);
  readonly rows = signal<ContactCandidate[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly field = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white';
  readonly button = 'rounded-lg border border-gray-300 px-4 py-2 text-gray-800 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-50 dark:border-gray-700 dark:text-white dark:hover:bg-gray-800';
  readonly date = limaDateTime;
  readonly kindOptions: CustomSelectOption[] = [
    { value: '', label: 'Todos' },
    { value: 'APPOINTMENT_REMINDER', label: 'Recordatorios de cita' },
    { value: 'FOLLOW_UP', label: 'Seguimiento' },
  ];
  readonly sourceOptions: CustomSelectOption[] = [
    { value: 'VERBAL', label: 'Declaración verbal' },
    { value: 'WRITTEN', label: 'Declaración escrita' },
  ];
  search = '';
  kind: ContactKind | '' = '';
  page = 1;
  total = 0;
  today = '';
  selected: ContactCandidate | null = null;
  channel: ContactChannel = 'PHONE';
  result: ContactResult | '' = '';
  note = '';
  source: ConsentSource = 'VERBAL';
  consentOpen = false;
  private readonly attempts = new TabRequest<PendingAttempt>('contacto');
  private pendingAttempt: PendingAttempt | null = null;
  get pendingRequest(): string | null { return this.pendingAttempt?.request_id ?? null; }
  private revision = 0;
  private trigger: HTMLElement | null = null;
  private readonly contactDateFormatter = new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima', day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });

  ngOnInit(): void { void this.load(); }
  ngOnDestroy(): void { this.revision++; }

  async load(page = 1): Promise<void> {
    const rev = ++this.revision;
    this.page = page;
    this.loading.set(true);
    this.error.set('');
    try {
      const data = await this.service.list(this.kind || null, this.search.trim(), page);
      if (rev !== this.revision) return;
      this.rows.set(data.rows);
      this.total = data.total;
      this.today = data.today;
      if (this.selected) {
        const updated = data.rows.find(row => this.key(row) === this.key(this.selected!));
        if (updated) this.selected = updated;
        else if (!this.pendingRequest) this.selected = null;
      }
    } catch (e) {
      if (rev === this.revision) this.error.set(this.message(e));
    } finally {
      if (rev === this.revision) this.loading.set(false);
    }
  }

  key(row: ContactCandidate): string { return `${row.kind}:${row.appointment_id}`; }
  choose(row: ContactCandidate, event?: Event): void {
    if (this.pendingRequest) { this.error.set('Resuelve primero el resultado del registro pendiente.'); return; }
    this.trigger = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.selected = row;
    this.channel = row.whatsapp_allowed ? 'WHATSAPP' : 'PHONE';
    this.result = '';
    this.note = '';
    this.source = 'VERBAL';
    this.consentOpen = false;
    this.error.set(''); this.success.set('');
    if (!this.auth.hasInSelectedRole('contacts.record')) return;
    try {
      const saved = this.attempts.read(this.key(row))?.input;
      if (!saved) return;
      if (saved.client !== row.client_id || saved.appointment !== row.appointment_id || saved.kind !== row.kind) {
        throw new Error('El registro pendiente no corresponde al contacto seleccionado.');
      }
      this.pendingAttempt = saved;
      this.channel = saved.channel;
      this.result = saved.result;
      this.note = saved.note;
    } catch (e) {
      this.error.set(this.message(e));
    }
  }
  closePanel(): void {
    if (this.busy() || this.pendingRequest) return;
    this.selected = null;
    this.restoreTriggerFocus();
  }
  onPanelEscape(event: Event): void {
    const select = event.target instanceof Element ? event.target.closest('app-custom-select') : null;
    if (select?.querySelector('[role="listbox"]')) return;
    this.closePanel();
  }
  private restoreTriggerFocus(): void {
    const trigger = this.trigger;
    this.trigger = null;
    queueMicrotask(() => trigger?.focus());
  }
  kindLabel(kind: ContactKind): string { return kind === 'APPOINTMENT_REMINDER' ? 'Recordatorio de cita' : 'Seguimiento'; }
  setKind(value: string | number | null): void {
    this.kind = value === 'APPOINTMENT_REMINDER' || value === 'FOLLOW_UP' ? value : '';
  }
  channelOptions(row: ContactCandidate): CustomSelectOption[] {
    return [
      { value: 'PHONE', label: 'Llamada telefónica' },
      { value: 'WHATSAPP', label: 'WhatsApp', disabled: !row.whatsapp_allowed },
    ];
  }
  setChannel(value: string | number | null): void {
    if (this.busy() || this.pendingRequest) return;
    if (value === 'PHONE' || (value === 'WHATSAPP' && this.selected?.whatsapp_allowed)) this.channel = value;
  }
  setSource(value: string | number | null): void {
    if (this.busy() || this.pendingRequest) return;
    if (value === 'VERBAL' || value === 'WRITTEN') this.source = value;
  }
  toggleResult(value: ContactResult): void {
    if (this.busy() || this.pendingRequest) return;
    this.result = this.result === value ? '' : value;
  }
  contactDate(value: string): string { return this.contactDateFormatter.format(new Date(value)); }
  message(error: unknown): string {
    const problem = error as { code?: string; message?: string } | null;
    if (problem?.code === 'PGRST202' || problem?.code === '42883') {
      return 'La función de contactos no está disponible en la base de datos conectada. Solicita revisar la migración de Por contactar.';
    }
    return problem?.message || 'No se pudo completar la operación.';
  }
  whatsappUrl(row: ContactCandidate): string | null {
    const digits = row.whatsapp?.replace(/\D/g, '') ?? '';
    const international = digits.length === 9 && digits.startsWith('9') ? `51${digits}` : digits;
    return row.whatsapp_allowed && international.length >= 10 && international.length <= 15 ? `https://wa.me/${international}` : null;
  }
  async saveAttempt(): Promise<void> {
    const row = this.selected;
    if (!row || this.busy() || !this.auth.hasInSelectedRole('contacts.record')) return;
    if (!this.result) { this.error.set('Selecciona el resultado del contacto.'); return; }
    if (!this.pendingAttempt && this.result !== 'SKIPPED' && this.channel === 'WHATSAPP' && !row.whatsapp_allowed) { this.error.set('No hay consentimiento vigente para WhatsApp.'); return; }
    if (!this.pendingAttempt && this.result !== 'SKIPPED' && this.channel === 'PHONE' && !row.phone?.trim()) { this.error.set('Falta un teléfono para llamar.'); return; }
    if (this.note.length > 500) { this.error.set('La nota admite hasta 500 caracteres.'); return; }
    const scope = this.key(row);
    const input = this.pendingAttempt ?? {
      client: row.client_id, appointment: row.appointment_id, kind: row.kind,
      channel: this.channel, result: this.result, note: this.note, request_id: crypto.randomUUID(),
    };
    this.busy.set(true); this.error.set(''); this.success.set('');
    try {
      this.attempts.save(input, scope);
      this.pendingAttempt = input;
      // Solo registra el resultado. La RPC reconoce reintentos y valida el consentimiento si es un alta.
      const {request_id, ...attempt} = input;
      await this.service.record({...attempt, requestId: request_id});
      this.attempts.clear(input, scope);
      this.pendingAttempt = null;
      this.result = '';
      this.note = '';
      this.selected = null;
      this.success.set('Intento registrado.');
      await this.load(this.page);
      if (this.error()) this.error.set('No se pudo actualizar la lista. Pulsa «Buscar» para volver a consultarla.');
      this.restoreTriggerFocus();
    } catch (e) {
      const code = (e as {code?: string} | null)?.code;
      if (!this.pendingAttempt) {
        this.error.set(this.message(e));
      } else if (rejectedRequest(e)) {
        // La RPC rechazó la operación. Solo una respuesta incierta exige repetir el mismo envío.
        this.attempts.clear(input, scope);
        this.pendingAttempt = null;
        if (code === '23505') {
          await this.load(this.page);
          if (!this.selected) this.restoreTriggerFocus();
        }
        this.error.set([this.message(e), this.error()].filter(Boolean).join(' '));
      } else {
        this.error.set(`${this.message(e)} Reintenta este mismo registro para comprobar el resultado.`);
      }
    } finally { this.busy.set(false); }
  }
  async saveConsent(granted: boolean): Promise<void> {
    const row = this.selected;
    if (!row || this.busy() || this.pendingRequest || !this.auth.hasInSelectedRole('contacts.consent')) return;
    this.busy.set(true); this.error.set(''); this.success.set('');
    if (!granted) {
      // Ocultar el enlace en todas las citas antes de enviar la revocación.
      this.revision++; this.loading.set(false);
      this.rows.update(rows => rows.map(item => item.client_id === row.client_id
        ? { ...item, whatsapp_allowed: false } : item));
      this.selected = { ...row, whatsapp_allowed: false };
      this.channel = 'PHONE';
    }
    try {
      await this.service.consent(row.client_id, granted, this.source);
      this.success.set(granted ? 'Consentimiento de WhatsApp registrado.' : 'Consentimiento de WhatsApp revocado.');
      await this.load(this.page);
    } catch (e) {
      this.error.set(granted ? this.message(e) :
        'No se pudo confirmar la revocación. Actualiza la lista y comprueba el consentimiento antes de usar WhatsApp.');
    }
    finally { this.busy.set(false); }
  }
}
