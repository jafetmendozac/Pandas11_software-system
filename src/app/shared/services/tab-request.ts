import { inject } from '@angular/core';
import { AuthorizationService } from './authorization.service';

interface SavedRequest<T, Context> {
  input: T;
  labels?: string[];
  context?: Context;
}

/** Una solicitud sin respuesta por usuario, pestaña y operación. Nunca se reenvía automáticamente. */
export class TabRequest<T extends { request_id: string }, Context = never> {
  private readonly auth = inject(AuthorizationService);
  private readonly user = this.auth.validatedUserId;

  constructor(private readonly operation: string) {}

  private key(scope: string): string {
    if (!this.user || this.user !== this.auth.validatedUserId) {
      throw new Error('La sesión cambió. Vuelve a abrir la página.');
    }
    return ['pandas11', this.operation, this.user, scope].join(':');
  }

  read(scope = ''): SavedRequest<T, Context> | null {
    const key = this.key(scope);
    try {
      const raw = sessionStorage.getItem(key);
      if (raw === null) return null;
      const saved: SavedRequest<T, Context> = JSON.parse(raw);
      if (!saved.input?.request_id || typeof saved.input.request_id !== 'string') throw new Error();
      return saved;
    } catch {
      throw new Error('No se pudo recuperar el envío. Revisa el historial y el almacenamiento de esta pestaña antes de continuar.');
    }
  }

  save(input: T, scope = '', labels?: string[], context?: Context): void {
    const saved = this.read(scope);
    if (saved) {
      if (JSON.stringify(saved.input) !== JSON.stringify(input)) {
        throw new Error('Hay otro envío pendiente. Recarga la página para recuperarlo.');
      }
      return;
    }
    try {
      sessionStorage.setItem(this.key(scope), JSON.stringify({input, labels, context}));
    } catch {
      throw new Error('No se realizó el envío. Comprueba el almacenamiento de esta pestaña y vuelve a intentarlo.');
    }
  }

  clear(input: T, scope = ''): void {
    // Una respuesta tardía no debe eliminar otra solicitud.
    try {
      if (this.read(scope)?.input.request_id === input.request_id) {
        sessionStorage.removeItem(this.key(scope));
      }
    } catch {
      // La respuesta ya es definitiva. Si queda una copia, su UUID permite conciliarla sin duplicar.
    }
  }
}

export function rejectedRequest(error: unknown): boolean {
  return /^(22|23|40|42)[0-9A-Z]{3}$/.test((error as {code?: string})?.code ?? '');
}
