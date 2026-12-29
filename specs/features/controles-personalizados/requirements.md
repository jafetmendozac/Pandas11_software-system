# Controles personalizados

Se aprobó el alcance de toda la aplicación, incluidas las vistas de ejemplo. Este cambio de presentación sustituye la indicación histórica de usar controles nativos en fase 3.

- **CA1.** Los desplegables usan el selector compartido, con búsqueda en listas largas, teclado, foco visible y opciones inactivas. Las presentaciones admiten sugerencias y texto libre. Se mantienen los permisos y los filtros (RN-01, RN-13, RN-43 a RN-49).
- **CA2.** Calendarios y horas en español, también en móvil. Los modelos conservan fechas locales, precisión de segundos cuando corresponde, límites y meses de Lima (RN-13, RN-31 a RN-36, RN-40 a RN-42).
- **CA3.** Cantidades con escritura y botones, casillas, opciones, paneles y carga de archivos con apariencia de Pandas11. El sistema sigue eligiendo los archivos. Mantener validaciones, reintentos, bloqueos y decisión explícita de reposición (RN-16, RN-19, RN-21 a RN-30, RN-43 a RN-49).
- **CA4.** La tabla pide confirmación en un diálogo accesible. Cancelar conserva los datos. Los errores se muestran en la vista. Revisar teclado, tema oscuro, RTL y móvil (RN-01, RN-13).
