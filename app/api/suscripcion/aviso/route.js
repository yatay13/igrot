// ===========================================================================
//  EL AVISO DE MERCADO PAGO
//  ---------------------------------------------------------------------------
//  Esta dirección es PÚBLICA: cualquiera en internet puede mandarle un POST.
//  Lo que la separa de un aviso inventado es la firma, y nada más. Por eso
//  acá hay tres reglas, en este orden:
//
//    1. SIN FIRMA BUENA NO SE SIGUE. Ni un paso.
//    2. NI CON LA FIRMA BUENA SE CREE LO QUE DICE EL AVISO. La firma prueba
//       que el mensaje salió de Mercado Pago, no que lo que cuenta siga
//       siendo cierto: reintentan el mismo aviso cada quince minutos durante
//       horas, así que uno viejo puede llegar mucho después de que la
//       persona se dio de baja. El aviso sólo dice QUÉ MIRAR; el estado se
//       lee siempre preguntándole a Mercado Pago.
//    3. SE CONTESTA 200 CASI SIEMPRE. Si contestamos un error, Mercado Pago
//       reintenta cada quince minutos para siempre. Un aviso que no entendemos
//       no es un problema de ellos: se anota y se cierra.
//
//  NO se exige sesión ni se mira el `Origin`: lo manda un servidor de
//  Mercado Pago, no un navegador. La firma es el control.
// ===========================================================================

import { cuerpoJson, objeto } from "../../../lib/guardias.js";
import {
  anotarSuscripcion,
  laFirmaEsBuena,
  leerPagoAutorizado,
  leerSuscripcion,
} from "../../../lib/suscripciones.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

/** Mercado Pago espera 200 o 201, y espera 22 segundos. Listo y chau. */
const recibido = (detalle) => Response.json({ recibido: true, ...detalle });

export async function POST(pedido) {
  const secreto = String(process.env.MP_FIRMA_SECRETA || "").trim();
  if (!secreto) {
    // Sin secreto no hay manera de distinguir un aviso real de uno
    // inventado, así que NO se anota nada. Mejor no enterarse de un cobro
    // que regalar el acceso a quien mande un POST.
    console.warn("llegó un aviso de Mercado Pago y falta MP_FIRMA_SECRETA");
    return new Response("falta configurar la firma", { status: 500 });
  }

  const direccion = new URL(pedido.url);
  // La documentación dice que el `data.id` de la plantilla sale de la
  // DIRECCIÓN, no del cuerpo. Mandan `data.id` y, en algunos ejemplos,
  // `data_id`: se miran los dos.
  const dataId =
    direccion.searchParams.get("data.id") || direccion.searchParams.get("data_id") || "";

  if (
    !laFirmaEsBuena({
      cabeceraFirma: pedido.headers.get("x-signature"),
      pedidoId: pedido.headers.get("x-request-id"),
      dataId,
      secreto,
    })
  ) {
    // 401 y no 200: esto NO es un aviso de Mercado Pago, así que no hay
    // ningún reintento que evitar.
    return new Response("firma inválida", { status: 401 });
  }

  let cuerpo = {};
  try {
    cuerpo = objeto(await cuerpoJson(pedido));
  } catch {
    return recibido({ nota: "cuerpo ilegible" });
  }

  const tipo = String(cuerpo.type || cuerpo.topic || "");
  const id = String(cuerpo?.data?.id || dataId || "");
  if (!id) return recibido({ nota: "sin id" });

  try {
    let suscripcionId = "";

    if (tipo === "subscription_preapproval" || tipo === "preapproval") {
      suscripcionId = id;
    } else if (tipo === "subscription_authorized_payment") {
      // Es el cobro de un mes. Trae de qué suscripción salió.
      const pago = await leerPagoAutorizado(id);
      suscripcionId = String(pago?.preapproval_id || "");
    } else {
      // Un tipo que no nos toca (un pago suelto, un plan). Se cierra bien
      // para que no lo reintenten.
      return recibido({ nota: `tipo no usado: ${tipo}` });
    }

    if (!suscripcionId) return recibido({ nota: "sin suscripción asociada" });

    // ACÁ está la regla 2: se le pregunta a Mercado Pago, no se le cree al aviso.
    //
    // `null` acá significa UNA sola cosa: Mercado Pago contestó y dijo que esa
    // suscripción no existe. Eso es una respuesta, no una falla, así que se
    // cierra con 200 y no se reintenta. Si en cambio NO se pudo preguntar
    // (red caída, corte por tiempo, un 500 de ellos), `leerSuscripcion` tira
    // un error y cae en el `catch` de abajo, que contesta 500 para que lo
    // vuelvan a mandar. Ver el porqué largo en app/lib/suscripciones.js.
    const s = await leerSuscripcion(suscripcionId);
    if (!s) return recibido({ nota: "esa suscripción no existe en Mercado Pago" });

    const usuarioId = String(s.external_reference || "");
    if (!usuarioId) {
      console.warn("suscripción sin external_reference:", suscripcionId);
      return recibido({ nota: "sin referencia al usuario" });
    }

    await anotarSuscripcion({
      usuarioId,
      mpId: suscripcionId,
      estadoDeMP: s.status,
      // Hasta cuándo está paga. Mercado Pago dice cuándo es el próximo
      // cobro: hasta ahí llega lo pagado.
      venceEl: s.next_payment_date || null,
    });

    return recibido({ anotado: true });
  } catch (e) {
    // Un error nuestro SÍ merece el reintento: si la base estaba caída,
    // queremos que vuelvan a avisar en quince minutos.
    console.warn("no se pudo procesar el aviso de Mercado Pago:", e.message);
    return new Response("no se pudo procesar", { status: 500 });
  }
}
