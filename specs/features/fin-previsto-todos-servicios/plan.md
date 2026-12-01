# Fin previsto para todos los servicios — plan aprobado

1. Calcular en Angular un reparto determinista de los minutos planificados para todos los servicios de una cita nueva. Recalcular inicios consecutivos, mostrar la duración total elegida y usar esos intervalos al consultar disponibilidad y construir el payload. Preservar los snapshots de cotización y precio.
2. Añadir una migración incremental local que permita `planned_duration_minutes` en más de un servicio al crear la cita. Conservar el contrato de la RPC, permisos, RLS, validación de etapas, cobertura y conflictos. `Pandas11.sql` ya permite minutos planificados positivos por item; no requiere cambio estructural.
3. Probar el ejemplo 21:10–21:55, una prestación sola, un reparto extremo, la consulta de disponibilidad, el guardado atómico y el rechazo de un intervalo imposible. Ejecutar pruebas Angular, SQL local y compilación; registrar resultados.

Ampliación de presentación solicitada el 2026-11-23: mostrar la fecha calendario en el bloque de horarios y mover la hora de inicio junto a la hora prevista de término, sin cambiar los valores, permisos ni la validación. Verificar la fecha visible y la proximidad de ambos controles en la prueba focalizada de agenda.

Corrección aprobada el 2026-11-24 para FTS-05: conservar el trabajador ya elegido al añadir y cotizar servicios, considerar incompleta la selección cuando falte alguna etapa, y exigir esa asignación antes de mostrar disponibilidad aprobada o guardar. Verificar únicamente el flujo afectado con pruebas de agenda y compilación. Sin cambios de esquema ni de permisos.
