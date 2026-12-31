import { tabla } from "../../lib/servicios.js";
import { idDeCarta, mensajeParaAfuera } from "../../lib/guardias.js";
import { laPuerta } from "../../lib/puerta.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

// Qué columnas se sirven. Escritas a mano, nunca `select=*`: así, el día que
// se agregue una columna interna a `cartas`, no se publica sola.
const COLUMNAS =
  "id,encabezado,fecha_hebrea_texto,dia_hebreo,mes_hebreo,anio_hebreo," +
  "lugar,pagina_inicio,pagina_fin,n_palabras,flags,numero_carta," +
  // Para saber cuál carta viene antes y cuál después dentro del tomo.
  "libro_id,orden_en_libro";

// POR QUÉ HACEN FALTA LOS VECINOS.
//
// Medido sobre las 13.398 cartas: 1.390 (10,4%) no empiezan con ב"ה y la
// carta anterior tampoco termina con una fórmula de despedida. En los tomos
// 13 al 19 son uno de cada cinco. El OCR de esos tomos no leyó el ב"ה, así
// que el segmentador cortó por página y partió cartas al medio: hay casos
// donde una termina con «שעל כל» y la siguiente arranca con «אחד», o sea
// que las dos palabras de «כל אחד» quedaron en registros distintos.
//
// Fusionarlas automáticamente no se puede: probé el detector contra catorce
// casos reales y acertó menos de la mitad, porque el OCR escribe ב"ח en vez
// de ב"ה, porque el tomo 28 trae el texto con las letras separadas («ב " ה»)
// y porque en las cartas sueltas el número va adelante («11 מכתב»). Una
// fusión mal hecha destruye una carta, así que no se toca el corpus.
//
// Lo que sí se puede, y no cuesta nada, es dejar seguir leyendo: si la carta
// que se abrió es un pedazo, el lector pasa a la de al lado y la termina.
async function vecinasDe(fila) {
  if (!fila?.libro_id || fila.orden_en_libro == null) return { anterior: null, siguiente: null };

  const buscar = (comparacion, sentido) =>
    tabla("cartas", {
      select: "id",
      libro_id: `eq.${fila.libro_id}`,
      orden_en_libro: comparacion,
      order: `orden_en_libro.${sentido}`,
      limit: "1",
    }).catch(() => []);

  const [antes, despues] = await Promise.all([
    buscar(`lt.${fila.orden_en_libro}`, "desc"),
    buscar(`gt.${fila.orden_en_libro}`, "asc"),
  ]);

  return { anterior: antes[0]?.id ?? null, siguiente: despues[0]?.id ?? null };
}

// La búsqueda devuelve lo justo para mostrar la lista. Cuando alguien abre
// una carta pedimos el resto: fecha hebrea tal como está impresa, lugar,
// páginas, encabezado.
export async function GET(pedido) {
  // Esta ruta es la que devuelve el texto hebreo entero de una carta: si
  // quedara abierta, el muro no serviría para nada.
  const cerrada = await laPuerta(pedido);
  if (cerrada) return cerrada;

  try {
    // `idDeCarta` hace tres cosas de una: exige que sea texto, lo recorta al
    // tope y revisa que tenga la forma de un id del corpus. Antes sólo se
    // miraba que existiera y que no pasara de 200 caracteres, así que
    // cualquier cadena rara viajaba hasta PostgREST para que la rechazara allá.
    const parametros = new URL(pedido.url).searchParams;
    const id = idDeCarta(parametros.get("id"));
    if (!id) return Response.json({ error: "falta id" }, { status: 400 });

    // El texto sólo cuando se pide a propósito: la búsqueda ya lo trae para
    // las cartas de la lista, y acá se necesita únicamente cuando el lector
    // pide seguir con la carta de al lado, que no estaba en los resultados.
    const conTexto = parametros.get("con_texto") === "1";
    const select = conTexto ? `${COLUMNAS},texto` : COLUMNAS;

    const filas = await tabla("cartas", { select, id: `eq.${id}`, limit: "1" });

    if (!filas.length) return Response.json({ error: "no existe" }, { status: 404 });

    const { anterior, siguiente } = await vecinasDe(filas[0]);
    return Response.json({ carta: filas[0], anterior, siguiente });
  } catch (e) {
    console.error("carta:", e?.message, e?.detalle || "");
    return Response.json({ error: mensajeParaAfuera(e) }, { status: 500 });
  }
}
