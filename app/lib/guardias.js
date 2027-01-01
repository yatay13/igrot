// ===========================================================================
//  GUARDIAS
//
//  Todo lo que revisa que algo venga bien, en un solo lugar y sin tocar la
//  red. Las funciones de este archivo son puras: entra un valor, sale un
//  valor. Por eso se pueden probar una por una, y por eso los tests de
//  `pruebas/guardias.test.mjs` pueden ser exhaustivos.
//
//  POR QUÉ ESTÁ SEPARADO. Antes cada ruta traía su propia copia de `entero`
//  y su propio tope escrito a mano. Eran copias casi iguales, y "casi" es el
//  problema: `/api/traducir` revisaba el largo del texto y `/api/buscar` no
//  revisaba el tamaño del cuerpo, porque nadie se acordó de poner lo mismo en
//  los dos lados. Con un solo archivo, un arreglo acá arregla todas las rutas.
// ===========================================================================

// ---------------------------------------------------------------------------
//  LOS TOPES, TODOS JUNTOS
//
//  Están acá y no desparramados para poder leerlos de un vistazo y para que
//  los tests los importen en vez de repetir los números.
// ---------------------------------------------------------------------------

/** El cuerpo más grande que aceptamos. El pedido legítimo más gordo es un
 *  tramo de carta para traducir (2.500 caracteres) más unos pocos campos.
 *  64 KB deja margen de sobra y cierra la puerta a un POST de varios megas. */
export const TOPE_CUERPO = 64 * 1024;

export const TOPE_CONSULTA = 500; // una consulta de búsqueda, no un documento
export const TOPE_FILTRO = 200; // nombre de tomo, tema o festividad
export const TOPE_ID = 200; // los ids del corpus son cortos
export const TOPE_TEXTO = 4000; // más que un tramo de la página, con margen
export const TOPE_LIMITE = 100; // la página nunca pide más de 20
export const TOPE_DESPLAZAMIENTO = 10000;
export const TOPE_TRAMOS = 500; // una carta tiene unos pocos tramos

/** Cuánto esperamos a Supabase antes de darlo por colgado.
 *
 *  POR QUÉ HACE FALTA. Vercel mata la función a los 60 segundos y devuelve
 *  una página de error en HTML, no en JSON. La página hace `res.json()` sobre
 *  eso y revienta con "Unexpected token 'A'", que no le dice nada a nadie.
 *  Eso ya estaba arreglado para las llamadas a Gemini, pero NINGUNA de las
 *  cuatro llamadas a Supabase tenía tiempo máximo: si Supabase se colgaba,
 *  la función se quedaba esperando hasta que Vercel la mataba. Mismo error,
 *  por el otro lado. Con esto se corta sola y devuelve JSON. */
export const TIEMPO_SUPABASE_MS = 12000;

/** Lo mismo para la lista de modelos de Gemini, que tampoco tenía tope. */
export const TIEMPO_MODELOS_MS = 10000;

// ---------------------------------------------------------------------------
//  NÚMEROS Y TEXTOS
// ---------------------------------------------------------------------------

/** Un entero dentro de un rango, o el valor por omisión si no es un número.
 *
 *  `Math.trunc(Number(v))` sobre basura da NaN, y `JSON.stringify` lo manda
 *  como `null`, que del otro lado deja el filtro sin efecto. Eso ya fallaba
 *  cerrado. Lo que no fallaba cerrado era un número VÁLIDO y enorme: un solo
 *  pedido con `{"limite": 1000000000}` le pedía a Postgres el corpus entero.
 *
 *  Ojo con `Number`: `Number(null)` es 0 y `Number([])` es 0, o sea que un
 *  nulo o un arreglo vacío pasarían como el número cero en vez de caer al
 *  valor por omisión. Por eso se rechaza antes todo lo que no sea número o
 *  texto que parezca número.
 */
export function entero(v, porOmision, minimo, maximo) {
  if (typeof v !== "number" && typeof v !== "string") return porOmision;
  if (typeof v === "string" && v.trim() === "") return porOmision;
  const n = Math.trunc(Number(v));
  if (!Number.isFinite(n)) return porOmision;
  return Math.min(Math.max(n, minimo), maximo);
}

/** Un texto recortado al tope, o cadena vacía si no era un texto.
 *
 *  NO CONVIERTE. Antes `/api/buscar` hacía `String(consulta ?? "")`, así que
 *  `{"consulta": {"a": 1}}` se volvía el texto `[object Object]` y se le
 *  mandaba a Gemini para que lo vectorizara, con su costo. Y
 *  `{"consulta": ["a","b"]}` se volvía `a,b`. Un objeto no es una consulta:
 *  acá se descarta.
 */
