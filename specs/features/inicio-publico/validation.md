# Validación — Inicio público

Fecha: 2026-10-18. Estado: **implementado y validado localmente**, tras aprobación del usuario con identidad turquesa.

## Análisis previo (histórico)

- Árbol de rutas: raíz privada con dashboard; login/registro existentes y catálogo protegido.
- Destinos de login/registro y enlaces a raíz en shell/breadcrumb identificados para evitar regresión al introducir la portada.
- Modelo local y reglas de negocio consultados; no se conoce esquema remoto ni precios comerciales o stock.
- Oferta, WhatsApp976079212, Trujillo/La Libertad y texto del horario confirmados por el usuario mediante respuestas a las tres preguntas iniciales; incorporados a requirements.md/plan.md.
- Logos locales identificados; imágenes del establecimiento y coordenadas exactas sin verificar. No se atribuye un distrito o punto geográfico que el usuario no haya precisado.
- Referencias públicas consultadas y registradas en plan.md. No se descargan/copían sus recursos ni contenido comercial.
- Se crean únicamente requirements.md, plan.md y validation.md de esta funcionalidad. Sin cambios de código, dependencias, entornos, Auth o base de datos.

## Resultados por criterio

| Área | Evidencia obtenida |
|---|---|
| IP-01/06, público | RouterTestingHarness abre `/` sin invocar autorización ni construir Supabase/shell privado. Chrome sobre la build: cero peticiones a Supabase/Auth/REST y cero excepciones JavaScript |
| IP-04/05, separación | Pruebas con rutas reales deniegan `/panel` a anon/CLIENT y `/calendario` al personal sin appointments.read. Sidebar mantiene dashboard en `/panel` |
| IP-03/04, cuenta | Enlace de portada navega a signin; retorno dice «Volver al inicio». Login revalida permisos: personal a panel, CLIENT a perfil; redirect interno conservado y externo descartado. Fallo de Auth/identidad no navega |
| Registro | Alta ya confirmada llega al perfil protegido; sin confirmar se conserva cierre de sesión y confirm-email |
| IP-02/09, contenido | Servicios, artículos, dirección, teléfono y horario contrastados con respuestas del usuario y RN-01/02/04/05/06; sin datos DEMO o precios inventados |
| IP-03/07/10, diseño | Capturas reales a1440px y390px revisadas: turquesa dominante, acentos rosa/morado, logo local, modo oscuro; sin desborde horizontal en LTR o RTL. Menú móvil abre/cierra, Escape y navegación de anclas comprobados |
| IP-03/07, accesibilidad | H1 único, encabezados por sección, salto a contenido, foco visible, botones/enlaces con nombre y destino, alt del logo. Contraste comprobado para colores principales, no auditoría integral WCAG |
| IP-09, contacto | Enlaces a wa.me/51976079212; búsqueda de mapas por dirección y tel:+51976079212. No se pulsa WhatsApp ni se envían mensajes durante las pruebas |
| IP-07, recursos | Solo Logo.png ya existente, inspeccionado y coherente con las referencias enviadas. Sin fotografías, carteles con número distinto o material ajeno incorporado |
| IP-08, regresión | TypeScript app/spec sin emisión, build producción y77/77 pruebas Angular correctas; revisión de espacios/diff |

## Comandos y revisión en navegador

- `node node_modules/typescript/bin/tsc --project tsconfig.app.json --noEmit --incremental false` y equivalente spec: correctos.
- `npm run build`: correcto; inicial3,41MB. Portada en chunk lazy de aproximadamente24kB. El primer build señaló exceso del presupuesto de estilos de componente; se movió el layout a utilidades existentes y se redujeron las variables/estilos. Compilación final sin esa advertencia y sin modificar presupuestos.
- `npm test -- --watch=false --browsers=ChromeHeadless`:77/77 correctas, incluidas13 nuevas de portada/rutas/login/registro y64 anteriores. Los primeros dos fallos eran del proveedor de rutas del nuevo test de registro; corregidos usando Router real con métodos espiados, sin tocar el flujo de producción por ese fallo.
- Chrome headless con perfil temporal y servidor estático local de la build:1440×1050 y390×844, captura completa desktop y capturas móvil claro/oscuro; menú móvil, anclas, vínculos de contacto/cuenta, scrollWidth, RTL y ausencia de excepciones. No se reutiliza la sesión del navegador del usuario.
- Revisión temporal en `/private/tmp/pandas11-public-review-64KCdW/`: desktop.png, mobile.png y mobile-dark.png. No son assets de producción ni archivos necesarios para iniciar la aplicación.

