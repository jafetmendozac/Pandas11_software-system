# Vista Día por empleado

Estado: aprobado por el usuario el 2026-11-24. Aplica solo a la agenda interna.

| ID | Criterio de aceptación | Reglas |
|---|---|---|
| VDE-01 | La vista Día muestra una columna por empleado activo, incluso sin citas; las etapas asignadas a trabajadores retirados también tienen columna cuando aparecen en un histórico del día. | RN-03, RN-13 |
| VDE-02 | Cada etapa de una cita se dibuja en la columna de su trabajador y a su hora en Lima. Si hay relevo, cada tramo aparece bajo el empleado correspondiente. Las citas superpuestas se pueden distinguir y abrir. | RN-01, RN-03, RN-10, RN-15 |
| VDE-03 | El filtro Empleado con «Todos» muestra todas las columnas y al elegir uno muestra solo la suya. Estado, búsqueda, navegación de fecha y apertura de ficha mantienen su comportamiento. | RN-13, RN-14 |
| VDE-04 | Quien puede crear citas puede seleccionar un espacio de media hora en la columna de un trabajador; el formulario recibe fecha, hora y trabajador. STAFF solo consulta. La vista es desplazable horizontalmente en pantallas estrechas. | RN-03, RN-13 |
| VDE-05 | Las etapas muy breves consecutivas se muestran en orden sin que sus tarjetas se tapen; cada tarjeta conserva visible la hora real. | RN-03, RN-15 |

No se cambian las otras vistas, las reglas de disponibilidad ni el modelo de datos. El SQL local ya relaciona `appointment_item_staff.employee_id` con cada etapa.
