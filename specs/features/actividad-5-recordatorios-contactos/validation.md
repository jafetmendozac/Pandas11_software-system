# Validación — Actividad 5.3

Fecha: 2026-10-29 (America/Lima). Estado: **implementado y validado en entorno local**, con límites indicados abajo. Plan aprobado mediante «Dale sigue»; requisitos en [requirements.md](requirements.md).

| Criterio | Estado | Evidencia pendiente |
|---|---|---|
| RC-01–RC-02 / RN-01, RN-37 | Validación local parcial | `contact_queue.test.sql` comprueba cita de mañana, seguimiento justo antes/al cumplir 30 días, exclusión por cita futura confirmada y reaparición tras `NO_SHOW`. La consulta filtra clientes retirados por SQL; no se ejecutó prueba aislada de reprogramación ni inspección con datos operativos. |
| RC-03 / RN-39 | Validado localmente | Pruebas de STAFF, OWNER, OWNER inactivo, CLIENT, anon, rol personalizado con permiso delegado, RLS de historial y escritura directa denegada. |
| RC-04 / RN-38 | Validado localmente | Valor legado `whatsapp_opt_in=true` no habilita WhatsApp; OWNER registra consentimiento, STAFF no puede; la revocación sincroniza el booleano y deshabilita la comprobación de WhatsApp. La UI solo ofrece enlace cuando la RPC autoriza. |
| RC-05 / RN-39 | Validado localmente | Registro, reintento con mismo `request_id`, ausencia de duplicado y cierre de oportunidad comprobados por SQL. Prueba Angular conserva ID ante error de red. Concurrencia entre dos operadores no se simuló con dos sesiones simultáneas. |
| RC-06 | Validación parcial | Pruebas DOM de candidato real, enlace condicionado y estado de reintento; compilación correcta. Inspección visual manual de móvil, oscuro, teclado y WhatsApp real pendiente. |
| RC-07 | Validación parcial | Suite SQL/Angular, tipos y build correctos; faltan los escenarios específicos mencionados arriba y aceptación operativa. |

## Cambios comprobados

- `20261029130000_contact_queue.sql` aplicado solo a Supabase local. Crea dos tablas, permisos `contacts.read/record/consent`, RLS y tres RPC públicas. La cola se calcula al consultar, sin scheduler ni envío. `Pandas11.sql` se actualizó como modelo previsto; `notifications` sigue sin migración operativa.
- `/por-contactar` usa `ContactQueueService`, lista paginada y formulario de intento. OWNER/ADMIN pueden registrar o revocar consentimiento; STAFF registra intentos. CLIENT/anon no reciben acceso. El contenido ficticio del dropdown se retiró del encabezado.
- Durante la primera prueba SQL, la política RLS reveló que faltaba `EXECUTE` de `private.contact_operator()` para `authenticated`. Se corrigió la migración y se alineó la instancia local. Una segunda revisión añadió bloqueo de la fila cliente al registrar intentos para serializar con la revocación de consentimiento; la función local se alineó con la versión final de la migración. No se hizo reset.

## Ejecución

- `supabase migration up --local`: aplicada una migración 5.3, sin reset.
- `supabase test db`: **342/342 correctas** en 12 archivos, incluidos 26 casos nuevos de `contact_queue.test.sql`.
- `npx ngc -p tsconfig.app.json --noEmit`: correcto.
- `npx tsc -p tsconfig.spec.json --noEmit`: correcto.
- `npm test -- --watch=false --browsers=ChromeHeadless`: **144/144 correctas**, tres casos nuevos de la página.
- `npm run build`: correcto fuera del sandbox restringido. El primer intento dentro del sandbox abortó con código 134 sin error de código. Persiste el aviso previo de presupuesto CSS de `src/app/pages/inicio/inicio.component.css` (1,46 kB), ajeno a 5.3.

Se usaron cuentas y fechas sintéticas en SQL con `ROLLBACK`. No se consultó Supabase remoto, no se desplegó ni se enviaron comunicaciones. La revisión visual y la aceptación del negocio siguen pendientes; el flujo manual no acredita entrega de WhatsApp ni cumplimiento legal del consentimiento.

## Corrección de aislamiento — 2026-11-13

Con fixtures DEMO persistentes, las aserciones que llamaban `contact_queue()` sin búsqueda recibían además oportunidades ajenas al caso sintético y leían la primera fila equivocada. La prueba ahora filtra por «Contacto sintético» en las comprobaciones del recordatorio, consentimiento y cierre. No cambia la función ni las reglas RN-37–RN-39. `contact_queue.test.sql`: 26/26; suite SQL completa: 370/370.

## Diagnóstico de uso — 2026-11-25

La pantalla distingue una lista vacía de un error: explica los dos criterios de inclusión y sugiere retirar los filtros. Si Supabase responde `PGRST202` o `42883`, muestra que la función de contactos no está disponible en la base conectada. No se amplió la cola a todos los clientes ni se modificaron RN-37–RN-39.

`npx ngc -p tsconfig.app.json --noEmit` pasó. La prueba Angular focalizada pasó fuera del sandbox (4/4); dentro, esbuild abortó antes de ejecutar casos. La prueba SQL focalizada `supabase test db --local supabase/tests/database/contact_queue.test.sql` pasó (26/26) y el catálogo local confirmó función y migración. Una consulta anónima de solo lectura al Supabase remoto configurado en `environment.development.ts` devolvió HTTP 404 / `PGRST202` para `contact_queue`: la función no está disponible allí. No se aplicó ninguna migración remota ni se consultaron datos de clientes.

