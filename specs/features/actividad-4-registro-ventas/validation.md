# Validación — Registro visual de ventas

Fecha: 2026-10-22. Plan aprobado mediante «Bamos con la implementación». Interfaz implementada y validada localmente con límites de cobertura descritos abajo.

## Entrega

`/ventas` y `/productos` son páginas standalone con rutas lazy, breadcrumb, tarjetas y permisos. El guard comercial consulta una RPC protegida que exige OWNER/ADMIN; el menú realiza la misma comprobación. Se reutilizan RLS y operaciones existentes: sin cambios de esquema, nuevas migraciones, dependencias ni despliegue remoto.

Ventas permite buscar/paginar, consultar detalle, crear borradores con cliente y cita completada opcional, seleccionar productos activos por unidad, confirmar únicamente servicios y anular con motivo/versionado. Los cobros de cita se muestran por referencia y el acceso a pagos exige permiso independiente. Catálogo permite alta/edición/desactivación. Los importes persistidos proceden del servidor; no se suman como números de coma flotante.

## Evidencia ejecutada

| Comprobación | Resultado |
|---|---|
| TypeScript app/spec sin emisión | Correcto |
| `npm test -- --watch=false --browsers=ChromeHeadless` | 100/100 correctas; seis nuevas pruebas de creación/reintento, bloqueo, productos, conflictos, cantidades y motivo, más una regresión de restauración de sesión |
| `supabase test db` | 171/171 correctas, siete suites |
| `node scripts/test-sales-api.mjs` | 26 comprobaciones correctas vía API local; catálogo, exactitud, borrador, idempotencia, detalle, listado, conflictos y roles |
| `npm run build` final | Correcto; advertencia previa CSS de inicio: 118 bytes sobre presupuesto |
| Build local temporal | Correcto, `/private/tmp/pandas11-sales-build` |
| `git diff --check` | Correcto |

Build/pruebas necesitaron ejecución fuera del sandbox: esbuild abortó con 134 y Supabase no pudo escribir telemetría dentro del sandbox. Las pruebas de menú necesitaron un proveedor simulado de SalesService tras incorporar la autorización comercial; se corrigieron y la suite final pasó. API usa exclusivamente 127.0.0.1:55321/55322, cuentas y fixtures propios y los elimina al finalizar; claves locales solo en memoria del script Node, nunca en Angular ni salida.

RV-01–RV-07: implementación y comprobación de contratos existentes; los recorridos UI específicos no cubiertos deben distinguirse de las pruebas SQL/API. RV-08: pruebas unitarias de reintento y conflictos, controles deshabilitados y trampa de foco CDK implementados; recorrido Chrome por menú completado (ver abajo).

## Límites

No hay stock, cobro de mostrador, saldo mixto, caja, edición de líneas persistidas, devolución ni documento tributario. Anulación con dinero exige OWNER en servidor; el botón permite solicitarla a ADMIN y el servidor informa la denegación. El selector comercial nuevo consulta citas completadas por `client_id` antes de paginar; la RPC general de agenda mantiene su contrato. Clientes/citas/productos requieren sus permisos propios; no se amplía RLS.

La revisión Chrome inicial falló al recargar productos durante el ensayo. Se añadió espera de autorización al guard y se corrigió AuthorizationService para reconsultar si una restauración de sesión invalida la carga en curso; no reintenta con usuario nulo tras SIGNED_OUT. La nueva prueba de restauración y las anteriores de cierre de sesión pasan. No se contabilizan intentos fallidos ni excepciones del script temporal como recorridos aprobados. No se verificó entorno remoto ni se hicieron commits/pushes.

## Recorrido Chrome

Build local y usuarios sintéticos: alta de producto desde formulario, elección de cliente y producto, creación de borrador desde UI y bloqueo de confirmación de artículos. OWNER/ADMIN acceden y STAFF recibe denegación. El foco inicial falló al apuntar a Cerrar deshabilitado durante el guardado: se mantiene enfocable con aria-disabled y el método impide cerrar durante envío. El recorrido posterior verificó foco dentro del diálogo. Vista 390px oscuro/RTL sin desborde, sin excepciones JavaScript de aplicación ni conexiones Supabase remotas. El harness es temporal, no una suite E2E versionada.

