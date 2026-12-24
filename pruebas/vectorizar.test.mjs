// ===========================================================================
//  LA VECTORIZACIÓN: EL PARTIDO EN TRAMOS Y LA RUTA QUE ESCRIBE
//
//  Esta es la única ruta del sitio que ESCRIBE en el corpus, así que es la
//  que más tests merece. Varios de los de acá no comprueban que algo funcione
//  sino que algo NO pase.
// ===========================================================================

import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  CLAVE_DE_GEMINI_FALSA,
  guion,
  levantar,
  limpiarGuion,
  peticiones,
  postJson,
  get,
  vectorFalso,
} from "./servidores_falsos.mjs";

import {
  LARGO_DE_CHUNK,
  SOLAPE,
  cuantosTramos,
  partirEnChunks,
  tramosConIndice,
} from "../app/lib/tramos.js";

// ===========================================================================
describe("partir en tramos", () => {
  test("un texto corto es un solo tramo, igual al original", () => {
    assert.deepEqual(partirEnChunks("שלום וברכה"), ["שלום וברכה"]);
    assert.equal(cuantosTramos("שלום וברכה"), 1);
  });

  test("un texto vacío no da ningún tramo", () => {
    for (const vacio of ["", "   ", "\n\n", null, undefined]) {
      assert.deepEqual(partirEnChunks(vacio), []);
      assert.equal(cuantosTramos(vacio), 0);
    }
  });

  test("el solape es de verdad: el final de un tramo está al principio del siguiente", () => {
    // Sin solape, una idea que cae justo en el corte queda partida y ninguna
    // de las dos mitades la contiene entera.
    const texto = "x".repeat(3000) + "FRASE-QUE-NO-SE-PUEDE-PARTIR" + "y".repeat(500);
    const tramos = partirEnChunks(texto);
    for (let i = 1; i < tramos.length; i++) {
      const colaAnterior = tramos[i - 1].slice(-SOLAPE);
      assert.equal(
        tramos[i].slice(0, SOLAPE),
        colaAnterior,
        `el tramo ${i} no empieza donde termina el ${i - 1}`
      );
    }
  });

  test("no se pierde ni una letra: juntando los tramos sale el texto entero", () => {
    // Lo más importante. Un partido que se come un pedazo deja esa parte de
    // la carta fuera de la búsqueda para siempre, y no se nota nunca.
    const texto = Array.from({ length: 5000 }, (_, i) => String.fromCharCode(1488 + (i % 22))).join("");
    const tramos = partirEnChunks(texto);
    let rearmado = tramos[0];
    for (let i = 1; i < tramos.length; i++) rearmado += tramos[i].slice(SOLAPE);
    assert.equal(rearmado, texto);
  });

  test("cada tramo entra en el largo máximo", () => {
    const texto = "א".repeat(12000);
    for (const t of partirEnChunks(texto)) {
      assert.ok(t.length <= LARGO_DE_CHUNK, `un tramo mide ${t.length}`);
    }
  });

  test("`cuantosTramos` coincide con los que salen de verdad", () => {
    // Si no coincidieran, la estimación de tiempo de la página mentiría.
    for (const largo of [1, 100, 1499, 1500, 1501, 2600, 2601, 5000, 12345]) {
      const texto = "א".repeat(largo);
      assert.equal(
        cuantosTramos(texto),
        partirEnChunks(texto).length,
        `con ${largo} caracteres`
      );
    }
  });

  test("el bucle termina aunque le pasen un solape absurdo", () => {
    // Con solape >= largo, el cursor no avanzaría y el bucle no terminaría
    // nunca. Es el tipo de error que cuelga un servidor entero.
    const texto = "א".repeat(5000);
    assert.ok(partirEnChunks(texto, 100, 100).length > 0);
    assert.ok(partirEnChunks(texto, 100, 500).length > 0);
  });

  test("los tramos salen numerados desde cero y en orden", () => {
    const t = tramosConIndice("א".repeat(4000));
    assert.deepEqual(
      t.map((x) => x.idx),
      t.map((_, i) => i)
    );
  });
});

// ===========================================================================
let cerrar;
let vectorizar, avance, servicios;

before(async () => {
  cerrar = await levantar();
  process.env.CLAVE_DE_TAREAS = "una-clave-larga-de-prueba-123456";
  const mod = await import("../app/api/vectorizar/route.js");
  vectorizar = mod.POST;
  avance = mod.GET;
  servicios = await import("../app/lib/servicios.js");
});

