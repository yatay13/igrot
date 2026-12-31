// Abre una suscripción en Mercado Pago y devuelve adónde hay que ir a pagar.
//
// Hay que estar con la sesión abierta: no se puede pagar por una cuenta que
// no es la propia, y además el id del usuario es lo que después ata el
// cobro con la cuenta de acá.

import { noEsDeAca, vieneDeOtroSitio } from "../../lib/guardias.js";
import { quienEs } from "../../lib/puerta.js";
import { elPrecio, empezarSuscripcion, hayCobro } from "../../lib/suscripciones.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

export async function POST(pedido) {
  if (vieneDeOtroSitio(pedido)) return noEsDeAca();

  if (!hayCobro()) {
    return Response.json(
      { error: "el cobro todavía no está configurado en este sitio" },
      { status: 503 }
    );
  }

  let usuario = null;
  try {
    usuario = await quienEs(pedido);
  } catch {
    return Response.json({ error: "no se pudo verificar la sesión" }, { status: 503 });
  }
  if (!usuario) {
    return Response.json({ error: "hay que entrar primero", entrar: true }, { status: 401 });
  }

  try {
    // Adónde vuelve la persona cuando termina de pagar. Se arma con el host
    // del propio pedido y no con una variable, para que ande igual en el
    // sitio de verdad y en una vista previa de Vercel.
    const aca = new URL(pedido.url);
    const { adonde, id } = await empezarSuscripcion({
      usuarioId: usuario.id,
      email: usuario.email,
      deDondeVolver: `${aca.origin}/entrar?volviste=1`,
    });

    return Response.json({ adonde, id, precio: elPrecio() });
  } catch (e) {
    console.warn("no se pudo abrir la suscripción:", e.message);
    return Response.json(
      { error: "no se pudo abrir la suscripción en Mercado Pago" },
      { status: 502 }
    );
  }
}
