// ===========================================================================
//  ENTRAR CON GOOGLE
//  ---------------------------------------------------------------------------
//  POR QUÉ EXISTE ESTE CAMINO ADEMÁS DEL CÓDIGO POR CORREO
//
//  El correo de fábrica de Supabase manda dos mensajes por hora y SÓLO a las
//  direcciones del equipo del proyecto. Para que le llegue el código a
//  cualquiera hace falta montar un servidor de correo propio, verificar un
//  remitente, y después pelear para siempre con la carpeta de no deseados.
//
//  Con Google no hay nada de eso: no se manda ningún correo. La persona
//  aprieta un botón, elige su cuenta y vuelve. Para quien entra es un clic en
//  vez de «abrí el mail, copiá seis números, volvé y pegalos».
//
//  Los dos caminos conviven a propósito: la cuenta es la misma —Supabase la
//  identifica por la dirección de correo— así que alguien puede entrar hoy
//  con Google y mañana con el código, y es el mismo suscriptor.
//
//  Si el proveedor de Google no está habilitado en Supabase, esta ruta manda
//  a la pantalla de entrada con un aviso en vez de a una pantalla de error de
//  Supabase que nadie entiende.
// ===========================================================================

import { noEsDeAca, vieneDeOtroSitio } from "../../../lib/guardias.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(pedido) {
  if (vieneDeOtroSitio(pedido)) return noEsDeAca();

  const base = String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
  if (!base) {
    return Response.redirect(new URL("/entrar?falla=sin_base", pedido.url), 302);
  }

  const aca = new URL(pedido.url);

  // ADÓNDE VUELVE GOOGLE. Se arma con el host del propio pedido y no con una
  // variable, para que ande igual en el sitio de verdad y en una vista previa
  // de Vercel. Esta dirección tiene que estar en la lista de «Redirect URLs»
  // de Supabase, o Supabase la rechaza y manda a la gente a su propia
  // pantalla de error.
  const vuelta = new URL("/entrar/volviendo", aca.origin);

  // A dónde ir DESPUÉS de entrar, si venía de algún lado. Viaja por la
  // dirección porque en el camino de ida y vuelta no hay dónde guardarlo, y
  // se valida al volver: sólo se acepta un camino de este mismo sitio.
  const seguir = aca.searchParams.get("volver_a") || "";
  if (/^\/(?!\/)/.test(seguir)) vuelta.searchParams.set("volver_a", seguir);

  const aGoogle = new URL(`${base}/auth/v1/authorize`);
  aGoogle.searchParams.set("provider", "google");
  aGoogle.searchParams.set("redirect_to", vuelta.toString());

  return Response.redirect(aGoogle.toString(), 302);
}
