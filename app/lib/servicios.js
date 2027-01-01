// Todo lo que habla con servicios externos vive acá, y sólo se ejecuta en el
// servidor. Es a propósito: las claves nunca llegan al navegador.
//
// Lo que revisa que algo venga bien está en `guardias.js`, que no toca la red
// y por eso se puede probar función por función.

import {
  TIEMPO_SUPABASE_MS,
  TIEMPO_MODELOS_MS,
  esUnTramoDeLaCarta,
  limpiarMensaje,
  primeraFila,
  señalConTiempo,
  esPorTiempo,
} from "./guardias.js";

// Se reexportan para que las rutas sigan importando de un solo lado.
export { esUnTramoDeLaCarta, primeraFila };

// La dirección real de Gemini. La variable existe para poder apuntar a un
// servidor de prueba al probar la aplicación; en Vercel no se define.
const GEMINI =
  process.env.GEMINI_BASE || "https://generativelanguage.googleapis.com/v1beta";

const NO_SIRVEN = ["vision", "tts", "image", "audio", "live", "veo", "aqa"];

/** La clave de Gemini va en una CABECERA, no en la dirección.
 *
 *  ANTES IBA EN LA DIRECCIÓN: `?key=AIza...`. Funciona, Google lo acepta, y
 *  es un problema igual. Una dirección aparece en el texto de los errores de
 *  red, en los registros de cualquier intermediario y en los mensajes que
 *  esta aplicación le muestra al visitante (el "diario" de intentos de
 *  `traducir` termina en pantalla). O sea que había un camino real por el que
 *  la clave podía quedar publicada.
 *
 *  En una cabecera no puede pasar: las cabeceras no viajan en la URL, no
 *  salen en el mensaje de un error de red y no se registran.
 */
const cabeceraDeGemini = (apiKey) => ({
  "Content-Type": "application/json",
  "x-goog-api-key": apiKey,
});

/** Un fallo de Supabase, con el cuerpo crudo GUARDADO APARTE.
 *
 *  POR QUÉ NO VA EN EL MENSAJE. Antes acá se hacía:
 *
 *      throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 300)}`)
 *
 *  y las rutas devuelven `e.message` al navegador. O sea que el cuerpo de
 *  PostgREST —con `message`, `details` y `hint`— terminaba en la pantalla de
 *  cualquiera. Eso le cuenta a un desconocido los nombres de las columnas, la
 *  firma de las funciones, el tipo de la clave y si las políticas de acceso
 *  están puestas. No es una puerta abierta, pero es el plano del edificio.
 *
 *  El `message` queda corto y SIN el cuerpo, pero conserva `Supabase <código>`
 *  porque de eso depende `mensajeAmable` en la página para decirte en castellano
 *  qué revisar. El cuerpo crudo va en `.detalle`, que las rutas mandan a
 *  `console.error` y queda en los registros de Vercel: ahí lo necesitás vos, no
 *  el visitante.
 *
 *  Y el detalle pasa por `limpiarMensaje` antes de guardarse, porque va a los
 *  registros: si PostgREST alguna vez devolviera algo con forma de clave
 *  adentro, tampoco quiero eso escrito en Vercel.
 */
function falloDeSupabase(estado, cuerpo) {
  const e = new Error(`Supabase ${estado}`);
  // LAS DOS CLAVES, NO UNA. Desde que las escrituras pueden ir con
  // `SUPABASE_KEY_ESCRITURA` —que es mucho más poderosa que la de lectura—,
  // taparle la boca sólo a la de lectura dejaría a la otra entrando a los
  // registros de Vercel el día que PostgREST devuelva un error que la
  // incluya. Se limpian las dos siempre.
  e.detalle = limpiarMensaje(
    cuerpo,
    process.env.SUPABASE_KEY,
    process.env.SUPABASE_KEY_ESCRITURA
  ).slice(0, 500);
  e.estado = estado;
  return e;
}

/** Las tres funciones de la base que ESCRIBEN en el corpus.
 *
 *  POR QUÉ ESTÁ ESCRITA ESTA LISTA. El 25/12 se le quitó a `anon` el permiso
 *  de escribir en las tablas, y está bien. Pero estas tres son
 *  `security definer`: corren con permisos de dueño y por diseño se saltean
 *  todo eso. Y `anon` las puede ejecutar, porque es con lo que las llama el
 *  sitio.
 *
 *  O sea que la clave `anon` —que no sirve para tocar ninguna tabla— alcanza
 *  igual para llamarlas directo a PostgREST, sin pasar por ninguna ruta de
 *  este sitio ni por la CLAVE_DE_TAREAS. Con eso se puede:
 *
 *    · reemplazar los vectores de cualquier carta por basura (el texto se
 *      valida, el vector no), y romper la búsqueda por significado de a una
 *      carta por vez, sin que se note;
 *    · reescribir el resumen en castellano de cualquier carta.
 *
 *  LA SALIDA, Y POR QUÉ ES OPCIONAL. Si está puesta
 *  `SUPABASE_KEY_ESCRITURA`, estas tres llamadas van con esa clave y las
 *  demás siguen con la de siempre. Recién entonces se le puede quitar a
 *  `anon` el permiso de ejecutarlas, y la puerta queda cerrada.
 *
 *  Sin esa variable, todo funciona exactamente como antes. Es a propósito:
 *  un cambio de seguridad que rompe el sitio el día que se sube no es un
 *  cambio de seguridad, es una caída.
 */
const FUNCIONES_QUE_ESCRIBEN = new Set([
  "guardar_chunks_de_carta",
  "guardar_resumen_de_carta",
  "guardar_traduccion",
  // Esta la llama SOLAMENTE el aviso de Mercado Pago, y es la que decide
  // quién puede entrar al sitio. Tiene que ir con la clave de escritura: si
  // fuera con la de lectura, el día que se le quite a `anon` el permiso de
  // ejecutarla —que es el plan— los cobros dejarían de anotarse y la gente
  // que paga se quedaría afuera sin que nada avise.
  "anotar_suscripcion",
]);

/** Dónde está Supabase y con qué clave, revisado una sola vez.
 *
 *  `paraEscribir` elige la clave de escritura si está puesta. Si no, la de
 *  siempre, y no cambia nada.
 */
function dondeEstaLaBase(paraEscribir = false) {
  const url = process.env.SUPABASE_URL;
  const lectura = process.env.SUPABASE_KEY;
  if (!url || !lectura) throw new Error("faltan SUPABASE_URL o SUPABASE_KEY");
  const escritura = String(process.env.SUPABASE_KEY_ESCRITURA || "").trim();
  return {
    base: url.replace(/\/$/, ""),
    clave: paraEscribir && escritura ? escritura : lectura,
  };
}

/** `fetch` con tiempo máximo y con el error ya traducido.
 *
 *  NINGUNA de las cuatro llamadas a Supabase tenía tope de tiempo. Si
 *  Supabase se colgaba, la función se quedaba esperando hasta que Vercel la
 *  mataba a los 60 segundos y devolvía una página de error en HTML; la página
 *  hacía `res.json()` sobre eso y reventaba con "Unexpected token 'A'". Es
 *  exactamente el error que ya estaba arreglado para Gemini, pero por el otro
 *  lado.
 */
async function pedirConTiempo(url, opciones, ms, queEra) {
  try {
    return await fetch(url, { ...opciones, signal: señalConTiempo(ms) });
  } catch (e) {
    if (esPorTiempo(e)) {
      const t = new Error(`${queEra} no contestó en ${Math.round(ms / 1000)} segundos`);
      t.porTiempo = true;
      throw t;
    }
    // Un error de red puede traer la dirección adentro. Se limpia igual,
    // aunque la clave ya no viaje en la dirección.
    throw new Error(
      limpiarMensaje(
        `${queEra}: ${e?.message || e}`,
        process.env.SUPABASE_KEY,
        process.env.SUPABASE_KEY_ESCRITURA,
        process.env.GEMINI_API_KEY
      )
    );
  }
}

// El nombre del modelo no está escrito a mano en ningún lado: cambian cada
// pocos meses y una aplicación con uno fijo se rompe sola. Se pregunta a la
// API y se guarda en memoria mientras el servidor esté vivo.
let cacheDeModelos = null;

/** Se exporta sólo para los tests, que necesitan arrancar sin memoria previa. */
export function olvidarModelos() {
  cacheDeModelos = null;
}

/** Los modelos de embeddings que conocemos por su nombre.
 *
 *  POR QUÉ HAY UNA LISTA ESCRITA A MANO SI YA SE PREGUNTA CUÁLES HAY.
 *  Preguntar es mejor: los nombres cambian cada pocos meses y una aplicación
 *  con uno fijo se rompe sola. Pero preguntar puede fallar, y cuando falla el
 *  sitio se queda sin poder vectorizar NADA, que es peor que usar un nombre
 *  viejo. Esta lista es el paracaídas: se usa sólo si la pregunta no trajo
 *  ninguno. El primero es el que Ariel venía usando de hecho.
 */
const EMBEDDINGS_CONOCIDOS = ["gemini-embedding-001", "text-embedding-004"];

