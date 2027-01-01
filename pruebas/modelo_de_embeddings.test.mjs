// ===========================================================================
//  CON QUÉ MODELO SE HACEN LOS VECTORES
//
//  POR QUÉ ESTE ARCHIVO EXISTE.
//
//  Un vector no quiere decir nada por sí solo. Quiere decir algo relativo a
//  los demás vectores DEL MISMO MODELO. Dos modelos son dos idiomas: si media
//  biblioteca queda en uno y media en otro, la búsqueda por significado no
//  falla con un error que se vea, devuelve cosas que no tienen nada que ver.
//
//  El sitio no elegía modelo: usaba el primero que Gemini le ofreciera. El
//  25/12 se midió si los dos modelos eran compatibles y pareció que sí; esa
//  medición estaba MAL HECHA (comparaba por fecha, y los dos grupos tenían el
//  mismo modelo). Bien medida dio 0,0051 de parecido cruzado: son espacios
//  ortogonales. El corpus estaba partido en dos mitades que no se hablaban,
//  8.758 cartas contra 4.730, y un tercio era invisible para la búsqueda.
//
//  LA CAUSA, que es lo que cuida el último bloque de este archivo: cuando el
//  modelo preferido se quedaba sin cuota, el código pasaba al siguiente modelo
//  y seguía guardando. Cambiar de modelo por cuota no arregla nada —la cuota
//  es del proyecto y la comparten todos— y parte el corpus en dos. Como la
//  cuota se agota todos los días, volvía a pasar en cada tanda.
// ===========================================================================

import { test, describe, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  conElModeloDelCorpusAdelante,
  cualModeloUsaElCorpus,
  olvidarElModeloDelCorpus,
  vectorYModelo,
} from "../app/lib/servicios.js";
import { levantar, guion, limpiarGuion } from "./servidores_falsos.mjs";

// ===========================================================================
describe("elegir el modelo: se prefiere el que ya hizo el corpus", () => {
  test("si el modelo del corpus está en la lista, se usa ése primero", () => {
    const lista = ["gemini-embedding-2-preview", "gemini-embedding-001", "text-embedding-004"];
    assert.deepEqual(conElModeloDelCorpusAdelante(lista, "gemini-embedding-001"), [
      "gemini-embedding-001",
      "gemini-embedding-2-preview",
      "text-embedding-004",
    ]);
  });

  test("no lo duplica: el preferido aparece UNA sola vez", () => {
    const r = conElModeloDelCorpusAdelante(
      ["a", "b", "c"],
      "b"
    );
    assert.deepEqual(r, ["b", "a", "c"]);
    assert.equal(r.filter((x) => x === "b").length, 1);
  });

  test("si ya era el primero, la lista no cambia", () => {
    const lista = ["a", "b", "c"];
    assert.deepEqual(conElModeloDelCorpusAdelante(lista, "a"), ["a", "b", "c"]);
  });

  test("conserva a los demás y en su orden: son el plan B", () => {
    const r = conElModeloDelCorpusAdelante(["a", "b", "c", "d"], "c");
    assert.deepEqual(r.slice(1), ["a", "b", "d"]);
  });

  // ESTE ES EL IMPORTANTE. Si el modelo del corpus fue jubilado por Google,
  // la opción de "no vectorizar hasta que vuelva" no existe: el trabajo se
  // pararía para siempre. Se sigue con los que haya.
  test("si el modelo del corpus ya no existe, se sigue con los demás", () => {
    const lista = ["gemini-embedding-2-preview", "text-embedding-004"];
    assert.deepEqual(
      conElModeloDelCorpusAdelante(lista, "un-modelo-que-google-jubiló"),
      lista
    );
  });

  test("sin modelo del corpus (base nueva), la lista queda como venía", () => {
    const lista = ["a", "b"];
    for (const nada of [null, undefined, "", "   "]) {
      assert.deepEqual(conElModeloDelCorpusAdelante(lista, nada), lista);
    }
  });

  test("una lista vacía sigue vacía, no se inventa un modelo", () => {
    assert.deepEqual(conElModeloDelCorpusAdelante([], "gemini-embedding-001"), []);
    assert.deepEqual(conElModeloDelCorpusAdelante(null, "gemini-embedding-001"), []);
  });

  test("los huecos de la lista se descartan y no se vuelven un modelo", () => {
    assert.deepEqual(conElModeloDelCorpusAdelante(["a", null, "", "b"], "b"), ["b", "a"]);
  });

  test("los espacios de más alrededor del preferido no cuentan", () => {
    assert.deepEqual(conElModeloDelCorpusAdelante(["a", "b"], "  b  "), ["b", "a"]);
  });
});

