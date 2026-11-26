# Seed local — agenda y flujo comercial

Fecha: 2026-10-18; ampliación comercial aprobada el 2026-10-25. Soporte con datos ficticios; no cambia funcionalidades, esquema, políticas ni reglas de negocio aprobadas.

## Uso

Requiere Docker, Supabase CLI, `psql` y las dependencias ya instaladas. Desde la raíz:

```sh
supabase start
supabase migration up --local
npm run seed:local
npm run seed:contacts
npm run seed:commercial
node scripts/test-commercial-seed.mjs
npm run start:local
```

Los tres comandos de seed rechazan otra URL de API o PostgreSQL distinta de `127.0.0.1:55321/55322`. El seed base comprueba sus cinco migraciones antes de crear cuentas; el comercial comprueba las migraciones de pagos, ventas, inventario y caja. Ninguno ejecuta migraciones, reset, link ni push. El comando de migración anterior aplica únicamente migraciones locales pendientes y es independiente de los seeds.

`npm run seed:local` también carga seis oportunidades ficticias para `/por-contactar`. `npm run seed:contacts` permite cargarlas o verificarlas por separado después del seed base. Requiere la migración local `20261029130000_contact_queue.sql`. Usa la cuenta `demo.fases.owner@example.test` para entrar a `/por-contactar` y buscar «Caso». Los números `000000000` y `0000000000` son ficticios: **no llames ni envíes WhatsApp**.

| Caso visible | Qué permite comprobar |
|---|---|
| Caso Recordatorio | Cita confirmada para mañana, contacto por teléfono. |
| Caso WhatsApp | Recordatorio para mañana con consentimiento escrito vigente y enlace de WhatsApp. |
| Caso Sin respuesta | Recordatorio para mañana con intento telefónico `NO_ANSWER`; permanece visible como intentado. |
| Caso Seguimiento | Última cita completada hace 35 días, sin cita futura. |
| Caso Treinta días | Seguimiento justo al cumplir 30 días. |
| Caso Retorno WhatsApp | Seguimiento de más de 30 días con consentimiento escrito de WhatsApp. |

Al registrar «Contactado» u «Omitir», esa oportunidad desaparece; «Sin respuesta» sigue visible. El seed usa identificadores propios, conserva cambios manuales y no vuelve a abrir una oportunidad ya cerrada. Las citas de recordatorio del día siguiente usan identificadores propios de esa fecha; las citas de días anteriores se conservan.

`supabase/seed.sql` mantiene el arranque automático sin cuentas demo. El seed completo es optativo mediante `scripts/seed-local.mjs`, porque crea cuentas confirmadas usando Auth Admin y citas usando las RPC reales, en lugar de insertar usuarios directamente en el esquema Auth. Las claves privilegiadas se obtienen de la CLI solo en Node y no se imprimen ni se incluyen en Angular.

## Cuentas ficticias

Contraseña inicial compartida, pública y exclusiva de estas cuentas locales: `Pandas11-Demo-2026!`.

| Email | Acceso para probar |
|---|---|
| `demo.fases.owner@example.test` | Seguridad, roles y gestión de las cinco fases |
| `demo.fases.admin@example.test` | Gestión operativa; también empleado de baño y corte |
| `demo.fases.staff@example.test` | Consulta operativa; también empleado asistente de baño |
| `demo.fases.client@example.test` | `/mis-datos`, `/catalogo` y perfil propio; sin panel interno |

Las habilidades laborales no conceden permisos de aplicación. Se mantienen las asignaciones CLIENT predeterminadas por el trigger de registro; OWNER/ADMIN/STAFF reciben además su rol correspondiente. No se modifican los permisos de los roles de sistema.

## Inventario y recorrido de prueba

Los nombres visibles usan identidades ficticias verosímiles: Ana Valdez (OWNER), Diego Ramos (ADMIN), María Torres (STAFF), Lucía Herrera, Mateo Ríos y Rosa Salazar; mascotas Luna, Toby, Rocky y Milo. El seed reconoce sus filas con UUID, SKU y marcadores técnicos. Direcciones, antecedentes y citas son ficticios. Las tarifas y duraciones actuales del catálogo son las aprobadas en [catálogo de nueve servicios](features/catalogo-nueve-servicios/requirements.md). Los correos técnicos demo y la contraseña se conservan para acceder a las cuentas.

