# Validación de controles personalizados

Revisión local del 29 de diciembre de 2026. Se usaron datos sintéticos y la cuenta de demostración local. Los recorridos visuales se cerraron sin guardar ni eliminar registros.

| Criterio | Verificación y resultado |
| --- | --- |
| CA1 | Chrome en escritorio y móvil emulado. En Productos, búsqueda y selección de Arneses con flechas y Enter, tallas S y M, y limpieza del buscador. En Compras se corrigió y probó que el filtro conserve el nombre y código del artículo de la línea aunque desaparezca de los resultados. Pruebas de Escape, opciones deshabilitadas y restauración del foco. |
| CA2 | Se comprobó la elección de un día de compra, un mes de otro año en Reportes con perfil Propietario y un bloqueo a las 10:32:47. Escape cierra el calendario y mantiene el editor. Pruebas de fecha bisiesta, fechas futuras, último mes de Lima, limpieza, formatos locales y hora inválida. |
| CA3 | La venta de mostrador pasó de una a dos unidades y de S/ 18,50 a S/ 37,00. El borrador permitió elegir cliente y volver a venta sin cliente. Se comprobó la previsualización y el descarte de una imagen sintética. Pruebas de límites de stock, vacío frente a cero, peso decimal, permisos, reintentos y reposición explícita. |
| CA4 | Se abrió la confirmación de eliminación de un tramo comercial en modo oscuro y se canceló con Escape. El foco inicial estaba en Cancelar y regresó al menú de la fila en escritorio. Las pruebas cubren falta de permiso, cancelación, doble confirmación y error del servidor. El panel de auditoría de Pagos se verifica dentro del diálogo, independientemente del filtro plegable. |

## Comprobaciones técnicas

- Suite Angular en Chrome Headless con 276 pruebas aprobadas. En una ejecución previa falló el gesto táctil de Agenda. La repetición completa y las 43 pruebas de Agenda ejecutadas por separado pasaron. No se cambió la lógica de gestos.
- La compilación inicial terminó con advertencias sobre RouterLink en la configuración de panfletos, el presupuesto CSS de Inicio y el módulo CommonJS del idioma español de Flatpickr.
- TypeScript, compilación de plantillas y revisión de espacios de Git correctas. La inspección de plantillas descartó select, datalist, details, controles directos de calendario y confirmaciones del navegador. Las casillas, opciones y archivos mantienen elementos HTML semánticos con interfaz personalizada.
- Chrome con anchos de 1360, 390 y 375 píxeles, temas claro y oscuro y editor de Productos en RTL. Se corrigió la anchura excesiva del encabezado accesible de la tabla de horarios y se verificó el ancho final de 1360 píxeles. Las vistas de ejemplo se revisaron en código y compilación. No se verificaron dispositivos físicos, otros navegadores ni lectores de pantalla.

Se conservan el selector de archivos del sistema, las reglas de negocio y los contratos existentes. Sin dependencias nuevas, consultas adicionales, migraciones ni cambios en producción.

## Calendario en español — 2026-12-30

CA2. Los cuatro componentes que usan la traducción española de Flatpickr importan su versión ESM. La declaración local reutiliza los tipos distribuidos con el paquete. Las estadísticas de la compilación de producción solo incluyen `flatpickr/dist/esm/l10n/es.js` para ese idioma. Una prueba del calendario comprueba el mes «Abril» y el lunes como primer día de la semana. No se modificaron las dependencias ni la lista de excepciones CommonJS.

### Revisión del 30 de diciembre de 2026

F4-UI-03. Se localizó NG0956 al reemplazar la única selección en MultiSelectComponent. Chrome Headless verificó que el elemento visual se reutiliza por posición y que su acción de quitar actúa sobre el nuevo valor. Las opciones disponibles mantienen su identidad por valor.
