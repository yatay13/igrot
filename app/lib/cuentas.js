// ===========================================================================
//  CUENTAS, SESIONES Y SUSCRIPCIONES
//  ---------------------------------------------------------------------------
//  Acá vive todo lo que decide SI ALGUIEN PUEDE ENTRAR. Es el archivo más
//  delicado del sitio: si esto se equivoca para un lado, cualquiera lee las
//  cartas sin pagar; si se equivoca para el otro, alguien que pagó se queda
//  afuera.
//
//  TRES DECISIONES QUE CONVIENE ENTENDER ANTES DE TOCAR NADA
//
//  1. LA PUERTA ESTÁ EN EL SERVIDOR, NO EN LA PANTALLA.
//     Esconder el buscador con javascript no cierra nada: cualquiera abre la
//     consola y le pega directo a /api/buscar. Por eso TODAS las rutas que
//     devuelven cartas llaman a `laPuerta` antes de tocar la base, y la
//     pantalla de entrada es sólo lo que la persona ve, no lo que la frena.
//
//  2. NO HAY CONTRASEÑAS. Se entra con un código de seis dígitos que llega
//     por correo (o con Google, si se habilita). Una contraseña más en el
//     mundo es una contraseña más que se filtra, y acá no hace falta: lo
//     único que necesitamos saber es que quien entra tiene ese correo.
//
//  3. LAS LLAVES DE LA SESIÓN VIVEN EN GALLETITAS QUE EL JAVASCRIPT NO PUEDE
//     LEER (`httpOnly`). Guardarlas en `localStorage` es lo cómodo y es lo
//     que hace medio internet, pero cualquier script que se cuele en la
//     página se las lleva. En una galletita `httpOnly` no.
//
//  LO QUE ESTE ARCHIVO NO HACE: no habla con Mercado Pago. Eso vive en
//  `app/lib/suscripciones.js`. Acá sólo se PREGUNTA si la persona está al
//  día, mirando la tabla. Separado a propósito: el día que el cobro cambie
//  de empresa, esto no se toca.
// ===========================================================================

import { TIEMPO_SUPABASE_MS, señalConTiempo } from "./guardias.js";

// Los nombres de las dos galletitas. Cortos y sin decir de qué son.
export const GALLETITA_SESION = "igrot_s";
export const GALLETITA_REFRESCO = "igrot_r";

/** Cuánto vale la pena creerle a una sesión ya verificada, en milisegundos.
 *
 *  Verificar un pase contra Supabase es una llamada por internet. Hacerla en
 *  CADA búsqueda le agregaría medio segundo a todo. Como el pase de Supabase
 *  dura una hora y lo único que puede pasar en el medio es que alguien se dé
 *  de baja, treinta segundos de memoria es un trato razonable: se ahorra casi
 *  todas las llamadas y, si alguien deja de pagar, queda afuera medio minuto
 *  después.
 *
 *  La memoria vive en el proceso, así que en Vercel cada instancia tiene la
 *  suya y se vacía sola. No es una base de datos escondida: es un apunte.
 */
const CUANTO_DURA_EL_APUNTE_MS = 30_000;
const apuntados = new Map();

function apuntar(pase, valor) {
  apuntados.set(pase, { valor, hasta: Date.now() + CUANTO_DURA_EL_APUNTE_MS });
  // Sin esto, un sitio con mucha gente se queda sin memoria: cada pase nuevo
  // deja una entrada para siempre. Mil entradas es de sobra para el apunte.
  if (apuntados.size > 1000) {
    const ahora = Date.now();
    for (const [k, v] of apuntados) if (v.hasta < ahora) apuntados.delete(k);
    if (apuntados.size > 1000) apuntados.clear();
  }
}

function loApuntado(pase) {
  const a = apuntados.get(pase);
  if (!a) return undefined;
  if (a.hasta < Date.now()) {
    apuntados.delete(pase);
    return undefined;
  }
  return a.valor;
}

/** Para las pruebas y para cuando alguien se da de baja: olvidar lo apuntado. */
export function olvidarLasSesiones() {
  apuntados.clear();
}

// ---------------------------------------------------------------------------
//  HABLARLE A SUPABASE AUTH
// ---------------------------------------------------------------------------