| Fase | Fixtures y comprobación manual |
|---|---|
| 0 | Cuatro usuarios confirmados y perfiles activos. OWNER administra seguridad; ADMIN gestiona; STAFF consulta; CLIENT accede solo a sus datos. Probar cada cuenta en una sesión separada |
| 1 | Tres clientes: Lucía vinculada a CLIENT, Mateo sin cuenta y un cliente retirado. Cuatro mascotas: Luna y Toby de Lucía, Rocky de Mateo y una mascota retirada. Dos antecedentes demo de desparasitación; notas internas separadas de notas comunicables |
| 2 | Nueve servicios activos aprobados: los tres principales, Corte higiénico, dos baños medicados, Cepillado, Corte de uñas y Desparasitación. Los diez servicios antiguos del seed y Duplex/Express se eliminaron físicamente en local; citas/ventas anteriores conservan snapshots |
| 3 | Dos empleados: ADMIN especialista, STAFF asistente. Turnos lunes–sábado 07–19 y07–18 respectivamente; domingo sin turno. Un bloqueo de recojo manual el lunes11–12 para el asistente y una ausencia del especialista el martes13–14. No se modifica business_hours |
| 4 | Tres citas internas demo. Una instalación nueva usa una mascota por cita y el catálogo vigente. La instancia local actual conserva tres citas históricas anteriores, incluida la de dos mascotas. Todas mantienen observaciones internas separadas, origen INTERNAL y adelanto obligatorio0 |

La fecha se elige una vez: próximo lunes según America/Lima, guardado en metadata administrativa de la cuenta OWNER demo. En esta ejecución: **2026-10-19**. Las siguientes ejecuciones conservan esa fecha.

Agenda inicial de ese lunes:

| Cita | Detalle | Total ficticio |
|---|---|---|
| Dos mascotas y relevo | Luna: baño08–09 asistente → corte09–10 especialista; Toby: baño08–08:30 especialista | S/115.00 |
| Fin después18 | Rocky: baño y corte17–19 especialista, con turno explícito hasta19 | S/90.00 |
| Cancelada | Rocky: baño14–15 asistente, cancelada por OWNER con motivo; intervalo liberado | Snapshot histórico: S/40.00 en el seed ya existente; S/45.00 en una carga nueva |

La tabla anterior describe snapshots de las citas creadas antes de la migración de catálogo del 2026-11-19; sus importes y minutos no se recalculan. Una instalación nueva usa las tarifas y duraciones aprobadas de los nueve servicios; el seed repetido no recrea servicios eliminados. La cita comercial histórica de Toby conserva S/25 y 30 minutos como snapshot. Ejemplos relacionados con RN-01/03/04/05/07/09/10/13/14/15/43/44/45.

## Repetición, conservación y recuperación

- Los UUIDs de fixtures usan el espacio reservado `d0400000-0000-4000-8000-*`. Se inserta con `ON CONFLICT ... DO NOTHING`; la normalización puntual de nombres antiguos del propio seed se describe abajo. Se comprueban vínculos/marcas antes de reutilizar UUIDs. No renombrar los marcadores técnicos de citas si se quiere repetir sin una colisión de seguridad.
- Las cuentas existentes deben tener la marca administrativa `local_demo_seed=pandas11-phases-0-4-v1`. Una coincidencia de email sin esa marca aborta antes de conceder roles o crear cuentas. No se toman cuentas ajenas ni se restablecen contraseñas. Se completan asignaciones faltantes de los cuatro roles demo, conservando roles adicionales.
- Las citas existentes se reconocen por cliente y marcador en client_notes; se conservan con sus estados, versiones y notas. No retirar esos marcadores si se desea repetir el seed. No se desplazan automáticamente citas cuando pasa la fecha.
- Auth, fixtures SQL y cada RPC son pasos separados: una interrupción puede dejar datos parciales. SQL agrupa los fixtures en una transacción; las citas pasan por sus validaciones transaccionales reales. Corregir la causa y repetir; una cita ya creada se conserva, incluso si quedó sin nota o sin cancelar durante una interrupción, y debe revisarse manualmente.
- Si se cambiaron horarios, tarifas, contraseñas o perfiles demo, la carga puede detenerse por validación. No se fuerza disponibilidad ni se restauran cambios. Revisar la causa y los datos parciales. Si la fecha almacenada pasó y falta una cita, el script pide revisión en vez de fabricar reservas pasadas.
- No hay reset ni limpieza de registros ajenos. El seed retira solo las tarifas de sus cuatro servicios antiguos y los archiva una vez guardadas las citas; no hace falta reiniciar la instancia.
- Al repetir el seed base, solo los nombres antiguos intactos (`DEMO ...`) de sus propios UUID pasan a los nombres visibles nuevos. Si alguien editó una ficha o servicio, ese cambio se conserva y una colisión de marcador detiene la carga. No se restablecen contraseñas.

## Recorrido comercial adicional

`npm run seed:commercial` requiere primero el seed base y las migraciones comerciales locales. Es optativo, aditivo y rechaza cualquier API o PostgreSQL que no sea `127.0.0.1:55321/55322`. Crea una cita de baño de Toby con Lucía Herrera un lunes anterior a la fecha fija del seed base, a las 10:00. La creación histórica usa un único fixture SQL local validado dentro de su transacción porque la RPC normal rechaza reservas pasadas; el inicio y la finalización usan las RPC de agenda. No modifica las tres citas originales.

