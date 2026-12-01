# Validación

Fecha: 2026-11-24 (America/Lima).

| Requisito | Verificación | Resultado |
|---|---|---|
| PEC-01, PEC-03 | Prueba Angular de «Servicios incluidos»: tarifa fija con campo, Corte de uñas sin campo ni cambio por `setItemPrice`. | Aprobada, 34/34 pruebas de agenda. |
| PEC-02, PEC-04 | Prueba SQL transaccional `scripts/test-appointment-create-end.sql`: precio fijo S/ 100.10 cambiado a S/ 125.55 en cita nueva y devuelto por el servidor. | Aprobada en Supabase local. |
| PEC-03 | Misma prueba SQL: servidor rechaza S/ 6 para Corte de uñas. | Aprobada en Supabase local. |
| PEC-01–PEC-04 | `npm run build`. | Aprobada; advertencias previas ajenas a este cambio. |

La primera ejecución de la prueba SQL usó un martes a las 17:00, fuera del horario local configurado para ese día (cierre 16:15). Se trasladó la fecha de la prueba al miércoles, con cobertura comercial y laboral; la ejecución posterior pasó. La prueba usa `BEGIN`/`ROLLBACK` y datos sintéticos. No se comprobó ni cambió Supabase remoto.

Corrección del 2026-11-25: la validación del formulario espera a que termine la cotización de Corte de uñas y se vuelve a ejecutar al recibirla. La prueba reproduce la selección del adicional tras elegir un trabajador y comprueba que S/ 5.00 elimina el aviso de precio. Suite de agenda **41/41** y compilación correctas; sin cambios SQL.