after(async () => {
  await cerrar();
});

const CLAVE = "una-clave-larga-de-prueba-123456";
const conClave = { "x-clave-de-tareas": CLAVE };
const TEXTO = "אבג דהו זחט ישכ למנ";

beforeEach(() => {
  limpiarGuion();
  servicios.olvidarModelos();
  process.env.CLAVE_DE_TAREAS = CLAVE;
  guion.rpc.avance_de_vectores = { cuerpo: { faltan: 10, viejos: 2, con_hebreo: 100 } };
  guion.rpc.vectores_pendientes = {
    cuerpo: [{ carta_id: "igrot_1", texto: TEXTO, motivo: "falta" }],
  };
  guion.rpc.guardar_chunks_de_carta = { cuerpo: 1 };
});

// ===========================================================================
describe("la puerta de la ruta", () => {
  test("SIN la variable puesta, la ruta no existe", async () => {
    // Mientras no pongas `CLAVE_DE_TAREAS` en Vercel, esta ruta es como si no
    // estuviera en el repositorio. Un 404 tampoco le cuenta a nadie que acá
    // hay algo protegido.
    delete process.env.CLAVE_DE_TAREAS;
    const r = await vectorizar(postJson("/api/vectorizar", { lote: 1 }));
    assert.equal(r.status, 404);
    const g = await avance(get("/api/vectorizar"));
    assert.equal(g.status, 404);
  });

  test("una clave corta no habilita nada", async () => {
    // Una clave de seis letras es peor que ninguna: da sensación de cerrado.
    process.env.CLAVE_DE_TAREAS = "corta";
    const r = await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave));
    assert.equal(r.status, 404);
  });

  test("sin la cabecera, 401", async () => {
    const r = await vectorizar(postJson("/api/vectorizar", { lote: 1 }));
    assert.equal(r.status, 401);
  });

  test("con la clave equivocada, 401 y no se toca nada", async () => {
    for (const mala of ["otra-clave-larga-de-prueba-9999", "", "una-clave-larga-de-prueba-12345"]) {
      const r = await vectorizar(
        postJson("/api/vectorizar", { lote: 1 }, { "x-clave-de-tareas": mala })
      );
      assert.equal(r.status, 401, `pasó con "${mala}"`);
    }
    assert.equal(peticiones.length, 0, "no tendría que haber llamado a nadie");
  });

  test("con la clave correcta, trabaja", async () => {
    const r = await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave));
    assert.equal(r.status, 200);
    assert.equal((await r.json()).hechas, 1);
  });
});

