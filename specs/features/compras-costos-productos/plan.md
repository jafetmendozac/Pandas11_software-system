# Plan aprobado

1. Crear migración incremental con purchases y purchase_items enlazados a productos y movimientos existentes. RLS de lectura operativa OWNER/ADMIN, escrituras solo por RPC.
2. RPC de compra atómica e idempotente que reutiliza record_inventory_movement con su control de saldo y permisos, bajo mutex existente. Consulta paginada por producto y promedio exacto en PostgreSQL numeric.
3. RPC de cambio explícito de precio con comparación de precio esperado y bloqueo de producto. Solo actualizar precio del catálogo.
4. Añadir diálogo de compra y diálogo de costos/precio en Productos, formularios móviles, foco atrapado, estados de carga/error y conservación de solicitudes inciertas. Reutilizar servicios y controles sin dependencias.
5. Mantener Pandas11.sql y reglas coherentes. Aplicar solo migración nueva en local tras preflight. Pruebas SQL transaccionales con datos sintéticos, Angular y compilación. Registrar resultados.

El inventario anterior excluía costos. Este plan aprobado amplía ese alcance manteniendo RN-22–RN-26. El modelo remoto no se toma como verificado.
