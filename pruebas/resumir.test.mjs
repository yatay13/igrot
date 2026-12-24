// ===========================================================================
//  LA RUTA QUE ESCRIBE LOS RESÚMENES Y LOS TEMAS QUE FALTAN
//
//  Es la segunda ruta del sitio que ESCRIBE en el corpus (la otra es
//  `/api/vectorizar`), así que lleva los mismos cercos y acá se prueban:
//  el portero de la clave, el vocabulario cerrado de temas, y qué hace
//  cuando Gemini contesta cualquier cosa o se queda sin cuota.
// ===========================================================================

import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { get, guion, levantar, limpiarGuion, postJson, peticiones } from "./servidores_falsos.mjs";

let cerrar;
let resumir, avance, servicios;

before(async () => {
  cerrar = await levantar();
  process.env.CLAVE_DE_TAREAS = "una-clave-larga-de-prueba-123456";
  process.env.GEMINI_API_KEY = "clave-de-mentira";
  process.env.RESUMIR_RITMO_MS = "1";
  const mod = await import("../app/api/resumir/route.js");
  resumir = mod.POST;
  avance = mod.GET;
  servicios = await import("../app/lib/servicios.js");
});

after(async () => {
  await cerrar();
});

const CLAVE = "una-clave-larga-de-prueba-123456";
const conClave = { "x-clave-de-tareas": CLAVE };
const TEXTO = "ב\"ה, ד' תשרי, תשט\"ז ברוקלין. שלום וברכה! במענה על מכתבו.";

/** Lo que contestaría Gemini: un JSON con resumen y temas. */
const respuesta = (obj) => ({
  cuerpo: { candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } } ] },
});

beforeEach(() => {
  limpiarGuion();
  servicios.olvidarModelos();
  process.env.CLAVE_DE_TAREAS = CLAVE;
  process.env.GEMINI_API_KEY = "clave-de-mentira";

  guion.rpc.avance_de_resumenes = {
    cuerpo: { sin_resumen: 201, sin_temas: 523, pendientes: 523, total: 13537 },
  };
  guion.rpc.resumenes_pendientes = {
    cuerpo: [{ id: "igrot_12::1", texto: TEXTO, le_falta_resumen: true, le_faltan_temas: true }],
  };
  guion.rpc.guardar_resumen_de_carta = {
    cuerpo: [{ guardado: true, temas_aceptados: ["estudio de Torá"], temas_rechazados: [] }],
  };
  guion.tablas.vocabulario_de_temas = {
    cuerpo: [{ tema: "estudio de Torá" }, { tema: "educación de los hijos" }],
  };
  guion.generar = respuesta({ resumen: "x".repeat(60), temas: ["estudio de Torá"] });
});

// ===========================================================================
describe("la puerta", () => {
  test("SIN la variable puesta, la ruta no existe", async () => {
    delete process.env.CLAVE_DE_TAREAS;
    const r = await resumir(postJson("/api/resumir", { lote: 1 }));
    assert.equal(r.status, 404);
    const g = await avance(get("/api/resumir"));
    assert.equal(g.status, 404);
  });

  test("con la clave corta tampoco existe", async () => {
    process.env.CLAVE_DE_TAREAS = "corta";
    const r = await resumir(postJson("/api/resumir", { lote: 1 }));
    assert.equal(r.status, 404);
  });

  test("sin la cabecera, o con la clave mal, es 401", async () => {
    for (const mala of [undefined, "", "otra-clave-larga-de-prueba-99999"]) {
      const cab = mala === undefined ? {} : { "x-clave-de-tareas": mala };
      const r = await resumir(postJson("/api/resumir", { lote: 1 }, cab));
      assert.equal(r.status, 401, `con ${JSON.stringify(mala)}`);
    }
  });

  test("con la clave bien, trabaja", async () => {
    const r = await resumir(postJson("/api/resumir", { lote: 1 }, conClave));
    assert.equal(r.status, 200);
    assert.equal((await r.json()).hechas, 1);
  });

  test("no manda la clave de tareas a Gemini ni a la base", async () => {
    await resumir(postJson("/api/resumir", { lote: 1 }, conClave));
    for (const p of peticiones) {
      assert.ok(
        !JSON.stringify(p.cabeceras || {}).includes(CLAVE),
        `la clave viajó a ${p.quien}`
      );
    }
  });
});

