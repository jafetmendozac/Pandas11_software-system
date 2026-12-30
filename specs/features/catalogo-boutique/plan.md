# Plan aprobado el 29 de diciembre de 2026

1. Añadir product_categories y product_groups con RLS, clasificación opcional de products, restricciones de unicidad y búsqueda paginada con saldos y métricas. Actualizar Pandas11.sql y los contratos de Angular. Desactivar una categoría la retira de nuevas asignaciones y conserva sus artículos.
2. Ampliar Productos con categorías, marca y variantes, foto privada y alta transaccional con mínimo y carga inicial mediante la función de movimientos existente. Guardar la solicitud en el esquema privado para reintentos. Mantener el ID de artículos anteriores al clasificarlos. Usar Storage después de confirmar los datos.
3. Añadir costo de referencia al movimiento INITIAL, exponerlo en la consulta de costos y adaptar el selector de compras. La referencia no cuenta como compra ni se suma dos veces al inventario.
4. Permitir sales.client_id nulo únicamente sin cita. Adaptar creación, búsqueda, confirmación, detalle y cobros. Ampliar el borrador con venta sin cliente, búsqueda, disponibilidad y subtotales exactos. Mantener permisos y comprobación final transaccional.

Validar con datos sintéticos, pgTAP en transacciones revertidas, pruebas Angular, compilación y Chrome local. La versión anterior de RV-03 exigía cliente en mostrador y RN-22 excluía variantes. La aprobación actual sustituye esas limitaciones. Los requisitos históricos de la primera entrega sobre cobros e inventario se leen junto a las validaciones posteriores.

## Corrección del 30 de diciembre de 2026

Enviar `expected_price` en la edición. En `save_catalog_products(jsonb)`, reconocer primero el reintento, bloquear la fila del producto y contrastar importes numéricos antes de escribir. Sin cambios de tablas, firma, roles ni políticas. Aplicar la migración incremental junto con el cliente actualizado. Probar rechazo, atomicidad y repetición con datos sintéticos.
