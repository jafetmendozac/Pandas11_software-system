# Validación del SEO de la portada

- SEO-01. La versión pública anterior respondió HTTP 200 y devolvió el título inicial de TailAdmin. El build de producción nuevo incluye el título acordado, en coincidencia con la ruta raíz, la descripción de Trujillo y el favicon de Pandas 11 de 96 × 96 px.
- SEO-02. El HTML del build declara la URL canónica aprobada. El sitemap compilado se pudo parsear como XML y contiene solo esa URL. El archivo robots.txt compilado apunta al sitemap.
- SEO-03. La utilidad de rutas de Vercel aceptó y transformó la configuración. El patrón incluye, entre otras, `/signin`, `/signup`, `/panel`, `/mi-perfil` y rutas anidadas. Excluye la portada, el sitemap, robots.txt, el favicon y los paquetes JavaScript.
- Pasaron 8 pruebas focalizadas de portada y rutas en Chrome Headless, la compilación de producción y `git diff --check`.

Tras publicar en Vercel, verificar que el dominio de producción sirve el HTML actualizado con HTTP 200, el sitemap como XML y la cabecera `X-Robots-Tag: noindex` en `/signin` y `/panel`. En Google Search Console, verificar la propiedad de prefijo de URL `https://pandas11.vercel.app/`, enviar `sitemap.xml` y solicitar indexación de la portada en Inspección de URLs.

## Revisión de visibilidad del 1 de diciembre de 2026

- Vercel respondió HTTP 200 en la portada, sin cabecera `X-Robots-Tag`, y en `robots.txt` y `sitemap.xml`, con el enlace al sitemap y la portada canónica respectivamente. `/signin` y `/panel` devolvieron `X-Robots-Tag: noindex`.
- La búsqueda de «Pandas11 spa canino» no devolvió la portada en los resultados consultados. El estado de indexación debe comprobarse en la propiedad verificada de Search Console.
- El ajuste local de SEO-01 alinea el título inicial y el título de la ruta raíz con esa búsqueda y conserva el nombre comercial en la descripción. El título nuevo está pendiente de publicación.
- Pasaron la comprobación de tipos de la aplicación, la comparación estática de títulos, URL canónica, sitemap y robots.txt, y `git diff --check`. La compilación y la suite focalizada de rutas terminaron con código 134 sin diagnóstico adicional. La compilación también se interrumpió al reintentar con un solo trabajador.
