# Plan — Registro visual de ventas

Fecha: 2026-10-22. Estado: aprobado mediante «Bamos con la implementación» el 2026-10-22; implementación local realizada; resultados y pendientes en validation.md.

## Propuesta técnica

1. Revisar permisos/roles del servicio de autorización y los selectores existentes de clientes/citas. Reutilizar consultas paginadas autorizadas. No usar consultas privilegiadas ni relajar RLS para llenar selectores; si falta contrato de consulta que requiera SQL, presentar ese cambio antes de ejecutarlo.
2. Crear componentes standalone bajo `src/app/pages/ventas/` y `src/app/pages/productos/`, siguiendo pagos y los componentes compartidos de tarjetas, breadcrumb y modal. Añadir rutas lazy y navegación condicionadas por permiso y rol activo OWNER/ADMIN. La autorización del servidor permanece obligatoria.
3. Conectar `SalesService` y `sale.models.ts`: listado/detalle, creación con selección paginada, confirmación restringida y anulación con motivo/versionado. Reutilizar validación y formato decimal existentes, sin usar coma flotante para sumar dinero. Mostrar cobros confirmados de cita por separado del total de venta.
4. Conectar catálogo simple por `saveProduct` y `products`; validar cantidades enteras, nombre/SKU y precio. Tras guardar, recargar datos persistidos. No ofrecer eliminación, existencias o modificación de líneas persistidas.
5. Conservar UUID/payload ante fallos de red ambiguos; permitir reintentar exactamente la creación enviada antes de modificarla. Manejar expiración de sesión, errores de permisos, conflictos, resultados vacíos y respuestas obsoletas; bloquear acciones durante envío y restaurar foco al cerrar modales.
6. Enlazar pagos de cita con el query param existente y permiso independiente. No modificar el registro/verificación de pagos ni inventar saldo cobrado de productos.
7. Ejecutar validación RV-01–RV-08 y documentar resultados. Actualizar matriz, anexo comercial, roadmap y estado de documentos de 4.1 para reflejar primera entrega de 4.2, manteniendo explícito lo pendiente.

## Modelo y seguridad

Referencia: `Pandas11.sql`, migraciones `20261021090000`, `20261021093000`, `20261021100000` y servicio Angular. Se conservan FK de cliente/cita/producto, captura de precio, unicidad por cita activa, estados, versión e idempotencia. RLS exige rol OWNER/ADMIN además de permisos; las RPC realizan escrituras y restricciones de confirmación/anulación. `payments` conserva su FK obligatoria a cita.

La primera entrega no propuso cambios de esquema ni migraciones y no ejecutó el SQL raíz o despliegues remotos. La corrección de revisión aprobada el 2026-11-30 añade una RPC incremental solo local para búsqueda exacta de citas completadas; no agrega ni altera tablas. No se ejecutó el SQL raíz ni se hizo despliegue remoto. Sin nuevas dependencias, commits o pushes.

## Validación prevista

- Pruebas Angular de autorización/rutas, creación y reintento, productos no confirmables, cobros por referencia, anulación por rol, conflictos, errores y respuestas fuera de orden. Reutilizar pruebas de servicio existentes donde las haya y añadir cobertura pertinente de las operaciones conectadas.
- Tipos app/spec, suite Angular disponible y build de producción. Registrar por separado la advertencia previa de presupuesto CSS de inicio si persiste.
- SQL/RLS local: suite existente de ventas y regresión disponible con datos sintéticos; prueba API de las RPC conectadas para cubrir el límite PostgREST no acreditado por 4.1. No reset ni datos reales; limpiar únicamente fixtures propios.
- Recorrido local OWNER/ADMIN y acceso denegado STAFF/CLIENT; catálogo, cita completada, borrador mixto, confirmación de servicios, enlace a pagos y anulación. Revisar escritorio/móvil, oscuro/RTL y foco. Si una herramienta o entorno impide una verificación, registrar la limitación sin declararla aprobada.

El resultado no cerrará cobro de mostrador ni inventario. Requisitos y validación en [requirements.md](requirements.md) y [validation.md](validation.md).

Durante la validación se corrigió una carrera de restauración de sesión en AuthorizationService que impedía la recarga directa comercial. Se reconsulta una carga invalidada solo si existe identidad vigente, conservando la denegación tras salida; se añadió prueba de regresión. Sin cambio de permisos, SQL ni alcance de pagos.

## Correcciones de revisión — 2026-11-30

El usuario aprobó añadir `search_completed_appointments_for_client` como RPC/migración incremental para aplicar el filtro exacto por cliente antes de paginar; la RPC general de agenda permanece sin cambios. Filtra citas INTERNAL/COMPLETED, búsqueda y página en servidor y exige `appointments.read` junto con `sales.manage` mediante el guard OWNER/ADMIN existente. La aprobación es solo para implementación/validación local, sin despliegue remoto. También se conserva el UUID de un cobro con respuesta incierta impidiendo cerrar la venta o iniciar otra hasta reintentar el mismo envío.

La búsqueda compartida del borrador se limpia al cambiar de sección, no al paginar o buscar en la sección actual. `start()` también limpia el término para que un borrador nuevo no herede filtros del anterior.

## Ajuste visual aprobado — 2026-11-30

El usuario aprobó reorganizar `/ventas`: listado con «Nueva venta» principal y filas reconocibles; borrador ordenado en Cliente, Cita opcional, Productos y Revisar, con selecciones visibles y corregibles; detalle separado entre líneas/total, cobros de cita, saldo/cobros de productos y acciones; estilos distintos para confirmar y anular, conservando la elección explícita de reposición y el aviso de que confirmar no acredita dinero. Se conserva el formato monetario, los permisos, los UUID/payload idempotentes, validaciones y llamadas existentes. No se modifica esquema, RPC, RLS ni reglas de negocio.
