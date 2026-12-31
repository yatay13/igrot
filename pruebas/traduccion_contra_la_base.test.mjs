// =============================================================================
//  QUE LA TRADUCCIÓN NO CONTRADIGA A LA BASE
//
//  POR QUÉ EXISTE ESTE ARCHIVO.
//
//  `prompt_de_traduccion.test.mjs` vigila que las reglas de «no inventes»
//  sigan escritas en el pedido. Esto es el paso siguiente, y es distinto:
//  vigila que el modelo RECIBA LOS DATOS QUE LA BASE YA TIENE y que, si
//  igual los contradice, alguien se entere.
//
//  El razonamiento. El peor error que apareció al revisar las traducciones
//  guardadas fue una fecha inventada: el hebreo decía `ו' מר-חשון ה'תשט"ו`
//  (6 de Jeshván de 5715), el OCR lo había dejado ilegible, y la traducción
//  puso «18 de Iyar, 5718». Prohibirlo en el pedido ayuda, pero no ataca la
//  raíz: al modelo se le estaba pidiendo que descifrara un dato que la base
//  ya tenía bien parseado. Ahora se lo damos hecho.
//
//  Y como un pedido es una sugerencia y no una garantía, después se compara
//  lo que escribió contra la base. Si no coincide, se le dice qué está mal y
//  se le pide de nuevo una vez. Si a la segunda sigue igual, la respuesta
//  sale con `avisos` y la ruta lo anota en los registros: lo que no puede
//  pasar es que se trague en silencio, que es como esto llegó a la base.
//
//  Los tests de abajo prueban las dos mitades: la de prevención (el dato va
//  en el pedido) y la de detección (el control lo encuentra). El caso 1 es,
//  letra por letra, el error real que apareció en la base.
// =============================================================================

import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import {
  levantar,
  limpiarGuion,
  guion,
  peticiones,
  postJson,
  CARTA_HEBREA,


} from "./servidores_falsos.mjs";

const aquí = dirname(fileURLToPath(import.meta.url));

// La carta real que destapó el problema, con la fecha que la base tiene bien.
const DATOS = {
  texto: CARTA_HEBREA,
  dia_hebreo: 6,
  mes_hebreo: "חשון",
  anio_hebreo: 5715,
  fecha_gregoriana: "1954-11-02",
  numero_carta: "ו'תתקכג",
  numero_carta_valor: 6923,
};

let servicios, traducirRuta, cerrar;

// Igual que en rutas.test.mjs: los servidores falsos tienen que estar
// levantados ANTES de importar nada, porque servicios.js lee las variables
// de entorno al cargarse.
before(async () => {
  cerrar = await levantar();
  servicios = await import("../app/lib/servicios.js");
  traducirRuta = (await import("../app/api/traducir/route.js")).POST;
});

after(async () => {
  await cerrar();
});

beforeEach(() => {
  limpiarGuion();
  servicios.olvidarModelos();
  guion.rpc.consumir_cuota = { cuerpo: true };
  guion.rpc.consumir_cuota_por_visitante = { cuerpo: true };
});

// ---------------------------------------------------------------------------
//  1. EL DATO VIAJA EN EL PEDIDO
// ---------------------------------------------------------------------------