// ===========================================================================
describe("vectorizar de verdad", () => {
  test("parte, vectoriza y guarda", async () => {
    let guardado;
    guion.rpc.guardar_chunks_de_carta = ({ cuerpo }) => {
      guardado = cuerpo;
      return { cuerpo: 1 };
    };
    const r = await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave));
    const d = await r.json();
    assert.equal(d.hechas, 1);
    assert.equal(guardado.p_carta_id, "igrot_1");
    assert.equal(guardado.p_idioma, "he");
    assert.equal(guardado.p_chunks.length, 1);
    assert.equal(guardado.p_chunks[0].texto, TEXTO);
    assert.equal(guardado.p_chunks[0].embedding.length, 1536);
    assert.equal(guardado.p_chunks[0].idx, 0);
  });

  test("una carta larga va en varios tramos, todos con su vector", async () => {
    let guardado;
    guion.rpc.vectores_pendientes = {
      cuerpo: [{ carta_id: "igrot_9", texto: "א".repeat(4000), motivo: "falta" }],
    };
    guion.rpc.guardar_chunks_de_carta = ({ cuerpo }) => {
      guardado = cuerpo;
      return { cuerpo: cuerpo.p_chunks.length };
    };
    await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave));
    assert.ok(guardado.p_chunks.length >= 3, `salieron ${guardado.p_chunks.length} tramos`);
    for (const c of guardado.p_chunks) assert.equal(c.embedding.length, 1536);
  });

  test("cuando no queda nada pendiente, avisa que terminó", async () => {
    guion.rpc.vectores_pendientes = { cuerpo: [] };
    const d = await (await vectorizar(postJson("/api/vectorizar", {}, conClave))).json();
    assert.equal(d.terminado, true);
    assert.equal(d.hechas, 0);
  });

  test("el lote se recorta: no se pueden pedir mil cartas de una", async () => {
    let pedido;
    guion.rpc.vectores_pendientes = ({ cuerpo }) => {
      pedido = cuerpo;
      return { cuerpo: [] };
    };
    // El tope es 24: con cuatro cartas superpuestas son seis esperas, que
    // entran en los 60 segundos que da Vercel. Pedir cien no entraría.
    await vectorizar(postJson("/api/vectorizar", { lote: 100000 }, conClave));
    assert.equal(pedido.p_cantidad, 24);
    await vectorizar(postJson("/api/vectorizar", { lote: "muchas" }, conClave));
    assert.equal(pedido.p_cantidad, 6);
  });

  test("si la base RECHAZA los tramos, se informa y no se cuenta como hecha", async () => {
    guion.rpc.guardar_chunks_de_carta = { cuerpo: 0 };
    const d = await (await vectorizar(postJson("/api/vectorizar", {}, conClave))).json();
    assert.equal(d.hechas, 0);
    assert.match(d.problemas.join(" "), /rechazó/);
  });

  test("una carta que falla no corta la tanda", async () => {
    let n = 0;
    guion.rpc.vectores_pendientes = {
      cuerpo: [
        { carta_id: "mala", texto: TEXTO, motivo: "falta" },
        { carta_id: "buena", texto: TEXTO, motivo: "falta" },
      ],
    };
    guion.embed = () => {
      n++;
      if (n === 1) return { estado: 500, cuerpo: { error: "ups" } };
      return { cuerpo: { embedding: { values: vectorFalso() } } };
    };
    const d = await (await vectorizar(postJson("/api/vectorizar", { lote: 2 }, conClave))).json();
    assert.equal(d.hechas, 1, "la segunda tendría que haberse hecho igual");
    assert.match(d.problemas.join(" "), /mala/);
  });

  test("si Gemini dice «pará», pide una pausa en vez de abandonar", async () => {
    // La versión anterior cortaba el trabajo entero ante un 429. En una tarea
    // de once mil tramos un 429 es casi seguro, así que eso significaba
    // volver a la computadora a reiniciarla a mano cada tanto.
    guion.rpc.vectores_pendientes = {
      cuerpo: Array.from({ length: 24 }, (_, i) => ({
        carta_id: `c${i}`,
        texto: TEXTO,
        motivo: "falta",
      })),
    };
    guion.embed = { estado: 429, cuerpo: { error: "RESOURCE_EXHAUSTED" } };
    const d = await (await vectorizar(postJson("/api/vectorizar", { lote: 24 }, conClave))).json();
    assert.equal(d.hechas, 0);
    assert.ok(d.esperarMs > 0, "tendría que pedir una espera");
    // Con las cartas superpuestas, un 429 ya no puede cortar en seco: las que
    // estaban en vuelo terminan. Pero NO se empiezan más. De veinticuatro,
    // sólo pueden fallar las pocas que ya estaban en el aire.
    assert.ok(
      d.problemas.length <= 5,
      `fallaron ${d.problemas.length} de 24: después del primer 429 no tendrían que empezar más`
    );
  });

  test("encuentra los modelos de embeddings aunque estén en la SEGUNDA página", async () => {
    // ESTE ES EL ERROR QUE DEJÓ A ARIEL SIN PODER VECTORIZAR, Y QUE MIS
    // TESTS NO VEÍAN.
    //
    // `GET /models` viene paginado: de a 50 por omisión, con un
    // `nextPageToken` para el resto. Yo leía sólo la primera página. Durante
    // meses anduvo porque los de embeddings entraban ahí. Google fue
    // sumando modelos y en algún momento quedaron en la segunda, y el sitio
    // empezó a decir «sin modelos de embeddings» con los modelos ahí
    // delante. Mis servidores de mentira contestaban todo en una sola
    // página, así que los tests seguían en verde.
    //
    // Acá el de embeddings queda ÚLTIMO y las páginas son de a dos.
    guion.todosLosModelos = {
      models: [
        { name: "models/gemini-9.9-flash-lite", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-9.9-flash", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-9.9-pro", supportedGenerationMethods: ["generateContent"] },
        { name: "models/imagen-nuevo", supportedGenerationMethods: ["predict"] },
        { name: "models/veo-nuevo", supportedGenerationMethods: ["predict"] },
        { name: "models/gemini-embedding-001", supportedGenerationMethods: ["embedContent"] },
      ],
    };
    guion.modelosPorPagina = 2;

    const d = await (await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave))).json();
    assert.equal(d.hechas, 1, "tendría que haber encontrado el modelo de la página 3");
    assert.deepEqual(d.problemas, []);
  });

  test("si la lista NO trae ningún modelo de embeddings, usa los conocidos por nombre", async () => {
    // El paracaídas. Que la lista venga rara no tiene por qué dejar el
    // trabajo parado: los nombres de los modelos de embeddings los sabemos.
    guion.modelos = {
      cuerpo: {
        models: [
          { name: "models/gemini-9.9-flash", supportedGenerationMethods: ["generateContent"] },
        ],
      },
    };
    const d = await (await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave))).json();
    assert.equal(d.hechas, 1, "tendría que haber vectorizado igual");
  });

  test("una lista SIN embeddings no se guarda en memoria", async () => {
    // EL `||` QUE IBA `&&`, Y QUE ERA LO QUE HACÍA QUE EL PROBLEMA DURARA.
    //
    // La condición para guardar la lista en memoria decía
    // `if (embeddings.length || texto.length)`, con el comentario «no
    // guardar una lista vacía». Pero con los de texto presentes y los de
    // embeddings ausentes la condición daba verdadero y se guardaba igual:
    // esa copia del servidor quedaba rota mientras viviera. Por eso las doce
    // cartas de cada tanda fallaban todas en el mismo segundo.
    //
    // Acá la primera llamada recibe una lista sin embeddings y la segunda
    // una buena. Si se hubiera guardado la mala, la segunda fallaría igual.
    const { olvidarModelos } = servicios;
    olvidarModelos();
    guion.modelos = {
      cuerpo: {
        models: [
          { name: "models/gemini-9.9-flash", supportedGenerationMethods: ["generateContent"] },
        ],
      },
    };
    // El paracaídas la salva, pero lo que importa es que NO quede guardada.
    await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave));

    guion.modelos = null; // ahora la lista buena
    const d = await (await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave))).json();
    assert.equal(d.hechas, 1);
    // y se volvió a preguntar, en vez de usar la mala guardada
    const listados = peticiones.filter((p) => p.quien === "gemini" && p.url.includes("/models"));
    assert.ok(listados.length >= 2, `sólo preguntó la lista ${listados.length} vez/veces`);
  });

  test("distingue «fuiste muy rápido» de «se acabó la cuota del día»", async () => {
    // LOS DOS LLEGAN COMO 429 Y SON COSAS MUY DISTINTAS.
    //
    //   · por minuto → se espera un minuto y el trabajo sigue.
    //   · por día    → esperar NO sirve. La cuota vuelve cuando Google la
    //                  renueva, no en sesenta segundos.
    //
    // Mi código tiraba el cuerpo del error y se quedaba con «HTTP 429», así
    // que trataba a las dos igual. En la corrida de verdad, la pausa de un
    // minuto se repitió contra las mismas tres cartas sin avanzar ninguna.
    // Estos son los cuerpos que manda Google.
    const violacion = (quotaId) => ({
      estado: 429,
      cuerpo: {
        error: {
          code: 429,
          message: "You exceeded your current quota",
          details: [
            {
              "@type": "type.googleapis.com/google.rpc.QuotaFailure",
              violations: [
                {
                  quotaMetric: "generativelanguage.googleapis.com/embed_content_requests",
                  quotaId,
                },
              ],
            },
          ],
        },
      },
    });

    guion.embed = violacion("EmbedContentRequestsPerDayPerProjectPerModel-FreeTier");
    let d = await (await vectorizar(postJson("/api/vectorizar", { lote: 3 }, conClave))).json();
    assert.equal(d.cuotaDelDia, true, "tendría que reconocer la cuota diaria");
    assert.equal(d.esperarMs, 0, "y NO pedir una pausa que no va a servir");
    assert.match(d.problemas.join(" "), /cuota DEL DÍA/);

    servicios.olvidarModelos();
    guion.embed = violacion("EmbedContentRequestsPerMinutePerProjectPerModel-FreeTier");
    d = await (await vectorizar(postJson("/api/vectorizar", { lote: 3 }, conClave))).json();
    assert.ok(!d.cuotaDelDia, "esta no es la diaria");
    assert.ok(d.esperarMs > 0, "y esta sí merece una pausa");
  });

  test("un 429 sin motivo reconocible cae del lado seguro: pausa, no abandono", async () => {
    // Si Google cambia el texto de su respuesta, lo peor que puede pasar es
    // esperar un minuto de más. Lo contrario —dar por agotado el día cuando
    // no lo está— cortaría el trabajo por nada.
    guion.embed = { estado: 429, cuerpo: { error: "algo" } };
    const d = await (await vectorizar(postJson("/api/vectorizar", { lote: 3 }, conClave))).json();
    assert.ok(!d.cuotaDelDia);
    assert.ok(d.esperarMs > 0);
  });

  test("LAS CARTAS SE SUPERPONEN: doce no tardan doce veces lo que una", async () => {
  // ESTE TEST EXISTE POR UN ERROR QUE MIS PROPIOS TESTS NO VIERON.
  //
  // La primera versión paralelizaba los TRAMOS de cada carta y procesaba las
  // cartas una tras otra. Como la carta mediana del corpus tiene un solo
  // tramo, eso no paralelizaba nada: doce cartas eran doce esperas seguidas.
  // En la corrida real de Ariel, seis cartas tardaron veintitrés segundos y
  // el trabajo entero daba once horas.
  //
  // Mis tests no lo vieron porque el Gemini de mentira contestaba al
  // instante, y doce esperas de cero siguen siendo cero. Por eso este test
  // le pone DEMORA de verdad y mide el reloj: es la única forma de que una
  // prueba note la diferencia entre esperar en fila y esperar junto.
  const DEMORA = 300;
  const CUANTAS = 12;
  guion.rpc.vectores_pendientes = {
    cuerpo: Array.from({ length: CUANTAS }, (_, i) => ({
      carta_id: `c${i}`,
      texto: TEXTO,
      motivo: "falta",
    })),
  };
  guion.embed = { demora: DEMORA, cuerpo: { embedding: { values: vectorFalso() } } };

  const empezo = Date.now();
  const d = await (await vectorizar(postJson("/api/vectorizar", { lote: CUANTAS }, conClave))).json();
  const tardo = Date.now() - empezo;

  assert.equal(d.hechas, CUANTAS, "tendrían que haberse hecho las doce");
  // En fila serían 12 × 300 = 3.600 ms. Superpuestas de a cuatro, unos 900.
  // El techo deja aire para la máquina de pruebas, pero no tanto como para
  // que pase una versión en fila.
  assert.ok(
    tardo < DEMORA * CUANTAS * 0.6,
    `tardó ${tardo} ms; en fila serían ~${DEMORA * CUANTAS} y superpuestas ~${DEMORA * 3}`
  );
});

