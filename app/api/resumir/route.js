import { generarJson, rpc, tabla, primeraFila } from "../../lib/servicios.js";
import { cuerpoJson, entero, mensajeParaAfuera, objeto, noEsDeAca, vieneDeOtroSitio, claveDeGeminiParaTareas} from "../../lib/guardias.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// ===========================================================================
//  LOS RESÚMENES Y LOS TEMAS QUE FALTAN
//
//  Hermana de `/api/vectorizar`: mismo portero, misma forma de trabajar de a
//  tandas desde la página `/tareas`, y se puede cortar y seguir cuando sea.
//
//  QUÉ RESUELVE. El tomo 12 entró el 25/12 con el texto, el número, las
//  páginas y la fecha, pero sin resumen en español ni temas. Eso lo escribe
//  Gemini, y la clave vive en Vercel: no se le pide a nadie que la pegue en
//  ningún lado.
//
//  EL VOCABULARIO ES CERRADO, Y ESE ES EL PUNTO.
//  El 25/12 las etiquetas de tema se limpiaron a mano, de 212 a 199. Si el
//  modelo pudiera inventar etiquetas, esa limpieza se deshace sola en la
//  primera tanda y el filtro vuelve a llenarse de variantes mal escritas. Por
//  eso se le manda la lista y se le pide que ELIJA de ella, y además
//  `guardar_resumen_de_carta` descarta en la base cualquier tema que no esté
//  en `vocabulario_de_temas`. Dos cercos: uno pide, el otro obliga.
// ===========================================================================

// Vercel corta a los 60 segundos y devuelve HTML en vez de JSON. Nos cortamos
// antes y devolvemos JSON con lo que se alcanzó a hacer.
const PRESUPUESTO_MS = 48000;
const POR_LLAMADA_MS = 20000;

/** Cuántas cartas se trabajan al mismo tiempo. Lo mismo que aprendió
 *  `/api/vectorizar`: lo que hay que superponer son las CARTAS, porque cada
 *  una es una sola llamada y lo que se paga es la espera. */
const CARTAS_A_LA_VEZ = 3;

/** Entre llamada y llamada. Los modelos de texto del plan gratuito aceptan
 *  bastante menos por minuto que los de embeddings, así que el freno es más
 *  lento que los 700 ms de la vectorización. */
const ENTRE_LLAMADAS_MS = Number(process.env.RESUMIR_RITMO_MS) || 1500;

function hacerElFreno(ms) {
  let proxima = 0;
  return async function esperarMiTurno() {
    const ahora = Date.now();
    const cuando = Math.max(ahora, proxima);
    proxima = cuando + ms;
    if (cuando > ahora) await new Promise((listo) => setTimeout(listo, cuando - ahora));
  };
}

async function enParalelo(cosas, cuantas, tarea) {
  const salida = new Array(cosas.length);
  let siguiente = 0;
  const obreros = Array.from({ length: Math.min(cuantas, cosas.length) }, async () => {
    while (true) {
      const i = siguiente++;
      if (i >= cosas.length) return;
      salida[i] = await tarea(cosas[i], i);
    }
  });
  await Promise.all(obreros);
  return salida;
}

const sinCuota = (e) => /429|quota|RESOURCE_EXHAUSTED/i.test(String(e?.message || ""));

/** Compara dos claves sin que el TIEMPO diga cuánto coincidían. */
function mismaClave(a, b) {
  const x = String(a ?? "");
  const y = String(b ?? "");
  if (x.length !== y.length) return false;
  let distinto = 0;
  for (let i = 0; i < x.length; i++) distinto |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return distinto === 0;
}

