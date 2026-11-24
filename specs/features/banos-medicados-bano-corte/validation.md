# Baños medicados con Baño y corte — validación

Fecha: 2026-11-23 (America/Lima). Cambio aplicado solo en Supabase local y en el código Angular; sin despliegue remoto.

| Criterio | Resultado |
|---|---|
| BMC-01 (RN-07/12/13/43) | La agenda consulta `service_addon_allowed`. Una prueba del componente acepta ambas variantes medicadas con Baño y corte y conserva el rechazo con Corte estético. La validación de permisos, horario y empleados permanece en la RPC existente. |
| BMC-02 (RN-12/43/44) | La migración local agregó los pares `(315,313)` y `(317,313)`. `node scripts/test-local-seed.mjs` confirmó que los dos baños medicados tienen exactamente las relaciones con Baño estético y Baño y corte; sus tarifas y duraciones no cambiaron. Una prueba del catálogo público comprueba que ambas variantes aparecen con Baño y corte. |
| BMC-03 (RN-43) | La portada indica ambas combinaciones y la descripción de piel delicada se actualiza cuando aún conserva el texto anterior. |

Comprobaciones: pruebas focalizadas de agenda y catálogo **35/35**; `node scripts/test-local-seed.mjs` **41/41**; `npx tsc --noEmit -p tsconfig.app.json`, `npm run build` y `git diff --check` correctos. La compilación conserva advertencias previas de imports no usados, presupuesto CSS de inicio y `flatpickr` CommonJS.

La primera ejecución de Angular dentro del sandbox se bloqueó en `esbuild`; la compilación y las pruebas pasaron al repetirlas fuera de ese entorno. No se realizó recorrido visual manual. No se inspeccionó ni modificó Supabase remoto; no se hicieron commits ni pushes.
