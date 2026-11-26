# Fin previsto para todos los servicios — requisitos

Estado: aprobado por el usuario el 2026-11-23 (America/Lima) para el formulario «Crear cita». Amplía AFP-06 y RN-15; AFP-01 sobre cambiar el fin de una cita existente conserva su alcance anterior.

| ID | Criterio de aceptación | Reglas |
|---|---|---|
| FTS-01 | En una cita nueva con cualquier principal y adicionales compatibles, o una prestación vendible sola, la hora prevista elegida determina la duración total de la reserva. La cotización, los precios y los nombres quedan intactos como referencia. | RN-04, RN-05, RN-12, RN-15, RN-43 |
| FTS-02 | Si el principal puede absorber el ajuste dejando al menos un minuto por etapa, los adicionales conservan sus minutos cotizados. Si no, el total se reparte proporcionalmente entre todas las etapas, con mínimo de un minuto cada una y sin huecos. Las etapas manuales de baño/corte conservan su proporción al ajustar. Un intervalo menor que la cantidad de etapas se rechaza con un mensaje claro. | RN-07, RN-10, RN-15 |
| FTS-03 | La consulta de disponibilidad y el guardado usan los mismos intervalos planificados; respetan el horario comercial al inicio, turnos, bloqueos, habilidades, conflictos, permisos y mismo día. Si el servidor rechaza la cita, no persiste una reserva parcial. | RN-01, RN-03, RN-07, RN-13, RN-15 |
| FTS-04 | En «Crear cita», la fecha seleccionada en el calendario aparece en el mismo bloque que la hora de inicio y la hora prevista de término; las dos horas se muestran lado a lado cuando hay servicios cotizados. | RN-01, RN-15 |
| FTS-05 | Si se añade o cotiza otro servicio después de seleccionar el trabajador de toda la atención, la asignación se conserva en sus etapas. Si alguna etapa queda sin trabajador, el selector no muestra una selección completa, la disponibilidad no aparece aprobada y el guardado pide completar la asignación. | RN-03, RN-13, RN-15 |
| FTS-06 | «Comprobar disponibilidad» consulta únicamente al trabajador asignado a cada etapa y muestra incidencias solo de esos trabajadores. | RN-03, RN-13, RN-15 |

Ejemplo: Rocky, Baño estético 90 min y Baño medicado 15 min, inicio 21:10 y fin elegido 21:55: 30 min planificados de baño y 15 min de medicado. El servidor conserva 90 y 15 como duraciones cotizadas y valida la ocupación 21:10–21:55.
