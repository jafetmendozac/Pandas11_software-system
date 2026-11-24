# Baños medicados con Baño y corte — requisitos

Estado: aprobado por el usuario el 2026-11-23 (America/Lima). Amplía RN-43, CNS-02 y SPA-03.

| ID | Criterio de aceptación | Reglas |
|---|---|---|
| BMC-01 | En la agenda interna, Baño y corte admite como adicionales Baño medicado para parásitos externos y Baño medicado para piel delicada, por separado o juntos. La cita se puede guardar con las mismas comprobaciones de empleados, horario y permisos. | RN-07, RN-12, RN-13, RN-43 |
| BMC-02 | El catálogo público ofrece ambas variantes medicadas al elegir Baño y corte. Cada una conserva S/ 5–15 adicionales y 15 minutos; ninguna se vende sola ni acompaña a Corte estético. | RN-12, RN-43, RN-44 |
| BMC-03 | La portada y las descripciones de catálogo afectadas indican la compatibilidad con Baño estético y Baño y corte. | RN-43 |

El modelo de `Pandas11.sql` ya contiene `service_addon_allowed`, por lo que no cambia el esquema. La migración agrega solo dos relaciones y actualiza una descripción previa cuando aún conserva el texto original. No se inspecciona ni modifica el esquema remoto.