describe("los datos ciertos van en el pedido", () => {
  test("la fecha verificada entra, con el mes en castellano", () => {
    const lineas = servicios.datosParaElPedido(DATOS, 1);
    const todo = lineas.join("\n");
    assert.match(todo, /YA ESTÁ VERIFICADA/);
    assert.match(todo, /6 de Jeshvan de 5715/);
    assert.match(todo, /1954-11-02/);
    // y le dice explícitamente qué hacer si el original está roto
    assert.match(todo, /usá ESTA fecha/i);
  });

  test("el número de carta también, completo", () => {
    const todo = servicios.datosParaElPedido(DATOS, 1).join("\n");
    assert.match(todo, /6923/);
    assert.match(todo, /ו'תתקכג/);
  });

  test("en los tramos del medio NO va la fecha", () => {
    // El encabezado está en el primer tramo. Meter la fecha en el tramo 3
    // sería invitar al modelo a repetirla donde no corresponde.
    assert.deepEqual(servicios.datosParaElPedido(DATOS, 2), []);
    assert.deepEqual(servicios.datosParaElPedido(DATOS, 7), []);
  });

  test("sin datos no inventa un bloque vacío", () => {
    assert.deepEqual(servicios.datosParaElPedido(null, 1), []);
    assert.deepEqual(servicios.datosParaElPedido({}, 1), []);
  });

  test("con el año solo, lo dice igual", () => {
    const todo = servicios.datosParaElPedido({ anio_hebreo: 5712 }, 1).join("\n");
    assert.match(todo, /5712/);
  });
});

// ---------------------------------------------------------------------------
//  2. EL CONTROL ENCUENTRA LO QUE SE INVENTÓ
// ---------------------------------------------------------------------------

describe("revisarTraduccion", () => {
  test("EL CASO REAL: «18 de Iyar, 5718» contra 6 de Jeshván de 5715", () => {
    const avisos = servicios.revisarTraduccion(
      "Con la ayuda de Dios, 18 de Iyar, 5718. Brooklyn, N.Y. ¡Paz y bendición!",
      DATOS,
      1
    );
    assert.equal(avisos.length, 2, "tiene que marcar el mes Y el año");
    assert.ok(avisos.some((a) => /mes/.test(a)));
    assert.ok(avisos.some((a) => /año/.test(a)));
  });

  test("la traducción correcta pasa limpia", () => {
    assert.deepEqual(
      servicios.revisarTraduccion(
        "Con la ayuda de Dios, 6 de Marjeshván de 5715. Brooklyn.",
        DATOS,
        1
      ),
      []
    );
  });

  test("acepta las variantes de nombre del mes que ya usan las traducciones hechas", () => {
    for (const forma of ["Jeshván", "Cheshvan", "Marjeshván", "Heshvan"]) {
      assert.deepEqual(
        servicios.revisarTraduccion(`BH, 6 de ${forma}, 5715. Brooklyn.`, DATOS, 1),
        [],
        `rechazó ${forma}`
      );
    }
  });

  test("Adar, Adar I y Adar II no se pisan entre sí", () => {
    // `dia_hebreo: 1` para que case con el «1 de Adar I» del ejemplo. Antes
    // decía 6, heredado de DATOS, y no se notaba porque no había control del
    // día: este test mira los meses, no los días, y con el día cruzado el
    // control nuevo avisaba con toda razón.
    const enAdarI = {
      ...DATOS,
      dia_hebreo: 1,
      mes_hebreo: "אדר א",
      anio_hebreo: 5719,
      fecha_gregoriana: null,
    };
    assert.deepEqual(
      servicios.revisarTraduccion("BH, 1 de Adar I de 5719.", enAdarI, 1),
      []
    );
    const avisos = servicios.revisarTraduccion("BH, 1 de Kislev de 5719.", enAdarI, 1);
    assert.equal(avisos.length, 1);
  });

  test("NO se queja de un mes nombrado en el cuerpo de la carta", () => {
    // Adentro de la carta se puede nombrar cualquier mes con toda razón.
    // El control mira sólo el encabezado; si no, sería inservible de tantos
    // falsos positivos.
    const cuerpo =
      "Con la ayuda de Dios, 6 de Jeshván de 5715. Brooklyn. Paz y bendición. " +
      "x".repeat(200) +
      " y en el mes de Elul del año 5702 ocurrió aquello.";
    assert.deepEqual(servicios.revisarTraduccion(cuerpo, DATOS, 1), []);
  });

  test("el año gregoriano con un año de diferencia NO es error", () => {
    // El año hebreo cruza el gregoriano: una carta de Tishrei de 5715 es de
    // 1954, y una de Elul del mismo año hebreo es de 1955.
    assert.deepEqual(
      servicios.revisarTraduccion("BH, 6 de Jeshván de 5715 (1955).", DATOS, 1),
      []
    );
    const lejos = servicios.revisarTraduccion("BH, 6 de Jeshván de 5715 (1968).", DATOS, 1);
    assert.equal(lejos.length, 1);
  });

  test("en los tramos del medio no revisa nada", () => {
    assert.deepEqual(servicios.revisarTraduccion("18 de Iyar de 5718", DATOS, 2), []);
  });

  test("sin datos de la base no inventa quejas", () => {
    assert.deepEqual(servicios.revisarTraduccion("cualquier cosa", null, 1), []);
  });
});

// ---------------------------------------------------------------------------
//  3. DE PUNTA A PUNTA: lo que de verdad se le manda a Gemini
// ---------------------------------------------------------------------------

describe("la ruta /api/traducir", () => {
  const unTramo = "שלום וברכה!";

  function laCartaExiste(extra = {}) {
    guion.tablas.cartas = { cuerpo: [{ ...DATOS, ...extra }] };
    guion.tablas.traducciones = { cuerpo: [] };
    guion.rpc.guardar_traduccion = { cuerpo: true };
  }

  // `peticiones` guarda el cuerpo tal como llegó, o sea texto sin parsear.
  function loQueSeLeMandoAGemini() {
    return peticiones
      .filter((p) => /generateContent/.test(p.url))
      .map((p) => {
        try {
          return JSON.parse(p.cuerpo)?.contents?.[0]?.parts?.[0]?.text || "";
        } catch {
          return "";
        }
      });
  }

  test("el pedido que sale lleva la fecha verificada y el glosario", async () => {
    laCartaExiste();
    guion.generar = {
      cuerpo: { candidates: [{ content: { parts: [{ text: "6 de Jeshván de 5715. Paz." }] } }] },
    };
    const r = await traducirRuta(
      postJson("/api/traducir", { texto: unTramo, cartaId: "igrot_1", idioma: "es" })
    );
    assert.equal(r.status, 200);
    const [prompt] = loQueSeLeMandoAGemini();
    assert.match(prompt, /YA ESTÁ VERIFICADA/, "no le mandó la fecha que la base tiene");
    assert.match(prompt, /5715/);
    // el glosario de abreviaturas, que es la otra familia de errores
    assert.match(prompt, /Abreviaturas/);
    assert.match(prompt, /nunca «Admón»/);
  });

  test("si contradice a la base, se le reclama UNA vez y la segunda sale bien", async () => {
    laCartaExiste();
    let n = 0;
    guion.generar = () => {
      n++;
      const texto =
        n === 1
          ? "Con la ayuda de Dios, 18 de Iyar, 5718. Brooklyn."
          : "Con la ayuda de Dios, 6 de Jeshván de 5715. Brooklyn.";
      return { cuerpo: { candidates: [{ content: { parts: [{ text: texto }] } }] } };
    };
    const r = await traducirRuta(
      postJson("/api/traducir", { texto: unTramo, cartaId: "igrot_1", idioma: "es" })
    );
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.match(d.traduccion, /5715/, "devolvió la versión inventada");
    assert.equal(n, 2, "no reclamó, o reclamó de más");
    assert.deepEqual(d.avisos, [], "quedó marcada cuando ya estaba corregida");

    // y el segundo pedido le dice QUÉ estaba mal, no un reproche genérico
    const [, segundo] = loQueSeLeMandoAGemini();
    assert.match(segundo, /la respuesta anterior/i);
    assert.match(segundo, /5718/);
  });

  test("si insiste en contradecirla, la respuesta sale CON avisos", async () => {
    laCartaExiste();
    guion.generar = {
      cuerpo: {
        candidates: [{ content: { parts: [{ text: "BH, 18 de Iyar, 5718. Brooklyn." }] } }],
      },
    };
    const r = await traducirRuta(
      postJson("/api/traducir", { texto: unTramo, cartaId: "igrot_1", idioma: "es" })
    );
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.ok(d.avisos?.length, "se la tragó en silencio");
    assert.ok(d.avisos.some((a) => /5715/.test(a)), "el aviso no dice cuál es la fecha buena");
  });

  test("una carta sin fecha en la base se traduce igual, sin reclamos", async () => {
    // Hay 1.600 cartas sin fecha. No puede ser que no se traduzcan.
    laCartaExiste({
      dia_hebreo: null,
      mes_hebreo: null,
      anio_hebreo: null,
      fecha_gregoriana: null,
      numero_carta: null,
      numero_carta_valor: null,
    });
    let n = 0;
    guion.generar = () => {
      n++;
      return {
        cuerpo: { candidates: [{ content: { parts: [{ text: "BH, 18 de Iyar, 5718." }] } }] },
      };
    };
    const r = await traducirRuta(
      postJson("/api/traducir", { texto: unTramo, cartaId: "igrot_1", idioma: "es" })
    );
    assert.equal(r.status, 200);
    assert.equal(n, 1, "reclamó sin tener contra qué comparar");
    assert.deepEqual((await r.json()).avisos, []);
  });
});

// ---------------------------------------------------------------------------
//  4. QUE NADIE DESCONECTE EL CABLE SIN DARSE CUENTA
// ---------------------------------------------------------------------------

describe("el cableado sigue puesto", () => {
  const servicios = readFileSync(join(aquí, "..", "app", "lib", "servicios.js"), "utf8");
  const ruta = readFileSync(join(aquí, "..", "app", "api", "traducir", "route.js"), "utf8");

  test("la ruta lee los datos de la carta, no sólo el texto", () => {
    assert.match(ruta, /datosDeLaCarta/);
  });

  test("y se los pasa a traducir", () => {
    assert.match(ruta, /huellaDelVisitante\(pedido\),\s*\n\s*datos/);
  });

  test("el prompt arma el bloque de datos ciertos", () => {
    assert.match(servicios, /datosParaElPedido\(datos, parte\)/);
  });

  test("el glosario tiene las abreviaturas que fallaron de verdad", () => {
    for (const abrev of ['הוו"ח', 'שו"ת', 'פ"נ', 'צ"ע', "ציון", 'המל"ח']) {
      assert.ok(servicios.includes(abrev), `falta ${abrev} en el glosario`);
    }
  });

  test("el control se corre dentro del bucle de traducción", () => {
    assert.match(servicios, /revisarTraduccion\(salida, datos, parte\)/);
  });
});

// =============================================================================
//  LA FECHA A MEDIAS (31/12)
//
//  Hasta hoy `datosParaElPedido` era todo o nada: sin los tres datos —día,
//  mes y año— no decía NADA, y el modelo traducía como si la base no supiera
//  nada. Son 376 cartas del corpus con el día o el mes comprobados que
//  traducían a ciegas.
//
//  Cómo apareció. Traduciendo una carta cuyo encabezado dice `כ"ח טבת תרפ"ט`
//  —28 de Tevet— y que en la base tiene día 28 y mes Tevet con el año en
//  blanco. Al francés salió «28 Tevet 5689»; al portugués, con el mismo
//  texto, «25 de Tevet». La base sabía el día y nadie se lo dijo al modelo.
//
//  Y los dos controles que había —mes y año— dejaron pasar el error, porque
//  el mes y el año estaban bien. Faltaba el del día.
// =============================================================================
describe("la fecha a medias", () => {

  test("con día y mes pero sin año, igual avisa lo que sabe", () => {
    const todo = servicios
      .datosParaElPedido({ dia_hebreo: 28, mes_hebreo: "טבת" }, 1)
      .join("\n");
    assert.match(todo, /VERIFICADO/);
    assert.match(todo, /el día es 28/);
    assert.match(todo, /el mes es Tevet/i);
  });

  test("y dice cuál es el dato que NO está verificado", () => {
    const todo = servicios
      .datosParaElPedido({ dia_hebreo: 28, mes_hebreo: "טבת" }, 1)
      .join("\n");
    assert.match(todo, /el año no está verificado/i);
    assert.match(todo, /corchetes/);
  });

  test("con mes y año pero sin día, también", () => {
    const todo = servicios
      .datosParaElPedido({ mes_hebreo: "טבת", anio_hebreo: 5689 }, 1)
      .join("\n");
    assert.match(todo, /el mes es Tevet/i);
    assert.match(todo, /el año es 5689/);
    assert.match(todo, /el día no está verificado/i);
  });

  test("con los tres sigue saliendo el aviso fuerte de siempre", () => {
    const todo = servicios
      .datosParaElPedido(
        { dia_hebreo: 28, mes_hebreo: "טבת", anio_hebreo: 5689 },
        1
      )
      .join("\n");
    assert.match(todo, /LA FECHA DE ESTA CARTA YA ESTÁ VERIFICADA/);
    assert.match(todo, /28 de Tevet de 5689/i);
  });

  test("sin ningún dato de fecha no inventa un aviso", () => {
    assert.deepEqual(servicios.datosParaElPedido({ texto: "x" }, 1), []);
  });

  test("el control caza el día cambiado, que es el error real", () => {
    const avisos = servicios.revisarTraduccion(
      "Com a ajuda de Deus, 25 de Tevet\nRiga\n\nMeu prezado",
      { dia_hebreo: 28, mes_hebreo: "טבת" },
      1
    );
    assert.ok(
      avisos.some((a) => /día 25/.test(a) && /28/.test(a)),
      `no lo cazó: ${JSON.stringify(avisos)}`
    );
  });

  test("y no se queja cuando el día está bien", () => {
    const avisos = servicios.revisarTraduccion(
      "Avec l'aide de Dieu, le 28 Tevet 5689\nRiga",
      { dia_hebreo: 28, mes_hebreo: "טבת" },
      1
    );
    assert.deepEqual(avisos, []);
  });

  test("el año de cuatro cifras no se confunde con un día", () => {
    const avisos = servicios.revisarTraduccion(
      "Con la ayuda de Dios, Tevet de 5689",
      { dia_hebreo: 28, mes_hebreo: "טבת", anio_hebreo: 5689 },
      1
    );
    assert.deepEqual(avisos, []);
  });

  test("si la traducción no pone el día, no se inventa un aviso", () => {
    const avisos = servicios.revisarTraduccion(
      "Con la ayuda de Dios, mes de Tevet\nRiga",
      { dia_hebreo: 28, mes_hebreo: "טבת" },
      1
    );
    assert.deepEqual(avisos, []);
  });

  test("el control del día sólo corre en el tramo 1", () => {
    assert.deepEqual(
      servicios.revisarTraduccion("25 de Tevet", { dia_hebreo: 28, mes_hebreo: "טבת" }, 3),
      []
    );
  });
});