export function textoLimpio(v, tope) {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, tope);
}

/** Un filtro de texto, o null si viene vacío o no es texto. */
export function filtro(v) {
  const t = textoLimpio(v, TOPE_FILTRO);
  return t || null;
}

/** Un id de carta, o null si no sirve.
 *
 *  ACÁ ME EQUIVOQUÉ FEO, Y VALE DEJARLO ESCRITO.
 *
 *  La primera versión exigía que el id fuera sólo letras latinas, números y
 *  unos pocos signos: `^[A-Za-z0-9_:.-]+$`. Me pareció una defensa barata
 *  contra alguien que mandara un id raro para colarse en la consulta.
 *
 *  Pero los ids del corpus son así:
 *
 *      13) יג - קיץ תשט"ז::00003
 *      27) כז - תשל"א-תשל"ב::00214
 *
 *  —el nombre del archivo original, con paréntesis, espacios, letras hebreas
 *  y comillas—. O sea que ese filtro RECHAZABA las cartas de verdad. Con él
 *  puesto, «Traducir entera» contestaba «falta el id de la carta» para todo
 *  el corpus, y `/api/carta` no devolvía la fecha hebrea ni el lugar.
 *
 *  El error de fondo no fue el regex: fue inventarme la forma del dato en vez
 *  de ir a mirarla. Apareció recién cuando una medición de otra cosa mostró
 *  un id de verdad.
 *
 *  Y la defensa que yo creía estar agregando ya estaba, en otro lado: los
 *  valores viajan a PostgREST por `URLSearchParams`, que los escapa, así que
 *  un `&select=*` metido adentro de un id va escapado y se lee como parte del
 *  valor. Hay un test que lo comprueba. Lo que queda acá es lo que de verdad
 *  no puede aparecer en un id: caracteres de control —saltos de línea,
 *  nulos— que no están en ningún nombre de archivo y sí pueden ensuciar un
 *  registro o una cabecera.
 */
export function idDeCarta(v) {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t || t.length > TOPE_ID) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F]/.test(t)) return null;
  return t;
}

/** Un objeto de verdad, o `{}`.
 *
 *  `{"filtros": null}` tiraba el servidor abajo con un 500: el valor por
 *  omisión `filtros = {}` sólo actúa cuando el campo FALTA, no cuando viene
 *  nulo, y después `Object.values(null)` explota. Y `{"filtros": "abc"}`
 *  tampoco fallaba cerrado: `Object.values("abc")` da `['a','b','c']`, que
 *  es una lista con cosas adentro, así que la búsqueda seguía como si
 *  hubiera filtros puestos.
 */
export function objeto(v) {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return {};
  return v;
}

/** ¿Hay por lo menos un filtro con algo adentro? */
export function hayAlgunFiltro(filtros) {
  return Object.values(objeto(filtros)).some(
    (v) => v !== null && v !== undefined && v !== "" && v !== false
  );
}

// ---------------------------------------------------------------------------
//  EL CUERPO DEL PEDIDO
// ---------------------------------------------------------------------------

/** Un error con un código de respuesta pegado, para que la ruta sepa qué
 *  contestar sin tener que adivinar leyendo el mensaje. */
export function errorDePedido(codigo, mensaje) {
  const e = new Error(mensaje);
  e.codigoHttp = codigo;
  e.deEntrada = true; // lo mandó quien llama: no es una falla nuestra
  return e;
}

/** Lee el cuerpo como JSON, SIN dejar que entre algo enorme.
 *
 *  POR QUÉ NO ALCANZA `await pedido.json()` Y DESPUÉS MIRAR EL LARGO. Es lo
 *  que hacía `/api/traducir`: el tope de 4.000 caracteres se revisaba cuando
 *  el texto ya estaba en memoria. Las rutas del App Router no traen límite de
 *  tamaño de cuerpo, así que un POST de varios megas entraba completo, se
 *  parseaba completo, y recién ahí se rechazaba. `/api/buscar` no tenía
 *  ningún límite.
 *
 *  Acá se mira primero `content-length`, que corta el 99% de los casos sin
 *  leer un byte. Pero esa cabecera la elige quien llama y puede mentir o no
 *  venir, así que además se lee el cuerpo como TEXTO contando cuánto entra y
 *  se corta en el tope. El parseo es lo último.
 */
