// ===========================================================================
//  MERCADO PAGO
//  ---------------------------------------------------------------------------
//  Todo lo que habla con Mercado Pago vive acá, y sólo acá. La puerta
//  (`app/lib/puerta.js`) no sabe que Mercado Pago existe: pregunta por una
//  tabla. Así, el día que el cobro cambie de empresa, se reescribe este
//  archivo y nada más.
//
//  EL CAMINO QUE SE ELIGIÓ, Y POR QUÉ ESTE Y NO EL DE LOS «PLANES»
//
//  Mercado Pago tiene dos maneras de armar una suscripción:
//
//    (a) CON PLAN. Se crea un plan una vez y se manda a la gente a la
//        pantalla del plan. Suena más prolijo, pero tiene dos problemas para
//        lo que necesitamos: la documentación dice que una suscripción con
//        plan se crea SIEMPRE con `card_token_id`, o sea que habría que
//        tokenizar la tarjeta nosotros con MercadoPago.js —meter el
//        formulario de la tarjeta DENTRO de nuestro sitio—, y además el plan
//        tiene un solo `external_reference` para todos, así que cuando
//        llegara el aviso del cobro no habría manera de saber de QUIÉN es.
//
//    (b) SIN PLAN, con `status: "pending"`. Se crea una suscripción por
//        persona, con SU `external_reference`, y Mercado Pago devuelve un
//        `init_point`: la dirección de su propia pantalla de pago. La
//        persona pone la tarjeta allá, en el sitio de Mercado Pago, y acá no
//        pasa ni un número de tarjeta.
//
//  Se eligió (b) por las dos razones, y la segunda es la que manda: los
//  datos de la tarjeta no tocan este servidor en ningún momento. Lo que acá
//  se guarda es un identificador de suscripción y un estado, nada más.
//
//  Fuente de los endpoints y del formato de la firma:
//    https://www.mercadopago.com.ar/developers/es/reference/online-payments/subscriptions/create-preapproval/post
//    https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/resources/notifications/webhooks.md
// ===========================================================================

import { createHmac, timingSafeEqual } from "node:crypto";

import { TIEMPO_SUPABASE_MS, señalConTiempo } from "./guardias.js";
import { rpc } from "./servicios.js";

const MP = "https://api.mercadopago.com";

/** Cuánto sale por mes y en qué moneda. */
export function elPrecio() {
  const monto = Number(process.env.PRECIO_MENSUAL);
  return {
    monto: Number.isFinite(monto) && monto > 0 ? monto : 0,
    moneda: String(process.env.MONEDA || "ARS").toUpperCase(),
    titulo: String(process.env.TITULO_SUSCRIPCION || "Igrot Kodesh — acceso mensual").slice(0, 60),
  };
}

/** ¿Está configurado el cobro? Sin esto no se puede ni empezar. */
export function hayCobro() {
  return Boolean(String(process.env.MP_ACCESS_TOKEN || "").trim()) && elPrecio().monto > 0;
}

async function mercadoPago(camino, opciones = {}) {
  const clave = String(process.env.MP_ACCESS_TOKEN || "").trim();
  if (!clave) throw new Error("falta MP_ACCESS_TOKEN");
  try {
    const r = await fetch(`${MP}${camino}`, {
      ...opciones,
      cache: "no-store",
      signal: señalConTiempo(TIEMPO_SUPABASE_MS),
      headers: {
        Authorization: `Bearer ${clave}`,
        "Content-Type": "application/json",
        ...(opciones.headers || {}),
      },
    });
    const texto = await r.text();
    let cuerpo = null;
    try {
      cuerpo = texto ? JSON.parse(texto) : null;
    } catch {
      cuerpo = { mensaje_crudo: texto.slice(0, 300) };
    }
    return { bien: r.ok, estado: r.status, cuerpo };
  } catch (e) {
    // Un corte por tiempo o una caída de red NO es «el pase no sirve»:
    // es «no sé». Se devuelve como fallo con estado 0 para que quien
    // llama pueda distinguirlo y, sobre todo, para que la puerta NO se
    // abra ante la duda.
    return { bien: false, estado: 0, cuerpo: { mensaje_crudo: String(e?.message || e) } };
  }
}

/** Empieza una suscripción y devuelve adónde hay que mandar a la persona.
 *
 *  `external_reference` lleva el id del usuario de ESTE sitio. Es el hilo
 *  que después deja atar el aviso de Mercado Pago con la cuenta de acá: sin
 *  eso, llega un «alguien pagó» y no hay manera de saber quién.
 */
