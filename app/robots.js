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

//  CON EL SITIO CERRADO, EL robots.txt CAMBIA ENTERO.
//
//  Si hay que pagar para entrar, no queda nada que un buscador pueda ver:
//  todo lo que no sea la pantalla de entrada contesta una redirección. Un
//  robots.txt que dijera «rastreá todo» mandaría a Google a recorrer miles
//  de direcciones que le van a contestar siempre lo mismo, y el sitio
//  quedaría listado con la pantalla de entrada como única cara.
//
//  Es parte del precio de cerrar el sitio, y conviene que esté escrito acá:
//  un sitio cerrado desaparece de Google. Si alguna vez se vuelve a abrir,
//  con sacar la variable `EXIGIR_SUSCRIPCION` esto vuelve solo a lo de antes.

export const dynamic = "force-dynamic";

export default function robots() {
  const cerrado = String(process.env.EXIGIR_SUSCRIPCION || "").trim().toLowerCase() === "si";

  if (cerrado) {
    return {
      rules: [{ userAgent: "*", disallow: "/" }],
      host: "https://igrot.vercel.app",
    };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/tareas", "/entrar"],
      },
    ],
    sitemap: "https://igrot.vercel.app/sitemap.xml",
    host: "https://igrot.vercel.app",
  };
}
