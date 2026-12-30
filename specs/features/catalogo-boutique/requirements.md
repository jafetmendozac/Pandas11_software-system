# Catálogo de boutique y venta de mostrador

El 29 de diciembre de 2026 se aprobaron las cuatro fases propuestas, foto opcional, costo inicial conocido y venta sin cliente registrado. Alcance interno y local.

- CB01 (RN-20, RN-22, RN-47). Precargar diez categorías, administrar nombre, presentaciones sugeridas y actividad. Admitir nombres libres y registrar varias presentaciones a la vez. Cada artículo conserva su ID, código opcional, precio, mínimo y existencias. Preservar el catálogo anterior sin clasificarlo automáticamente.
- CB02 (RN-22, RN-23, RN-26, RN-30, RN-47). Mostrar indicadores y filtros. Permitir foto privada opcional y primera carga con cantidad entera, motivo y costo unitario opcional. Una operación repetida no duplica artículos ni movimientos. Un error de foto se puede resolver independientemente.
- CB03 (RN-23, RN-46, RN-48). Buscar por categoría y nombre o código al comprar. Conservar las líneas al filtrar. Mostrar costo inicial separado del historial de compras, promedio simple y sugerencia. Confirmar explícitamente el precio.
- CB04 (RN-19, RN-21, RN-24–29, RN-49). Permitir venta de productos sin cliente ni cita, o con cliente y cita opcional. Mostrar existencias y subtotales antes de guardar, impedir seleccionar agotados y revalidar al confirmar. Listado, detalle y cobro conservan las ventas sin cliente. Mantener independientes la confirmación, el cobro y la anulación con decisión de reposición.
- CB05 (RN-21–30). Solo propietario y administrador con permisos. Conservar las restricciones específicas de ajustes, anulaciones y caja, RLS y el comportamiento de reintentos. Sin cambios en la portada ni en producción.

CB01 y CB03 (RN-46). Editar exige conservar el precio original y rechazar toda la operación si el precio vigente ya cambió, incluso al cambiar solo el código. Un envío confirmado conserva su respuesta al reintentar.