export async function empezarSuscripcion({ usuarioId, email, deDondeVolver }) {
  const { monto, moneda, titulo } = elPrecio();
  const r = await mercadoPago("/preapproval", {
    method: "POST",
    body: JSON.stringify({
      reason: titulo,
      external_reference: String(usuarioId),
      payer_email: String(email),
      back_url: deDondeVolver,
      // `pending` es lo que permite que la tarjeta se ponga en la pantalla de
      // Mercado Pago en vez de en la nuestra.
      status: "pending",
      auto_recurring: {
        frequency: 1,
        frequency_type: "months",
        transaction_amount: monto,
        currency_id: moneda,
      },
    }),
  });

  if (!r.bien || !r.cuerpo?.init_point) {
    const e = new Error(
      `Mercado Pago no pudo abrir la suscripción: ${
        r.cuerpo?.message || r.cuerpo?.error || r.estado
      }`
    );
    e.estado = r.estado;
    throw e;
  }
  return { adonde: r.cuerpo.init_point, id: r.cuerpo.id, estado: r.cuerpo.status };
}

/** Lee una suscripción de Mercado Pago. Es la única fuente que se cree.
 *
 *  EL AVISO NO SE CREE NUNCA, NI CON LA FIRMA BUENA. La firma dice que el
 *  aviso salió de Mercado Pago; no dice que lo que cuenta siga siendo
 *  cierto. Un aviso viejo repetido —que pasa, porque reintentan cada quince
 *  minutos— diría «está autorizada» cuando la persona ya se dio de baja. Por
 *  eso el aviso sólo sirve para enterarse de QUÉ MIRAR, y el estado se lee
 *  siempre de acá.
 */
export async function leerSuscripcion(id) {
  const r = await mercadoPago(`/preapproval/${encodeURIComponent(id)}`, { method: "GET" });
  return loQueContesto(r, "la suscripción", id);
}

/** Lee un cobro mensual. Sirve para llegar a la suscripción de la que salió. */
export async function leerPagoAutorizado(id) {
  const r = await mercadoPago(`/authorized_payments/${encodeURIComponent(id)}`, { method: "GET" });
  return loQueContesto(r, "el cobro", id);
}

/** «No existe» y «no pude preguntar» NO son lo mismo, y confundirlos cuesta plata.
 *
 *  Antes las dos lecturas de arriba devolvían `null` en los dos casos, y el
 *  aviso trataba ese `null` como «no hay nada que hacer» y contestaba 200.
 *  200 significa «recibido, no hace falta que lo repitas». Así que si Mercado
 *  Pago estaba caído, o si la lectura se cortaba por tiempo, JUSTO cuando
 *  llegaba el aviso que dice «esta persona acaba de pagar», ese aviso se
 *  perdía para siempre: la persona pagaba y no entraba nunca.
 *
 *  Ahora se separan los dos casos:
 *
 *    - Mercado Pago contestó y dijo que no existe (404) → `null`. Es una
 *      respuesta de verdad, no hay nada que reintentar.
 *    - No se pudo preguntar (se cayó la red, se cortó por tiempo, contestaron
 *      500) → se tira un error. El aviso lo agarra en su `catch`, contesta
 *      500, y Mercado Pago vuelve a avisar en quince minutos. Que es
 *      exactamente lo que ya hace cuando la que falla es nuestra base.
 *
 *  La regla, dicha de una vez: se contesta «recibido» SÓLO cuando de verdad
 *  se entendió el aviso. Ante la duda, que lo repitan.
 */
function loQueContesto(r, queCosa, id) {
  if (r.bien) return r.cuerpo;
  if (r.estado === 404) return null;
  const e = new Error(
    `no se pudo leer ${queCosa} ${id} en Mercado Pago (${r.estado || "sin respuesta"})`
  );
  e.transitorio = true;
  throw e;
}

// ---------------------------------------------------------------------------
//  LA FIRMA DEL AVISO
//
//  ESTO ES LO MÁS IMPORTANTE DE TODO EL ARCHIVO. El aviso de que alguien
//  pagó llega a una dirección pública: cualquiera en internet puede mandarle
//  un POST diciendo «fulano pagó». Lo único que distingue el aviso de verdad
//  del inventado es esta firma.
//
//  Mercado Pago manda la cabecera `x-signature` con la forma
//
//      ts=1704908010,v1=618c85345248dd820d5fd456...
//
//  y la plantilla que hay que firmar, según su documentación, es
//
//      id:[data.id_url];request-id:[x-request-id_header];ts:[ts_header];
//
//  donde el `data.id` sale de la DIRECCIÓN del aviso (no del cuerpo), en
//  minúscula si vino en mayúscula, y las partes que no lleguen se SACAN de
//  la plantilla en vez de dejarse vacías. Se firma con HMAC-SHA256 usando la
//  «firma secreta» de la aplicación, en hexadecimal.
//
//  La comparación va en tiempo constante. Comparar dos textos con `===`
//  termina apenas encuentra una diferencia, así que cuánto tarda en decir
//  que no cuenta cuántos caracteres acertó: con suficientes intentos se
//  adivina la firma de a un carácter por vez.
// ---------------------------------------------------------------------------

