/* ===========================================================================
   EL MAPA DEL SITIO
   ---------------------------------------------------------------------------
   Es el archivo que le dice a Google qué páginas tiene este sitio y vale la
   pena indexar. Sin él, Google tiene que adivinar siguiendo enlaces, y a una
   página que es básicamente una sola caja de búsqueda le cuesta encontrarle
   algo que seguir.

   Next lo encuentra solo y lo publica en https://igrot.vercel.app/sitemap.xml
   por el nombre del archivo, igual que con la imagen de vista previa.

   Va una sola dirección a propósito:

     - la portada SÍ, que es lo que queremos que aparezca en Google;
     - las rutas de la API (`/api/...`) NO, que no son páginas para leer;
     - `/tareas` NO, que es de uso interno y además ya pide que no la indexen
       desde su propio `layout.js`;
     - `/privacidad` y `/terminos` SÍ, desde el 31/12. Son públicas a
       propósito: Google exige que la política de privacidad sea alcanzable
       para dejar publicar el «entrar con Google», y una página legal que
       Google no puede leer no sirve para ese trámite.

   Los resultados de búsqueda tampoco van: se arman con lo que escribe cada
   visitante, así que no son direcciones fijas que tenga sentido listar.
   =========================================================================== */

export default function sitemap() {
  return [
    {
      url: "https://igrot.vercel.app",
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: "https://igrot.vercel.app/privacidad",
      lastModified: new Date(),
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: "https://igrot.vercel.app/terminos",
      lastModified: new Date(),
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];
}
