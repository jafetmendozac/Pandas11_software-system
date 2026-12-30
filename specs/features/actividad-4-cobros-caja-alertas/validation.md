# Validación — Cobros comerciales, caja básica y mínimos

Fecha: 2026-10-22 (America/Lima). Estado: COM-01–COM-07 implementados y validados localmente, incluido el recorrido visual de móvil, oscuro y RTL. Pendientes: aceptación operativa y adopción remota.

## Autorización y preflight

El usuario aprobó COM-D01–COM-D05 y el cambio de modelo del [plan](plan.md) mediante «Vamos con eso». Al iniciar, Git solo mostraba sin seguimiento la propuesta SDD de esta funcionalidad; se conservaron los demás archivos. `Pandas11.sql`, migraciones, RLS, servicios y pantallas de ventas/pagos/inventario se contrastaron. `payments` seguía exigiendo cita y no existían cobros de productos, caja ni mínimos. El esquema remoto no fue inspeccionado. `supabase status` necesitó acceso al socket Docker local; se obtuvo para validar únicamente la instancia 55321/55322. No se ejecutó el SQL raíz, reset, cambios remotos, commits ni pushes.

## Entrega y reglas

| Criterio | Evidencia local |
|---|---|
| COM-01 / RN-12, RN-19, RN-27 | `sale_payments` cobra solo subtotal PRODUCT de venta confirmada. Resumen y detalle de venta exponen servicios/cita y productos por separado. SQL verifica venta mixta sin duplicar cobro de cita. |
| COM-02 / RN-02, RN-16–RN-18, RN-27 | OWNER/ADMIN registran PENDING con cinco métodos; solo OWNER verifica/rechaza. RPC con UUID de reintento, versión, tope de producto, RLS y DML directo revocado. SQL/API comprueban rechazo por rol, sobrecobro y dos verificaciones simultáneas del último saldo. |
| COM-03 / RN-21, RN-25, RN-27 | Anulación OWNER de venta confirmada con producto y dinero conserva PAID y marca resolución; disposición RESTOCK/NO_RESTOCK existente permanece obligatoria. |
| COM-04 / RN-28 | Una caja OPEN como máximo. Trigger transaccional impide verificar sin caja y publica una entrada única por cita/producto y método. Cobros PAID históricos no reciben movimientos inventados. Revalidación de permiso después de esperar sesión. |
| COM-05 / RN-29 | Fondo, ingreso/retiro manual OWNER, retiro sin efectivo esperado negativo, totales por medio, contado y diferencia de cierre. Cierre y movimientos con reintentos/versiones; sesiones y movimientos consultables. |
| COM-06 / RN-22–RN-26, RN-30 | `minimum_stock` NULL/entero, consulta paginada de stock ≤ mínimo y filtro en `/productos`. Pruebas de cruce por venta y eliminación de alerta por reposición; sin bloqueo de venta. |
| COM-07 / RN-27–RN-30 | `/caja`, saldos y cobros en `/ventas`, enlace de caja desde `/pagos`, mínimos en `/productos`; build, pruebas Angular y recorrido Chrome con datos sintéticos a 1280 y 390 px en claro, oscuro y RTL. |

## Migraciones y archivos

Se aplicaron seis migraciones incrementales **solo localmente**, en orden: `20261022160000_commercial_payments_cash.sql` (tablas, RLS, RPC y triggers), `20261022163000_product_minimum_stock.sql`, `20261022164000_low_stock_balance_metadata.sql`, `20261022165000_cash_close_alias.sql`, `20261022166000_cash_post_permission_recheck.sql` y `20261022167000_product_minimum_lock.sql`. Las cuatro últimas afinan contratos/correcciones sin editar migraciones ya aplicadas. El modelo de referencia `Pandas11.sql` contiene las entidades nuevas y remite a las migraciones para funciones/políticas. `CommercialService`, modelos, páginas y rutas Angular incorporan el contrato.

## Pruebas ejecutadas

