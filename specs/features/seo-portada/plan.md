# Plan de SEO de la portada

1. Actualizar título, descripción, icono y URL canónica en `src/index.html`. Alinear el título de la ruta raíz.
2. Publicar `robots.txt` y `sitemap.xml` desde `public/`. Configurar la cabecera `X-Robots-Tag` para rutas internas sin restringir el rastreo de los recursos estáticos.
3. Compilar Angular y comprobar el HTML inicial, los archivos estáticos y los patrones de Vercel. Tras publicar, comprobar cabeceras y sitemap en el dominio de producción y solicitar indexación de la portada en Google Search Console.