// ===========================================================================
//  LA REGLA QUE LA BASE TIENE QUE CUMPLIR
//
//  Esto no habla con Postgres: repite en JavaScript la regla que escribimos
//  en `anotar_el_modelo_de_los_vectores.sql`, para que no se nos escape si
//  alguien la toca de un lado y no del otro.
// ===========================================================================
describe("el nombre del modelo que entra a la base", () => {
  // Misma regla que el SQL: hasta 80, y sólo letras, números, punto, guión
  // y guión bajo.
  const aceptable = (n) => {
    const v = String(n ?? "").trim();
    if (!v || v.length > 80) return null;
    return /^[A-Za-z0-9._-]+$/.test(v) ? v : null;
  };

  test("los nombres de modelo de verdad pasan", () => {
    for (const n of [
      "gemini-embedding-001",
      "gemini-embedding-2-preview",
      "text-embedding-004",
      "models.v2_beta",
    ]) {
      assert.equal(aceptable(n), n);
    }
  });

  test("un nombre con espacios o signos raros no se anota", () => {
    for (const n of ["un modelo", "a;drop", "a'b", "a/b", "ñandú", "a\nb"]) {
      assert.equal(aceptable(n), null, `debería rechazar: ${n}`);
    }
  });

  test("un nombre larguísimo no se anota", () => {
    assert.equal(aceptable("a".repeat(81)), null);
    assert.equal(aceptable("a".repeat(80)), "a".repeat(80));
  });

  test("vacío o ausente es nulo, no cadena vacía", () => {
    for (const n of ["", "   ", null, undefined]) assert.equal(aceptable(n), null);
  });
});

// ===========================================================================
//  QUE LA CUOTA NO PARTA EL CORPUS EN DOS
//
//  Esto es lo que de verdad rompió el buscador, así que va probado de punta a
//  punta con un `fetch` de mentira: se mira qué llamadas SALEN, no lo que el
//  código dice de sí mismo.
// ===========================================================================
describe("cuando se agota la cuota NO se cambia de modelo", () => {
  const fetchDeVerdad = globalThis.fetch;

  // La lista que devuelve Gemini: dos modelos de embeddings, en este orden.
  const listaDeModelos = {
    models: [
      { name: "models/gemini-embedding-2", supportedGenerationMethods: ["embedContent"] },
      { name: "models/gemini-embedding-001", supportedGenerationMethods: ["embedContent"] },
    ],
  };

  const respuesta = (cuerpo, status = 200) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => cuerpo,
    text: async () => JSON.stringify(cuerpo),
  });

  const cuotaDelDia = {
    error: {
      code: 429,
      message: "Quota exceeded",
      details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProject", quotaMetric: "generate_requests" }] }],
    },
  };

  let pedidos;
  beforeEach(() => {
    pedidos = [];
  });
  afterEach(() => {
    globalThis.fetch = fetchDeVerdad;
  });

  // Los que piden un vector, en orden, sin la lista de modelos ni la base.
  const modelosPedidos = () =>
    pedidos
      .filter((u) => u.includes(":embedContent"))
      .map((u) => u.match(/models\/([^:]+):embedContent/)?.[1]);

  test("un 429 por cuota corta: no se prueba el modelo siguiente", async () => {
    globalThis.fetch = async (url) => {
      const u = String(url);
      pedidos.push(u);
      if (u.includes("/models?")) return respuesta(listaDeModelos);
      return respuesta(cuotaDelDia, 429);
    };

    await assert.rejects(() => vectorYModelo("probando", "clave-de-mentira", 1536));

    // LO IMPORTANTE: se pidió UN solo modelo, no dos. Si acá aparecieran los
    // dos, cada tanda que se queda sin cuota volvería a partir el corpus.
    assert.deepEqual(modelosPedidos(), ["gemini-embedding-2"]);
  });

  test("el error dice que fue la cuota del día, para poder retomar mañana", async () => {
    globalThis.fetch = async (url) => {
      const u = String(url);
      pedidos.push(u);
      if (u.includes("/models?")) return respuesta(listaDeModelos);
      return respuesta(cuotaDelDia, 429);
    };

    const e = await vectorYModelo("probando", "clave-de-mentira", 1536).catch((x) => x);
    assert.equal(e.cuota, "dia");
    assert.match(e.message, /cuota DEL DÍA/);
  });

  test("si el modelo NO EXISTE sí se prueba el siguiente (404 no es cuota)", async () => {
    globalThis.fetch = async (url) => {
      const u = String(url);
      pedidos.push(u);
      if (u.includes("/models?")) return respuesta(listaDeModelos);
      if (u.includes("gemini-embedding-2:")) return respuesta({ error: "no existe" }, 404);
      return respuesta({ embedding: { values: Array(1536).fill(0.1) } });
    };

    const { modelo, valores } = await vectorYModelo("probando", "clave-de-mentira", 1536);
    assert.equal(modelo, "gemini-embedding-001");
    assert.equal(valores.length, 1536);
    // Acá sí tienen que aparecer los dos: el primero no existe, el segundo anda.
    assert.deepEqual(modelosPedidos(), ["gemini-embedding-2", "gemini-embedding-001"]);
  });

  test("si el primero anda, no se molesta a ningún otro", async () => {
    globalThis.fetch = async (url) => {
      const u = String(url);
      pedidos.push(u);
      if (u.includes("/models?")) return respuesta(listaDeModelos);
      return respuesta({ embedding: { values: Array(1536).fill(0.2) } });
    };

    const { modelo } = await vectorYModelo("probando", "clave-de-mentira", 1536);
    assert.equal(modelo, "gemini-embedding-2");
    assert.deepEqual(modelosPedidos(), ["gemini-embedding-2"]);
  });
});

