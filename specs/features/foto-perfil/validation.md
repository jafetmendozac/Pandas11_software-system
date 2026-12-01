# Validación de foto de perfil

- FP-01 y FP-02. Cinco pruebas focalizadas de Angular en Chrome Headless. Cubren la vista previa, el reintento ante error, la eliminación, el cambio inmediato del avatar del encabezado y el flujo existente de contraseña. Las pruebas de UI usan servicios simulados.
- FP-01, FP-02 y FP-03. Migración aplicada con `supabase migration up --local`. `node scripts/test-profile-photos-api.mjs` verificó alta, lectura, reemplazo y eliminación con dos cuentas sintéticas, acceso denegado entre cuentas y para visitantes, rechazo de una ruta adicional, de un tipo no permitido y de un archivo superior a 5 MB. La prueba limpia sus cuentas y objetos.
- Compilación de producción correcta. Persisten las advertencias existentes del presupuesto CSS de inicio, la importación de Flatpickr y el RouterLink sin uso en la configuración de panfletos.

La verificación se realizó localmente. Para publicar, la migración de Storage debe estar aplicada al proyecto Supabase de destino antes de desplegar Angular en Vercel.