test("una carta larguísima entra igual: es la primera y se lleva todo el presupuesto", async () => {
    // LA CARTA MÁS LARGA DEL CORPUS TIENE 34.529 CARACTERES: 26 tramos. Con
    // la regla anterior podía no entrar nunca, porque siempre había otra
    // adelante comiéndose el tiempo. Y como las pendientes se piden siempre
    // en el mismo orden, volvía a salir primera en cada tanda: el trabajo
    // entero se habría trabado ahí sin que nada pareciera roto.
    let guardado;
    guion.rpc.vectores_pendientes = {
      cuerpo: [{ carta_id: "la-larga", texto: "א".repeat(34529), motivo: "falta" }],
    };
    guion.rpc.guardar_chunks_de_carta = ({ cuerpo }) => {
      guardado = cuerpo;
      return { cuerpo: cuerpo.p_chunks.length };
    };
    const d = await (await vectorizar(postJson("/api/vectorizar", { lote: 3 }, conClave))).json();
    assert.equal(d.hechas, 1, "la carta larga tiene que entrar");
    // El número lo calcula `cuantosTramos`, que ya tiene su propio test
    // comprobando que coincide con los tramos que salen de verdad. Escribirlo
    // a mano acá fue mi primer intento y puse 26: son 27.
    assert.equal(
      guardado.p_chunks.length,
      cuantosTramos("א".repeat(34529)),
      `salieron ${guardado?.p_chunks?.length} tramos`
    );
    for (const c of guardado.p_chunks) assert.equal(c.embedding.length, 1536);
  });

  test("si una carta no completa todos sus tramos, se informa por nombre", async () => {
    // Para que una carta que falla siempre se vea en el registro, en vez de
    // trabar el trabajo en silencio.
    let n = 0;
    guion.rpc.vectores_pendientes = {
      cuerpo: [{ carta_id: "problematica", texto: "א".repeat(6000), motivo: "falta" }],
    };
    guion.embed = () => {
      n++;
      if (n >= 3) return { estado: 500, cuerpo: { error: "se cayó" } };
      return { cuerpo: { embedding: { values: vectorFalso() } } };
    };
    const d = await (await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave))).json();
    assert.equal(d.hechas, 0);
    assert.match(d.problemas.join(" "), /problematica/);
  });

  test("devuelve el avance para la barra", async () => {
    const d = await (await vectorizar(postJson("/api/vectorizar", {}, conClave))).json();
    assert.equal(d.avance.faltan, 10);
    assert.equal(d.avance.viejos, 2);
  });

  test("GET devuelve el avance sin tocar nada", async () => {
    const d = await (await avance(get("/api/vectorizar", conClave))).json();
    assert.equal(d.avance.faltan, 10);
    const escrituras = peticiones.filter((p) => p.url.includes("guardar_chunks"));
    assert.deepEqual(escrituras, []);
  });
});