async function modelos(apiKey) {
  if (cacheDeModelos) return cacheDeModelos;
  if (!apiKey) throw new Error("falta GEMINI_API_KEY");

  // LA LISTA DE MODELOS VIENE PAGINADA, Y YO LEÍA SÓLO LA PRIMERA PÁGINA.
  //
  // `GET /models` devuelve de a 50 por omisión y un `nextPageToken` para
  // pedir el resto. Durante meses anduvo porque los modelos de embeddings
  // entraban en esas primeras 50. Google fue agregando modelos —cada versión
  // de Gemini, las de imagen, las de video— y en algún momento los de
  // embeddings quedaron en la segunda página. Desde entonces el sitio
  // "no encontraba modelos de embeddings", aunque estuvieran ahí.
  //
  // Se pide la página grande y, por las dudas, se siguen los tokens.
  const crudos = [];
  let token = "";
  for (let pagina = 0; pagina < 10; pagina++) {
    const url =
      `${GEMINI}/models?pageSize=1000` + (token ? `&pageToken=${encodeURIComponent(token)}` : "");
    const r = await pedirConTiempo(
      url,
      { headers: cabeceraDeGemini(apiKey) },
      TIEMPO_MODELOS_MS,
      "la lista de modelos de Gemini"
    );
    if (!r.ok) throw new Error(`no pude listar modelos: HTTP ${r.status}`);
    const pag = await r.json();
    crudos.push(...(pag.models || []));
    token = pag.nextPageToken || "";
    if (!token) break;
  }
  const datos = { models: crudos };

  const porGeneracion = (a, b) => {
    const version = (n) => {
      const m = n.match(/(\d+)\.(\d+)/);
      return m ? Number(m[1]) * 100 + Number(m[2]) : 0;
    };
    return version(b) - version(a) || a.length - b.length;
  };

  const nombres = (datos.models || []).map((m) => ({
    nombre: String(m.name || "").replace("models/", ""),
    metodos: m.supportedGenerationMethods || [],
  }));

  const utiles = (metodo, extra = () => true) =>
    nombres
      .filter((m) => m.metodos.includes(metodo))
      .map((m) => m.nombre)
      .filter((n) => n && !NO_SIRVEN.some((x) => n.includes(x)))
      .filter(extra)
      .sort(porGeneracion);

  // El orden importa más de lo que parece. Ordenados por generación, arriba
  // quedan siempre los modelos más nuevos, que son los más pedidos y los que
  // devuelven 503 o tardan una eternidad. Una corrida real de Ariel probó
  // gemini-3.8, 3.7, 3.6 y 3.5 flash: dos dieron 503 y dos se pasaron de
  // tiempo, y nunca llegó a los `lite`, que él mismo había medido como los
  // más rápidos (13 s contra 25 s).
  //
  // Para traducir no hace falta el modelo más nuevo: hace falta uno que
  // conteste. Así que primero los `lite`, después el resto de los flash, y al
  // final los grandes.
  const generaContenido = (extra) => utiles("generateContent", extra);
  const encontrados = {
    embeddings: utiles("embedContent"),
    texto: [
      ...generaContenido((n) => n.includes("lite")),
      ...generaContenido((n) => n.includes("flash") && !n.includes("lite")),
      ...generaContenido((n) => !n.includes("flash") && !n.includes("lite")),
    ],
  };

  // EL PARACAÍDAS. Si la pregunta no trajo ningún modelo de embeddings, se
  // usan los que conocemos por nombre en vez de quedarse sin poder
  // vectorizar. Que la lista venga rara no tiene por qué dejar el trabajo
  // parado.
  if (!encontrados.embeddings.length) {
    encontrados.embeddings = [...EMBEDDINGS_CONOCIDOS];
    encontrados.porElParacaidas = true;
    console.warn(
      "Gemini no listó ningún modelo de embeddings en",
      crudos.length,
      "modelos; uso los conocidos por nombre"
    );
  }

  // AL GUARDAR EN MEMORIA, LA CONDICIÓN ESTABA MAL Y ERA LO QUE HACÍA QUE EL
  // PROBLEMA DURARA.
  //
  // Decía `if (embeddings.length || texto.length)`, con el comentario «no
  // guardar una lista vacía». Pero con los de texto presentes y los de
  // embeddings ausentes —que es exactamente lo que pasó— la condición daba
  // verdadero y se guardaba igual. A partir de ahí, esa copia del servidor
  // quedaba sin embeddings MIENTRAS VIVIERA: por eso las doce cartas de la
  // tanda fallaban todas en el mismo segundo, una y otra vez.
  //
  // Ahora se exige que estén las dos. Un `||` donde iba un `&&`.
  if (encontrados.embeddings.length && encontrados.texto.length) {
    cacheDeModelos = encontrados;
  }
  return encontrados;
}

/** Qué cuota rechazó el pedido, leída del cuerpo del error de Gemini.
 *
 *  POR QUÉ HACE FALTA. Un 429 de Gemini puede ser dos cosas muy distintas:
 *
 *    · «fuiste muy rápido» (límite por minuto). Se arregla esperando un
 *      minuto, y el trabajo sigue.
 *    · «se te acabó la cuota del día». NO se arregla esperando un minuto.
 *      Esperar es quedarse mirando una pantalla quieta durante horas.
 *
 *  Mi código tiraba el cuerpo del error y se quedaba con «HTTP 429», así que
 *  las dos se veían igual y el sitio trataba a las dos como la primera.
 *  Ariel se encontró con la pausa de sesenta segundos repitiéndose contra las
 *  mismas tres cartas, sin avanzar ni una.
 *
 *  Google manda en el cuerpo un `quotaId` que lo dice, con la forma
 *  `...PerDayPerProjectPerModel-FreeTier` o `...PerMinute...`. Eso es lo que
 *  se busca acá. Si no viene, se devuelve nulo y quien llama decide; no se
 *  inventa un diagnóstico.
 */
function cuotaQueFallo(cuerpo) {
  const t = String(cuerpo || "");
  const id = t.match(/"quotaId"\s*:\s*"([^"]+)"/)?.[1] || "";
  const metrica = t.match(/"quotaMetric"\s*:\s*"([^"]+)"/)?.[1] || "";
  const junto = `${id} ${metrica} ${t.slice(0, 400)}`;
  if (/per\s*day|perday|daily/i.test(junto)) return "dia";
  if (/per\s*minute|perminute/i.test(junto)) return "minuto";
  return null;
}

/** El vector de un texto. Pelado: sin techos, sin cuotas, sin avisos.
 *
 *  POR QUÉ ESTÁ SEPARADO DE `vectorDeConsulta`. Los dos piden lo mismo a
 *  Gemini, pero se usan para cosas muy distintas:
 *
 *    · `vectorDeConsulta` es lo que pasa cuando un visitante escribe algo. Ahí
 *      los techos son imprescindibles: miden gasto que provoca un desconocido.
 *    · `vectorDeTexto` es lo que usa la vectorización del corpus, que la
 *      disparás vos a propósito desde una ruta con clave. Si pasara por el
 *      techo diario de búsquedas, vectorizar seis mil cartas dejaría al sitio
 *      sin búsqueda por significado para todo el mundo durante días. El
 *      trabajo de fondo no tiene por qué comerse la cuota de las visitas.
 *
 *  Era un error fácil de cometer y caro de descubrir: habría aparecido recién
 *  a mitad de la primera corrida, con el sitio ya degradado.
 *
 *  ---------------------------------------------------------------------------
 *  Y UNA SEGUNDA COSA, QUE CASI PASA DESAPERCIBIDA: CON QUÉ MODELO.
 *
 *  Acá no se elegía un modelo. Se pedía la lista a Gemini y se usaba el
 *  primero que contestara. Durante meses eso anduvo porque el primero era
 *  siempre el mismo; el 25/12 el registro de /tareas mostró que estaba
 *  vectorizando con `gemini-embedding-2-preview`, y no con el que había hecho
 *  el corpus.
 *
 *  Un vector no quiere decir nada por sí solo: quiere decir algo RELATIVO a
 *  los demás vectores del mismo modelo. Dos modelos son dos idiomas. Si media
 *  biblioteca queda en uno y media en otro, la búsqueda no falla con un error:
 *  devuelve cosas que no tienen nada que ver, para siempre, sin avisar.
 *
 *  Se midió antes de tocar nada, comparando similitudes dentro de cada grupo y
 *  cruzadas (0.478 / 0.506 / 0.465): esta vez los dos modelos resultaron
 *  compatibles. Pero zafar no es un plan.
 *
 *  Así que ahora se PREFIERE el modelo que ya hizo el corpus, que la base
 *  sabe cuál es. Se prefiere, no se obliga: si ese modelo desapareció, se
 *  sigue con los demás igual que antes. Quedarse sin vectorizar sería peor
 *  que mezclar, porque eso sí se nota enseguida y esto no.
 */

/** Pone adelante el modelo que ya hizo el corpus, si todavía existe. */
export function conElModeloDelCorpusAdelante(lista, delCorpus) {
  const nombres = Array.isArray(lista) ? lista.filter(Boolean) : [];
  const preferido = String(delCorpus || "").trim();
  if (!preferido || !nombres.includes(preferido)) return nombres;
  return [preferido, ...nombres.filter((n) => n !== preferido)];
}