| Comprobación | Resultado |
|---|---|
| `supabase test db` | **272/272** en nueve suites. 37 comprobaciones nuevas en `commercial_cash.test.sql` y cinco de venta mixta añadidas a inventario; regresiones previas verdes. Las pruebas SQL hacen rollback. |
| `node scripts/test-commercial-api.mjs` | **36 operaciones** con autenticación real y fixtures sintéticos: roles/RLS, mínimos, venta, cobro, caja, sobrecobro concurrente, cierre y limpieza. |
| `node scripts/test-payments-api.mjs` | **107 comprobaciones** correctas; fixture actualizado para abrir/cerrar caja y limpiar solo registros propios. |
| `node scripts/test-sales-api.mjs` | **26 comprobaciones** correctas. |
| `node scripts/test-inventory-api.mjs` | **87 comprobaciones** correctas. |
| `npm test -- --watch=false --browsers=ChromeHeadless` | **114/114** correctas, incluidas nuevas pruebas de caja, alerta exacta y reintento de cobro. |
| `npx tsc --noEmit -p tsconfig.app.json` y `tsconfig.spec.json` | Correctos. |
| `npm run build` | Correcto. Persiste advertencia previa: CSS de inicio excede presupuesto en 118 bytes. |
| `supabase db lint --local --schema public` | Sin errores ni advertencias del esquema público. Lint de todas las extensiones reporta diagnósticos preexistentes de pgTAP. |
| `git diff --check` | Correcto para archivos seguidos. |

La primera ejecución de suites SQL mostró fallos esperados en fixtures previos que verificaban cobros sin caja; se actualizaron para abrir sesión. La nueva prueba reveló una ambigüedad de alias en `close_cash`, corregida con migración incremental. La prueba de venta mixta comparó inicialmente `99.00` con el texto exacto `99`; se ajustó la expectativa sin alterar el importe. Una compilación inicial en sandbox terminó con código 134 y una revisión automática posterior agotó su plazo; el build final con acceso autorizado completó correctamente.

## Recorrido visual de cierre

Se inició sesión con la cuenta ficticia OWNER del entorno local y se crearon, exclusivamente en Supabase local, un cliente y producto sintéticos, una venta confirmada de dos unidades, un cobro pendiente de S/ 4.25 y una caja con fondo de S/ 10.00. Se inspeccionaron `/caja`, `/ventas` y `/productos` en Chrome de escritorio (1280 px) y móvil (390 px) en claro, oscuro y RTL; también el diálogo de venta y el filtro de mínimos. No se observó desbordamiento horizontal de la página a 390 px; el diálogo mantuvo desplazamiento interno y foco inicial en «Cerrar». Al verificar el cobro desde la UI, ventas pasó de cobrado S/ 0.00/saldo S/ 10.00 a cobrado S/ 4.25/saldo S/ 5.75, y caja mostró un único movimiento de S/ 4.25 con efectivo esperado S/ 14.25. El filtro mostró 1 unidad frente a mínimo 2. Los registros sintéticos se eliminaron al concluir.

Se corrigieron textos observados en el recorrido: códigos internos de método/estado/rol visibles en ventas y movimientos de caja, instrucción de confirmar una venta ya confirmada y plural «1 unidades». Se reutilizaron las etiquetas de pago existentes; no cambió la lógica financiera ni el esquema. Las capturas y el harness exploratorio fueron temporales y no forman una suite E2E versionada.

Tras estas correcciones, `npm test -- --watch=false --browsers=ChromeHeadless` volvió a pasar **114/114**, `npm run build` terminó correctamente con la misma advertencia previa de 118 bytes en CSS de inicio y `git diff --check` no encontró errores.

## Límites y pendientes

