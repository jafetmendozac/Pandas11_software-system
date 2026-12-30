# Validación — UI de Productos

Fecha de cierre 2026-11-27, America/Lima. Propuesta aprobada mediante «Aplicalo».

## Cambios comprobados

| Criterio | Resultado |
|---|---|
| PUI-01 | Encabezado con acción principal Registrar compra y secundaria Nuevo producto. Búsqueda por nombre/SKU, filtro Stock bajo y paginación de hasta cinco botones numéricos. |
| PUI-02 | Tabla de escritorio y tarjetas móviles comparten presentación de estado, stock y acciones. Stock positivo normal neutro, mínimo ámbar, cero agotado y saldo ausente Sin información. Retiradas las casillas de selección sin acción. |
| PUI-03 | Acciones Costos y precio, Movimientos y Editar; confirmación de compra visible en pie. Resumen de costo promedio, sugerencia y precio vigente. Tests anteriores de solicitudes inciertas y precio explícito siguen pasando. |
| PUI-04 | Formulario renderizado para creación/edición, con nombre, SKU, precio, mínimo y estado. Prueba desde acción normal abre formulario y envía guardado. Ante error mantiene datos. Fallo de setMinimum tras crear conserva ID y reintenta actualizando el mismo producto. |
| PUI-05 | Chrome local con cuenta ficticia de propietario: escritorio1440, móvil390, modo oscuro, RTL, foco inicial y regreso al botón tras Escape. Sin desbordamiento horizontal en las vistas comprobadas. |

## Verificación técnica

- `npm run build`: correcto en versión final. Advertencias anteriores de RouterLink sin uso en HomeFlyers, presupuesto CSS de inicio y CommonJS de Flatpickr. Retirado el import sin uso de ComponentCard en Productos.
- `npm test -- --watch=false --browsers=ChromeHeadless --include='src/app/pages/productos/productos.component.spec.ts' --include='src/app/shared/components/products/purchase-dialog/purchase-dialog.component.spec.ts'`:19/19 PASS finales, incluidos tres casos nuevos sobre formulario, persistencia fallida y reintento después de guardar parcialmente el mínimo.
- `tsc --noEmit` para aplicación y specs: correcto.
- `git diff --check`: correcto.

Sin cambios nuevos de esquema ni operaciones SQL para esta mejora visual. Se conservan las migraciones y archivos pendientes de la funcionalidad de compras implementada en el turno anterior.

## Evidencia visual y límites

Chrome headless con perfil temporal exclusivo y servidor Angular en127.0.0.1:4201, configuración local contra55321. Acceso con cuenta demo documentada y selección del rol Propietario ya existente. Capturas inspeccionadas en /private/tmp/pandas-products-desktop.png, pandas-products-mobile.png, pandas-product-editor-mobile.png, pandas-purchase-mobile-dark.png y pandas-costs-rtl-dark.png. Verificadas la apertura del editor, foco en nombre y cierre por Escape con restauración al botón original.

Las inspecciones fueron de lectura y formularios sin confirmar datos. El guardado de producto y la conservación ante errores se verificaron con servicios simulados en ChromeHeadless. Las pruebas anteriores de compras/inventario están documentadas en su propia validación. No se realizó un nuevo registro real de compra ni guardado de producto en la base durante la revisión visual.

Al repetir la comprobación de sesión tras la última recarga, la aplicación quedó esperando al backend. Se reprodujo con un perfil temporal restablecido y se comprobó que http://127.0.0.1:55321/auth/v1/health no respondía en5segundos (curl28, HTTP000). Esa revisión quedó limitada en el intento anterior. La limitación se cerró con la comprobación posterior documentada abajo. Las capturas anteriores y las pruebas/build finales sí se completaron.

## Comprobación posterior de sesión — 2026-11-27

Solicitud del usuario de completar la revisión pendiente. Supabase Auth local respondió HTTP200 y Docker informó contenedores saludables. El servicio ya respondía al iniciar esta comprobación. No fue necesario reiniciar contenedores y no se determinó la causa del tiempo de espera anterior.

Revisión con perfil limpio de Chrome y servidor Angular local4201 conectado a Supabase55321:

- Inicio de sesión desde /signin con cuenta ficticia documentada: correcto.
- Selección del rol Propietario existente y acceso directo a /productos: correcto.
- Dos recargas completas, ignorando caché: conservaron sesión, rol y catálogo.
- Apertura/cierre mediante Escape de Nuevo producto, Costos y precio y Movimientos: correctos. La consulta de costos cargó el campo de precio vigente.
- Vistas1440 y390píxeles: sin desbordamiento horizontal. Capturas de ambas inspeccionadas en /private/tmp/pandas-session-products-1440.png y /private/tmp/pandas-session-products-390.png.
- Sin excepciones JavaScript durante el recorrido supervisado.

La revisión pendiente de sesión y carga de Productos queda completada. Se realizaron lecturas y apertura de formularios, sin confirmar compras ni modificar productos. Solo se actualizó este documento para registrar la evidencia adicional.

## Catálogo y alta en móvil

PUI-01 a PUI-05 y RN-22 a RN-26. A 390 × 844 el primer artículo ocupa de y=598 a y=803, con precio, existencias y acciones visibles. A 320 px se comprobó el formulario en una columna, sin recortar el control de stock mínimo. Se abrió Movimientos en oscuro y RTL. Pasaron 21 pruebas de ProductosComponent, incluido el filtro combinado de stock bajo.