| Pantalla | Resultado esperado |
|---|---|
| `/agenda` | Cita interna COMPLETED de Lucía/Toby, baño S/ 25.00, sin adelanto |
| `/productos` | Champú suave 250 ml a S/ 18.50: carga 4, dos salidas y saldo 2, igual al mínimo; pañuelo para mascota a S/ 12.00: carga 5, una salida y saldo 4 |
| `/ventas` | Venta mixta de Lucía por S/ 43.50 (servicio 25.00 + champú 18.50) y venta de mostrador de Mateo por S/ 30.50 (champú 18.50 + pañuelo 12.00), ambas CONFIRMED |
| `/pagos` | Cobro de cita Yape S/ 25.00, registrado por ADMIN y verificado por OWNER; saldo de servicio 0.00 |
| `/ventas` → cobros | Venta mixta: producto S/ 18.50 en efectivo, saldo de producto 0.00; mostrador: S/ 30.50 por Plin, saldo 0.00. El Yape de la cita no se duplica en productos |
| `/caja` | Sesión cerrada: fondo S/ 20.00, ingreso de efectivo por venta S/ 18.50, ingreso manual S/ 5.00 y retiro manual S/ 2.00; efectivo esperado S/ 41.50, contado S/ 41.00, diferencia −S/ 0.50. Además, ingresos separados Yape y Plin |

Una caja abierta ajena detiene el comando antes de escribir. La sesión del seed se cierra al terminar; una segunda ejecución conserva las ventas, pagos, movimientos y cierre. Un estado parcial incompatible detiene el proceso y exige revisión manual, sin borrar datos. Ejecutar `node scripts/test-commercial-seed.mjs` para comprobar saldos, stock, caja y permisos por API/RLS. Las cuentas demo del cuadro anterior sirven para recorrer cada pantalla.

## Validación y límites

```sh
node --check scripts/seed-local.mjs
node scripts/test-local-seed.mjs
supabase test db
git diff --check
```

`test-local-seed.mjs` comprueba por lectura/login el catálogo vigente de nueve servicios, archivo de los anteriores, eliminación de sus tarifas, permisos, RLS, aislamiento de notas, relevo, ocupación, bloqueo, cancelación y fin19 Lima. Si se editan manualmente los ejemplos, sus comprobaciones iniciales pueden dejar de pasar. No sustituye las suites completas de cada fase.

No se falsea el reloj ni se fuerzan estados históricos: para iniciar/completar o marcar NO_SHOW hay que llegar al inicio programado o crear otra cita válida. Las pruebas API de Fase4 ya cubren esas transiciones con fixtures aislados. No se crean autorreservas, pagos, transporte automático ni tablas de fases futuras. No se conectó a una base remota. La experiencia visual en navegador requiere revisión manual del usuario.

Resultados comprobados el2026-10-18:

| Comprobación | Resultado |
|---|---|
| Primera carga `npm run seed:local` | Correcta; cuatro cuentas y fixtures de las cinco fases; citas para2026-10-19 |
| `node scripts/test-local-seed.mjs` | 41 comprobaciones correctas por login/API/RLS y disponibilidad |
| Repetición del seed con comparación de huellas antes/después | Las20 tablas públicas conservan exactamente sus filas; Auth conserva cuentas, contraseñas y metadata. Solo cambia la actividad normal de inicio de sesión |
| `supabase test db`, con seed persistente presente | 112/112 correctas en los cinco archivos de pruebas |
| Comprobación sintáctica de ambos scripts y espacios | Correcta |

No se repitieron build ni pruebas Angular porque no se cambió código de aplicación. Tampoco se presentan las ejecuciones API históricas de cada fase como nuevas pruebas de esta tarea. Revisión visual manual pendiente; sin commits, dependencias nuevas o migraciones adicionales.

Ampliación comercial del 2026-10-25: `npm run seed:commercial` completado y repetido sin duplicados; 41 comprobaciones del seed base, 19 del comercial, 272 pruebas SQL y 36 operaciones API comerciales correctas. La prueba API tuvo un timeout transitorio de Auth durante su primer intento de limpieza; se retiraron sus dos cuentas residuales y la repetición terminó con salida 0. Evidencia y límites en [validación del flujo comercial](features/seed-flujo-comercial/validation.md).

Actualización del 2026-11-05: se sustituyó el catálogo activo del seed por los ocho servicios indicados por el usuario y se eliminaron sus tarifas antiguas. Se aplicó una migración para retirar las reglas por pelaje y el enum; las citas y cobros históricos conservaron sus snapshots. Las cifras históricas de validación anteriores corresponden a la versión previa del seed. Resultados actuales en [validación de ocho servicios](features/seed-catalogo-ocho-servicios/validation.md).
