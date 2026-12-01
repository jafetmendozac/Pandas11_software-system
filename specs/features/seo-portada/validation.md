# Validación del SEO de la portada

- SEO-01. La versión pública anterior respondió HTTP 200 y devolvió el título inicial de TailAdmin. El build de producción nuevo incluye el título acordado, en coincidencia con la ruta raíz, la descripción de Trujillo y el favicon de Pandas 11 de 96 × 96 px.
- SEO-02. El HTML del build declara la URL canónica aprobada. El sitemap compilado se pudo parsear como XML y contiene solo esa URL. El archivo robots.txt compilado apunta al sitemap.
- SEO-03. La utilidad de rutas de Vercel aceptó y transformó la configuración. El patrón incluye, entre otras, `/signin`, `/signup`, `/panel`, `/mi-perfil` y rutas anidadas. Excluye la portada, el sitemap, robots.txt, el favicon y los paquetes JavaScript.
- Pasaron 8 pruebas focalizadas de portada y rutas en Chrome Headless, la compilación de producción y `git diff --check`.

Tras publicar en Vercel, verificar que el dominio de producción sirve el HTML actualizado con HTTP 200, el sitemap como XML y la cabecera `X-Robots-Tag: noindex` en `/signin` y `/panel`. En Google Search Console, verificar la propiedad de prefijo de URL `https://pandas11.vercel.app/`, enviar `sitemap.xml` y solicitar indexación de la portada en Inspección de URLs.
