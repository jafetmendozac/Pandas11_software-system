# Validación — Actividad 5.2

Fecha: 2026-10-29 (America/Lima). Estado: **implementado y validado en entorno local**. El plan fue aprobado mediante «Vamos con eso» y el usuario pidió continuar. Requisitos: [requirements.md](requirements.md); plan: [plan.md](plan.md).

## Cambios comprobados

- La migración `20261029121000_dashboard_analytics.sql` se aplicó solo a Supabase local. `dashboard_analytics(date)` reutiliza `dashboard_kpis(date)`, calcula 12 meses y los dos rankings mediante SQL agregado. No añade tablas ni columnas, y no se ejecutó `Pandas11.sql` completo.
- La migración de contexto de roles `20261028120000_user_role_context.sql`, pendiente al cierre de 5.1, también se aplicó **localmente**. Ya estaba aprobada en el trabajo de selección de roles y `my_roles` es dependencia del panel. No se modificó esa migración.
- `/panel` usa `DashboardAnalyticsService` y ApexCharts existente. OWNER/ADMIN con `analytics.read` ven tarjetas, serie de cobros y rankings; STAFF ve enlaces según sus permisos. Los importes visibles conservan el texto decimal exacto; la conversión a número se usa solo para trazar.
- Las tablas/listas textuales complementan los gráficos. Hay estados de carga, error con reintento y mes sin actividad. El selector limita meses futuros según Lima; un cambio de rol o mes descarta respuestas antiguas.

| Criterio | Evidencia |
|---|---|
| DG-01 | Pruebas SQL de OWNER, ADMIN, STAFF, CLIENT, anon, usuario inactivo y rol personalizado con permiso delegado. Pruebas Angular de rol seleccionado y respuesta antigua. La RPC exige rol OWNER/ADMIN activo y `analytics.read`; `EXECUTE` solo para `authenticated`. |
| DG-02–DG-03 | Pruebas SQL comparan el mes elegido con 5.1 y cubren 12 meses, ceros, cruce de año y frontera horaria Lima; ventas mixtas y pagos de venta anulada sin duplicar caja. Pruebas Angular verifican el periodo enviado y el formato exacto de PEN. |
| DG-04–DG-05 | Pruebas SQL con varios items —incluidos históricos múltiples—, relevo BATH→CUT, servicio inactivo, `NO_SHOW`, ventas anuladas RESTOCK/NO_RESTOCK y desempate del ranking. Solo cuenta cada item o salida de inventario elegible una vez. |
| DG-06 | Pruebas del componente comprueban ausencia de widgets demo, estados de carga/error/reintento/vacío y enlaces operativos para STAFF. |
| DG-07 | La plantilla contiene títulos, unidades, leyenda, tablas/listas equivalentes, foco visible y clases responsivas/oscuras. La compilación de plantillas y las pruebas DOM pasan. **Revisión visual manual de escritorio/móvil, oscuro y teclado pendiente**; los tests sustituyen el gráfico ApexCharts por un componente falso y no certifican su dibujo real. |

## Ejecución

- Suite SQL local: **316/316 correctas** en 11 archivos, incluyendo **27 pruebas** de `dashboard_analytics.test.sql`. Los datos de prueba son sintéticos, se ejecutan dentro de transacciones con `ROLLBACK` y no usan cuentas reales.
- `npx ngc -p tsconfig.app.json --noEmit`: correcto.
- `npx tsc -p tsconfig.spec.json --noEmit`: correcto.
- Suite Angular en ChromeHeadless: **141/141 correctas**.
- `npm run build`: correcto. Se mantiene un aviso previo de presupuesto CSS en `src/app/pages/inicio/inicio.component.css` (exceso de 1,46 kB), ajeno a 5.2.
- `git diff --check`: correcto.

No se consultó ni modificó Supabase remoto, no se hizo despliegue ni se generó un commit. El estado local acredita consultas, autorización y renderizado de estados bajo pruebas, pero queda pendiente la inspección visual manual del gráfico real y la aceptación operativa con usuarios del negocio. 5.3 (recordatorios y lista por contactar) conserva su propio ciclo SDD.

## Corrección de compatibilidad con servicios históricos — 2026-11-27

La migración `20261119010000_main_services_addons.sql` permite que `appointment_items.service_id` quede en `NULL` al retirar un servicio y conserva `service_name_snapshot`. Su `dashboard_analytics(date)` devuelve ese valor nulo en el ranking, mientras que el validador Angular anterior exigía un ID de texto y convertía toda la respuesta en error. Se ajustó el tipo y el validador del ranking, y la plantilla ahora identifica las filas por posición para admitir varios servicios históricos sin ID. Corresponde a RN-34 y DG-04/DG-06; no cambia el cálculo ni los permisos de la RPC.

Una prueba unitaria nueva usa dos servicios históricos sintéticos con `service_id: null`. `tsc` de especificaciones y `ngc` de la aplicación finalizaron correctamente; `ngc` mostró una advertencia previa de `RouterLink` sin uso en `HomeFlyersSettingsComponent`. `npm test` enfocado y `npm run build` terminaron con código 134 durante `Building...` y sin diagnóstico de compilación, incluso al ejecutarse por separado. No se pudo confirmar la causa exacta del aviso mostrado en la captura ni consultar el Supabase conectado desde este entorno; si el servidor no tiene las migraciones de analítica, esta corrección del frontend no resolverá ese caso.

## Resumen del negocio en pantallas pequeñas

DG-07 y RN-32 a RN-36. A 320 px, las dos listas dejan 33 px hasta el borde derecho de la pantalla. Se midió el ajuste de los tres gráficos al área disponible al cambiar de 1280 a 320 px, volver a 1280 y pasar a 390. En esos anchos el lienzo de tendencia ocupa 892, 254, 892 y 324 px respectivamente. Pasaron las seis pruebas del panel, incluida la cantidad junto a un nombre largo.