// ===========================================================================
describe("lo que NO tiene que pasar", () => {
  test("vectorizar NO se come la cuota diaria de búsquedas", async () => {
    // EL ERROR CARO. Si esta ruta pasara por `consumirCuota("buscar")`,
    // vectorizar seis mil cartas dejaría al sitio sin búsqueda por
    // significado para todo el mundo durante días, y se habría descubierto a
    // mitad de la primera corrida con el sitio ya degradado.
    let cuotasPedidas = 0;
    guion.rpc.consumir_cuota = () => {
      cuotasPedidas++;
      return { cuerpo: true };
    };
    guion.rpc.consumir_cuota_por_visitante = () => {
      cuotasPedidas++;
      return { cuerpo: true };
    };
    await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave));
    assert.equal(cuotasPedidas, 0, "la vectorización no tiene que tocar los techos de las visitas");
  });

  test("nunca guarda media carta", async () => {
    // Si se corta a mitad de una carta larga y se guardara lo hecho, esa
    // carta dejaría de estar pendiente y nadie se enteraría nunca de que le
    // falta la otra mitad. Acá se fuerza a que el embebido falle en el tercer
    // tramo y se comprueba que NO se llamó a guardar.
    let n = 0;
    guion.rpc.vectores_pendientes = {
      cuerpo: [{ carta_id: "larga", texto: "א".repeat(6000), motivo: "falta" }],
    };
    guion.embed = () => {
      n++;
      if (n >= 3) return { estado: 500, cuerpo: { error: "se cayó" } };
      return { cuerpo: { embedding: { values: vectorFalso() } } };
    };
    let guardo = false;
    guion.rpc.guardar_chunks_de_carta = () => {
      guardo = true;
      return { cuerpo: 1 };
    };
    const d = await (await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave))).json();
    assert.equal(guardo, false, "no tenía que guardar una carta a medio vectorizar");
    assert.equal(d.hechas, 0);
  });

  test("la clave de tareas no sale en ninguna respuesta", async () => {
    guion.rpc.vectores_pendientes = { estado: 500, cuerpo: { message: "ups" } };
    const r = await vectorizar(postJson("/api/vectorizar", {}, conClave));
    const texto = await r.text();
    assert.ok(!texto.includes(CLAVE), texto);
  });

  test("la clave de Gemini tampoco", async () => {
    guion.embed = { crudo: `error con key=${CLAVE_DE_GEMINI_FALSA}` };
    const r = await vectorizar(postJson("/api/vectorizar", {}, conClave));
    const texto = await r.text();
    assert.ok(!texto.includes(CLAVE_DE_GEMINI_FALSA), texto);
    assert.ok(!texto.includes("AIzaSy"), texto);
  });

  test("un cuerpo hostil no devuelve 500", async () => {
    for (const malo of ["null", "[]", '"x"', "{roto", "", '{"lote":{"a":1}}', '{"lote":-5}']) {
      const r = await vectorizar(postJson("/api/vectorizar", malo, conClave));
      assert.notEqual(r.status, 500, `con ${malo}`);
      await assert.doesNotReject(() => r.clone().json());
    }
  });

  test("sólo escribe por la función de la base, nunca la tabla directo", async () => {
    await vectorizar(postJson("/api/vectorizar", {}, conClave));
    const directas = peticiones.filter(
      (p) => p.quien === "base" && p.metodo === "POST" && !p.url.includes("/rpc/")
    );
    assert.deepEqual(directas, [], "alguien escribió `chunks` sin pasar por la función");
  });
});