`npm run build` pasó. Antes de habilitar la página en ese entorno remoto, corresponde revisar su historial de migraciones y aplicar la migración `20261029130000_contact_queue.sql` junto con cualquier dependencia faltante mediante el proceso de despliegue aprobado; después, verificar permisos y RPC con cuentas de prueba.

## Seed para validación manual — 2026-11-26

Se añadió `scripts/seed-contactos-local.mjs`, invocado por `npm run seed:local` y por el comando independiente `npm run seed:contacts`. En Supabase local genera seis clientes y mascotas ficticios: tres recordatorios para mañana (teléfono, WhatsApp consentido e intento sin respuesta) y tres seguimientos (30, 35 y 42 días). El script exige URL local, migración de contactos y cuenta OWNER del seed base; verifica por RPC que aparezcan las oportunidades, salvo que ya se hayan cerrado mediante un intento registrado. No modifica registros ajenos ni reabre contactos cerrados.

Validación inicial: `node --check` correcto; `npm run seed:local` y la repetición del comando independiente funcionaron. `node scripts/test-local-seed.mjs`: 41/41. La prueba SQL de contactos detectó inicialmente que su búsqueda genérica «Seguimiento» coincidía con el nuevo caso persistente; se acotó a «Seguimiento sintético» y pasó 26/26 con los fixtures presentes.

Ampliación de variantes: `npm run seed:contacts` mostró 6/6 pendientes; la repetición dejó seis clientes y seis citas propias, dos consentimientos escritos y un intento `NO_ANSWER`. `private.validate_appointment` aceptó las seis citas; la prueba SQL focalizada pasó 26/26 con los seis casos cargados. No se usaron datos reales ni se escribieron datos remotos.

## Panel de gestión — 2026-11-26

La ficha de contacto se presenta en panel lateral con diálogo y trampa de foco; muestra contexto, teléfono y acción WhatsApp, y registra el resultado con selección explícita. La gestión de consentimiento queda plegada y condicionada al permiso existente. Escape y el botón de cierre devuelven el foco a la fila; un resultado incierto conserva el panel y la identidad de reintento. `npx ngc -p tsconfig.app.json --noEmit` pasó; prueba Angular focalizada 5/5. La revisión visual manual en móvil y modo oscuro sigue pendiente.

Corrección posterior: el filtro de tipo, el canal y el origen del consentimiento usan `app-custom-select`. Las opciones de resultado son botones que alternan su selección con otro clic; sin resultado el botón de guardar sigue deshabilitado. Escape cierra primero un selector abierto. `npx ngc -p tsconfig.app.json --noEmit` pasó y la prueba Angular focalizada pasó 7/7; se cubrieron interacción de los selectores, selección/deselección y cierre con Escape.

## Presentación de la lista — 2026-11-27

Se reorganizaron visualmente filtros, conteo, filas y paginación. Cada fila diferencia tipo, pendiente/intentado aún abierto y autorización de WhatsApp; conserva el mismo botón «Gestionar contacto» y no incorpora enlaces ni acciones nuevas.

`npm test -- --watch=false --browsers=ChromeHeadless --include=src/app/pages/contactos/contactos.component.spec.ts`: 7/7 correctas. `npm run build`: correcto; reportó avisos existentes de RouterLink no usado en ajustes, presupuesto CSS excedido en inicio y dependencia CommonJS de Flatpickr. La inspección visual manual en navegador y la comprobación de móvil/modo oscuro quedan pendientes: el servidor local no se inició.

## 2026-12-30 · retirar WhatsApp al confirmar la revocación

RC-04 (RN-38). Se retira el permiso de todas las citas visibles del cliente antes de volver a consultar. Prueba de regresión en Chrome Headless con recarga fallida y un segundo cliente autorizado. Pasaron las 8 pruebas de Contactos.

## 2026-12-30 · liberar el formulario ante rechazos definitivos

RC-05 y RC-06 (RN-39). Ante un rechazo del servidor se permite cerrar o corregir. Un resultado desconocido mantiene el UUID de reintento. Pasaron las 9 pruebas de Contactos en Chrome Headless, incluido contacto ya cerrado y fallo simultáneo de recarga.

### Revisión del 30 de diciembre de 2026

RC-04 y RN-38. Chrome Headless verificó que al revocar se retira WhatsApp de las citas del cliente incluso al perder la respuesta. Solo la consulta posterior puede volver a habilitarlo. No se enviaron mensajes.

### Revisión del 30 de diciembre de 2026

RN-39, RC-05 y RC-06. En Chrome Headless se simuló un intento sin respuesta ya registrado seguido de una consulta fallida. Se comprobó un solo envío y la apertura de un formulario limpio para un intento posterior.

## Reintento manual tras recarga

RC05 y RN-39. ChromeHeadless, 12/12 en ContactosComponent. Sin respuesta conserva UUID, canal, resultado y nota para el mismo usuario, tipo de contacto y cita, sin copiar campos de teléfono ni abrir WhatsApp. La RPC sigue validando permisos y consentimiento antes de crear registros.