// ===========================================================================
describe("el vocabulario de temas es cerrado", () => {
  test("al modelo se le manda la lista de temas permitidos", async () => {
    await resumir(postJson("/api/resumir", { lote: 1 }, conClave));
    const aGemini = peticiones.find((p) => p.quien === "gemini" && p.metodo === "POST");
    assert.ok(aGemini, "tendría que haber llamado a Gemini");
    const prompt = JSON.stringify(aGemini.cuerpo);
    assert.ok(prompt.includes("estudio de Torá"), "falta el vocabulario en el pedido");
    assert.ok(/no inventes temas nuevos/i.test(prompt), "falta la orden de no inventar");
  });

  test("informa los temas que la base rechazó", async () => {
    guion.rpc.guardar_resumen_de_carta = {
      cuerpo: [{ guardado: true, temas_aceptados: [], temas_rechazados: ["tema inventado"] }],
    };
    const r = await resumir(postJson("/api/resumir", { lote: 1 }, conClave));
    assert.deepEqual((await r.json()).temasRechazados, ["tema inventado"]);
  });

  test("si a la carta sólo le falta el resumen, no le pide temas", async () => {
    guion.rpc.resumenes_pendientes = {
      cuerpo: [{ id: "igrot_12::1", texto: TEXTO, le_falta_resumen: true, le_faltan_temas: false }],
    };
    await resumir(postJson("/api/resumir", { lote: 1 }, conClave));
    const aLaBase = peticiones.filter((p) => p.url.includes("guardar_resumen_de_carta"));
    assert.equal(aLaBase.length, 1);
    assert.deepEqual(JSON.parse(aLaBase[0].cuerpo).p_temas, []);
  });
});

// ===========================================================================
describe("cuando Gemini contesta cualquier cosa", () => {
  test("rescata el JSON aunque venga envuelto en ```json", async () => {
    guion.generar = {
      cuerpo: {
        candidates: [
          {
            content: {
              parts: [
                {
                  text:
                    "```json\n" +
                    JSON.stringify({ resumen: "y".repeat(60), temas: ["estudio de Torá"] }) +
                    "\n```",
                },
              ],
            },
          },
        ],
      },
    };
    const r = await resumir(postJson("/api/resumir", { lote: 1 }, conClave));
    assert.equal((await r.json()).hechas, 1);
  });

  test("si no es JSON, no guarda nada y lo anota como problema", async () => {
    guion.generar = {
      cuerpo: { candidates: [{ content: { parts: [{ text: "perdón, no puedo" }] } }] },
    };
    const r = await resumir(postJson("/api/resumir", { lote: 1 }, conClave));
    const j = await r.json();
    assert.equal(j.hechas, 0);
    assert.equal(j.problemas.length, 1);
    assert.equal(peticiones.filter((p) => p.url.includes("guardar_resumen")).length, 0);
  });

  test("una carta que falla no arrastra a las demás", async () => {
    guion.rpc.resumenes_pendientes = {
      cuerpo: [
        { id: "a", texto: TEXTO, le_falta_resumen: true, le_faltan_temas: true },
        { id: "b", texto: TEXTO, le_falta_resumen: true, le_faltan_temas: true },
      ],
    };
    let n = 0;
    guion.generar = () => {
      n++;
      return n === 1
        ? { estado: 500, cuerpo: { error: "se cayó" } }
        : respuesta({ resumen: "z".repeat(60), temas: [] });
    };
    const r = await resumir(postJson("/api/resumir", { lote: 2 }, conClave));
    const j = await r.json();
    assert.ok(j.hechas >= 1, "la segunda tendría que haberse hecho igual");
  });
});

// ===========================================================================
describe("la cuota", () => {
  test("si Gemini dice 429, corta la tanda y lo avisa", async () => {
    guion.generar = { estado: 429, cuerpo: { error: { message: "RESOURCE_EXHAUSTED" } } };
    const r = await resumir(postJson("/api/resumir", { lote: 3 }, conClave));
    const j = await r.json();
    assert.equal(j.cuotaDelDia, true);
    assert.equal(j.terminado, false, "no está terminado: se quedó sin cuota");
  });

  test("sin cartas pendientes, dice que terminó", async () => {
    guion.rpc.resumenes_pendientes = { cuerpo: [] };
    guion.rpc.avance_de_resumenes = {
      cuerpo: { sin_resumen: 0, sin_temas: 0, pendientes: 0, total: 13537 },
    };
    const r = await resumir(postJson("/api/resumir", { lote: 6 }, conClave));
    const j = await r.json();
    assert.equal(j.terminado, true);
    assert.equal(j.hechas, 0);
  });
});

// ===========================================================================
describe("el avance", () => {
  test("devuelve lo que cuenta la base", async () => {
    const r = await avance(get("/api/resumir", conClave));
    assert.equal(r.status, 200);
    assert.equal((await r.json()).avance.pendientes, 523);
  });
});