/** Cuál es el modelo del corpus, según la base. Nunca rompe: si no se puede
 *  averiguar, se devuelve nulo y se elige como antes. */
let modeloDelCorpus = { sabido: false, valor: null };
export function olvidarElModeloDelCorpus() {
  modeloDelCorpus = { sabido: false, valor: null };
}
/** Qué modelo usa el corpus, para calcular los vectores nuevos con ESE.
 *
 *  UN FALLO AL PREGUNTAR NO SE APUNTA, y acá la diferencia es la más cara
 *  del proyecto.
 *
 *  Lo que devuelve esto decide con qué modelo se calculan los vectores
 *  nuevos. Si dice «no sé», se usa el orden que venga de Gemini, que puede
 *  ser OTRO modelo — y los vectores de otro modelo caen en un espacio
 *  distinto, donde las distancias con el resto del corpus no significan
 *  nada. El corpus ya se partió en dos espacios una vez por esto mismo y
 *  costó horas de recalcular.
 *
 *  Antes, el `catch` dejaba `valor = null` y acto seguido se apuntaba
 *  `sabido: true`. O sea que un fallo pasajero de la base —un corte por
 *  tiempo al arrancar una instancia— quedaba grabado como «este corpus no
 *  tiene preferencia» para TODA LA VIDA de esa instancia de Vercel. Y una
 *  instancia que vectoriza durante horas iba a escribir miles de vectores
 *  con el modelo equivocado sin que nada avisara.
 *
 *  Ahora sólo se apunta cuando la base contestó de verdad. Si contestó y no
 *  hay preferencia guardada, eso también es una respuesta y se apunta. Si no
 *  se pudo preguntar, no se apunta nada y el próximo pedido vuelve a probar.
 */
export async function cualModeloUsaElCorpus() {
  if (modeloDelCorpus.sabido) return modeloDelCorpus.valor;
  try {
    const r = await rpc("modelo_de_embeddings_del_corpus", {});
    const valor = typeof r === "string" && r.trim() ? r.trim() : null;
    // Sólo acá se apunta: la base contestó.
    modeloDelCorpus = { sabido: true, valor };
    return valor;
  } catch {
    // No se pudo preguntar (la base no contesta, o todavía no tiene la
    // función). Se sigue sin preferencia por esta vez, pero NO se apunta.
    return null;
  }
}

/** Igual que `vectorDeTexto`, pero además dice QUÉ modelo lo calculó. */
export async function vectorYModelo(texto, apiKey, dimension = 1536) {
  const { embeddings } = await modelos(apiKey);
  const enOrden = conElModeloDelCorpusAdelante(embeddings, await cualModeloUsaElCorpus());
  let ultimoError =
    "Gemini no devolvió ningún modelo de embeddings y tampoco anduvieron los " +
    "conocidos por nombre. Revisá que la clave sea de un proyecto con la " +
    "Generative Language API habilitada.";
  let cuotaAgotada = null;

  for (const modelo of enOrden.slice(0, 4)) {
    const r = await pedirConTiempo(
      `${GEMINI}/models/${modelo}:embedContent`,
      {
        method: "POST",
        headers: cabeceraDeGemini(apiKey),
        body: JSON.stringify({
          model: `models/${modelo}`,
          content: { parts: [{ text: texto }] },
          outputDimensionality: dimension,
        }),
      },
      TIEMPO_MODELOS_MS,
      `el modelo ${modelo}`
    );
    if (r.ok) {
      const datos = await r.json();
      const valores = datos?.embedding?.values;
      // Que sea una lista de números de la dimensión correcta, no "algo con
      // largo". Un vector de otra dimensión hace fallar la consulta en
      // Postgres con un error que no se entiende desde acá.
      if (Array.isArray(valores) && valores.length === dimension) {
        return { valores, modelo };
      }
      ultimoError = `${modelo}: devolvió un vector raro`;
      continue;
    }
    // Se lee el cuerpo del error, no sólo el número. Es la única manera de
    // distinguir «fuiste muy rápido» de «se acabó la cuota del día».
    let cual = null;
    if (r.status === 429) {
      try {
        cual = cuotaQueFallo(await r.text());
      } catch {
        /* sin cuerpo: queda en nulo */
      }
    }
    ultimoError = `${modelo}: HTTP ${r.status}`;
    if (cual === "dia") ultimoError += " · se agotó la cuota DEL DÍA";
    if (cual === "minuto") ultimoError += " · fue muy rápido (cuota por minuto)";
    cuotaAgotada = cual || cuotaAgotada;

    // CORTE POR CUOTA. Si el modelo preferido se quedó sin cuota, NO se pasa
    // al siguiente. Son dos cosas distintas:
    //
    //   «este modelo no existe o no anda» -> probar otro tiene sentido.
    //   «se acabó la cuota»               -> probar otro no arregla nada,
    //                                        porque la cuota es DEL PROYECTO
    //                                        y la comparten todos los modelos.
    //
    // Y encima hace daño: cada modelo arma un espacio vectorial propio, así
    // que el vector que se guarde con el modelo de repuesto queda en otro
    // espacio y la carta se vuelve invisible para las búsquedas. Así fue como
    // el corpus terminó partido en dos mitades que no se hablaban: la cuota se
    // agotaba, el código caía al modelo siguiente y seguía guardando como si
    // nada. Es preferible frenar y que la tarea se retome mañana.
    if (r.status === 429) break;
  }
  const e = new Error(`no pude vectorizar (${ultimoError})`);
  e.cuota = cuotaAgotada;
  throw e;
}

/** El vector pelado. Es la firma de siempre, para no tocar a quien ya la usa. */
export async function vectorDeTexto(texto, apiKey, dimension = 1536) {
  const { valores } = await vectorYModelo(texto, apiKey, dimension);
  return valores;
}

/** Convierte la consulta del usuario en un vector de la misma forma que los
 *  que están guardados en la base. */
export async function vectorDeConsulta(texto, apiKey, dimension = 1536, visitante = null) {
  // El techo va ANTES de tocar Gemini. Si se pasó, se lanza un error: la ruta
  // de búsqueda ya sabe seguir sin la parte semántica y avisarle al visitante,
  // que es exactamente lo que corresponde acá.
  //
  // Son DOS techos y miden cosas distintas: el de la casa cuida la cuenta de
  // Gemini, y el del visitante impide que una sola persona se gaste el día de
  // todos los demás. Ver `consumirCuota`.
  if (!(await consumirCuotaDelVisitante("buscar", visitante))) {
    throw new Error(
      "hiciste muchas búsquedas por significado en poco tiempo. " +
        "Esperá un momento: la búsqueda por palabras exactas sigue andando."
    );
  }
  if (!(await consumirCuota("buscar"))) {
    throw new Error("se alcanzó el límite diario de búsquedas por significado");
  }
  try {
    return achicarElVectorDeLaConsulta(await vectorDeTexto(texto, apiKey, dimension));
  } catch (e) {
    throw new Error(String(e?.message || e).replace("no pude vectorizar", "no pude vectorizar la consulta"));
  }
}

/** Achica el vector de la CONSULTA antes de mandárselo a la base.
 *
 *  POR QUÉ. Gemini devuelve números como `-0.013729055`, trece caracteres
 *  cada uno. Mil quinientos treinta y seis de esos son unos 21 KB de pedido,
 *  y ese pedido grande es justamente el que se cuelga. Multiplicados por cien
 *  mil y redondeados quedan `-1373`, cinco caracteres: el pedido baja a unos
 *  9 KB. Menos de la mitad.
 *
 *  POR QUÉ NO CAMBIA NINGÚN RESULTADO. La búsqueda compara por distancia
 *  coseno, que mide el ÁNGULO entre dos vectores y no su largo. Estirar el
 *  vector de la consulta cien mil veces no mueve el ángulo ni un grado: el
 *  orden de las cartas que salen es idéntico. Lo único que se pierde es la
 *  quinta cifra decimal, que mueve el ángulo en el orden de una milésima de
 *  grado.
 *
 *  Y SÓLO LA CONSULTA, nunca los tramos guardados. Los que están en la base
 *  quedan como están: esto es lo que viaja, no lo que se guarda.
 */
function achicarElVectorDeLaConsulta(valores) {
  if (!Array.isArray(valores)) return valores;
  return valores.map((x) => Math.round(x * 1e5));
}