// ===========================================================================
//  UN FALLO AL PREGUNTAR NO SE APUNTA (1/1/2027)
//
//  `cualModeloUsaElCorpus` le pregunta a la base con qué modelo está hecho el
//  corpus, y la respuesta decide con cuál se calculan los vectores nuevos. La
//  respuesta se apunta en memoria para no preguntar mil veces.
//
//  EL DEFECTO: se apuntaba TAMBIÉN cuando la pregunta fallaba. El `catch`
//  dejaba el valor en nulo y después se guardaba `sabido: true`. O sea que un
//  corte por tiempo al arrancar una instancia de Vercel quedaba grabado como
//  «este corpus no tiene preferencia» para toda la vida de esa instancia. Y
//  una instancia que vectoriza durante horas iba a escribir miles de vectores
//  con el modelo que Gemini ofreciera primero.
//
//  Que es EXACTAMENTE la manera en que el corpus se partió en dos espacios la
//  primera vez. Por eso esta prueba vive en este archivo y no en otro.
// ===========================================================================

describe("preguntar con qué modelo está hecho el corpus", () => {
  let cerrarlo;
  before(async () => {
    cerrarlo = await levantar();
  });
  after(async () => {
    await cerrarlo?.();
  });
  beforeEach(() => {
    limpiarGuion();
    olvidarElModeloDelCorpus();
  });

  test("si la base contesta, se usa y se apunta", async () => {
    guion.rpc.modelo_de_embeddings_del_corpus = { cuerpo: "gemini-embedding-001" };
    assert.equal(await cualModeloUsaElCorpus(), "gemini-embedding-001");

    // Apuntado: si ahora la base dijera otra cosa, no se vuelve a preguntar.
    guion.rpc.modelo_de_embeddings_del_corpus = { cuerpo: "otro-modelo" };
    assert.equal(await cualModeloUsaElCorpus(), "gemini-embedding-001");
  });

  test("si la base contesta que no hay preferencia, eso también se apunta", async () => {
    // Contestó. Que la respuesta sea «ninguno» no la hace menos respuesta.
    guion.rpc.modelo_de_embeddings_del_corpus = { cuerpo: null };
    assert.equal(await cualModeloUsaElCorpus(), null);
  });

  test("pero si NO se pudo preguntar, no se apunta nada", async () => {
    // La base se cae.
    guion.rpc.modelo_de_embeddings_del_corpus = { estado: 500, cuerpo: { message: "se cayó" } };
    assert.equal(await cualModeloUsaElCorpus(), null, "esta vez se sigue sin preferencia");

    // La base vuelve. Si el fallo se hubiera apuntado, esta instancia seguiría
    // calculando vectores con el modelo equivocado para siempre.
    guion.rpc.modelo_de_embeddings_del_corpus = { cuerpo: "gemini-embedding-001" };
    assert.equal(
      await cualModeloUsaElCorpus(),
      "gemini-embedding-001",
      "se apuntó un fallo: la instancia quedó vectorizando en el espacio equivocado"
    );
  });
});
