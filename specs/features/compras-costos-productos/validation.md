# Validación — Compras y costos

Fecha 2026-11-26, America/Lima. Plan aprobado mediante «Si lo apruebo». Implementación y migración aplicadas localmente.

## Resultado por requisito

| Criterio | Evidencia |
|---|---|
| CMP-01 / RN-22–RN-23 | purchases y purchase_items, FK a movimientos, compra multilínea atómica. Cantidades enteras, costos positivos hasta dos decimales y producto único por compra. Fallo en segunda línea conserva saldo y número de compras originales. |
| CMP-02 / RN-46 | Costos 10/15/18 con cantidades 2/50/3 producen promedio14.33, sugerido28.67 y stock55. SQL numeric calcula doble antes de redondear; Angular usa centavos BigInt en subtotales y total previo. |
| CMP-03 / RN-46 | Compra conserva precio25; confirmación manual permite29; reintento idéntico exitoso y precio esperado obsoleto rechazado. Venta creada antes conserva25. Elegir sugerido en Angular no llama a guardar. |
| CMP-04 / RN-26 | Consulta paginada por producto y orden fecha de compra/registro/ID. Costos ausentes generan NULL, sin promedio inventado. RLS y grants impiden editar/borrar compras. |
| CMP-05 / RN-23, RN-26 | OWNER/ADMIN registran; STAFF/CLIENT/anon denegados. RLS oculta compras a STAFF. UUID de compra y payload se conservan ante error de red; contenido distinto con mismo UUID rechazado. Precio incierto conserva importe esperado y nuevo. |
| CMP-06 | Tipos, build, SQL e interfaz Angular verificados como se detalla abajo. |

## Ejecución

- Preflight de lectura en base local127.0.0.1:55322: inventory_movements presente, purchases ausente y última migración20261124030000.
- `supabase migration up --local`: aplicada únicamente20261126010000_product_purchases.sql. Sin reset. No se inspeccionó base remota.
- `supabase test db supabase/tests/database/product_purchases.test.sql supabase/tests/database/inventory.test.sql`: 101/101 PASS finales. Fixtures UUID aleatorios dentro de BEGIN/ROLLBACK, sin datos reales.
- `npm test -- --watch=false --browsers=ChromeHeadless`: 242/242 PASS en primera ejecución con las cinco pruebas iniciales de compras.
- Después de añadir verificación de centavos exactos e interacción de plantilla/Escape, suite enfocada `--include=src/app/shared/components/products/purchase-dialog/purchase-dialog.component.spec.ts`:7/7 PASS. No se repitió toda la suite por esos dos casos.
- TypeScript de aplicación y specs: correcto.
- `npm run build` final: correcto. Advertencias existentes de importaciones sin uso en Productos/HomeFlyers, presupuesto CSS de inicio y CommonJS de Flatpickr.
- `supabase db lint --local`: sin incidencias en funciones nuevas; advertencia existente de volatilidad en public.contact_queue.
- `git diff --check`: correcto.

Build/tests restringidos terminaron134 al iniciar compilación; funcionaron fuera del sandbox. Revisión automática rechazó inicialmente las pruebas SQL por supuesto riesgo de reset. Tras inspeccionar y acreditar BEGIN/ROLLBACK en los dos archivos, se autorizó el mismo comando y terminó correctamente.

## Límites

Plantilla nueva ejecutada en ChromeHeadless, valores y cierre con Escape comprobados. Falta inspección visual manual del flujo completo en móvil, oscuro y RTL y ensayo de compra desde una sesión real del panel. No se ejecutó ensayo nuevo de concurrencia con conexiones separadas; las escrituras reutilizan el mutex transaccional y los controles existentes de inventario.

El promedio se usa para sugerir precio comercial. Los costos históricos ausentes quedan fuera. Las compras confirmadas son inmutables y esta entrega no incorpora edición/anulación de compras. La entrada manual previa sigue disponible para movimientos sin costo y no cuenta en el promedio. Registrar compra no registra egreso de caja. No se creó un reporte de utilidad.

## 2026-12-30 · conservar el precio escrito al paginar el historial

CMP-03 y CMP-04 (RN-46). La navegación conserva el borrador del mismo artículo y advierte si cambió el precio de referencia. Pasaron las 10 pruebas de Compras en Chrome Headless. En la aplicación local se mantuvo S/ 32.50 al ir a la página 2, sin enviar un cambio de precio.

## Reintentos de compras al recargar

CMP-05 y RN-23/RN-26. La pestaña conserva por usuario el UUID, fecha, productos, cantidades y costos antes de enviar. Al volver se recupera la operación sin reenviarla automáticamente. Un rechazo definitivo permite corregirla. Si falla el almacenamiento se bloquea el envío.

ChromeHeadless, 12/12 en PurchaseDialogComponent. Se comprobó la recuperación fuera de la primera página del catálogo, la limpieza tras confirmar y el bloqueo si cambia la sesión o falla la escritura.