// ---------------------------------------------------------------------------
//  UN PEDIDO A LA BASE, CON REINTENTO SI LA CONEXIÓN SE CUELGA
//
//  POR QUÉ EXISTE ESTO, Y CON QUÉ MEDICIÓN.
//
//  La búsqueda escrita fallaba con «la base no contestó en 12 segundos»
//  mientras la MISMA consulta, corrida adentro de Supabase, con el mismo
//  usuario `anon` y la misma frase, tardaba 46 milisegundos. Y en el registro
//  de la API de Supabase ese pedido NO APARECÍA: no es que tardara, es que no
//  llegaba.
//
//  Tampoco fallaba siempre. Buscando «shabat», el primer intento se colgó y
//  el segundo, apretado enseguida y sin cambiar nada, devolvió las 463
//  cartas. Intermitente.
//
//  Eso es una conexión que quedó muerta sin avisar: el pedido se escribe en
//  un socket que del otro lado ya no existe, nadie contesta nunca, y el único
//  que se entera es el reloj. Un intento nuevo abre una conexión nueva y
//  anda. Se notaba sobre todo en los dos pedidos que llevan vectores encima
//  —la búsqueda escrita y la vectorización— porque son los únicos que mandan
//  treinta kilobytes y los únicos que salen después de haber ido a Gemini,
//  que es el rato en que la conexión con la base se queda quieta.
//
//  EL PRESUPUESTO TOTAL NO CAMBIA. Son los mismos doce segundos, partidos en
//  tres intentos de cuatro. Esto importa y no es un detalle: la vez anterior
//  que puse un reintento en esta ruta, el tope de tiempo quedó anulado porque
//  cada intento se llevaba los doce segundos enteros y la ruta tardaba
//  veinticuatro —más de lo que Vercel le da—. Con la división, tres intentos
//  entran en el presupuesto que antes gastaba uno.
//
//  Y SÓLO SE REINTENTA POR TIEMPO. Un 404, un 429 o un 500 son respuestas: la
//  base contestó y dijo algo. Repetirlas no arregla nada y, en una escritura,
//  podría duplicarla. `pedirConTiempo` marca con `porTiempo` el único caso en
//  que no contestó nadie, y ese es el único que se repite.
// ---------------------------------------------------------------------------
// CUÁNTO ESPERA CADA INTENTO, Y POR QUÉ EL PRIMERO ESPERA MÁS.
//
// La primera versión de esto partía los doce segundos en tres de cuatro, para
// que el presupuesto total no creciera. Estaba mal, y de una manera que podía
// EMPEORAR las cosas: si el pedido no se cuelga para siempre sino que a veces
// tarda seis u ocho segundos, antes —con un solo intento de doce— entraba, y
// con intentos de cuatro no entra nunca. Habría cambiado «falla 9 de cada
// 10» por «falla siempre», y encima con cara de arreglo.
//
// Así que el primer intento espera EXACTAMENTE lo que esperaba antes de todo
// esto: los doce segundos de `TIEMPO_SUPABASE_MS`. Eso le da a esta versión
// una propiedad que vale la pena escribir: **no puede ser peor que la
// anterior**. Todo lo que antes entraba, sigue entrando; el segundo intento
// es puro agregado.
//
// Dos y no tres: esta noche se probaron tres conexiones nuevas seguidas y se
// colgaron las tres, así que los intentos no son independientes y el tercero
// aporta poco. Lo que sí aporta es que el primero sea largo.
//
// Veinte segundos de tope, más uno o dos de Gemini, contra los treinta que
// la ruta tiene declarados: entra con ocho de margen. Un visitante que
// espera y recibe sus cartas está mejor que uno que espera menos y recibe un
// error.
// Se exporta para que el banco de pruebas mida contra ESTE número y no contra
// una copia escrita a mano. Antes el test de «si la base se cuelga» esperaba
// 12 s + 4 de margen, que era lo correcto cuando había UN solo intento. Al
// agregar el reintento el tope real pasó a 20 s, nadie tocó el test, y quedó
// fallando en cada subida. Ahora el test suma esta lista, así que si mañana
// cambian los tiempos el test acompaña solo.
export const TIEMPOS_DE_INTENTO_MS = [TIEMPO_SUPABASE_MS, 8000];

async function pedirleALaBase(url, opciones, tiempos = TIEMPOS_DE_INTENTO_MS) {
  // NUNCA SERVIR UNA COPIA VIEJA DE LA BASE.
  //
  // Next.js guarda las respuestas de `fetch` en su Data Cache, que en Vercel
  // es persistente y se comparte entre invocaciones. Que la ruta esté
  // declarada `force-dynamic` NO alcanza: eso decide si la PÁGINA se vuelve a
  // armar, no si el `fetch` de adentro va de verdad a la base.
  //
  // Lo encontró una corrección del corpus: se arreglaron 3.274 cartas en
  // Supabase, se comprobó desde dos sesiones distintas del editor SQL que la
  // base estaba bien, y el sitio seguía devolviendo el texto viejo. No era el
  // CDN (la respuesta venía con x-vercel-cache: MISS, y cambiar la dirección
  // tampoco servía): era esta capa, que no depende de la dirección de
  // entrada.
  //
  // Es de la peor clase de falla: no rompe nada, no avisa, y el lector ve
  // datos que ya no existen. Para un corpus que se sigue corrigiendo, la base
  // tiene que ser la única fuente.
  const sinCache = { ...opciones, cache: "no-store" };
  const arranque = Date.now();
  for (let i = 0; i < tiempos.length; i++) {
    const ultimo = i === tiempos.length - 1;
    const t0 = Date.now();
    try {
      const r = await pedirConTiempo(url, sinCache, tiempos[i], "la base");
      // Que quede escrito cuando un reintento salva la búsqueda: es la prueba
      // de que el problema de fondo sigue ahí aunque el visitante no lo note.
      if (i > 0) {
        console.warn(`la base contestó recién en el intento ${i + 1}, a los ${Date.now() - t0} ms`);
      }
      return r;
    } catch (e) {
      if (!e?.porTiempo) throw e;
      // CUÁNTO ESPERÓ DE VERDAD. Este número es el que faltaba toda la noche:
      // dice si el pedido se cuelga para siempre o si tarda y lo cortamos.
      console.warn(
        `la base no contestó en el intento ${i + 1} de ${tiempos.length}; ` +
          `esperé ${Date.now() - t0} ms; ${ultimo ? "me rindo" : "voy de nuevo"}`
      );
      if (ultimo) {
        // El mensaje que ve el visitante habla del total esperado, no del
        // último intento.
        const t = new Error(
          `la base no contestó en ${Math.round((Date.now() - arranque) / 1000)} segundos ` +
            `(${tiempos.length} intentos)`
        );
        t.porTiempo = true;
        throw t;
      }
      // Una pausa corta. El intento abortado deja su conexión descartada, así
      // que el siguiente abre una nueva.
      await new Promise((listo) => setTimeout(listo, 150));
    }
  }
}

/** Llama a una función de Postgres a través de la API de Supabase. */
/** Llama a una función de Postgres a través de la API de Supabase.
 *
 *  `tiempos` permite pedirle a esta llamada en particular un presupuesto más
 *  corto que el de siempre. Lo usa la búsqueda: cuando manda el vector quiere
 *  rendirse rápido para poder contestar sin él, en vez de hacer esperar al
 *  visitante veinte segundos y después darle un error.
 */
export async function rpc(nombre, argumentos, tiempos) {
  const { base, clave } = dondeEstaLaBase(FUNCIONES_QUE_ESCRIBEN.has(nombre));
  const cuerpo = JSON.stringify(argumentos);
  const t0 = Date.now();

  const r = await pedirleALaBase(
    `${base}/rest/v1/rpc/${encodeURIComponent(nombre)}`,
    {
      method: "POST",
      headers: {
        apikey: clave,
        Authorization: `Bearer ${clave}`,
        "Content-Type": "application/json",
      },
      body: cuerpo,
    },
    tiempos
  );

  // EL INSTRUMENTO, AHORA CALLADO SALVO QUE ALGO ANDE MAL.
  //
  // Esto fue lo que encontró el problema. La base contestaba la consulta en
  // milisegundos cuando yo la medía desde la consola, y el sitio esperaba
  // veinte segundos; durante dos días no pude cruzar esa contradicción
  // porque no tenía ningún número tomado desde donde pasa de verdad. Este
  // renglón lo dio: `buscar_cartas · 232 B · 2 B · 5906 ms`.
  //
  // Se queda puesto, pero en silencio: anota sólo cuando una llamada tarda
  // más de dos segundos. Una base sana nunca llega ahí, así que los
  // registros quedan limpios y, el día que algo se vuelva a poner lento, el
  // número va a estar esperando en vez de haber que salir a buscarlo.
  //
  // DOS SEGUNDOS Y NO UNO: una búsqueda con la memoria fría puede tardar su
  // segundo largo sin que pase nada malo. El umbral está para avisar de lo
  // raro, no de lo normal.
  const texto = await r.text();
  const tardo = Date.now() - t0;
  if (tardo > 2000) {
    console.warn(
      `base lenta · ${nombre} · mandé ${cuerpo.length} B · volvieron ${texto.length} B · ` +
        `${r.status} · ${tardo} ms`
    );
  }

  if (!r.ok) throw falloDeSupabase(r.status, texto);
  return texto ? JSON.parse(texto) : null;
}

