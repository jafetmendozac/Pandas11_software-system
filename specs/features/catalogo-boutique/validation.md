# Validación del catálogo de boutique y mostrador

29 de diciembre de 2026. Angular local en localhost:4200, Supabase de desarrollo en 127.0.0.1:55321. Se verificaron las 51 migraciones anteriores y las restricciones de products y sales. Se ensayó el cambio con reversión antes de aplicar únicamente la migración 20261229230000 mediante `supabase migration up --local`. No se ejecutó el SQL raíz ni se modificó producción.

| Criterio | Evidencia |
|---|---|
| CB01, RN-20/22/47 | Se vieron diez categorías en Chrome. Alta de dos tallas de un modelo en pgTAP, presentación repetida rechazada, reversión completa ante fallo de segunda línea, categoría desactivada fuera de nuevas asignaciones. |
| CB02, RN-23/26/30/47 | Saldo y mínimo por talla, reintento idéntico e incompatibilidad de contenido verificados. RLS de metadatos de Storage comprobada con ruta correcta e incorrecta. En Chrome se previsualizó y descartó una imagen PNG sintética. La prueba Angular simula fallo de Storage tras guardar. |
| CB03, RN-46/48 | Primera carga con costo al crear y desde Movimientos. Promedio sin compras ausente. Una compra posterior de S/ 8.50 sugiere S/ 17.00 pese al costo inicial de S/ 7.25. El selector en móvil conserva producto tras cambiar de categoría. |
| CB04, RN-19/21/24–29/49 | Borrador, consulta, confirmación sin cliente, cobro pendiente, anulación con reposición y prevención de cita anónima en SQL. En Chrome se añadió un producto demo, se cambió a cliente y se volvió a mostrador conservando el subtotal. Angular comprueba agotados, cantidades y aritmética en centavos. |
| CB05, RN-21–30 | Se comprobaron accesos de propietario, administrador, personal, cliente y visitante con datos sintéticos. Los ensayos de escritura SQL terminan con ROLLBACK. |

## Comprobaciones técnicas

- Compilación de producción en salida temporal correcta. Persisten los avisos de RouterLink en panfletos, presupuesto CSS de la portada y Flatpickr CommonJS. `ngc -p tsconfig.app.json --noEmit`, `tsc -p tsconfig.spec.json --noEmit` y `git diff --check` correctos.
- ChromeHeadless focalizado en Productos, Compras y Ventas, 40/40. Suite general, 263/264. El fallo previo de pagos.component.spec.ts:33 aparece también en la ejecución anterior a esta entrega. La prueba consulta el primer details, que corresponde a Más filtros y no al apartado de auditoría del diálogo.
- PostgreSQL local, 45/45 en boutique_catalog.test.sql en su versión final, 37/37 en product_purchases y 9/9 en sales_appointment_search. La caja abierta preexistente impide correr tres archivos históricos en su estado inicial esperado. Se mantuvo abierta.
- En una base temporal vacía del mismo contenedor se ejecutaron las migraciones y seis archivos de pruebas con funciones y tablas mínimas de Auth y Storage para fixtures. Pasaron las 216 aserciones de esa ejecución (35 de catálogo, 64 de inventario, 37 de compras, 34 de ventas, 9 de citas y 37 de caja). La base temporal se retiró. Las diez aserciones adicionales de catálogo se comprobaron luego en Supabase local con sus políticas de Storage.
- Chrome con cuenta demo y búsquedas de clientes y ventas simuladas, catálogo local, vistas 1360 y 390 px sin desborde horizontal de página. Se comprobaron categorías, alta de dos presentaciones, móvil oscuro RTL, compras y mostrador. No se guardaron operaciones desde el navegador.

## Límites

No se subió un archivo persistente al servicio Storage ni se validó la descarga de una foto real de extremo a extremo. La prueba de políticas en SQL usa metadatos transitorios. No se cargaron existencias, costos ni precios reales. El usuario puede clasificar el catálogo anterior desde Editar. La categoría de productos veterinarios no certifica la autorización de artículos específicos.

## 2026-12-30 · rechazar ediciones con un precio desactualizado

CB01 y CB03 (RN-46). Aplicada únicamente en Supabase local la migración 20261230113000. Pasaron 89 pruebas SQL de catálogo y compras y 17 de Productos en Chrome Headless. Se comprobó que un precio obsoleto o ausente impide cambios parciales y que el reintento confirmado se reconoce antes de validar el precio.

## Alta sin SKU tras recargar

CB02, CB05, RN-26 y RN-47. ChromeHeadless, 20/20 en ProductosComponent. El alta con tres unidades y sin categoría ni SKU recupera los mismos datos y UUID. Una foto local pendiente requiere volver a seleccionarla en Editar. El archivo no se guarda en la pestaña.