No se ejecutan SQL/migraciones ni se modifica la base. Los nuevos tests de login/registro usan servicios simulados; no se declara un recorrido completo de autenticación real con Supabase. La revisión de Chrome comprueba la portada pública y su renderizado; no se envían mensajes, no se reservan citas y no se despliega la página.

## Límites y decisiones conservadas

El WhatsApp976079212 confirmado por escrito prevalece sobre972704860 de los carteles de referencia. No se infiere una ubicación geográfica exacta ni se incrusta un mapa con marcador supuesto. Los horarios y oferta de la portada son contenido comercial aprobado: no se sincronizan automáticamente con business_hours, services o inventario. El logotipo es real; no se presentan fotografías genéricas como infraestructura o equipo propios.

La página no agrega autorreserva, adelantos, ecommerce, inventario o integración automática de transporte. Permanecen pendientes las funciones de negocio correspondientes y la adopción/despliegue remoto. Sin instalación de dependencias, commits o pushes.

## Ajuste de contacto: WhatsApp flotante — 2026-10-18

Solicitud implementada: número retirado del texto visible y de aria-label de la portada; bloque de llamada eliminado. El número se conserva en la URL del enlace de WhatsApp, sin prometer confidencialidad de ese destino. Nuevo botón circular de56px con icono y nombre accesible, foco visible, zona segura móvil y posición inferior izquierda. Los CTA existentes conservan textos sin cifras.

- Build producción correcto, sin advertencias nuevas; `git diff --check` correcto.
- `npm test -- --watch=false --browsers=ChromeHeadless --include=src/app/pages/inicio/inicio.component.spec.ts`:5/5 correctas, incluida ausencia del número/enlace tel y destino del contacto flotante. Las77 pruebas completas anteriores son evidencia histórica, no una nueva ejecución completa de este ajuste.
- Chrome sobre build actual a1440px y390px: botón fixed, ancho56px, left20px y bottom20px; número no visible, sin enlace tel, sin desbordes LTR/RTL, cero excepciones y cero solicitudes Supabase. Revisada captura móvil con botón visible en la esquina solicitada.
- Capturas actuales: `/private/tmp/pandas11-public-review-jFDkF1/`. Las capturas de la primera entrega registradas anteriormente son históricas y aún muestran el contacto anterior.

Sin cambios de servicios, datos, permisos o dependencias. No se pulsó el enlace de WhatsApp ni se envió ningún mensaje.

## Encabezado fijo al desplazarse — 2026-10-18

Header público cambiado de sticky a fixed, con espacio superior reservado81px en móvil/89px desde sm. La franja informativa queda debajo del header; se conserva margen para anclas y salto al contenido. Sin cambios a estilos globales de overflow, componentes internos o base de datos.

- `npm run build`: correcto, sin advertencias nuevas.
- Suite de portada con `--include=src/app/pages/inicio/inicio.component.spec.ts`:5/5 correctas; no se repite la suite completa histórica.
- Chrome sobre build a1440px y390px: header con position fixed y top0 en scroll0,650 y1800. Altura89px/81px respectivamente; inicio y sección Servicios sin quedar cubiertos. Menú móvil y anclas operativos, sin desbordes LTR/RTL ni excepciones; WhatsApp permanece en su posición anterior.
- Revisión temporal y capturas: `/private/tmp/pandas11-public-review-OxksCL/`. Cero solicitudes Supabase y ningún mensaje enviado.
- `git diff --check`: correcto.
## Bienvenida animada — 2026-11-09