/** ¿Queda cuota para llamar a Gemini hoy?
 *
 *  POR QUÉ EL CONTADOR ESTÁ EN LA BASE Y NO ACÁ. Vercel levanta varias copias
 *  de esta función y cada una tiene su propia memoria, así que un contador en
 *  el servidor sería el límite multiplicado por una cantidad de copias que no
 *  controlamos. En la base hay uno solo para todos.
 *
 *  Y el límite NO se le pasa a la función: vive en la tabla `limites`. Si
 *  viajara como parámetro, alcanzaría con llamarla con un número enorme.
 *
 *  SI LA BASE NO CONTESTA, SE DEJA PASAR. Es a propósito y vale decirlo: el
 *  techo es un control de GASTO, no de seguridad. Que Supabase tenga un mal
 *  momento no tiene por qué dejar al visitante sin traducir. Lo que sí se
 *  respeta siempre es un `false` explícito, que es la base diciendo «se acabó».
 */
export async function consumirCuota(servicio) {
  try {
    const r = await rpc("consumir_cuota", { p_servicio: servicio });
    return primeraFila(r) !== false;
  } catch (e) {
    console.warn("no pude consultar la cuota:", e?.message, e?.detalle || "");
    return true;
  }
}

/** ¿Y le queda cuota a ESTE visitante?
 *
 *  POR QUÉ HACÍA FALTA OTRO TECHO. El de arriba es uno solo para todo el
 *  mundo y por día. Te protege la cuenta de Gemini, y eso está bien. Pero
 *  tiene un costado que no se ve: **una sola persona puede gastarle el día a
 *  todos los demás**. Trescientas búsquedas en un minuto desde una sola
 *  computadora y el resto de las visitas se queda sin búsqueda por
 *  significado hasta mañana, sin que nada esté roto.
 *
 *  Este techo es por visitante y por ventana corta, y vive en la base por la
 *  misma razón que el otro: Vercel levanta varias copias y un contador en
 *  memoria no sirve de nada.
 *
 *  Si la función todavía no está creada en la base, se deja pasar: el sitio
 *  tiene que seguir andando mientras el SQL no se haya corrido.
 */
export async function consumirCuotaDelVisitante(servicio, visitante) {
  if (!visitante) return true; // sin manera de identificarlo, no se frena
  try {
    const r = await rpc("consumir_cuota_por_visitante", {
      p_servicio: servicio,
      p_visitante: visitante,
    });
    return primeraFila(r) !== false;
  } catch (e) {
    // Un 404 es "la función no existe todavía": no es un fallo, es que falta
    // correr el SQL. Cualquier otra cosa sí conviene verla en los registros.
    if (e?.estado !== 404) {
      console.warn("no pude consultar la cuota del visitante:", e?.message, e?.detalle || "");
    }
    return true;
  }
}

/** Guarda una traducción llamando a la función de la base.
 *
 *  No escribe la tabla directo. La función `guardar_traduccion` comprueba
 *  ADENTRO DE LA BASE que `original` sea de verdad un pedazo de esa carta,
 *  que es el mismo control que hace `esUnTramoDeLaCarta` acá. La diferencia
 *  es que adentro de la base no se puede saltear: una vez cerrada la
 *  escritura directa, no hay otro camino a la tabla.
 *
 *  Devuelve `true` si guardó. Un `false` quiere decir que la base rechazó el
 *  texto, y eso conviene que quede en los registros.
 */
export async function guardarTraduccion({
  cartaId,
  idioma,
  parte,
  total,
  texto,
  modelo,
  original,
}) {
  const r = await rpc("guardar_traduccion", {
    p_carta_id: cartaId,
    p_idioma: idioma,
    p_parte: parte,
    p_total: total,
    p_texto: texto,
    p_modelo: modelo || null,
    p_original: original,
  });
  return primeraFila(r) === true;
}

/** Lee filas de una tabla.
 *
 *  Con `conTotal` pide además el total de filas que hay en la tabla, no sólo
 *  las que vuelven. Hace falta porque Supabase recorta cuántas filas sirve por
 *  pedido: contar las que llegaron da un número más chico que el real, y el
 *  sitio terminaba diciendo que había menos cartas de las que hay.
 */
export async function tabla(nombre, parametros = {}, conTotal = false) {
  const { base, clave } = dondeEstaLaBase();

  const cabeceras = { apikey: clave, Authorization: `Bearer ${clave}` };
  if (conTotal) cabeceras.Prefer = "count=exact";

  // `URLSearchParams` escapa los valores, así que un `&select=*` metido
  // adentro de un id viaja escapado y PostgREST lo lee como parte del valor,
  // no como otro parámetro. Igual los ids pasan por `idDeCarta` antes de
  // llegar acá: dos controles, porque este archivo lo puede llamar código
  // nuevo que se olvide del otro.
  const query = new URLSearchParams(parametros).toString();
  const r = await pedirleALaBase(`${base}/rest/v1/${nombre}?${query}`, { headers: cabeceras });
  if (!r.ok) throw falloDeSupabase(r.status, await r.text());

  const filas = await r.json();
  if (!conTotal) return Array.isArray(filas) ? filas : [];

  // el total viene en la cabecera, con la forma "0-999/1471"
  const rango = r.headers.get("content-range") || "";
  const despues = rango.split("/")[1];
  const lasFilas = Array.isArray(filas) ? filas : [];
  const total = despues && despues !== "*" ? Number(despues) : lasFilas.length;
  return { filas: lasFilas, total: Number.isFinite(total) ? total : lasFilas.length };
}

// NO HAY UNA FUNCIÓN `guardar()` GENÉRICA, Y ES A PROPÓSITO.
//
// Había una: `guardar(nombre, fila, alChocar)`, exportada, que escribía
// CUALQUIER tabla con CUALQUIER contenido. No la llamaba nadie —lo comprobé
// buscando en todo el repositorio— porque el guardado de traducciones pasó a
// hacerse por `guardar_traduccion`. Quedó como una puerta sin llave en una
// pared que ya nadie usa: el día que alguien la vuelva a llamar «porque está
// ahí», se saltea los controles que hace la función de la base.
//
// Si algún día hay que escribir otra tabla, el camino es el mismo que el de
// las traducciones: una función en Postgres que revise adentro lo que tiene
// que revisar, y una llamada a `rpc` desde acá.

/** El texto hebreo de una carta, leído de la base por su id.
 *
 *  Hace falta para no creerle al navegador. Ver `esUnTramoDeLaCarta`.
 */
export async function textoDeLaCarta(cartaId) {
  if (!cartaId) return null;
  const filas = await tabla("cartas", {
    select: "texto",
    id: `eq.${cartaId}`,
    limit: "1",
  });
  return filas?.[0]?.texto ?? null;
}

/** El texto de la carta MÁS LOS DATOS QUE LA BASE YA TIENE CIERTOS.
 *
 *  Por qué existe. El peor error que apareció al revisar las traducciones
 *  guardadas fue una FECHA INVENTADA: el hebreo decía `ו' מר-חשון ה'תשט"ו`
 *  (6 de Jeshván de 5715), el OCR lo había dejado ilegible, y el modelo
 *  «descifró» «18 de Iyar, 5718». No coincidía ni el día, ni el mes, ni el
 *  año. En un buscador que existe para CITAR cartas, una fecha inventada es
 *  peor que una que falta: nadie la verifica porque no parece rota.
 *
 *  Prohibirlo en el pedido ayuda, pero no es la raíz. La raíz es que al
 *  modelo se le estaba pidiendo que adivinara un dato QUE LA BASE YA TIENE
 *  BIEN, parseado del encabezado en la ingesta y verificado después contra la
 *  posición de la carta en el tomo. Así que ahora se lo damos hecho: no tiene
 *  nada que descifrar.
 *
 *  Lo mismo con el número de carta, que es la otra cosa que el modelo
 *  estropeaba (ו'תתקכג = 6923 traducido «6823», comiéndose una letra).
 */
export async function datosDeLaCarta(cartaId) {
  if (!cartaId) return null;
  const filas = await tabla("cartas", {
    select:
      "texto,dia_hebreo,mes_hebreo,anio_hebreo,fecha_gregoriana,numero_carta,numero_carta_valor",
    id: `eq.${cartaId}`,
    limit: "1",
  });
  return filas?.[0] ?? null;
}

/** Cómo se dice cada mes hebreo en castellano.
 *
 *  Se usa para dos cosas: decirle al modelo qué mes es, y después comprobar
 *  que lo haya respetado. Las variantes están porque las traducciones ya
 *  hechas usan unas y otras, y todas son correctas.
 */
export const MESES_HEBREOS = {
  תשרי: ["tishrei", "tishri"],
  חשון: ["jeshvan", "cheshvan", "marjeshvan", "marcheshvan", "heshvan"],
  מרחשון: ["jeshvan", "cheshvan", "marjeshvan", "marcheshvan", "heshvan"],
  כסלו: ["kislev"],
  טבת: ["tevet", "tebet"],
  שבט: ["shevat", "shvat"],
  אדר: ["adar"],
  "אדר א": ["adar i", "adar alef", "adar primero", "adar rishon"],
  "אדר ב": ["adar ii", "adar bet", "adar segundo", "adar sheni"],
  ניסן: ["nisan", "nisán"],
  אייר: ["iyar", "iyyar"],
  סיון: ["sivan", "siván"],
  תמוז: ["tamuz", "tammuz"],
  אב: ["av", "menajem av", "menachem av"],
  אלול: ["elul"],
};

