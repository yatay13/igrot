// ===========================================================================
//  EL PORTERO DE LAS PÁGINAS
//  ---------------------------------------------------------------------------
//  Esto corre ANTES que cualquier página, en el borde de Vercel. Su único
//  trabajo es que nadie vea la pantalla del buscador sin haber entrado.
//
//  LO QUE ESTO NO ES: no es la seguridad del sitio. La seguridad está en
//  `app/lib/puerta.js`, que corre en cada ruta de la API, que es por donde
//  salen las cartas. Acá sólo se mira SI HAY una galletita de sesión, sin
//  verificarla contra Supabase, y es a propósito: verificarla sería una
//  llamada por internet antes de CADA página, y alguien con una galletita
//  inventada lo único que consigue es ver el buscador vacío, porque todo lo
//  que pida después se lo va a negar la API.
//
//  O sea: esto es la cortina, no la cerradura. Las dos hacen falta. Sin la
//  cortina, quien no entró ve una pantalla de búsqueda que no le va a
//  funcionar y no entiende por qué.
//
//  EL COBRO SE PUEDE APAGAR. Sin `EXIGIR_SUSCRIPCION=si`, esto deja pasar a
//  todo el mundo y el sitio funciona como siempre. Es lo que permite subir
//  el código, probarlo entrando y saliendo, y recién después cerrar la
//  puerta desde Vercel sin tocar una línea.
// ===========================================================================

import { NextResponse } from "next/server";

const GALLETITA_SESION = "igrot_s";

// Lo que se puede ver sin haber entrado. La lista es corta a propósito: es
// más fácil equivocarse abriendo de más que cerrando de más.
const ABIERTAS = [
  "/entrar", // la propia pantalla de entrada
  "/api/entrada", // pedir el código, canjearlo, salir, preguntar quién soy
  "/api/suscripcion/aviso", // el aviso de Mercado Pago: lo manda un servidor suyo
  "/tareas", // tiene su propia clave, y no muestra cartas
  // Y LAS DOS RUTAS QUE LA PÁGINA DE TAREAS LLAMA. Sin esto, `/tareas` se
  // abre pero no funciona: el día que se prenda el cobro, apretar «Empezar»
  // sin la sesión abierta devolvería el 401 de ESTE portero, y la página lo
  // lee como «la clave no sirve» (app/tareas/page.js mira `r.status === 401`).
  // O sea: un mensaje que manda a buscar un problema de clave que no existe.
  //
  // Abrirlas acá no afloja nada, porque el portero nunca fue lo que las
  // protegía. Las dos: no existen (404) si no está puesta `CLAVE_DE_TAREAS`,
  // exigen esa clave en la cabecera `x-clave-de-tareas`, cortan si el pedido
  // viene de otro sitio, y no devuelven ni una carta.
  "/api/vectorizar",
  "/api/resumir",
  "/api/version",
  "/robots.txt",
  "/sitemap.xml",
  // LAS DOS PÁGINAS LEGALES TIENEN QUE QUEDAR AFUERA DEL MURO, y no es un
  // detalle: Google exige que la política de privacidad sea PÚBLICA para
  // dejar publicada la app de «entrar con Google». Si el muro se las tapara,
  // el día que se prenda el cobro Google dejaría de poder leerlas y el
  // «entrar con Google» se caería solo, sin que nada avisara.
  //
  // Y sacando el trámite: una condición de servicio que hay que pagar para
  // leer no es una condición, es una trampa. La gente tiene que poder ver qué
  // está por contratar ANTES de contratarlo.
  "/privacidad",
  "/terminos",
];

export function middleware(pedido) {
  if (String(process.env.EXIGIR_SUSCRIPCION || "").trim().toLowerCase() !== "si") {
    return NextResponse.next();
  }

  const camino = pedido.nextUrl.pathname;
  if (ABIERTAS.some((a) => camino === a || camino.startsWith(`${a}/`))) {
    return NextResponse.next();
  }

  // Las rutas de la API contestan con un número, no con una mudanza: quien
  // las llama es la página, no una persona, y una redirección a HTML en
  // medio de un `fetch` termina en un error raro de «no se pudo leer el
  // JSON» que no dice nada. El 401 lo entiende la página y actúa.
  if (camino.startsWith("/api/")) {
    if (!pedido.cookies.get(GALLETITA_SESION)?.value) {
      return NextResponse.json({ error: "hay que entrar", entrar: true }, { status: 401 });
    }
    return NextResponse.next();
  }

  if (!pedido.cookies.get(GALLETITA_SESION)?.value) {
    const aEntrar = new URL("/entrar", pedido.url);
    // De dónde venía, para devolverlo ahí después de entrar. Se guarda sólo
    // el camino y la búsqueda, nunca una dirección completa: si se aceptara
    // una dirección entera, cualquiera podría armar un enlace a este sitio
    // que, después de entrar, mande a la persona a otro lado.
    const volver = `${pedido.nextUrl.pathname}${pedido.nextUrl.search}`;
    if (volver && volver !== "/") aEntrar.searchParams.set("volver_a", volver);
    return NextResponse.redirect(aEntrar);
  }

  return NextResponse.next();
}

export const config = {
  // Todo menos los archivos internos de Next, la imagen de vista previa y el
  // ícono. Si estos pasaran por el portero, una página de entrada sin
  // estilos ni tipografías sería lo primero que vería alguien que no entró.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|opengraph-image).*)"],
};
