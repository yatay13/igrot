// Cerrar la sesión: se borran las dos galletitas.
//
// Es POST y no GET a propósito. Si fuera GET, bastaría con que alguien
// metiera una imagen apuntando a esta dirección en cualquier página para
// echar de la sesión a todo el que pasara por ahí. Molesto más que grave,
// pero no cuesta nada evitarlo.

import { noEsDeAca, vieneDeOtroSitio } from "../../../lib/guardias.js";
import { conGalletitas, galletitasVacias } from "../../../lib/cuentas.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(pedido) {
  if (vieneDeOtroSitio(pedido)) return noEsDeAca();
  return conGalletitas(Response.json({ salio: true }), galletitasVacias());
}