/** Las abreviaturas que el modelo venía estropeando, con su significado.
 *
 *  No es un diccionario de hebreo: es la lista de las que PRODUJERON ERRORES
 *  REALES en las traducciones guardadas, más los títulos honoríficos que
 *  aparecen en casi todos los encabezados. Cada una está acá porque alguna
 *  vez salió mal, no por completitud:
 *
 *    הוו"ח  salió «taro de Jasidut»      שו"ת   salió «Respetam»
 *    המל"ח  salió «MALAJ»                פ"נ    salió «Penei Neshamá»
 *    ס'     salió «secesión» (11 veces)  אדמו"ר salió «el Admón» (4 veces)
 *    צ"ע    salió «évidente», que es lo contrario de lo que quiere decir
 *    ציון   salió «tisión»               גרעין  salió «grillo»
 */
const GLOSARIO = [
  ['ב"ה', "con la ayuda de Dios (encabezado de toda carta)"],
  ['כ"ק אדמו"ר', "el Rebe"],
  ['אדמו"ר', "Admur, el Rebe (nunca «Admón»)"],
  ['כ"ק מו"ח אדמו"ר', "mi suegro el Rebe anterior (el Rebe Raiatz)"],
  ['שליט"א', "que viva muchos años buenos"],
  ['זי"ע', "que su mérito nos proteja"],
  ['נ"ע', "de bendita memoria"],
  ['הי"ד', "que Dios vengue su sangre (se dice de un asesinado)"],
  ["שי'", "que viva (va detrás de un nombre; no es un nombre)"],
  ['הוו"ח', "el honorable y estimado"],
  ['אי"א', "hombre temeroso de Dios"],
  ['נו"נ', "honorable y elevado"],
  ['עוסק בצ"צ', "se ocupa de las necesidades de la comunidad"],
  ['מו"ה / מוהר"ר', "nuestro maestro el rabino"],
  ['הרה"ח', "el rabino jasid"],
  ['הרה"ג', "el rabino gaón"],
  ['אנ"ש', "nuestra gente (los jasidim)"],
  ['פ"נ', "pidión nefesh"],
  ["ציון", "el Ohel, la tumba del Rebe anterior"],
  ['חת"ת', "Jumash, Tehilim y Tania"],
  ["סימן / ס'", "siman, el número de párrafo de una obra (nunca «secesión»)"],
  ['וש"נ', "y ver las referencias indicadas allí"],
  ['עיי"ש', "ver allí"],
  ['שו"ת', "responsa (preguntas y respuestas halájicas)"],
  ['המל"ח', "Merkos L'Inyonei Chinuch"],
  ['צ"ע', "requiere estudio, queda sin resolver (NO «es evidente»)"],
  ['אי"ה', "si Dios quiere"],
  ['בל"נ', "sin hacer voto"],
  ['ת"ח', "muchas gracias, o bien «erudito», según el contexto"],
];

/** La traducción de un tramo, si ya la habíamos hecho alguna vez. */
export async function traduccionGuardada(cartaId, idioma, parte, total) {
  if (!cartaId) return null;
  const filas = await tabla("traducciones", {
    select: "texto",
    carta_id: `eq.${cartaId}`,
    idioma: `eq.${idioma}`,
    parte: `eq.${parte}`,
    total: `eq.${total}`,
    limit: "1",
  });
  return filas?.[0]?.texto || null;
}

// Se exporta para que la ruta pueda usarla como LISTA BLANCA. Antes la ruta
// aceptaba cualquier `idioma` y acá se hacía `NOMBRE_DE_IDIOMA[idioma] || idioma`,
// así que un texto cualquiera elegido por quien llama entraba al pedido que se
// le manda a Gemini. Eso es un canal para escribirle instrucciones al modelo.
export const NOMBRE_DE_IDIOMA = {
  es: "español rioplatense neutro",
  en: "inglés",
  he: "hebreo moderno",
  pt: "portugués",
  fr: "francés",
  yi: "ídish",
};

/** Proporción de letras hebreas sobre el total de letras. */
function proporcionHebrea(texto) {
  const letras = String(texto).match(/\p{L}/gu) || [];
  if (!letras.length) return 0;
  const hebreas = letras.filter((c) => /[֐-׿]/.test(c)).length;
  return hebreas / letras.length;
}

/** El bloque de «esto ya lo sabemos, no lo adivines» que va en el pedido.
 *
 *  Sólo se arma para el PRIMER tramo, que es donde está el encabezado. En el
 *  medio de una carta no hay fecha que respetar y meter el dato ahí sería
 *  invitar al modelo a repetirlo donde no va.
 */
export function datosParaElPedido(datos, parte = 1) {
  if (!datos || parte !== 1) return [];
  const lineas = [];
  const crudo = datos.mes_hebreo && MESES_HEBREOS[datos.mes_hebreo]?.[0];
  const mes = crudo ? crudo.replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : null;
  // SE DA LO QUE HAYA, NO TODO O NADA.
  //
  // Hasta el 31/12 esto exigía las tres cosas —día, mes y año— para decir
  // algo. Si faltaba una sola, el modelo traducía SIN NINGÚN dato verificado,
  // como si la base no supiera nada. Son 376 cartas del corpus que tienen el
  // día o el mes comprobados y traducían a ciegas.
  //
  // Y no es teórico. Se encontró traduciendo una carta cuyo encabezado dice
  // `כ"ח טבת תרפ"ט` —28 de Tevet— y que en la base tiene el día 28 y el mes
  // Tevet pero el año en blanco. Al francés salió «28 Tevet 5689», bien. Al
  // portugués, con el mismo texto y el mismo pedido, salió «25 de Tevet»:
  // el modelo leyó mal el numeral hebreo y no tenía con qué contrastarlo.
  // La base sabía el día. Nadie se lo dijo.
  //
  // Ahora se arma el aviso con las partes que estén, y se dice cuáles NO
  // están verificadas, para que el modelo no crea que el silencio sobre el
  // año es permiso para inventarlo.
  const año = datos.anio_hebreo ? 5000 + ((datos.anio_hebreo - 5000) % 1000) : null;
  const partes = [];
  if (datos.dia_hebreo) partes.push({ que: "el día", valor: String(datos.dia_hebreo) });
  if (mes) partes.push({ que: "el mes", valor: mes });
  if (año) partes.push({ que: "el año", valor: String(año) });

  if (partes.length === 3) {
    lineas.push(
      `LA FECHA DE ESTA CARTA YA ESTÁ VERIFICADA: ${datos.dia_hebreo} de ` +
        `${mes} de ${año}` +
        (datos.fecha_gregoriana ? ` (${datos.fecha_gregoriana})` : "") +
        `. Si el encabezado del original está roto por el OCR, usá ESTA ` +
        `fecha. No deduzcas otra ni "corrijas" ésta.`
    );
  } else if (partes.length) {
    const comprobado = partes.map((p) => `${p.que} es ${p.valor}`).join(", ");
    const faltan = ["el día", "el mes", "el año"].filter(
      (q) => !partes.some((p) => p.que === q)
    );
    lineas.push(
      `DE LA FECHA DE ESTA CARTA YA ESTÁ VERIFICADO: ${comprobado}. Usá ` +
        `eso aunque el encabezado del original se lea distinto, porque el ` +
        `OCR puede haberlo roto. ` +
        `${faltan.join(" y ")} ${faltan.length > 1 ? "no están verificados" : "no está verificado"}: ` +
        `copialo tal como esté escrito en el texto, y si no se entiende ` +
        `dejalo en hebreo entre corchetes en vez de deducirlo.`
    );
  }
  if (datos.numero_carta && datos.numero_carta_valor) {
    lineas.push(
      `El número de carta es ${datos.numero_carta} = ${datos.numero_carta_valor}. ` +
        `Si aparece en el texto, escribilo así, completo.`
    );
  }
  return lineas;
}