function dondeViveAuth() {
  const url = process.env.SUPABASE_URL;
  const clave = process.env.SUPABASE_KEY;
  if (!url || !clave) throw new Error("faltan SUPABASE_URL o SUPABASE_KEY");
  return { base: `${url.replace(/\/$/, "")}/auth/v1`, clave };
}

/** Una llamada a Supabase Auth, con tiempo máximo y el error legible.
 *
 *  El cuerpo del error se devuelve tal cual lo manda Supabase porque esos
 *  mensajes son los que de verdad explican qué pasó («Email rate limit
 *  exceeded», «Token has expired or is invalid»). Esconderlos detrás de un
 *  «error» genérico es lo que convierte un problema de diez minutos en uno
 *  de dos días. No traen secretos: la clave va en la cabecera, no en la
 *  respuesta.
 */
async function auth(camino, opciones = {}) {
  const { base, clave } = dondeViveAuth();
  try {
    const r = await fetch(`${base}${camino}`, {
      ...opciones,
      cache: "no-store",
      signal: señalConTiempo(TIEMPO_SUPABASE_MS),
      headers: {
        apikey: clave,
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

/** Qué dijo Supabase que salió mal, en una línea. */
export function porQueFallo(cuerpo) {
  if (!cuerpo) return "sin respuesta";
  return String(
    cuerpo.error_description ||
      cuerpo.msg ||
      cuerpo.message ||
      cuerpo.error ||
      cuerpo.mensaje_crudo ||
      "error desconocido"
  ).slice(0, 200);
}

/** Manda el código de seis dígitos al correo.
 *
 *  OJO, ESTO NO ES AUTOMÁTICO: para que llegue un CÓDIGO y no un enlace, las
 *  plantillas de correo de Supabase tienen que tener `{{ .Token }}`. Hay que
 *  tocar DOS: «Magic Link» y «Confirm signup». Si alguna sigue teniendo sólo
 *  el enlace, esa gente va a recibir un enlace y el código no le va a servir.
 *
 *  Y el correo de fábrica de Supabase manda DOS POR HORA y sólo a las
 *  direcciones del equipo del proyecto. Para gente de verdad hace falta un
 *  servidor de correo propio configurado en Supabase.
 */
export async function pedirCodigo(email) {
  return auth("/otp", {
    method: "POST",
    // `create_user: true` para que el primero que entra se cree solo. Si
    // alguna vez se quiere que sólo entren los ya invitados, se pone en
    // false y Supabase rechaza a los desconocidos.
    body: JSON.stringify({ email, create_user: true }),
  });
}

/** Canjea el código por una sesión. */
export async function canjearCodigo(email, codigo) {
  return auth("/verify", {
    method: "POST",
    body: JSON.stringify({ email, token: codigo, type: "email" }),
  });
}

/** Cambia el pase vencido por uno nuevo, usando el de refresco. */
export async function renovarSesion(refresco) {
  return auth("/token?grant_type=refresh_token", {
    method: "POST",
    body: JSON.stringify({ refresh_token: refresco }),
  });
}

/** ¿De quién es este pase? Devuelve el usuario, o null si el pase no sirve.
 *
 *  «ESTE PASE NO SIRVE» Y «NO PUDE PREGUNTAR» NO SON LO MISMO, y acá la
 *  diferencia se ve en la cara de la gente.
 *
 *  Antes esta función devolvía `null` en los dos casos. Y `null` viaja hasta
 *  `laPuerta`, que contesta **401**. Y un 401, del lado de la pantalla, no
 *  muestra un error: `siCerraronLaPuerta` en app/buscador.js manda la persona
 *  derecho a `/entrar`.
 *
 *  O sea que un hipo de Supabase de dos segundos —un corte por tiempo, un 500
 *  de ellos, la red— echaba de la página a alguien que estaba leyendo una
 *  carta, con la sesión abierta y la suscripción paga. Y como el `null` se
 *  apuntaba, seguía echándolo durante los treinta segundos siguientes, aunque
 *  Supabase ya hubiera vuelto.
 *
 *  Ahora se separan:
 *
 *    - Supabase contestó 401 o 403 → el pase no sirve de verdad. Se apunta y
 *      se devuelve `null`.
 *    - Cualquier otra falla (sin respuesta, 500, 429) → se tira un error y NO
 *      se apunta nada. Los tres que llaman a esta función ya lo esperan y
 *      contestan 503 «no se pudo verificar la sesión», que es la verdad y no
 *      echa a nadie.
 *
 *  Es la misma regla que se aplicó el 31/12 al aviso de Mercado Pago. Acá el
 *  patrón se repite, así que conviene decirlo una vez y para siempre: **una
 *  falla al preguntar nunca se convierte en una respuesta.**
 */
export async function dueñoDelPase(pase) {
  if (!pase) return null;
  const apunte = loApuntado(pase);
  if (apunte !== undefined) return apunte;

  const r = await auth("/user", {
    method: "GET",
    headers: { Authorization: `Bearer ${pase}` },
  });

  if (r.bien && r.cuerpo?.id) {
    const usuario = { id: r.cuerpo.id, email: r.cuerpo.email };
    apuntar(pase, usuario);
    return usuario;
  }

  // Un pase que NO sirve también se apunta, y a propósito: si no, alguien
  // puede golpear la puerta mil veces por segundo con un pase inventado y
  // cada golpe es una llamada a Supabase pagada por nosotros.
  if (r.estado === 401 || r.estado === 403) {
    apuntar(pase, null);
    return null;
  }

  const e = new Error(`no se pudo verificar el pase con Supabase (${r.estado || "sin respuesta"})`);
  e.transitorio = true;
  throw e;
}

// ---------------------------------------------------------------------------
//  LAS GALLETITAS
// ---------------------------------------------------------------------------

/** Lee una galletita del pedido, sin depender de ninguna biblioteca.
 *
 *  Se parsea a mano porque el encabezado `Cookie` es un formato simple y
 *  traer una biblioteca para esto sería traer código ajeno al lugar más
 *  sensible del sitio.
 */
export function galletita(pedido, nombre) {
  const crudo = pedido.headers.get("cookie");
  if (!crudo) return "";
  for (const parte of crudo.split(";")) {
    const i = parte.indexOf("=");
    if (i < 0) continue;
    if (parte.slice(0, i).trim() === nombre) {
      try {
        return decodeURIComponent(parte.slice(i + 1).trim());
      } catch {
        return "";
      }
    }
  }
  return "";
}

/** Arma el encabezado de una galletita de sesión.
 *
 *  `HttpOnly` para que el javascript no la lea. `Secure` para que no viaje
 *  por una conexión sin cifrar. `SameSite=Lax` para que no se mande cuando
 *  el pedido lo dispara otro sitio, que es la defensa contra que una página
 *  ajena haga cosas en nombre de quien está con la sesión abierta.
 *
 *  En desarrollo (http://localhost) `Secure` haría que el navegador la
 *  tirara a la basura y nadie podría entrar nunca, así que ahí se omite.
 */
export function armarGalletita(nombre, valor, segundos) {
  const enSerio = process.env.NODE_ENV === "production";
  const partes = [
    `${nombre}=${encodeURIComponent(valor)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, Math.floor(segundos))}`,
  ];
  if (enSerio) partes.push("Secure");
  return partes.join("; ");
}

/** Las dos galletitas de una sesión nueva. */
export function galletitasDeLaSesion(sesion) {
  // El pase dura lo que diga Supabase (una hora por omisión). El de refresco
  // no vence, pero una galletita tiene que tener un plazo: treinta días es
  // «no te pido el código cada vez que entrás» sin ser «para siempre».
  const duraElPase = Number(sesion?.expires_in) || 3600;
  return [
    armarGalletita(GALLETITA_SESION, String(sesion?.access_token || ""), duraElPase),
    armarGalletita(GALLETITA_REFRESCO, String(sesion?.refresh_token || ""), 30 * 24 * 3600),
  ];
}

/** Las dos galletitas vacías, para cerrar la sesión. */
export function galletitasVacias() {
  return [armarGalletita(GALLETITA_SESION, "", 0), armarGalletita(GALLETITA_REFRESCO, "", 0)];
}

/** Pone varias galletitas en una respuesta.
 *
 *  `Response.json` no deja mandar dos `Set-Cookie` en el objeto de
 *  cabeceras, porque una clave repetida pisa a la anterior. Con `append` sí.
 */
export function conGalletitas(respuesta, galletitas) {
  for (const g of galletitas) respuesta.headers.append("Set-Cookie", g);
  return respuesta;
}
