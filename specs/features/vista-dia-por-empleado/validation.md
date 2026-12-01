# Validación

Fecha: 2026-11-24 (America/Lima).

| Requisito | Evidencia | Resultado |
|---|---|---|
| VDE-01–02 | Prueba Angular con dos empleados y dos etapas asignadas por separado; comprueba encabezados y distribución por `employee_id`. | Aprobado. |
| VDE-03 | La misma prueba abre una cita, filtra a un trabajador y navega al día siguiente. | Aprobado. |
| VDE-04 | La prueba selecciona las 08:00 en la columna del segundo empleado y comprueba fecha, hora y asignación en el borrador. | Aprobado. |
| VDE-01–04 | `npm test -- --watch=false --include=src/app/pages/agenda/calendario.component.spec.ts` y `npm run build`. | 37/37 pruebas de agenda; compilación correcta. |

La primera ejecución de la suite tuvo un timeout intermitente en una prueba anterior de FullCalendar; la repetición completa pasó 37/37. No se hizo recorrido visual manual ni se modificó Supabase remoto. La interfaz usa la escala de 00:00 a 24:00 que tenía la vista Día y permite desplazamiento vertical y horizontal.

Corrección VDE-05: la prueba crea tres etapas breves consecutivas y comprueba que cada tarjeta comienza después del final visual de la anterior; la hora mostrada sigue siendo la real. Suite focalizada **38/38** y `npm run build` correctos. No se realizó comprobación visual manual.

Corrección de agrupación VDE-02: cuatro servicios consecutivos de una cita y un trabajador producen una tarjeta 09:00–09:20 con «4 servicios». La prueba de no superposición usa ahora citas distintas. Suite focalizada **40/40** y compilación correctas; sin cambios de datos ni despliegue remoto.