/** El portero. Sin `CLAVE_DE_TAREAS` puesta, la ruta no existe. */
function noPuedePasar(pedido) {
  const esperada = String(process.env.CLAVE_DE_TAREAS ?? "").trim();
  // Sin la variable puesta, la ruta no existe. A propósito: un 404 no le
  // cuenta a nadie que acá hay algo protegido.
  if (!esperada || esperada.length < 16) {
    return Response.json({ error: "no existe" }, { status: 404 });
  }

  // EL `trim()` NO ES COSMÉTICO. Al copiar el valor desde el panel de Vercel
  // se pega muy fácil un espacio o un salto de línea invisible al final, y
  // como la comparación exige que las dos claves midan igual, esa clave
  // correcta se rechazaba sin que nada explicara por qué. Pasó de verdad.
  const recibida = String(pedido.headers.get("x-clave-de-tareas") ?? "").trim();

  if (!mismaClave(recibida, esperada)) {
    // UNA PISTA QUE NO REVELA LA CLAVE. No se dice cuánto mide ni qué letras
    // tiene: sólo SI mide lo mismo. Con eso alcanza para distinguir los dos
    // errores que de verdad pasan, y no le sirve a nadie para adivinarla.
    const pista =
      recibida.length === 0
        ? "no llegó ninguna clave en la cabecera"
        : recibida.length !== esperada.length
        ? "la clave que llegó tiene otro largo que la de Vercel: lo más común es que se haya copiado de más (un espacio o un renglón en blanco) o que sea el valor de otra variable"
        : "la clave mide lo mismo pero no es igual: fijate que sea el valor del entorno Production, y que después de cambiarla en Vercel hayas vuelto a desplegar";
    return Response.json({ error: "clave incorrecta", pista }, { status: 401 });
  }
  return null;
}

/** El vocabulario, leído una vez por tanda. Son 199 etiquetas: entran
 *  holgadas en el pedido y no hace falta paginar. */
async function vocabulario() {
  const filas = await tabla("vocabulario_de_temas", {
    select: "tema",
    order: "cartas.desc",
    limit: "500",
  });
  const lista = (Array.isArray(filas) ? filas : [])
    .map((f) => f?.tema)
    .filter((t) => typeof t === "string" && t);
  if (!lista.length) throw new Error("el vocabulario de temas está vacío");
  return lista;
}