No se verificaron visualmente confirmación de servicios, anulación con cobro ni cada combinación de permisos: disponen de cobertura SQL/API parcial y controles existentes, pero no se presentan como recorridos humanos completos. Las recargas directas de productos fallaron inicialmente, incluso tras esperar autorización en el guard. Tras corregir la carga invalidada por restauración de sesión en AuthorizationService, el recorrido final incluyó navegación de menú y recarga directa de `/productos`, ambas correctas. No se declara 4.2 completa de punta a punta.

Capturas del recorrido final: `/private/tmp/pandas11-sales-review-Qcz2NO/desktop.png`, `products.png` y `mobile-dark-rtl.png`. Se inspeccionó visualmente la captura móvil oscuro/RTL del recorrido equivalente anterior NPItKi, con contraste correcto y sin desborde. Los artefactos son temporales.

## Rediseño visual de Ventas — 2026-11-30

El listado da prioridad a «Nueva venta» y muestra cliente, estado, total y fecha. El borrador presenta Cliente → Cita opcional → Productos → Revisar; la cita queda retenida y visible al cambiar el selector y se limpia al cambiar de cliente. El detalle diferencia líneas y total, cobros de cita y saldo de productos reportado por el servidor; confirmar/anular conservan permisos y validaciones, y la reposición sigue sin valor preseleccionado.

`npm test -- --watch=false --browsers=ChromeHeadless --include=src/app/pages/ventas/ventas.component.spec.ts`: 11/11 correctas. `npm run build`: correcto; permanecen avisos existentes de RouterLink no usado en ajustes, presupuesto CSS de inicio y CommonJS de Flatpickr. La suite global reportó 250/251 correctas; el único fallo no relacionado está en `pagos.component.spec.ts`, que espera el texto antiguo «Registrado por (ID)».

Con la sesión OWNER/ADMIN autorizada compartida, se inspeccionó `/ventas` y el detalle con datos de demostración locales en escritorio y a 390 px. El detalle conserva scroll vertical interno y no produce desbordamiento horizontal (`body.scrollWidth` y viewport: 390 px); la cita y productos se distinguen, los importes de cita y productos permanecen separados y el saldo proviene del resumen de servidor. En el borrador se eligió un cliente sin guardar: el selector se plegó, el nombre se mantuvo en el resumen y las secciones restantes siguieron accesibles. Se canceló el borrador de prueba sin crear una venta ni registrar cobros. No se inspeccionaron tema oscuro ni RTL en esta actualización.

## Corrección de cobro con resultado incierto — 2026-11-30

`close()` conserva el detalle y `pendingPayment` después de un error ambiguo; `start()` y la apertura de otra venta se bloquean mientras esa solicitud siga pendiente. La UI explica el bloqueo y mantiene «Reintentar mismo cobro» con el UUID/payload original. La prueba focalizada de Ventas pasó 11/11 incluyendo el intento de cierre, el bloqueo de otra venta y el mismo UUID al reintentar. No se altera el contrato RPC ni los estados que permiten descartar una respuesta de error determinista.

Las migraciones `20261130100000_search_completed_appointments_for_client.sql` y `20261130110000_sales_appointment_search_permission.sql` se aplicaron solo a Supabase local. `supabase test db --local supabase/tests/database/sales_appointment_search.test.sql`: 9/9 correctas, incluida la reproducción de página global vacía, filtro/paginación exactos y autorización: OWNER/ADMIN permitidos; STAFF con `appointments.read` y anon denegados. Los fixtures terminan en `ROLLBACK`. La prueba Angular focalizada pasó 12/12 y el build de producción pasó. En `/ventas`, con sesión autorizada, el selector mostró las tres citas completadas de Lucía Herrera; el borrador de verificación se canceló sin guardar.

