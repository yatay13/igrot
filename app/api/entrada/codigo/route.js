// Manda el código de seis dígitos al correo que diga la persona.
//
// LA RESPUESTA ES SIEMPRE LA MISMA, HAYA O NO CUENTA CON ESE CORREO, y eso
// no es pereza: si contestara «esa dirección no existe», cualquiera podría
// probar direcciones de a una y armarse la lista de quién está suscripto a
// este sitio. Decir siempre «si existe, te llegó» no le cuesta nada a quien
// de verdad quiere entrar y no le regala nada a quien está mirando.

import { cuerpoJson, noEsDeAca, objeto, textoLimpio, vieneDeOtroSitio } from "../../../lib/guardias.js";
import { pedirCodigo, porQueFallo } from "../../../lib/cuentas.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COMO_ES_UN_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(pedido) {
  if (vieneDeOtroSitio(pedido)) return noEsDeAca();

  try {
    const cuerpo = objeto(await cuerpoJson(pedido));
    const email = textoLimpio(cuerpo.email, 200).toLowerCase();

    if (!COMO_ES_UN_CORREO.test(email)) {
      return Response.json({ error: "esa no parece una dirección de correo" }, { status: 400 });
    }

    const r = await pedirCodigo(email);

    // El único error que SÍ se cuenta es el del techo de envíos, porque si
    // no la persona aprieta «mandame el código» cinco veces, no le llega
    // ninguno y no entiende por qué. Supabase deja pedir uno por minuto.
    if (!r.bien) {
      const porque = porQueFallo(r.cuerpo);
      if (r.estado === 429 || /rate limit|too many/i.test(porque)) {
        return Response.json(
          { error: "esperá un minuto antes de pedir otro código" },
          { status: 429 }
        );
      }
      // Los demás errores quedan en el registro de Vercel, no en la
      // pantalla: no le sirven a quien está entrando y sí a quien está
      // probando direcciones.
      console.warn("no se pudo mandar el código:", r.estado, porque);
    }

    return Response.json({ mandado: true });
  } catch (e) {
    return Response.json({ error: "no se pudo mandar el código" }, { status: 500 });
  }
}