No se probó adopción ni datos de base remota. Para aceptación operativa aún se requiere que personal autorizado revise con casos propios la apertura/cierre de caja, verificación y rechazo de cobros, anulación con disposición de stock y alerta de mínimos. Antes de una adopción remota se necesita identificar el entorno destino, comparar sus migraciones/RLS/datos con `Pandas11.sql` y las seis migraciones, preparar respaldo y secuencia de aplicación, y obtener aprobación específica; no se ejecutan cambios en producción en esta tarea. Los mínimos son avisos dentro de productos, sin notificaciones externas. La caja es un registro operativo; no incluye conciliación bancaria, factura, devolución, múltiples locales ni contabilidad. Los pagos históricos anteriores a esta función permanecen sin sesión y no se asignan por inferencia. Un guardado de producto y su mínimo son dos RPC consecutivas: ante un fallo entre ambas, la UI conserva el formulario y el operador debe recargar/reintentar el mínimo.

## Separar los datos de registro por venta y los motivos por cobro — 2026-12-29

RN-27 y COM-02. Pasaron las 22 pruebas de Ventas en ChromeHeadless. Cambiar de venta limpia los campos del cobro sin enviar. El rechazo usa solo el motivo de su fila. El reintento de un registro incierto mantiene su UUID y contenido.

## Impedir anulaciones mientras se resuelve el registro de un cobro — 2026-12-29

COM-02, COM-07 y RN-27. Pasaron las 24 pruebas de Ventas en ChromeHeadless. Tras perder la respuesta se bloquearon anulación, recarga y cambios de cobros, y se mantuvo disponible el reintento con los datos originales. Al completarlo se recuperaron la anulación y el cierre.

## Reiniciar el efectivo contado al cerrar o cambiar de caja — 2026-12-29

RN-29 y COM-05. Pasaron las 5 pruebas de Caja en ChromeHeadless. Al cerrar y abrir otra caja el campo queda vacío y se exige un nuevo conteo. Un fallo de cierre conserva el conteo si se actualiza la misma sesión abierta.

## Mostrar los saldos y pendientes de cita y productos por separado — 2026-12-29

COM-01, COM-07 y RN-27. Pasaron las 26 pruebas de Ventas en ChromeHeadless. El resumen de cita usa la consulta existente con permiso `payments.read`. Se probó la separación de importes, la omisión en mostrador o sin permiso y el reintento independiente si falla la consulta después de confirmar.

La suite completa pasó 290 de 290 pruebas. La compilación de producción terminó con los avisos previos de RouterLink en la configuración de panfletos, presupuesto CSS de Inicio y módulo de idioma de Flatpickr. En Chrome local, con datos sintéticos y escrituras simuladas, se repitieron los recorridos de Ventas, Caja, Historial y Reportes. La vista de 390 px en modo oscuro separó los saldos sin desbordamiento horizontal. Se comprobó el saldo de cita de S/ 25.00 sobre S/ 45.00, con S/ 20.00 confirmados y S/ 5.25 por verificar. El saldo de productos permaneció en S/ 24.00 con S/ 8.00 aún por verificar. No se ejecutaron migraciones ni operaciones contra producción.

## 2026-12-30 · aislar movimientos pendientes por sesión

COM-05 y COM-07 (RN-29). Un movimiento sin respuesta impide cerrar su caja. Al cambiar de sesión se limpia el formulario y al regresar se recupera la solicitud original, incluso si otro usuario ya cerró esa caja. Pasaron las 6 pruebas de Caja en Chrome Headless.

## 2026-12-30 · identificar cobros por fecha, operación y referencia

COM-02 y COM-07 (RN-27). Se muestran la fecha en Lima y las referencias disponibles en cada tarjeta. Con dos cobros Yape por S/ 12 se comprobaron ambos identificadores junto a su acción de verificación. Pasaron las 27 pruebas de Ventas en Chrome Headless.

## 2026-12-30 · invalidar cobros y saldos cuando falla la consulta

COM-02 y COM-07 (RN-27). Al consultar se retira la información anterior. Una recarga fallida permite recuperar los cobros sin repetir la acción financiera. Pasaron las 28 pruebas de Ventas en Chrome Headless, incluida la verificación seguida de error y recuperación.

