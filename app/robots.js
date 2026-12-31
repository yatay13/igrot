// =============================================================================
//  robots.txt
//
//  POR QUÉ HACE FALTA.
//
//  El sitio ya tenía `sitemap.xml`, pero no tenía robots.txt: pedir
//  /robots.txt devolvía la página de «no encontrado». Para un buscador eso
//  no es grave —si no hay robots.txt, Google rastrea todo igual— pero deja
//  dos cosas sin decir:
//
//    1. DÓNDE ESTÁ EL MAPA DEL SITIO. Es la manera estándar de avisarlo, y
//       sin eso el mapa depende de que alguien lo cargue a mano en la
//       consola de Google.
//    2. QUÉ NO HAY QUE RASTREAR. `/tareas` es el panel con el que Ariel
//       vectoriza el corpus y pide la clave; ya lleva `noindex` en su propia
//       página, pero el `noindex` se descubre DESPUÉS de entrar. Decirlo acá
//       evita la visita. Y `/api/*` son rutas de datos: que un rastreador
//       las recorra es gasto de cuota de Gemini para nada.
//
//  Next.js convierte este archivo en /robots.txt al compilar.
// =============================================================================

export const dynamic = "force-static";

export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/tareas"],
      },
    ],
    sitemap: "https://igrot.vercel.app/sitemap.xml",
    host: "https://igrot.vercel.app",
  };
}
