// Canjea el código de seis dígitos por una sesión y deja las dos galletitas.

import { cuerpoJson, noEsDeAca, objeto, textoLimpio, vieneDeOtroSitio } from "../../../lib/guardias.js";
import {
  canjearCodigo,
  conGalletitas,
  galletitasDeLaSesion,
  porQueFallo,
} from "../../../lib/cuentas.js";
import { estaAlDia } from "../../../lib/puerta.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(pedido) {
  if (vieneDeOtroSitio(pedido)) return noEsDeAca();

  try {
    const cuerpo = objeto(await cuerpoJson(pedido));
    const email = textoLimpio(cuerpo.email, 200).toLowerCase();
    // Sólo dígitos: lo que no sea un código no se le manda a Supabase.
    const codigo = textoLimpio(cuerpo.codigo, 12).replace(/\D/g, "");

    if (!email || codigo.length < 6) {
      return Response.json({ error: "falta el correo o el código" }, { status: 400 });
    }

    const r = await canjearCodigo(email, codigo);
    if (!r.bien || !r.cuerpo?.access_token) {
      const porque = porQueFallo(r.cuerpo);
      // Acá sí conviene distinguir vencido de equivocado: son dos cosas
      // distintas para quien está esperando entrar, y ninguna de las dos le
      // dice nada a un desconocido que no tenga ya el código.
      const vencido = /expired/i.test(porque);
      return Response.json(
        {
          error: vencido
            ? "ese código ya venció, pedí uno nuevo"
            : "el código no es correcto",
        },
        { status: 401 }
      );
    }

    const usuario = r.cuerpo.user || {};
    let alDia = false;
    try {
      alDia = await estaAlDia({ id: usuario.id, email: usuario.email });
    } catch {
      // Que no se pueda leer la suscripción no es motivo para no dejar
      // entrar: la sesión es válida. La puerta de cada ruta lo vuelve a
      // mirar, así que acá un «no sé» no abre nada.
      alDia = false;
    }

    return conGalletitas(
      Response.json({ entro: true, email: usuario.email || email, alDia }),
      galletitasDeLaSesion(r.cuerpo)
    );
  } catch {
    return Response.json({ error: "no se pudo verificar el código" }, { status: 500 });
  }
}