// ===========================================================================
//  LOS VECTORES DEL CASTELLANO
//
//  La búsqueda del sitio compara la pregunta de quien busca contra el tramo
//  en castellano: el resumen de la carta más su lista de temas. Hasta el
//  25/12 esos tramos los había calculado Colab UNA sola vez, y el sitio no
//  sabía rehacerlos. Mientras tanto cambiaron 854 resúmenes y los temas de
//  3.497 cartas: más de cuatro mil cartas se encontraban por un texto que ya
//  no las describe.
// ===========================================================================
describe("vectorizar el castellano", () => {
  const TRAMOS_ES = [
    { idx: 0, texto: "El Rebe le escribe a un jasid. Temas: estudio de Torá." },
    { idx: 1, texto: "Resumen del segundo pedazo de la carta fusionada." },
  ];

  beforeEach(() => {
    guion.rpc.vectores_en_castellano_pendientes = {
      cuerpo: [{ carta_id: "igrot_1", tramos: TRAMOS_ES, motivo: "viejo" }],
    };
  });

  test("con idioma `es` pregunta por el castellano, no por el hebreo", async () => {
    await vectorizar(postJson("/api/vectorizar", { idioma: "es" }, conClave));
    const pedidos = peticiones.filter((p) => p.url.includes("/rpc/"));
    assert.ok(
      pedidos.some((p) => p.url.includes("vectores_en_castellano_pendientes")),
      "no llamó a la función del castellano"
    );
    assert.ok(
      !pedidos.some((p) => p.url.includes("rpc/vectores_pendientes")),
      "además pidió las del hebreo, y eso gastaría cuota al pedo"
    );
  });

  test("guarda con idioma `es`, no sobre los tramos hebreos", async () => {
    // Si guardara con «he» BORRARÍA los vectores del hebreo de esa carta y
    // los reemplazaría por el resumen en castellano. Sería la peor forma de
    // romper la búsqueda: silenciosa y carta por carta.
    let guardado = null;
    guion.rpc.guardar_chunks_de_carta = ({ cuerpo }) => {
      guardado = cuerpo;
      return { cuerpo: cuerpo.p_chunks.length };
    };
    await vectorizar(postJson("/api/vectorizar", { idioma: "es" }, conClave));
    assert.equal(guardado?.p_idioma, "es");
  });

  test("usa los tramos que arma la base y no parte el texto por su cuenta", async () => {
    // El texto del tramo en castellano tiene que venir de la base. Si esta
    // ruta lo armara, podría meter en el corpus una frase que nadie escribió.
    let guardado = null;
    guion.rpc.guardar_chunks_de_carta = ({ cuerpo }) => {
      guardado = cuerpo;
      return { cuerpo: cuerpo.p_chunks.length };
    };
    await vectorizar(postJson("/api/vectorizar", { idioma: "es" }, conClave));
    assert.equal(guardado.p_chunks.length, 2, "tiene que mandar los dos tramos");
    assert.deepEqual(
      guardado.p_chunks.map((c) => c.texto),
      TRAMOS_ES.map((t) => t.texto)
    );
    assert.deepEqual(guardado.p_chunks.map((c) => c.idx), [0, 1]);
  });

  test("los tramos de más de las cartas fusionadas no se pierden", async () => {
    // Las 300 cartas que se fusionaron tienen, además del resumen de la carta
    // entera, el de cada pedazo. Describen partes distintas y ayudan a
    // encontrarla. Como guardar REEMPLAZA todos los tramos de ese idioma, si
    // se mandara sólo el tramo 0 los otros desaparecerían para siempre.
    let guardado = null;
    guion.rpc.guardar_chunks_de_carta = ({ cuerpo }) => {
      guardado = cuerpo;
      return { cuerpo: cuerpo.p_chunks.length };
    };
    await vectorizar(postJson("/api/vectorizar", { idioma: "es" }, conClave));
    assert.ok(
      guardado.p_chunks.some((c) => c.texto.includes("segundo pedazo")),
      "se perdió el resumen del pedazo"
    );
  });

  test("un tramo vacío que venga de la base no rompe nada", async () => {
    guion.rpc.vectores_en_castellano_pendientes = {
      cuerpo: [{ carta_id: "igrot_1", tramos: [{ idx: 0, texto: "   " }], motivo: "viejo" }],
    };
    const r = await vectorizar(postJson("/api/vectorizar", { idioma: "es" }, conClave));
    assert.notEqual(r.status, 500);
    const d = await r.json();
    assert.equal(d.hechas, 0);
  });

  test("sin idioma sigue haciendo hebreo, como siempre", async () => {
    // Que no se cambie el comportamiento de lo que ya andaba.
    await vectorizar(postJson("/api/vectorizar", {}, conClave));
    const pedidos = peticiones.filter((p) => p.url.includes("/rpc/"));
    assert.ok(pedidos.some((p) => p.url.includes("rpc/vectores_pendientes")));
  });

  test("un idioma inventado cae en hebreo, no en un 500", async () => {
    for (const malo of ["fr", "", 7, null, ["es"], { a: 1 }]) {
      const r = await vectorizar(postJson("/api/vectorizar", { idioma: malo }, conClave));
      assert.notEqual(r.status, 500, `con ${JSON.stringify(malo)}`);
    }
  });
});

