# Plan aprobado

1. Unir inicio y fin previsto en el bloque de horario de la ficha y dejar visible el intervalo guardado como referencia. Quitar controles repetidos de edición. (HUC-01)
2. Usar el reparto de minutos previsto existente para construir las etapas ajustadas y enviarlas en una llamada de guardado con control de versión. (HUC-02)
3. Extender incrementalmente `save_internal_appointment` para recalcular `planned_duration_minutes` de items existentes desde sus etapas y permitir un ajuste de fin en una cita iniciada si el inicio no cambia. Conservar `private.validate_appointment`, permisos y bloqueo transaccional. (HUC-02–03)
4. Probar en Supabase local cambio simultáneo de inicio y fin con snapshots preservados, rechazo de conflictos, formulario y compilación. (HUC-01–04)

Se aplicó una segunda migración incremental para corregir una referencia ambigua de PL/pgSQL detectada por la primera prueba transaccional. Ambas quedan registradas en orden; la función final es la de la segunda.