No se ejecutó ni desplegó la migración en el proyecto remoto vinculado. Regresión completa tras esta corrección: Angular **251/252**; el único fallo es una expectativa obsoleta en `pagos.component.spec.ts` que espera «Registrado por (ID)». `supabase test db --local` ejecutó 353 aserciones, pero no completó la suite: una caja abierta persistente en la base local hizo fallar la preparación de `commercial_cash` y luego interrumpió `payments`/`sales` por el mismo estado. El test aislado de la nueva RPC y los tests Angular focalizados pasaron; no se cerró ni modificó la caja persistente.

## Búsquedas por sección — 2026-11-30

`options()` limpia `optionSearch` solo cuando cambia `optionKind`; búsqueda y paginación dentro de la sección conservan el término. `start()` limpia filtros de un borrador previo. La prueba focalizada de Ventas pasó 13/13, incluida transición de sección y conservación al paginar. En navegador autenticado se buscó un término sin coincidencias en Clientes y se cambió a Productos; el término desapareció y se mostraron los dos productos locales. El borrador vacío se canceló sin guardar ni modificar ventas.

## Aislar la paginación y las decisiones de cobro por venta — 2026-12-29

RV-08 y RN-27. Pasaron las 19 pruebas de Ventas en ChromeHeadless. Se simuló una página de A que llega después de abrir B, se comprobó que conserva el resumen y los cobros de B y se bloquearon ambas decisiones sobre el cobro ajeno. También se descartó un error tardío al reabrir la misma venta.

## Mantener accesible el reintento del borrador pendiente — 2026-12-29

RV-08. Pasaron las 23 pruebas de Ventas en ChromeHeadless. Una prueba del formulario comprueba el estado efectivo de los botones tras una respuesta perdida. Solo el reintento queda operativo en la revisión y su clic real vuelve a enviar el mismo UUID y contenido.

### Revisión del 30 de diciembre de 2026

RV-02, RV-09 y RN-49. Chrome Headless verificó que al pasar de elegir o cambiar cliente a productos se puede reabrir el selector. Se impide enviar al cliente anterior sin confirmarlo y se conserva el artículo al elegir otro cliente. Mostrador sigue admitiendo productos sin cliente.

## Recuperación del borrador

RV08, RN-19 y RN-49. ChromeHeadless, 31/31 en VentasComponent. Nueva venta recupera un envío incierto con el mismo UUID y las líneas originales. La vista recuerda nombre, fecha y totales sin copiar notas de la cita. Solo la acción manual vuelve a enviar la solicitud.

## Venta de mostrador desde el teléfono

RV-08, RN-19 y RN-49. El formulario con un artículo largo medía 266 px dentro de 252. Ahora utiliza los 228 px interiores disponibles a 320 px. En los diez anchos de prueba todos los botones y campos se mantienen dentro del formulario. Se comprobó la selección de cliente en RTL y modo oscuro. Pasaron 34 pruebas de VentasComponent, incluidas cantidades y subtotal al quitar un producto concreto.

## Priorizar el total de mostrador y devolver el foco al cerrar · 2026-12-31

CB04, RV-08, RN-19, 21, 24, 27 y 49. El bloque de cita queda condicionado a la cita vinculada. Se mantiene la separación de saldos y de las acciones de confirmar, cobrar y anular. En 390 × 844 se simuló un borrador de dos unidades por S/ 65.00. Escape y Cerrar devolvieron el foco a Ver detalle. Las pruebas de venta mixta y cobro pendiente verifican saldos, bloqueo del cierre y reintento del mismo envío.

Validación conjunta de las siete correcciones de UI. Se aprobaron 383 pruebas Angular en ChromeHeadless y la compilación de producción, sin advertencias. Se usaron datos sintéticos, emulación táctil, teclado y comprobaciones puntuales en RTL y modo oscuro. Quedan pendientes dispositivos físicos, teclado virtual, lector de pantalla y Safari. Sin cambios de esquema, permisos ni despliegue.