// ===========================================================================
//  LA CLAVE CON ESPACIOS PEGADOS
//
//  Pasó de verdad: Ariel copió el valor desde el panel de Vercel, lo pegó, y
//  el sitio le dijo «la clave no es la correcta». La clave ERA la correcta;
//  venía con un espacio o un renglón en blanco al final, y como la
//  comparación exige que las dos midan igual, se rechazaba sin que nada
//  explicara por qué.
// ===========================================================================
describe("la clave copiada y pegada", () => {
  test("un espacio o un renglón de más no la invalidan", async () => {
    for (const sucia of [` ${CLAVE}`, `${CLAVE} `, `\n${CLAVE}\n`, `  ${CLAVE}\t`, `${CLAVE}\r\n`]) {
      const r = await vectorizar(
        postJson("/api/vectorizar", { lote: 1 }, { "x-clave-de-tareas": sucia })
      );
      assert.notEqual(r.status, 401, `rechazó la clave con [${JSON.stringify(sucia)}]`);
    }
  });

  test("la variable de Vercel con espacios tampoco rompe nada", async () => {
    // Al pegarla en Vercel también se cuela un renglón al final.
    process.env.CLAVE_DE_TAREAS = `${CLAVE}\n`;
    const r = await vectorizar(postJson("/api/vectorizar", { lote: 1 }, conClave));
    assert.notEqual(r.status, 401);
    process.env.CLAVE_DE_TAREAS = CLAVE;
  });

  test("una clave de verdad distinta SIGUE siendo rechazada", async () => {
    // Que el arreglo de arriba no afloje el portero.
    const r = await vectorizar(
      postJson("/api/vectorizar", { lote: 1 }, { "x-clave-de-tareas": "otra-clave-larga-123456789" })
    );
    assert.equal(r.status, 401);
  });

  test("el 401 trae una pista que distingue los dos errores típicos", async () => {
    const corta = await vectorizar(
      postJson("/api/vectorizar", { lote: 1 }, { "x-clave-de-tareas": CLAVE + "x" })
    );
    const d1 = await corta.json();
    assert.match(d1.pista, /otro largo/i);

    // Misma cantidad de letras, distinta clave: el otro diagnóstico.
    const igualLargo = CLAVE.slice(0, -1) + (CLAVE.endsWith("z") ? "y" : "z");
    assert.equal(igualLargo.length, CLAVE.length);
    const otra = await vectorizar(
      postJson("/api/vectorizar", { lote: 1 }, { "x-clave-de-tareas": igualLargo })
    );
    const d2 = await otra.json();
    assert.match(d2.pista, /mide lo mismo/i);
  });

  test("la pista NO deja escapar la clave ni cuánto mide", async () => {
    // Lo único que se admite decir es SI coincide el largo, nunca el número.
    const r = await vectorizar(
      postJson("/api/vectorizar", { lote: 1 }, { "x-clave-de-tareas": "corta" })
    );
    const texto = await r.text();
    assert.ok(!texto.includes(CLAVE), texto);
    assert.ok(!texto.includes(String(CLAVE.length)), "la pista dice cuánto mide la clave");
  });
});
