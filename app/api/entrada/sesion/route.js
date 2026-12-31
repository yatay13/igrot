// ===========================================================================
//  GUARDAR LA SESIÓN QUE VOLVIÓ DE GOOGLE
//  ---------------------------------------------------------------------------
//  Cuando alguien vuelve de Google, Supabase le devuelve el pase en el
//  FRAGMENTO de la dirección (eso que va después del #). El fragmento no
//  viaja al servidor: lo ve sólo el navegador. Así que la página de vuelta lo
//  lee y se lo manda acá, y acá se guarda en las galletitas de siempre.
//
//  LO QUE HACE QUE ESTO NO SEA UN AGUJERO: el pase que llega NO SE CREE. Se
//  le pregunta a Supabase de quién es antes de guardar nada. Un pase
//  inventado no pasa esa pregunta, así que mandarle cualquier cosa a esta
//  ruta no sirve para entrar.
//
//  Y es la razón por la que el pase se pasa de mano en mano y no se queda en
//  el navegador: si quedara en `localStorage`, cualquier script que se cuele
//  en la página se lo lleva. Pasa por acá una sola vez y termina en una
//  galletita que el javascript no puede leer.
// ===========================================================================

import { cuerpoJson, noEsDeAca, objeto, textoLimpio, vieneDeOtroSitio } from "../../../lib/guardias.js";
import { conGalletitas, dueñoDelPase, galletitasDeLaSesion } from "../../../lib/cuentas.js";
import { estaAlDia } from "../../../lib/puerta.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(pedido) {
  if (vieneDeOtroSitio(pedido)) return noEsDeAca();

  try {
    const cuerpo = objeto(await cuerpoJson(pedido));
    // Un pase de Supabase es largo, pero no infinito. El tope evita que
    // alguien mande un megabyte para que lo mandemos nosotros a Supabase.
    const pase = textoLimpio(cuerpo.pase, 4000);
    const refresco = textoLimpio(cuerpo.refresco, 4000);
    const dura = Number(cuerpo.dura) || 3600;

    if (!pase) {
      return Response.json({ error: "no vino ninguna sesión" }, { status: 400 });
    }

    const usuario = await dueñoDelPase(pase);
    if (!usuario) {
      return Response.json({ error: "esa sesión no sirve" }, { status: 401 });
    }

    let alDia = false;
    try {
      alDia = await estaAlDia(usuario);
    } catch {
      alDia = false;
    }

    return conGalletitas(
      Response.json({ entro: true, email: usuario.email || "", alDia }),
      galletitasDeLaSesion({ access_token: pase, refresh_token: refresco, expires_in: dura })
    );
  } catch {
    return Response.json({ error: "no se pudo guardar la sesión" }, { status: 500 });
  }
}
