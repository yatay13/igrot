// ===========================================================================
//  LA PUERTA
//  ---------------------------------------------------------------------------
//  Una sola función, `laPuerta(pedido)`, que toda ruta que devuelva cartas
//  tiene que llamar antes de hacer nada. Devuelve `null` si la persona puede
//  pasar, o la Response con la que hay que contestarle si no.
//
//  POR QUÉ UNA SOLA FUNCIÓN Y NO UN CONTROL EN CADA RUTA
//
//  Porque la pregunta «¿este pedido puede pasar?» tiene que tener UNA sola
//  respuesta en todo el sitio. Si cada ruta la contesta a su manera, el día
//  que se agregue la séptima ruta alguien se va a olvidar de una línea y esa
//  ruta va a quedar abierta sin que nadie lo note: no falla, simplemente
//  contesta. Es la misma clase de agujero silencioso que el caché viejo de
//  la base del 25/12.
//
//  DOS PUERTAS DISTINTAS, Y LA DIFERENCIA IMPORTA
//
//    401 — no hay sesión. Hay que entrar.
//    402 — hay sesión pero la suscripción no está al día. Hay que pagar.
//
//  La página las usa para mandar a cada uno adonde corresponde. Un 403 para
//  los dos casos obligaría a adivinar, y mandar a pagar a alguien que lo
//  único que tiene es la sesión vencida es la peor manera de perder a
//  alguien que ya estaba pagando.
//
//  EL PORTERO PUEDE ESTAR APAGADO, Y ES A PROPÓSITO
//
//  Mientras `EXIGIR_SUSCRIPCION` no esté puesta en «si», la puerta deja
//  pasar a todos. Un cambio de esta clase que se sube y cierra el sitio en
//  el mismo segundo no se puede probar: o anda o te quedaste afuera vos
//  también. Así se sube el código, se prueba entrando y saliendo, y recién
//  cuando está andando se prende la variable en Vercel. Es el mismo criterio
//  con el que se hizo `SUPABASE_KEY_ESCRITURA`.
// ===========================================================================

import { GALLETITA_SESION, dueñoDelPase, galletita } from "./cuentas.js";
import { tabla } from "./servicios.js";

/** ¿Está prendido el cobro? */
export function hayQuePagar() {
  return String(process.env.EXIGIR_SUSCRIPCION || "").trim().toLowerCase() === "si";
}

/** Los correos que entran siempre, estén o no al día.
 *
 *  Es para el dueño del sitio y para quien él quiera dejar entrar sin
 *  cobrarle. Va en una variable de entorno y no en la base porque es la
 *  única manera de que, si la base se cae o la tabla se borra por error, el
 *  dueño pueda seguir entrando a arreglarla.
 */
function siempreAdentro() {
  return String(process.env.ENTRAN_SIEMPRE || "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
}

/** ¿Esta persona está al día?
 *
 *  Mira la tabla `suscripciones`, que la escribe SOLAMENTE el aviso de
 *  Mercado Pago (ver app/lib/suscripciones.js). Acá no se escribe nada: esta
 *  función sólo lee, y así no hay manera de que un error de lectura termine
 *  regalando meses.
 */
export async function estaAlDia(usuario) {
  if (!usuario?.id) return false;
  if (usuario.email && siempreAdentro().includes(String(usuario.email).toLowerCase())) {
    return true;
  }

  const filas = await tabla("suscripciones", {
    select: "estado,vence_el",
    usuario_id: `eq.${usuario.id}`,
    limit: "1",
  });
  const s = filas[0];
  if (!s) return false;
  if (s.estado !== "al_dia") return false;

  // `vence_el` es hasta cuándo está paga. Si falta, se toma como que no
  // vence: una suscripción sin fecha es una que Mercado Pago todavía no nos
  // informó, y en ese caso conviene dejar pasar a quien ya pagó antes que
  // dejar afuera a alguien por un dato que no llegó.
  if (!s.vence_el) return true;
  const hasta = Date.parse(s.vence_el);
  return !Number.isFinite(hasta) || hasta > Date.now();
}

/** Quién está golpeando la puerta, sin decidir todavía si pasa. */
export async function quienEs(pedido) {
  const pase = galletita(pedido, GALLETITA_SESION);
  if (!pase) return null;
  return dueñoDelPase(pase);
}

/** La puerta. `null` = pasa. Una Response = no pasa, y eso es lo que se contesta.
 *
 *  Se usa así, como PRIMERA línea de la ruta:
 *
 *      const cerrada = await laPuerta(pedido);
 *      if (cerrada) return cerrada;
 */
export async function laPuerta(pedido) {
  if (!hayQuePagar()) return null;

  let usuario = null;
  try {
    usuario = await quienEs(pedido);
  } catch {
    // Si Supabase no contesta, NO se deja pasar. Una puerta que se abre
    // sola cuando se cae el portero no es una puerta. El visitante ve un
    // error y vuelve en un minuto; eso es mucho mejor que el sitio abierto.
    return Response.json(
      { error: "no se pudo verificar la sesión, probá de nuevo en un momento" },
      { status: 503 }
    );
  }

  if (!usuario) {
    return Response.json({ error: "hay que entrar", entrar: true }, { status: 401 });
  }

  let alDia = false;
  try {
    alDia = await estaAlDia(usuario);
  } catch {
    return Response.json(
      { error: "no se pudo verificar la suscripción, probá de nuevo en un momento" },
      { status: 503 }
    );
  }

  if (!alDia) {
    return Response.json(
      { error: "la suscripción no está al día", suscribirse: true },
      { status: 402 }
    );
  }

  return null;
}
