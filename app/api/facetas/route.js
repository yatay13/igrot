import { rpc, tabla } from "../../lib/servicios.js";
import { mensajeParaAfuera, primeraFila } from "../../lib/guardias.js";
import { laPuerta } from "../../lib/puerta.js";

export const runtime = "nodejs";
export const maxDuration = 20;
// Un minuto. Antes era una hora, y después de cargar cartas nuevas el sitio
// seguía anunciando el número viejo sin que nada estuviera mal en la base.
// `revalidate` se saca: una ruta cacheada por Next se serviría IGUAL a
// quien no pasó la puerta, porque la respuesta guardada no vuelve a
// ejecutar el control. Es la misma trampa del caché de la base del 25/12,
// y acá dejaría ver los temas, los tomos y el tamaño del corpus sin pagar.
export const dynamic = "force-dynamic";

/** Las listas contadas por la base, que es la única que las sabe exactas. */
async function desdeLaBase() {
  const f = primeraFila(await rpc("facetas_de_cartas", {}));
  if (!f || typeof f.total !== "number") throw new Error("respuesta rara");
  return { ...f, exactas: true };
}

/** Lo que se puede hacer sin la función nueva: contar sobre lo que llegue.
 *
 *  Queda como respaldo para que el sitio no se caiga si todavía no corriste
 *  el SQL. Los números salen cortos, y por eso se avisa con `exactas: false`
 *  en vez de mostrarlos como si fueran el total.
 */
async function comoSePueda() {
  const libros = await tabla("libros", {
    select: "id,titulo,numero,total_cartas,anios_hebreos",
    order: "numero.asc",
  });

  const { filas: crudas, total: totalPorCabecera } = await tabla(
    "cartas",
    { select: "temas,festividades,anio_gregoriano", limit: "2000" },
    true
  );

  // Las filas que no son objetos se descartan de entrada, una sola vez. Antes
  // `cartas.map((c) => c.anio_gregoriano)` explotaba con un nulo en la lista,
  // y el respaldo —que existe justamente para cuando algo anda mal— se caía
  // con un 500. Lo encontró el banco de pruebas.
  const cartas = (Array.isArray(crudas) ? crudas : []).filter(
    (c) => c && typeof c === "object"
  );

  const contar = (campo) => {
    const cuenta = new Map();
    for (const c of cartas) {
      for (const v of Array.isArray(c[campo]) ? c[campo] : []) {
        cuenta.set(v, (cuenta.get(v) || 0) + 1);
      }
    }
    return [...cuenta.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([valor, n]) => ({ valor, n }));
  };

  const anios = cartas
    .map((c) => c.anio_gregoriano)
    .filter((a) => typeof a === "number");

  const sumaDeLibros = libros.reduce((a, l) => a + (l.total_cartas || 0), 0);

  return {
    libros,
    temas: contar("temas"),
    festividades: contar("festividades"),
    anioMin: anios.length ? Math.min(...anios) : null,
    anioMax: anios.length ? Math.max(...anios) : null,
    total: sumaDeLibros || totalPorCabecera || cartas.length,
    exactas: false,
    muestra: cartas.length,
  };
}

export async function GET(pedido) {
  const cerrada = await laPuerta(pedido);
  if (cerrada) return cerrada;

  try {
    return Response.json(await desdeLaBase());
  } catch (primerError) {
    try {
      const respaldo = await comoSePueda();
      // Antes acá iba `respaldo.porQueNoSonExactas = <el error crudo>`, y esta
      // ruta está declarada `revalidate = 60`: o sea que el cuerpo de error de
      // PostgREST quedaba CACHEADO y se le servía a todo el mundo durante un
      // minuto, dentro de una respuesta 200. La página sólo necesita saber que
      // los números no son exactos, y eso ya lo dice `exactas: false`.
      console.error("facetas, cayó al respaldo:", primerError?.message,
                    primerError?.detalle || "");
      return Response.json(respaldo);
    } catch (e) {
      console.error("facetas:", e?.message, e?.detalle || "");
      return Response.json({ error: mensajeParaAfuera(e) }, { status: 500 });
    }
  }
}