## 2026-12-30 · descartar movimientos e historiales de consultas anteriores

COM-05 y COM-07 (RN-29). La sesión y sus movimientos descartan respuestas antiguas. Si falla la consulta se muestra el reintento sin filas ni totales anteriores. Pasaron las 8 pruebas de Caja en Chrome Headless, incluidas respuestas en orden inverso.

### Revisión del 30 de diciembre de 2026

COM-05, COM-07 y RN-29. Prueba en Chrome Headless con un ingreso de S/ 8 y fallo del resumen. Se bloqueó el cierre incluso con un importe anterior. La actualización mostró S/ 18 y requirió volver a contar.

## Movimientos manuales al recargar

COM-05/07 y RN-29. ChromeHeadless, 10/10 en CajaComponent. Tras un fallo de red, el historial identifica la caja con el movimiento pendiente. Solo el mismo usuario en esa pestaña recupera sus datos y UUID. El reintento es explícito y se mantiene bloqueado el cierre hasta resolverlo.

## Cobros de productos al recargar

COM-02/07 y RN-27. ChromeHeadless, 30/30 en VentasComponent. Al volver a la venta en la misma pestaña, el usuario recupera importe, método, operación, referencia y UUID. La prueba verifica que otra venta permanece independiente, que la anulación se bloquea y que la confirmación elimina el envío pendiente.

## Cierre contra un resumen vigente

COM-05/07 y RN-29. La migración 20261230180000 incrementa la versión por movimiento de una caja abierta. Se aplicó solo en Supabase local. El cierre con una versión anterior devuelve 40001, mantiene la caja abierta y obliga a contar de nuevo. Un reintento del mismo movimiento conserva la versión.

- Angular, 11/11 en CajaComponent. Se comprobó también el cambio de versión sin cambio de efectivo.
- PostgreSQL temporal, 54 migraciones y 474/474 comprobaciones de 16 suites con Auth y Storage mínimos. Las 41 de caja cubren la versión después del cobro y el retiro, el cierre obsoleto, la diferencia legítima y el reintento idéntico.
- En la base de desarrollo ya había una caja abierta. La repetición de commercial_cash.test.sql requiere empezar sin caja y se revirtió por ese estado inicial. No se cerró la caja existente. La prueba de API que requiere la misma precondición solo se verificó con node --check.

## Cobros tras anular

COM02, COM07 y RN-27. ChromeHeadless, 32/32 en VentasComponent. La venta anulada muestra su historial y permite al propietario rechazar con motivo sin registrar ni verificar cobros. pgTAP, 476/476 en 16 archivos con datos sintéticos, migraciones en una base temporal y sustitutos locales de Auth y Storage. La anulación conserva PENDING y el rechazo cambia a FAILED.

## Almacenamiento de pestaña no disponible

COM02 y COM07. ChromeHeadless, 65/65 entre Ventas, Caja y Productos. Un error local no revierte visualmente una confirmación ni impide consultar movimientos o historial. Las escrituras sensibles quedan protegidas hasta recuperar el estado y un registro ilegible de otra caja no bloquea la actual.

## Paginación de Caja en móvil

COM-07 y RN-27 a RN-30. A 320 px los dos grupos de navegación ocupan los 254 px disponibles, con botones de 44 px de alto. El indicador tiene su propia fila. Se verificaron los dos grupos al cambiar de ancho y en oscuro y RTL. Pasaron las 13 pruebas de Caja, incluida la independencia entre la página de movimientos y la de sesiones.

### Validación conjunta de las nueve correcciones adaptables

- ChromeHeadless, 372 pruebas correctas. Compilación de producción sin advertencias.
- Chrome local con servicios y datos simulados. Se probaron anchos de 320, 360, 390, 430, 568, 667, 768, 820, 1024 y 1280 px. Revisión puntual de teclado, orientación horizontal, tema oscuro y RTL.
- Pendiente validar teclado virtual y Safari en dispositivos físicos. Sin cambios de esquema, permisos ni despliegue.