/** Parte la cabecera `x-signature` en sus pedazos. */
export function partirLaFirma(cabecera) {
  const partes = { ts: "", v1: "" };
  for (const trozo of String(cabecera || "").split(",")) {
    const i = trozo.indexOf("=");
    if (i < 0) continue;
    const clave = trozo.slice(0, i).trim();
    const valor = trozo.slice(i + 1).trim();
    if (clave === "ts") partes.ts = valor;
    else if (clave === "v1") partes.v1 = valor;
  }
  return partes;
}

/** Arma la plantilla tal como la pide la documentación. */
export function armarLaPlantilla({ dataId, pedidoId, ts }) {
  const trozos = [];
  // El `data.id` va en minúscula: la documentación lo dice con un ejemplo
  // («ORD01JQ…» pasa a «ord01jq…»).
  if (dataId) trozos.push(`id:${String(dataId).toLowerCase()};`);
  if (pedidoId) trozos.push(`request-id:${pedidoId};`);
  if (ts) trozos.push(`ts:${ts};`);
  return trozos.join("");
}

/** ¿Este aviso lo mandó Mercado Pago de verdad? */
export function laFirmaEsBuena({ cabeceraFirma, pedidoId, dataId, secreto }) {
  const llave = String(secreto || "").trim();
  if (!llave) return false;

  const { ts, v1 } = partirLaFirma(cabeceraFirma);
  if (!ts || !v1) return false;

  const plantilla = armarLaPlantilla({ dataId, pedidoId, ts });
  const mia = createHmac("sha256", llave).update(plantilla).digest("hex");

  const a = Buffer.from(mia, "utf8");
  const b = Buffer.from(String(v1), "utf8");
  // `timingSafeEqual` explota si los largos no coinciden, y el largo no es
  // secreto, así que se mira antes.
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
//  ANOTAR EL ESTADO
// ---------------------------------------------------------------------------

/** Traduce el estado de Mercado Pago al de esta casa.
 *
 *  Se traduce en vez de guardar el de ellos tal cual para que la puerta
 *  tenga que entender UNA sola palabra. Si mañana Mercado Pago agrega un
 *  estado nuevo, cae en «no al día», que es el lado seguro: alguien que
 *  pagó y quedó afuera escribe y se arregla en un minuto; alguien que no
 *  pagó y quedó adentro no escribe nunca.
 */
export function comoQuedo(estadoDeMP) {
  return String(estadoDeMP || "").toLowerCase() === "authorized" ? "al_dia" : "no_al_dia";
}

/** Cuántos días dura un «al día» del que no sabemos hasta cuándo vale. */
const DIAS_SIN_FECHA = 40;

/** Una suscripción al día SIEMPRE tiene que tener fecha de vencimiento.
 *
 *  La puerta dice, en `estaAlDia`: si el estado es `al_dia` y la fila no
 *  tiene `vence_el`, entra. O sea que una fila `al_dia` sin fecha es acceso
 *  PARA SIEMPRE, que no se vuelve a revisar nunca.
 *
 *  Normalmente Mercado Pago manda `next_payment_date` y no hay problema. Pero
 *  si alguna vez no lo manda —un estado nuevo, una suscripción rara, un campo
 *  que cambia de nombre—, esa persona quedaría adentro de por vida sin pagar
 *  un peso más, y nadie se enteraría, porque la única manera de corregir la
 *  fila es que llegue otro aviso.
 *
 *  Así que cuando no sabemos hasta cuándo vale, se le pone un mes largo y
 *  listo. Si la suscripción está viva de verdad, el cobro del mes que viene
 *  trae su propio aviso y la fecha se corre sola antes de llegar acá. Y si no
 *  está viva, el acceso se apaga solo en cuarenta días en vez de durar para
 *  siempre.
 *
 *  Es la regla de la casa de siempre, aplicada al tiempo: ante la duda no se
 *  abre, y menos se deja abierto.
 */
export function hastaCuando(estadoDeLaCasa, venceEl) {
  if (venceEl) return venceEl;
  if (estadoDeLaCasa !== "al_dia") return null;
  return new Date(Date.now() + DIAS_SIN_FECHA * 24 * 60 * 60 * 1000).toISOString();
}

/** Guarda en la base lo que dijo Mercado Pago. */
export async function anotarSuscripcion({ usuarioId, mpId, estadoDeMP, venceEl }) {
  const estado = comoQuedo(estadoDeMP);
  return rpc("anotar_suscripcion", {
    p_usuario: String(usuarioId),
    p_mp_id: String(mpId),
    p_estado: estado,
    p_estado_mp: String(estadoDeMP || "").slice(0, 40),
    p_vence_el: hastaCuando(estado, venceEl),
  });
}
