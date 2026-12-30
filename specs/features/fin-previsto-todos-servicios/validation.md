# Fin previsto para todos los servicios — validación

Fecha: 2026-11-23 (America/Lima). Implementado en Angular y Supabase local, sin despliegue remoto.

| Criterio | Resultado |
|---|---|
| FTS-01 (RN-04/05/12/15/43) | El fin 21:55 desde 21:10 para baño de 90 min y medicado de 15 min produce 30 + 15 min planificados; el precio y los minutos cotizados permanecen en el payload. También se probó un servicio vendible solo. |
| FTS-02 (RN-07/10/15) | Se probaron baño/corte con dos etapas y varios adicionales, distribución proporcional al agotar el tiempo del principal, mínimo de un minuto por etapa y rechazo de una duración menor. |
| FTS-03 (RN-01/03/07/13/15) | La prueba Angular comprueba que disponibilidad y guardado consultan 21:10–21:40 y 21:40–21:55. La prueba SQL transaccional `scripts/test-appointment-create-end.sql` creó dos servicios con duraciones planificadas distintas, verificó el fin elegido y ejecutó `ROLLBACK`. La migración conserva la validación de cobertura, permisos, horario y conflictos de la RPC existente. |
| FTS-04 (RN-01/15) | El formulario muestra la fecha calendario junto a los controles de inicio y fin previsto, que comparten una fila a partir de `sm`. La prueba focalizada verifica la fecha visible y ambos controles en el mismo bloque. |

Verificaciones: prueba SQL local correcta; pruebas focalizadas de agenda y modelos **45/45**; `npx tsc --noEmit -p tsconfig.app.json`, `npx tsc --noEmit -p tsconfig.spec.json`, `npm run build` y `git diff --check` correctos. La compilación conserva las advertencias previas de imports no usados, presupuesto CSS de inicio y `flatpickr` CommonJS.

No se realizó recorrido visual manual ni consulta al esquema remoto. La ampliación afecta al fin elegido al **crear** una cita; el ajuste posterior de una cita existente aún modifica solo la última etapa. No se hicieron commits ni pushes.

Ampliación de presentación del 2026-11-23: la prueba focalizada de agenda pasó **34/34**; compilación y `git diff --check` correctos. Se conservó la eliminación previa del texto de ayuda junto al selector de inicio. No hubo cambios SQL adicionales para esta ampliación.

Corrección FTS-05 del 2026-11-24: la prueba de agenda añade un servicio después de elegir trabajador, espera la cotización, comprueba que todas las etapas conservan la asignación y que el payload del fin previsto usa ese trabajador. Otra prueba deja una etapa sin trabajador y comprueba que no se consulta disponibilidad ni se envía la cita, con mensaje específico. Suite focalizada **36/36**; `npm run build` correcto con las advertencias previas ajenas a esta corrección. No se modificó Supabase ni se ejecutaron pruebas SQL, porque el rechazo ocurría antes de llamar al servidor.

Corrección FTS-06 del 2026-11-24: una prueba sintética asigna Diego a la etapa y deja a María sin cobertura; se comprueba que solo se consulta a Diego y que María no aparece en el mensaje. Suite focalizada **39/39** y compilación correctas. No se modificó Supabase.

## Trabajador sugerido desde la vista Día

FTS-05, F4-05 y RN-07/RN-15. ChromeHeadless, 59/59 en CalendarioComponent. La cotización de baño y corte completos descarta al asistente sugerido. Se comprobó el bloqueo de disponibilidad y guardado hasta elegir un especialista. El relevo explícito conserva al asistente en baño y exige especialista en corte.