Implementada en `InicioComponent` con los cuatro recursos autorizados en `public/images/inicio/apertura/`. La capa de bienvenida se muestra antes del panfleto semanal, desaparece sola en seis segundos o mediante «Omitir bienvenida» y registra únicamente `pandas11-welcome-seen` en `sessionStorage`. La preferencia de movimiento reducido la omite. No hubo consultas ni cambios de datos, Supabase, permisos, rutas o dependencias.

| Criterio | Evidencia |
|---|---|
| IP-13 | Overlay de pantalla completa con portada, logo, panda y dos paneles animados; al cerrarlo se mantiene intacta la portada pública existente. |
| IP-14 | Prueba agregada comprueba aparición, botón de omisión y persistencia de la marca de sesión. El control tiene foco inicial, trampa de foco y devuelve el foco al enlace principal. |
| IP-15 | `prefers-reduced-motion` evita iniciar el overlay. El panfleto conserva su z-index existente y queda debajo de la bienvenida mientras esta se muestra. |

### Comprobaciones ejecutadas

- `npx tsc --noEmit -p tsconfig.app.json`: correcto.
- `git diff --check`: correcto.
- Verificación de los cuatro recursos copiados: formatos y dimensiones esperados.
- `npm run build`: bloqueado por un error preexistente ajeno en `src/app/pages/agenda/calendario.component.html`: la plantilla usa `Number`, que no pertenece al contexto de `CalendarioComponent`.
- Prueba focalizada de inicio: bloqueada antes de ejecutar casos porque la compilación global encuentra un error preexistente en `src/app/shared/components/form/multi-select/multi-select.component.spec.ts`; llama `removeOption` con un argumento y el método actual requiere dos.

No se realizó recorrido visual en navegador porque la compilación Angular no completó. Las comprobaciones bloqueadas no modificaron archivos ajenos.

## Estilos de portada, bienvenida y panfleto — 2026-12-30

IP-03, IP-07, IP-08 e IP-13 a IP-15, PS-06 y RN-31. La bienvenida y el diálogo del panfleto tienen componentes y estilos propios. La portada conserva los temporizadores y la consulta del día. Se consolidaron estilos repetidos y se usaron utilidades de Tailwind para la posición y el tamaño de los adornos.

La compilación de producción terminó con cero advertencias y mantuvo el límite de 4 kB por hoja de componente. Pasaron las 291 pruebas en ChromeHeadless y las comprobaciones de TypeScript para la aplicación y las pruebas.

En Chrome local coincidieron las cinco capturas anteriores y posteriores al ajuste. Se compararon la bienvenida y la portada de escritorio a 1360 px, y la portada en modo oscuro, la vista RTL y el panfleto simulado a 390 px. Se verificaron la recuperación del foco al omitir la bienvenida, el cierre del panfleto con Escape y la omisión de la bienvenida con movimiento reducido. No se publicaron imágenes ni se modificaron datos de Supabase.

## Portada adaptable

IP-03, IP-07 e IP-12. Se midió el encabezado en Chrome con datos simulados a 320, 360, 390, 430, 568, 667, 768, 820, 1024 y 1280 px. El botón de menú mide 44 px y a 320 px termina en el píxel 308. La franja empieza justo al terminar el encabezado. Se comprobó que el panel de Boutique no recorta el contenido.

## WhatsApp y navegación en horizontal

IP-03, IP-09, IP-11 e IP-12. El contacto flotante conserva su destino y esquina. En móvil se oculta mientras el menú está abierto o si coincide con otro enlace de la página. Chrome táctil verificó el acceso a Visítanos en horizontal, el retorno de foco con Escape y Conocer servicios sin superposición a 320 × 568. Pasaron las siete pruebas de Inicio.

## Proteger los enlaces de WhatsApp también en tablet · 2026-12-31

IP-03/07/11/12. A 390, 820, 1024, 1180 y 1260 px se desplazó Consultar atención hasta la posición de WhatsApp. El enlace de 44 px recibió el toque y el botón reapareció al despejarse el área. ChromeHeadless aprobó las ocho pruebas de Inicio.