function armarPrompt(texto, nombreIdioma, parte, total, insistir, datos, reclamo) {
  // El pedido arranca y termina con la orden de traducir. La aclaración de que
  // es un tramo va subordinada, porque cuando iba adelante y en imperativo
  // ("no completes, no resumas") el modelo a veces elegía lo más seguro:
  // devolver el hebreo tal cual, sin traducir nada.
  const ubicacion =
    total > 1
      ? `, que es el tramo ${parte} de ${total} de una carta del Rebe de Lubavitch`
      : `, que es una carta del Rebe de Lubavitch`;

  const reglas = [
    `El original es hebreo rabínico salido de un OCR: puede tener errores de ` +
      `lectura y abreviaturas. Traducí el sentido y desplegá las abreviaturas ` +
      `cuando estén claras.`,
    `Si una parte es ilegible, poné [ilegible] en vez de inventar.`,
    // LAS FECHAS Y LOS NOMBRES NO SE ADIVINAN.
    //
    // La regla de arriba no alcanzaba. Una fecha estropeada por el OCR no se
    // ve «ilegible»: se ven letras, mal leídas, y el modelo las «descifra»
    // inventando una fecha entera que suena verosímil. Caso real encontrado
    // en una traducción guardada: el hebreo decía `ו' מר-חשון ה'תשט"ו`
    // —6 de Jeshván de 5715— y la traducción puso «18 de Iyar, 5718». Ni el
    // día, ni el mes, ni el año. En un corpus que se usa para citar cartas,
    // una fecha inventada es peor que una fecha que falta: nadie la verifica
    // porque no parece rota.
    `Las fechas del encabezado NO se adivinan ni se "corrigen". Traducí el ` +
      `día, el mes y el año tal como están escritos. Si alguno no se entiende ` +
      `por el OCR, dejá esa parte en hebreo entre corchetes —por ejemplo ` +
      `[היתשטייו]— en vez de deducir cuál habrá sido.`,
    `Lo mismo con los nombres propios, los acrónimos y los títulos ` +
      `honoríficos: si no estás seguro de qué dicen, dejalos en hebreo entre ` +
      `corchetes. Nunca inventes una palabra que suene parecido.`,
    `Conservá los saltos de párrafo.`,
    total > 1
      ? `El tramo puede empezar o terminar en mitad de una frase: traducí lo ` +
        `que hay, sin completarlo ni resumirlo, y sin agregar encabezados, ` +
        `títulos ni la palabra "continuación".`
      : null,
    `Devolvé únicamente el texto en ${nombreIdioma}, sin comentarios y sin ` +
      `copiar el hebreo.`,
    insistir
      ? `IMPORTANTE: la respuesta anterior devolvió el hebreo sin traducir. ` +
        `La respuesta tiene que estar escrita en ${nombreIdioma}.`
      : null,
    reclamo
      ? `IMPORTANTE: la respuesta anterior ${reclamo} Corregilo y devolvé la ` +
        `traducción entera de nuevo.`
      : null,
  ].filter(Boolean);

  // Los datos ciertos van ANTES de las reglas y bien marcados: son lo único
  // del pedido que el modelo no tiene que deducir de nada.
  const ciertos = datosParaElPedido(datos, parte);

  return (
    `Traducí al ${nombreIdioma} el siguiente texto${ubicacion}.\n\n` +
    (ciertos.length ? ciertos.map((c) => `- ${c}`).join("\n") + `\n\n` : "") +
    reglas.map((r) => `- ${r}`).join("\n") +
    `\n\nAbreviaturas que aparecen seguido y suelen traducirse mal:\n` +
    GLOSARIO.map(([a, q]) => `  ${a} = ${q}`).join("\n") +
    `\n\n---\n\n${texto}`
  );
}

/** Revisa una traducción recién hecha CONTRA LOS DATOS DE LA BASE.
 *
 *  Es la red de seguridad del bloque de datos ciertos. El pedido le dice al
 *  modelo cuál es la fecha; esto comprueba que la haya respetado. Devuelve la
 *  lista de problemas encontrados, vacía si está todo bien.
 *
 *  Mira SÓLO el encabezado (los primeros 220 caracteres del primer tramo).
 *  Es a propósito: adentro del cuerpo la carta puede nombrar cualquier otro
 *  mes o año con toda legitimidad («el año pasado, en Elul…»), y marcarlo
 *  sería un falso positivo. El error que esto persigue vive en el encabezado.
 */
export function revisarTraduccion(traduccion, datos, parte = 1) {
  const avisos = [];
  if (!traduccion || !datos || parte !== 1) return avisos;

  const encabezado = String(traduccion).slice(0, 220).toLowerCase();

  // 1. El mes. Si el encabezado nombra un mes hebreo y no es el de la base,
  //    el modelo lo inventó.
  const esperados = MESES_HEBREOS[datos.mes_hebreo] || null;
  if (esperados) {
    const nombrados = [];
    for (const [heb, formas] of Object.entries(MESES_HEBREOS)) {
      for (const forma of formas) {
        // \b no sirve con acentos; se mira que no esté pegado a otra letra.
        const re = new RegExp(`(^|[^\\p{L}])${forma}([^\\p{L}]|$)`, "iu");
        if (re.test(encabezado)) {
          nombrados.push(heb);
          break;
        }
      }
    }
    // Adar, Adar I y Adar II comparten la palabra «adar»: si lo que nombró
    // entra dentro de lo esperado, está bien.
    const bien = nombrados.some((m) =>
      (MESES_HEBREOS[m] || []).some((f) => esperados.some((e) => e.startsWith(f) || f.startsWith(e)))
    );
    if (nombrados.length && !bien) {
      avisos.push(
        `el encabezado dice el mes ${nombrados.join("/")} y la base dice ${datos.mes_hebreo}`
      );
    }
  }

  // 1 bis. EL DÍA DEL MES, que es el que faltaba.
  //
  //  El control del mes y el del año existían desde el 31/12 a la mañana, y
  //  el del día no. Justamente el día es lo más fácil de leer mal: en hebreo
  //  va escrito con letras (`כ"ח` = 28) y una letra mal leída cambia el
  //  número sin que nada se vea roto. Caso real que destapó esto: la misma
  //  carta traducida al francés salió «28 Tevet» —correcto— y al portugués
  //  «25 de Tevet». Los dos controles viejos pasaron, porque el mes y el año
  //  estaban bien.
  //
  //  CÓMO SE BUSCA, Y POR QUÉ ASÍ. Se busca un número de una o dos cifras
  //  pegado antes del nombre del mes, con lo que sea que haya en el medio en
  //  cada idioma («28 de Tevet», «28 Tevet», «le 28 Tevet», «28. Tevet»).
  //  Un año de cuatro cifras no entra, así que 5689 no se confunde con un
  //  día. Si no hay ningún número ahí, no se avisa nada: puede que la
  //  traducción simplemente no ponga el día.
  if (datos.dia_hebreo && esperados) {
    for (const forma of esperados) {
      const re = new RegExp(`(\\d{1,2})[\\s.,]*(?:de|du|of|d')?[\\s.,]*${forma}`, "iu");
      const encontrado = encabezado.match(re);
      if (encontrado) {
        const dia = Number(encontrado[1]);
        if (dia >= 1 && dia <= 30 && dia !== datos.dia_hebreo) {
          avisos.push(
            `el encabezado dice el día ${dia} y la base dice ${datos.dia_hebreo}`
          );
        }
        break;
      }
    }
  }

  // 2. El año hebreo. Los años del corpus van de 5680 a 5742; un número de
  //    cuatro cifras que empiece con 56/57 en el encabezado es un año.
  if (datos.anio_hebreo) {
    const años = [...encabezado.matchAll(/\b(5[67]\d\d)\b/g)].map((m) => Number(m[1]));
    if (años.length && !años.includes(datos.anio_hebreo)) {
      avisos.push(
        `el encabezado dice el año ${años.join("/")} y la base dice ${datos.anio_hebreo}`
      );
    }
  }

  // 3. El año gregoriano, cuando la traducción lo pone.
  if (datos.fecha_gregoriana) {
    const real = Number(String(datos.fecha_gregoriana).slice(0, 4));
    const años = [...encabezado.matchAll(/\b(19\d\d)\b/g)].map((m) => Number(m[1]));
    // Un año de diferencia no es error: el año hebreo cruza el gregoriano.
    if (años.length && !años.some((a) => Math.abs(a - real) <= 1)) {
      avisos.push(
        `el encabezado dice ${años.join("/")} y la carta es de ${real}`
      );
    }
  }

  return avisos;
}

// Cuánto puede tardar todo el pedido, y cuánto una sola llamada a Gemini.
//
// Vercel corta la función a los 60 segundos y devuelve una página de error en
// texto plano, no en JSON. La página hacía `res.json()` sobre eso y reventaba
// con "Unexpected token 'A', "An error o"... is not valid JSON", que no le
// dice nada a nadie. La causa de fondo era esta función: probaba hasta cuatro
// modelos con dos intentos cada uno, y en el plan gratuito de Gemini una
// llamada tarda entre 13 y 25 segundos. Ocho llamadas nunca iban a entrar.
//
// Ahora se corta sola antes que Vercel, y al cortarse devuelve JSON.
//
// Se pueden bajar con variables de entorno SÓLO para los tests: sin ellas,
// los valores son los de producción.
const PRESUPUESTO_MS = Number(process.env.TRADUCIR_PRESUPUESTO_MS) || 45000;
const POR_LLAMADA_MS = Number(process.env.TRADUCIR_POR_LLAMADA_MS) || 22000;

/** Traduce un tramo del texto hebreo de una carta.
 *
 *  La página parte la carta en tramos y los pide de a uno. Antes se mandaba
 *  la carta entera con un techo de 4000 tokens de salida, y las cartas largas
 *  volvían cortadas a la mitad sin avisar. Ahora cada tramo entra holgado, y
 *  de paso cada pedido termina rápido.
 */
/** Le pide a Gemini que genere texto y devuelve lo que contestó.
 *
 *  La usa `/api/resumir` para los resúmenes y los temas que faltan. La
 *  traducción NO pasa por acá y tiene su propio camino: lo que ella produce
 *  va a la pantalla de cualquiera, así que lleva control de eco, reintentos
 *  por modelo y un diario de intentos. Esto otro lo dispara Ariel desde
 *  `/tareas` con la clave, de a tandas, y si una carta falla se reintenta en
 *  la tanda siguiente: no hace falta la misma maquinaria.
 *
 *  Pide la respuesta como JSON (`responseMimeType`) para no tener que
 *  adivinar dónde empieza y dónde termina en un texto suelto.
 */
