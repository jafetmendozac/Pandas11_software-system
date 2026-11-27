# Plan de UI aprobado

1. Reutilizar ProductosComponent y PurchaseDialogComponent y los servicios actuales. El modelo products/inventory_balances y RN-22–RN-26/RN-30/RN-46 permiten la presentación propuesta.
2. Reorganizar tabla y tarjetas con plantillas compartidas para acciones, estado y stock. Limitar botones de página a cinco para evitar desbordamientos.
3. Renderizar el formulario de producto que el controlador ya abría. Separar errores de editor y preservar ID tras éxito de saveProduct si falla setMinimum.
4. Mejorar encabezados, campos, resumen de costos y pie de confirmación de compra, manteniendo lógica e identidad de reintentos.
5. Ejecutar pruebas enfocadas de productos/compras y build. Revisar en Chrome local y documentar resultados.

Alcance aprobado de interfaz; las operaciones mantienen los contratos y permisos existentes. Los cambios previos de compras presentes en el árbol de trabajo se conservan.