export async function cuerpoJson(pedido, tope = TOPE_CUERPO) {
  const declarado = Number(pedido.headers.get("content-length"));
  if (Number.isFinite(declarado) && declarado > tope) {
    throw errorDePedido(413, "el pedido es demasiado grande");
  }

  const texto = await leerHastaElTope(pedido, tope);

  if (!texto.trim()) throw errorDePedido(400, "el pedido viene vacío");
  try {
    return JSON.parse(texto);
  } catch {
    throw errorDePedido(400, "el pedido no es JSON válido");
  }
}

/** Lee el cuerpo contando los bytes y aborta si se pasa del tope.
 *
 *  Va por el flujo y no por `pedido.text()` a propósito: `text()` junta todo
 *  en memoria antes de devolverlo, así que mide el tamaño cuando ya lo
 *  aceptó. Acá se corta en el momento en que se pasa.
 */
async function leerHastaElTope(pedido, tope) {
  if (!pedido.body) {
    // Sin flujo (algunos entornos, y los pedidos sin cuerpo): se cae al
    // camino simple, que acá es seguro porque `content-length` ya se revisó.
    const t = await pedido.text();
    if (t.length > tope) throw errorDePedido(413, "el pedido es demasiado grande");
    return t;
  }

  const lector = pedido.body.getReader();
  const decodificador = new TextDecoder();
  let entraron = 0;
  let texto = "";
  try {
    while (true) {
      const { done, value } = await lector.read();
      if (done) break;
      entraron += value.byteLength;
      if (entraron > tope) {
        throw errorDePedido(413, "el pedido es demasiado grande");
      }
      texto += decodificador.decode(value, { stream: true });
    }
  } finally {
    // Que no quede el flujo a medio leer si cortamos por tamaño.
    try {
      await lector.cancel();
    } catch {
      /* ya estaba cerrado */
    }
  }
  return texto + decodificador.decode();
}

// ---------------------------------------------------------------------------
//  EL TIEMPO
// ---------------------------------------------------------------------------

/** Una señal que se corta a los `ms`, para pasársela a `fetch`.
 *
 *  Envuelta en función propia por dos razones: para que los tests puedan
 *  pedir tiempos cortos, y porque `AbortSignal.timeout` no existe en todos
 *  los entornos y así el respaldo queda en un solo lugar.
 */
export function señalConTiempo(ms) {
  if (typeof AbortSignal?.timeout === "function") return AbortSignal.timeout(ms);
  const control = new AbortController();
  setTimeout(() => control.abort(), ms).unref?.();
  return control.signal;
}

/** ¿Este error es "se acabó el tiempo"? */
export function esPorTiempo(e) {
  return e?.name === "TimeoutError" || e?.name === "AbortError";
}

// ---------------------------------------------------------------------------
//  LOS MENSAJES QUE SALEN AL NAVEGADOR
// ---------------------------------------------------------------------------

/** Lo que NUNCA tiene que salir en un mensaje de error.
 *
 *  POR QUÉ ESTO EXISTE. La clave de Gemini viajaba en la dirección
 *  (`?key=AIza...`). Cuando una de esas llamadas falla por red, el texto
 *  crudo del error se guardaba en el diario de intentos, y ese diario termina
 *  en la pantalla del visitante. O sea que había un camino por el que la
 *  clave podía salir publicada.
 *
 *  La clave ya no viaja en la dirección —ahora va en una cabecera—, pero eso
 *  arregla el camino que YO encontré. Esto es la red por si mañana aparece
 *  otro: antes de contestarle a alguien, el mensaje pasa por acá y lo que
 *  tenga forma de clave se tapa.
 *
 *  Las formas que se tapan:
 *    AIza...                   claves de Google
 *    eyJ... . ... . ...        los JWT de Supabase (anon y service_role)
 *    key=... / apikey=...      por si quedó en alguna dirección
 *    sb_secret_... / sbp_...   las claves nuevas de Supabase
 */
