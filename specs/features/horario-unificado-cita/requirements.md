# Horario unificado de cita existente

Estado: aprobado por el usuario el 2026-11-24 (America/Lima).

| ID | Criterio | Reglas |
|---|---|---|
| HUC-01 | La ficha editable muestra horario guardado, fecha, inicio y fin previsto en un solo bloque, con «Guardar horario». Se retiran el bloque de fin separado y el inicio duplicado bajo servicios. | RN-01, RN-13, RN-15 |
| HUC-02 | El botón guarda inicio y fin en una operación, distribuyendo los minutos previstos entre las etapas y conservando duración cotizada, precios y trabajadores. Un error conserva el formulario y no persiste cambios parciales. | RN-03, RN-07, RN-10, RN-12, RN-15 |
| HUC-03 | El servidor conserva permisos, versión, validación laboral, horario comercial y conflictos. Puede ajustarse el fin de una cita iniciada si el inicio guardado no cambia y el nuevo fin es futuro. | RN-01, RN-03, RN-13, RN-15 |
| HUC-04 | Los cambios pendientes de otros campos se guardan antes de modificar el horario; el botón general no ignora silenciosamente un borrador de horario. | RN-13, RN-15 |

`Pandas11.sql` ya permite `planned_duration_minutes` positivo por item. El cambio requiere una migración funcional, sin tablas ni columnas nuevas. No se comprobó el esquema remoto.
