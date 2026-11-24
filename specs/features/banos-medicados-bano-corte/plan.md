# Baños medicados con Baño y corte — plan aprobado

1. Agregar mediante migración incremental local las dos relaciones de `service_addon_allowed`, tras comprobar los IDs y tipos de los tres servicios. Conservar RLS, permisos, tarifas y duraciones. Ajustar la descripción de la variante para piel delicada solo si aún contiene el texto anterior.
2. Actualizar la portada y RN-43, CNS-02 y SPA-03. La agenda y el catálogo público ya consultan las relaciones del catálogo; no requieren una excepción en Angular.
3. Probar que ambas variantes aparecen y se seleccionan con Baño y corte, mientras Corte estético sigue siendo incompatible. Verificar los dos pares en la base local, ejecutar las pruebas pertinentes y compilar. Registrar resultados en `validation.md`.
