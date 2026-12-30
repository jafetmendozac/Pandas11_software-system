# Validación

Fecha: 2026-11-24 (America/Lima).

| Criterio | Evidencia | Resultado |
|---|---|---|
| HUC-01, HUC-04 | Prueba Angular: controles juntos, bloque anterior ausente, botón general no omite el horario pendiente. | Correcto. |
| HUC-02–03 | Prueba SQL transaccional local: mueve un item de 08:00–08:30 a 08:10–08:55 y comprueba extremos, 45 minutos previstos, duración cotizada 120 y precio S/ 125.55. | Correcto tras migración de referencia. |
| HUC-02–04 | Suite de agenda y `npm run build`. | 40/40 pruebas y compilación correctas. |

Las primeras ejecuciones de la suite tuvieron timeouts intermitentes en esperas `requestAnimationFrame` de pruebas antiguas de FullCalendar. Se sustituyeron por esperas de tarea y la suite completa pasó. Las pruebas SQL usan datos sintéticos y `ROLLBACK`. Migraciones aplicadas solo a Supabase local; sin despliegue remoto ni recorrido visual manual.

## 2026-12-30 · conservar el horario al guardar otros cambios de la cita

HUC-02 y HUC-04 (RN-13, RN-15). Al quitar un servicio y editar la hora se guarda primero la ficha. Queda abierta para confirmar el horario con la versión nueva. Se probó un conflicto intermedio y la recuperación del borrador. Pasaron las 48 pruebas de Agenda en Chrome Headless.

### Revisión del 30 de diciembre de 2026

HUC-02, AHS-02 y FTS-03, RN-03 y RN-15. En Chrome Headless se compararon las etapas comprobadas y enviadas de 08:10 a 09:30. Cambiar las horas invalida consultas en vuelo y se quita la aprobación al rechazarse el guardado.

## Horario actualizado junto a la nota interna

HUC-04, F4-11 y RN-15. ChromeHeadless, 58/58 en CalendarioComponent. Añadir 15 minutos de servicio actualiza el fin visible y el consultado de 09:00 a 09:15 aunque la nota interna mantenga abierta la ficha. Se conserva un horario que el usuario sí haya editado para guardarlo con la versión actualizada.
