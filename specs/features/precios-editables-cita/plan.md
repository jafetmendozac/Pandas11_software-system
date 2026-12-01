# Plan técnico

1. Mostrar el campo de precio para todo servicio nuevo cotizado salvo Corte de uñas. Mantener la visualización actual del importe de referencia y del rango. (PEC-01, PEC-03)
2. Validar en el formulario el formato de dos decimales, el rango cuando existe y el precio fijo de Corte de uñas. (PEC-02, PEC-03)
3. Crear una migración incremental que ajuste `save_internal_appointment`: permitir cambiar tarifas fijas salvo Corte de uñas, manteniendo las demás validaciones y permisos. No cambiar tablas ni tarifas. (PEC-02–PEC-04)
4. Probar la interfaz, el guardado y el rechazo de Corte de uñas en Supabase local; compilar Angular y registrar los resultados. (PEC-01–PEC-04)

La solicitud y la aclaración del usuario aprobaron este alcance acotado. La migración se aplica solo en Supabase local.
