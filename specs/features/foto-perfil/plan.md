# Plan de foto de perfil

1. Crear un bucket privado `profile-photos` y políticas RLS para lectura, alta, reemplazo y eliminación de `<auth.uid()>/avatar` por la cuenta activa. Documentar la ruta en Pandas11.sql. El modelo relacional de perfiles conserva sus columnas.
2. Usar un servicio de Angular con estado ligado a la sesión para compartir el avatar entre la tarjeta y el encabezado. Descargar el objeto autenticado y actualizar el estado tras completar la escritura.
3. Añadir una vista previa y acciones de guardar, cancelar y quitar en la tarjeta de perfil. Validar el archivo y anunciar el resultado.
4. Compilar Angular y verificar el flujo de Storage con dos cuentas locales, incluyendo aislamiento entre cuentas y acceso anónimo.