export async function generarJson(prompt, apiKey, ms = 20000) {
  const { texto: candidatos } = await modelos(apiKey);
  if (!candidatos?.length) throw new Error("Gemini no ofrece modelos de texto");

  let ultimo = "sin intentos";
  for (const modelo of candidatos.slice(0, 3)) {
    try {
      const r = await fetch(`${GEMINI}/models/${modelo}:generateContent`, {
        method: "POST",
        headers: cabeceraDeGemini(apiKey),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 1024,
            responseMimeType: "application/json",
          },
        }),
        signal: señalConTiempo(ms),
      });
      if (!r.ok) {
        // 429 es la cuota del día: insistir con otro modelo no ayuda y
        // además gasta tiempo de la tanda.
        if (r.status === 429) throw new Error("429 sin cuota");
        ultimo = `HTTP ${r.status}`;
        continue;
      }
      const datos = await r.json();
      const salida = (datos?.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || "")
        .join("")
        .trim();
      if (!salida) {
        ultimo = "respuesta vacía";
        continue;
      }
      return { salida, modelo };
    } catch (e) {
      const msj = String(e?.message || e);
      if (/429|quota|RESOURCE_EXHAUSTED/i.test(msj)) throw e;
      ultimo = limpiarMensaje(msj, apiKey).slice(0, 120);
    }
  }
  throw new Error(`no pude generar: ${ultimo}`);
}

export async function traducir(
  texto,
  idioma,
  apiKey,
  parte = 1,
  total = 1,
  visitante = null,
  datos = null
) {
  // Igual que arriba, antes de gastar. Acá el corte sí se le muestra a la
  // persona: no hay manera de traducir «a medias».
  if (!(await consumirCuotaDelVisitante("traducir", visitante))) {
    throw new Error(
      "pediste muchas traducciones en poco tiempo. Esperá un momento y volvé " +
        "a intentar; las que ya están hechas se siguen mostrando."
    );
  }
  if (!(await consumirCuota("traducir"))) {
    throw new Error(
      "se alcanzó el límite diario de traducciones. Las que ya están hechas " +
        "se siguen mostrando; las nuevas vuelven mañana."
    );
  }
  const empezo = Date.now();
  const restante = () => PRESUPUESTO_MS - (Date.now() - empezo);

  const { texto: candidatos } = await modelos(apiKey);
  const nombreIdioma = NOMBRE_DE_IDIOMA[idioma] || idioma;
  // Traducir al hebreo o al ídish sí devuelve letras hebreas: ahí el control
  // de eco no corresponde.
  const esperaHebreo = idioma === "he" || idioma === "yi";

  async function pedir(modelo, insistir, reclamo) {
    const margen = Math.min(POR_LLAMADA_MS, restante());
    if (margen <= 1000) return { error: "sin tiempo" };
    try {
      const r = await fetch(`${GEMINI}/models/${modelo}:generateContent`, {
        method: "POST",
        headers: cabeceraDeGemini(apiKey),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: armarPrompt(
                    texto,
                    nombreIdioma,
                    parte,
                    total,
                    insistir,
                    datos,
                    reclamo
                  ),
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.3, maxOutputTokens: 8192 },
        }),
        signal: señalConTiempo(margen),
      });
      if (!r.ok) return { error: `HTTP ${r.status}`, estado: r.status };
      // OJO con el nombre: `datos` es el parámetro con lo que la base sabe de
      // la carta. Lo que contesta Gemini se llama `respuesta`.
      const respuesta = await r.json();
      const candidato = respuesta?.candidates?.[0];
      const salida = (candidato?.content?.parts || [])
        .map((p) => p.text || "")
        .join("")
        .trim();
      if (!salida) return { error: "respuesta vacía" };
      return { salida, truncada: candidato?.finishReason === "MAX_TOKENS" };
    } catch (e) {
      // El mensaje de este error TERMINA EN PANTALLA, metido en el diario de
      // intentos. Por eso pasa por `limpiarMensaje`: es el último lugar por
      // donde una clave podría salir publicada.
      const porTiempo = esPorTiempo(e);
      return {
        error: porTiempo
          ? "tardó demasiado"
          : limpiarMensaje(String(e?.message || e), apiKey).slice(0, 120),
      };
    }
  }

  // Qué significa cada fallo, que no es lo mismo:
  //
  //   503, 500, 502, 504  el modelo está sobrecargado ahora mismo. Google los
  //                       devuelve seguido en el plan gratuito y se arreglan
  //                       solos en segundos: hay que esperar y reintentar el
  //                       MISMO modelo. Antes yo lo daba por perdido y pasaba
  //                       al siguiente, que suele estar igual de ocupado.
  //   429                 se acabó la cuota. Reintentar no ayuda.
  //   400, 401, 403       la clave o el pedido están mal. Cambiar de modelo
  //                       tampoco ayuda: se corta acá.
  const PASAJERO = new Set([500, 502, 503, 504]);
  const SIN_REMEDIO = new Set([400, 401, 403]);
  // La mejor traducción que conseguimos hasta ahora. Existe por una razón
  // concreta: cuando una traducción contradice a la base se le pide al modelo
  // que la rehaga, y ese segundo intento puede quedarse sin tiempo. Si pasara
  // eso sin guardar la primera, el pedido terminaría en error y la persona se
  // quedaría sin nada, cuando teníamos algo imperfecto pero servible. Así que
  // la guardamos antes de reclamar y, si el reclamo no llega a buen puerto,
  // se devuelve ésta con su aviso.
  let mejor = null;
  const ESPERA_MS = 1500;

  // qué dijo cada modelo, para el aviso. Sin repetir el mismo renglón tres
  // veces seguidas cuando un modelo falla en sus tres intentos: el mensaje
  // termina en pantalla y tiene que poder leerse.
  const diario = [];
  const anotar = (linea) => {
    if (diario[diario.length - 1] !== linea) diario.push(linea);
  };
  for (const modelo of candidatos.slice(0, 4)) {
    // Los dos motivos para repetir con el mismo modelo son distintos y se
    // cuentan aparte. Si comparten contador, un reintento por sobrecarga
    // termina mandando el prompt de "insistí, me devolviste el hebreo", que
    // no tiene nada que ver.
    let reintentos = 0; // por sobrecarga
    let ecos = 0; // por devolver el hebreo
    let correcciones = 0; // por contradecir los datos de la base
    let insistir = false;
    let reclamo = null;

    while (true) {
      if (restante() <= 1000) {
        throw new Error(
          `no llegué a traducir a tiempo (${diario.join(" · ") || "sin intentos"}). ` +
            `Probá de nuevo: los modelos gratuitos de Gemini a veces tardan mucho.`
        );
      }

      const { salida, truncada, error, estado } = await pedir(modelo, insistir, reclamo);

      if (error) {
        anotar(`${modelo}: ${error}`);
        if (SIN_REMEDIO.has(estado)) {
          throw new Error(
            `no pude traducir (${modelo}: HTTP ${estado}). Revisá la clave de Gemini.`
          );
        }
        // Sobrecarga: se espera un momento y se reintenta el mismo modelo,
        // mientras quede presupuesto y no se haya intentado ya dos veces.
        if (PASAJERO.has(estado) && reintentos < 2 && restante() > ESPERA_MS + 3000) {
          reintentos++;
          await new Promise((listo) => setTimeout(listo, ESPERA_MS * reintentos));
          continue;
        }
        break; // al modelo siguiente
      }

      // Si volvió en hebreo, el modelo copió en vez de traducir. Se insiste
      // una vez y, si sigue igual, se pasa al modelo siguiente. Mostrarlo
      // sería peor que fallar: parece una traducción y no lo es.
      if (!esperaHebreo && proporcionHebrea(salida) > 0.5) {
        anotar(`${modelo}: devolvió el hebreo sin traducir`);
        if (ecos === 0) {
          ecos++;
          insistir = true;
          continue;
        }
        break;
      }

      // EL CONTROL CONTRA LA BASE. Si el encabezado que escribió contradice
      // la fecha o el año que la base ya tiene verificados, se le dice
      // exactamente qué está mal y se le pide de nuevo UNA vez. Si a la
      // segunda sigue igual, se devuelve lo que hay pero con el aviso: la
      // ruta lo anota en los registros y la página puede mostrarlo. Lo que no
      // se hace es tragárselo en silencio, que es como esto llegó a la base.
      const avisos = revisarTraduccion(salida, datos, parte);
      if (avisos.length && correcciones === 0 && restante() > 3000) {
        correcciones++;
        insistir = false;
        reclamo = `${avisos.join("; ")}.`;
        anotar(`${modelo}: ${avisos[0]}`);
        mejor ||= { traduccion: salida, truncada, modelo, avisos };
        continue;
      }

      return { traduccion: salida, truncada, modelo, avisos };
    }
  }
  // Si lo único que teníamos era una traducción con avisos, es mejor que
  // nada: sale con el aviso puesto.
  if (mejor) return mejor;
  throw new Error(`no pude traducir (${diario.join(" · ") || "sin modelos de texto"})`);
}