const FORMAS_DE_CLAVE = [
  /AIza[0-9A-Za-z_-]{10,}/g,
  /eyJ[0-9A-Za-z_-]{8,}\.[0-9A-Za-z_-]{8,}\.[0-9A-Za-z_-]{8,}/g,
  /\bsb_(secret|publishable)_[0-9A-Za-z_-]{8,}/g,
  /\bsbp_[0-9A-Za-z_-]{8,}/g,
  /([?&](?:key|apikey|api_key|access_token|token)=)[^&\s"']+/gi,
];

/** Tapa todo lo que parezca una clave, y además lo que le pasemos a mano.
 *
 *  `extras` son los valores reales de las variables de entorno. Taparlos por
 *  valor exacto es lo más seguro que hay: no depende de que la clave tenga la
 *  forma que yo esperaba.
 */
export function limpiarMensaje(texto, ...extras) {
  let t = String(texto ?? "");
  for (const secreto of extras) {
    if (typeof secreto === "string" && secreto.length >= 8) {
      t = t.split(secreto).join("···");
    }
  }
  for (const forma of FORMAS_DE_CLAVE) {
    t = t.replace(forma, (entero, prefijo) => (prefijo ? `${prefijo}···` : "···"));
  }
  return t;
}

/**
 * Con qué clave de Gemini sale una TAREA DE MANTENIMIENTO (vectorizar, resumir).
 *
 * POR QUÉ EXISTE ESTO.
 *
 * La cuota gratuita de Gemini es **del proyecto**, no de la llamada. Y hasta
 * ahora las tareas y las búsquedas de los visitantes salían con la misma
 * clave, así que comían del mismo plato: los días en que se vectoriza el
 * corpus —y vectorizarlo entero lleva varios— el sitio se quedaba sin
 * búsqueda por significado para TODO EL MUNDO. Quien entraba esos días veía
 * un buscador peor sin enterarse de por qué.
 *
 * Con `GEMINI_API_KEY_TAREAS` puesta (una clave de OTRO proyecto de Google,
 * que es lo que le da otra cuota), el mantenimiento gasta de su propio plato
 * y los visitantes siguen con la búsqueda entera.
 *
 * Si no está, todo sigue funcionando exactamente como antes con la clave de
 * siempre. No rompe nada: es una mejora opcional.
 */
export function claveDeGeminiParaTareas() {
  const aparte = String(process.env.GEMINI_API_KEY_TAREAS || "").trim();
  return aparte || process.env.GEMINI_API_KEY;
}

/** Si el mantenimiento está usando una cuota aparte de la de los visitantes. */
export function lasTareasTienenCuotaPropia() {
  const aparte = String(process.env.GEMINI_API_KEY_TAREAS || "").trim();
  const deSiempre = String(process.env.GEMINI_API_KEY || "").trim();
  return Boolean(aparte) && aparte !== deSiempre;
}

/** El mensaje corto que se le muestra al visitante, ya limpio y recortado. */
export function mensajeParaAfuera(e) {
  const crudo = e?.message ?? String(e);
  return limpiarMensaje(
    crudo,
    process.env.GEMINI_API_KEY,
    // La clave de las tareas también se tapa: es una clave de Gemini como
    // cualquier otra y no tiene por qué aparecer en un error ni en un registro.
    process.env.GEMINI_API_KEY_TAREAS,
    // LAS DOS CLAVES DE SUPABASE, NO UNA. Es la misma regla que ya está
    // escrita en `falloDeSupabase` de servicios.js, y acá faltaba: esta
    // función nació antes que `SUPABASE_KEY_ESCRITURA` y no se actualizó
    // cuando la clave de escritura entró, el 31/12.
    //
    // No es un agujero abierto: la forma `sb_secret_…` ya la tapa una de las
    // expresiones de FORMAS_DE_CLAVE, y servicios.js limpia por valor antes
    // de tirar el error. Es el cinturón además de los tirantes, y vale la
    // pena justamente por lo que dice el comentario de `limpiarMensaje`:
    // tapar por valor exacto «no depende de que la clave tenga la forma que
    // yo esperaba». Supabase ya cambió de formato una vez (de los JWT `eyJ…`
    // a `sb_secret_…`) y el día que cambie otra vez, la red por forma deja
    // de servir y ésta es la única que queda.
    //
    // Y de las dos, la de escritura es la que importa: es la que puede
    // cambiar la base. Además ésta es la función cuyo texto ve el VISITANTE,
    // no la que va sólo a los registros.
    process.env.SUPABASE_KEY,
    process.env.SUPABASE_KEY_ESCRITURA
  ).slice(
    0,
    300
  );
}

// ---------------------------------------------------------------------------
//  LO QUE DEVUELVE LA BASE
// ---------------------------------------------------------------------------

/** PostgREST devuelve el valor pelado o envuelto en un arreglo, según la
 *  función. Esto normaliza las dos formas en un solo lugar.
 *
 *  Y aguanta el nulo: `resultados.length` sobre un nulo tiraba un 500. */
export function primeraFila(r) {
  if (Array.isArray(r)) return r.length ? r[0] : null;
  if (r === null || r === undefined) return null;
  return r;
}

/** Una lista, siempre. Si la base devolvió cualquier otra cosa, lista vacía.
 *
 *  Antes `/api/buscar` hacía `resultados.length` directo sobre lo que viniera.
 *  Con un nulo eso es un 500, y la página le muestra al visitante un error de
 *  servidor cuando lo honesto es decir que no hubo resultados.
 */
export function lista(r) {
  return Array.isArray(r) ? r : [];
}

// ---------------------------------------------------------------------------
//  EL CONTROL QUE NO SE PUEDE SALTEAR
// ---------------------------------------------------------------------------

/** Sin espacios ni saltos, para comparar dos recortes del mismo texto. */
export const sinEspacios = (t) => String(t ?? "").replace(/\s+/g, "");

/** ¿Este tramo es de verdad un pedazo de esta carta?
 *
 *  Vive acá, y no en `servicios.js`, porque es pura comparación de textos y
 *  así los tests lo pueden recorrer sin levantar nada.
 *
 *  QUÉ TAPA. `/api/traducir` recibía `cartaId` y `texto` del navegador,
 *  traducía y guardaba el resultado en `traducciones` con esa clave, sin
 *  comprobar que el texto fuera de esa carta. El guardado pisa la fila que
 *  hubiera, y la lectura devuelve lo guardado sin volver a consultar a
 *  Gemini. O sea que un POST anónimo con el id de una carta real y un párrafo
 *  inventado dejaba ese párrafo guardado como «la traducción» de esa carta.
 *  En un sitio que publica cartas del Rebe, eso es ponerle en la boca
 *  palabras que no dijo.
 *
 *  Se comparan las dos cadenas SIN ESPACIOS, y no con un `includes` literal,
 *  por una razón concreta: `partirEnTramos` en la página corta por párrafo y
 *  después vuelve a pegar los pedazos chicos con `\n\n`, así que un tramo
 *  legítimo puede tener los saltos distintos del original y un `includes`
 *  crudo lo rechazaría. Ignorando los espacios, un tramo de verdad siempre
 *  entra, y sigue siendo imposible fabricar un texto en castellano que, sin
 *  espacios, aparezca dentro de una carta en hebreo.
 */
export function esUnTramoDeLaCarta(tramo, textoDeLaBase) {
  const t = sinEspacios(tramo);
  const completo = sinEspacios(textoDeLaBase);
  if (!t || !completo) return false;
  return completo.includes(t);
}

// ---------------------------------------------------------------------------
//  QUIÉN ESTÁ PIDIENDO
// ---------------------------------------------------------------------------

import { createHash } from "node:crypto";

/** De qué dirección viene el pedido, mirando sólo lo que no se puede inventar.
 *
 *  ACÁ HABÍA UN AGUJERO, Y ERA EL QUE HACÍA INÚTIL AL TECHO POR VISITANTE.
 *  La versión anterior leía `x-forwarded-for` primero y se quedaba con la
 *  PRIMERA dirección de la lista:
 *
 *      pedido.headers.get("x-forwarded-for").split(",")[0]
 *
 *  Esa cabecera la puede mandar cualquiera. Vercel no la borra: le agrega la
 *  dirección de verdad DETRÁS de lo que vino. Así que la lista termina siendo
 *
 *      <lo que inventó quien llama>, <la dirección real>
 *
 *  y quedarse con la primera es quedarse justo con la parte inventada. Para
 *  saltear el techo del día alcanzaba con mandar un número distinto en cada
 *  pedido: cada uno parecía una persona nueva y ninguno llegaba nunca al
 *  tope. El techo contaba, pero contaba cualquier cosa.
 *
 *  EL ORDEN DE ABAJO ES EL ARREGLO:
 *
 *    1 · `x-vercel-forwarded-for` y `x-real-ip` las pone Vercel y las
 *        PISA si venían de afuera. Son las únicas en las que se puede
 *        confiar, y por eso van primero.
 *    2 · Si no está ninguna —corriendo fuera de Vercel, por ejemplo— se cae
 *        a `x-forwarded-for`, pero tomando la ÚLTIMA de la lista y no la
 *        primera: la última es la que agregó el servidor que tenemos más
 *        cerca, que es el único eslabón que no eligió quien llama.
 *
 *  `cf-connecting-ip` se sacó: este sitio no está detrás de Cloudflare, así
 *  que esa cabecera sólo podía venir de afuera, y leerla era regalar otra
 *  manera de inventarse una dirección.
 */
function deQueDireccionViene(pedido) {
  const deVercel =
    pedido.headers.get("x-vercel-forwarded-for") ||
    pedido.headers.get("x-real-ip") ||
    "";
  const confiable = deVercel.split(",")[0].trim();
  if (confiable) return confiable;

  const cadena = pedido.headers.get("x-forwarded-for") || "";
  const partes = cadena.split(",").map((x) => x.trim()).filter(Boolean);
  return partes.length ? partes[partes.length - 1] : null;
}

/** Una huella estable del visitante, para el techo por persona.
 *
 *  POR QUÉ NO SE GUARDA LA IP. El techo por visitante necesita distinguir a
 *  uno de otro, y nada más que eso. Guardar la dirección IP de cada persona
 *  que entra a leer cartas del Rebe es guardar un dato personal que no nos
 *  hace falta para nada: con una huella irreversible alcanza. En la base
 *  queda un revoltijo de letras, no una dirección.
 *
 *  La sal sale de una variable de entorno si está puesta. No es un secreto
 *  crítico —acá no hay nada que descifrar— pero con sal la huella tampoco se
 *  puede comparar contra una lista de IP conocidas calculada por fuera.
 */
export function huellaDelVisitante(pedido) {
  const direccion = deQueDireccionViene(pedido);
  if (!direccion) return null;
  const sal = process.env.SAL_DE_VISITANTES || "igrot";
  return createHash("sha256").update(`${sal}:${direccion}`).digest("hex").slice(0, 32);
}

// ---------------------------------------------------------------------------
//  ¿ESTE PEDIDO LO MANDÓ OTRO SITIO?
//
//  EL AGUJERO QUE ESTO TAPA, medido el 25/12 contra el sitio publicado:
//
//      curl -X POST -H "Origin: https://sitio-malicioso.example" \
//           .../api/buscar   ->  200
//
//  O sea: cualquier página de internet podía poner un `fetch` a /api/buscar o
//  /api/traducir y hacer que CADA PERSONA que entrara a esa página gastara
//  una llamada a Gemini de esta cuenta. El navegador le impide a esa página
//  LEER la respuesta —eso lo hace CORS— pero el pedido llega igual, y el
//  gasto ya está hecho. CORS protege los datos, no la billetera.
//
//  Y el techo por visitante no alcanza para esto: cuenta por dirección IP, y
//  acá cada visitante del sitio ajeno trae la suya. Mil personas entrando a
//  una página son mil IP distintas, todas por debajo del techo, gastando la
//  cuota del día en minutos.
//
//  LA REGLA, Y POR QUÉ ES ESTA Y NO OTRA:
//
//    · Si el pedido NO trae `Origin`, pasa. Lo mandó curl, una app, un
//      script, o es un GET del mismo sitio. Nada de eso es un navegador
//      ejecutando la página de un tercero, que es lo único que queremos
//      frenar. Bloquear acá rompería el uso legítimo desde afuera sin tapar
//      ningún agujero: quien usa curl elige qué Origin mandar.
//    · Si trae `Origin` y es este mismo sitio, pasa.
//    · Si trae `Origin` y es otro, se corta.
//
//  El navegador pone `Origin` solo y no deja que la página lo falsifique: es
//  justamente el caso que importa.
//
//  `ORIGENES_PERMITIDOS` existe por si algún día el sitio vive en dos
//  dominios a la vez (el de Vercel y uno propio) y uno llama al otro.
// ---------------------------------------------------------------------------
export function vieneDeOtroSitio(pedido) {
  const origen = pedido.headers.get("origin");
  if (!origen) return false;

  let deDonde;
  try {
    deDonde = new URL(origen).host;
  } catch {
    // Un `Origin` que ni siquiera es una dirección no lo manda un navegador.
    return true;
  }

  const estesitio = pedido.headers.get("host");
  if (estesitio && deDonde === estesitio) return false;

  const permitidos = String(process.env.ORIGENES_PERMITIDOS || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  return !permitidos.includes(deDonde);
}

/** La respuesta para ese caso. Un 403 corto y sin detalles. */
export function noEsDeAca() {
  return Response.json(
    { error: "este pedido no salió del sitio" },
    { status: 403 }
  );
}