function armarPrompt(texto, temas, falta) {
  const queHacer = [];
  if (falta.resumen) {
    queHacer.push(
      '"resumen": un resumen en castellano rioplatense de la carta, de dos o ' +
        "tres oraciones, que empiece contando QUÉ dice el Rebe y no con una " +
        'fórmula. No escribas "El Rebe" más de una vez.'
    );
  }
  if (falta.temas) {
    queHacer.push(
      '"temas": entre uno y cinco temas, ELEGIDOS DE LA LISTA de abajo y ' +
        "copiados tal cual, letra por letra. Si ninguno encaja, devolvé una " +
        "lista vacía. No inventes temas nuevos: los que no estén en la lista " +
        "se descartan."
    );
  }
  return [
    "Sos un asistente que cataloga las cartas del Rebe de Lubavitch (Igrot Kodesh).",
    "Te paso el texto de una carta en hebreo. Devolvé SÓLO un objeto JSON con:",
    "",
    ...queHacer.map((q) => "- " + q),
    "",
    falta.temas ? "LISTA DE TEMAS PERMITIDOS:" : "",
    falta.temas ? temas.join(" | ") : "",
    "",
    "TEXTO DE LA CARTA:",
    texto,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** Lee lo que contestó el modelo sin confiar en que venga bien. */
function leerRespuesta(salida) {
  let datos;
  try {
    datos = JSON.parse(salida);
  } catch {
    // Algunos modelos envuelven el JSON en ```json … ``` aunque se les pida
    // `responseMimeType`. Se intenta rescatar el objeto de adentro.
    const m = String(salida).match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      datos = JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
  if (!datos || typeof datos !== "object") return null;
  const resumen = typeof datos.resumen === "string" ? datos.resumen.trim() : "";
  const temas = Array.isArray(datos.temas)
    ? datos.temas.filter((t) => typeof t === "string" && t.trim()).map((t) => t.trim()).slice(0, 8)
    : [];
  return { resumen, temas };
}

/** Cuánto falta. Lo usa la página para la barra de avance. */
export async function GET(pedido) {
  const no = noPuedePasar(pedido);
  if (no) return no;
  try {
    return Response.json({ avance: primeraFila(await rpc("avance_de_resumenes", {})) });
  } catch (e) {
    console.error("resumir/avance:", e?.message, e?.detalle || "");
    return Response.json({ error: mensajeParaAfuera(e) }, { status: 500 });
  }
}

export async function POST(pedido) {
  // Primero de todo, antes de tocar la base o a Gemini: si este
  // pedido lo disparó la página de otro sitio, no se atiende. Ver
  // `vieneDeOtroSitio` en guardias.js.
  if (vieneDeOtroSitio(pedido)) return noEsDeAca();

  const no = noPuedePasar(pedido);
  if (no) return no;

  const empezo = Date.now();
  const restante = () => PRESUPUESTO_MS - (Date.now() - empezo);

  try {
    // Igual que en vectorizar: si hay una clave aparte para el mantenimiento,
    // se usa esa, y los visitantes conservan su cuota entera.
    const apiKey = claveDeGeminiParaTareas();
    if (!apiKey) {
      return Response.json({ error: "falta GEMINI_API_KEY en el servidor" }, { status: 500 });
    }

    const cuerpo = objeto(await cuerpoJson(pedido));
    const lote = entero(cuerpo.lote, 6, 1, 18);

    const pendientes = await rpc("resumenes_pendientes", { p_cantidad: lote });
    const cartas = Array.isArray(pendientes) ? pendientes : [];

    if (!cartas.length) {
      return Response.json({
        terminado: true,
        hechas: 0,
        avance: primeraFila(await rpc("avance_de_resumenes", {})),
      });
    }

    const temas = await vocabulario();
    const esperarMiTurno = hacerElFreno(ENTRE_LLAMADAS_MS);
    let hechas = 0;
    let temasPuestos = 0;
    let cuotaDelDia = false;
    const rechazados = new Set();
    const problemas = [];

    async function hacerUnaCarta(carta, posicion) {
      // La primera siempre se intenta con todo el presupuesto; las que siguen,
      // sólo si queda tiempo para una llamada entera.
      if (posicion > 0 && (cuotaDelDia || restante() < POR_LLAMADA_MS / 2)) return;
      if (!carta?.id || !carta?.texto) return;

      const falta = {
        resumen: carta.le_falta_resumen !== false,
        temas: carta.le_faltan_temas !== false,
      };
      if (!falta.resumen && !falta.temas) return;

      try {
        await esperarMiTurno();
        if (cuotaDelDia) return;
        const margen = Math.min(POR_LLAMADA_MS, Math.max(2000, restante()));
        const { salida } = await generarJson(
          armarPrompt(carta.texto, temas, falta),
          apiKey,
          margen
        );
        const leido = leerRespuesta(salida);
        if (!leido) {
          problemas.push({ id: carta.id, por: "no entendí la respuesta" });
          return;
        }

        const r = primeraFila(
          await rpc("guardar_resumen_de_carta", {
            p_id: carta.id,
            p_resumen: falta.resumen ? leido.resumen : null,
            p_temas: falta.temas ? leido.temas : [],
          })
        );
        hechas++;
        if (r?.temas_aceptados?.length) temasPuestos += r.temas_aceptados.length;
        for (const t of r?.temas_rechazados || []) rechazados.add(t);
      } catch (e) {
        if (sinCuota(e)) {
          cuotaDelDia = true;
          return;
        }
        problemas.push({ id: carta.id, por: mensajeParaAfuera(e).slice(0, 120) });
      }
    }

    await enParalelo(cartas, CARTAS_A_LA_VEZ, hacerUnaCarta);

    const avance = primeraFila(await rpc("avance_de_resumenes", {}));
    return Response.json({
      terminado: !cuotaDelDia && Number(avance?.pendientes || 0) === 0,
      hechas,
      temasPuestos,
      cuotaDelDia,
      // Los temas que el modelo inventó y la base descartó. Sirven para ver si
      // falta alguna etiqueta de verdad en el vocabulario.
      temasRechazados: [...rechazados].slice(0, 20),
      problemas: problemas.slice(0, 10),
      avance,
    });
  } catch (e) {
    console.error("resumir:", e?.message, e?.detalle || "");
    return Response.json({ error: mensajeParaAfuera(e) }, { status: 500 });
  }
}
