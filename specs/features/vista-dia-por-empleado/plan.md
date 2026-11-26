# Plan aprobado

1. Reutilizar fecha, filtros, resultados cargados y navegación de FullCalendar. Al seleccionar Día, representar una cuadrícula Angular con una escala horaria común y columnas por empleado; mantener las otras vistas en FullCalendar. (VDE-01–03)
2. Posicionar cada etapa con su hora local de Lima y su `employee_id`. Distribuir visualmente los eventos que se solapen dentro de una columna, conservar la apertura de la ficha y la presentación de estados. (VDE-02–03)
3. Ofrecer espacios seleccionables de 30 minutos a OWNER/ADMIN; iniciar el formulario con la fecha, hora y trabajador de la columna. Mantener solo lectura para STAFF y desplazamiento horizontal en espacios estrechos. (VDE-04)
4. Ejecutar pruebas focalizadas de agenda, compilación y revisión de cambios. No agregar dependencias ni modificar Supabase. (VDE-01–04)

Corrección aprobada por la captura del usuario el 2026-11-24 (VDE-05): después de ordenar las etapas por hora real, desplazar hacia abajo la siguiente tarjeta cuando su altura mínima visual cubriría la anterior. Mantener el horario real en el texto y la ficha. Verificar con etapas consecutivas de pocos minutos.

Corrección posterior de VDE-02: agrupar etapas contiguas de la misma cita y empleado antes de posicionar las tarjetas; mostrar la mascota, el intervalo completo y la cantidad de servicios. Conservar tarjetas separadas para relevos de trabajador o citas distintas.
