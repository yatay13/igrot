// =============================================================================
//  LA PUERTA: QUIÉN ENTRA Y QUIÉN NO
//
//  POR QUÉ ESTE ARCHIVO ES EL MÁS IMPORTANTE DEL BANCO DE PRUEBAS
//
//  Un error en la búsqueda se ve: alguien busca algo y no aparece. Un error
//  en la puerta NO SE VE. Si queda abierta, el sitio funciona perfecto y
//  cualquiera entra gratis; si queda cerrada de más, alguien que pagó
//  escribe enojado una semana después. Las dos fallas son silenciosas, y las
//  dos cuestan plata.
//
//  Por eso acá se prueba el camino completo —ruta, puerta, galletitas,
//  Supabase— contra los servidores de mentira, y no un simulacro de la
//  puerta. Lo que se quiere probar es justamente lo que un simulacro
//  reemplazaría.
//
//  LO QUE SE VIGILA, EN ORDEN DE GRAVEDAD:
//
//    1. Con el cobro prendido, SIN sesión no se pasa. Nunca.
//    2. Con sesión pero sin pagar, tampoco. Y se distingue de lo anterior,
//       porque mandar a pagar a quien ya paga es la peor manera de perderlo.
//    3. Si Supabase no contesta, NO se abre. Una puerta que se abre sola
//       cuando se cae el portero no es una puerta.
//    4. La firma del aviso de Mercado Pago. Es lo único que separa un cobro
//       real de un POST inventado por cualquiera.
//    5. Las galletitas no las puede leer el javascript.
// =============================================================================

import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { levantar, guion, limpiarGuion } from "./servidores_falsos.mjs";

const aquí = dirname(fileURLToPath(import.meta.url));
const leer = (...p) => readFileSync(join(aquí, "..", ...p), "utf8");

let cerrar;
let laPuerta, estaAlDia, hayQuePagar, olvidarLasSesiones;
let armarGalletita, galletita, galletitasDeLaSesion, galletitasVacias;
let laFirmaEsBuena, armarLaPlantilla, partirLaFirma, comoQuedo;
let leerSuscripcion, leerPagoAutorizado, hastaCuando;

before(async () => {
  cerrar = await levantar();
  const puerta = await import("../app/lib/puerta.js");
  const cuentas = await import("../app/lib/cuentas.js");
  const subs = await import("../app/lib/suscripciones.js");
  ({ laPuerta, estaAlDia, hayQuePagar } = puerta);
  ({
    olvidarLasSesiones,
    armarGalletita,
    galletita,
    galletitasDeLaSesion,
    galletitasVacias,
  } = cuentas);
  ({ laFirmaEsBuena, armarLaPlantilla, partirLaFirma, comoQuedo } = subs);
  ({ leerSuscripcion, leerPagoAutorizado, hastaCuando } = subs);
});

after(async () => {
  await cerrar?.();
});

beforeEach(() => {
  limpiarGuion();
  olvidarLasSesiones();
  process.env.EXIGIR_SUSCRIPCION = "si";
  delete process.env.ENTRAN_SIEMPRE;
});

/** Un pedido como el que llega de verdad, con o sin galletita. */
function pedido({ cookie = "", url = "https://igrot.vercel.app/api/buscar" } = {}) {
  return new Request(url, {
    method: "POST",
    headers: cookie ? { cookie } : {},
  });
}

/** El guion para «este pase es de fulano». */
function elPaseEsDe(id, email) {
  guion.auth.user = { cuerpo: { id, email } };
}

/** El guion para «fulano está al día hasta tal fecha». */
function enLaTabla(filas) {
  guion.tablas.suscripciones = { cuerpo: filas };
}

// ---------------------------------------------------------------------------

describe("el cobro se puede apagar, y apagado no molesta a nadie", () => {
  test("sin EXIGIR_SUSCRIPCION la puerta deja pasar", async () => {
    process.env.EXIGIR_SUSCRIPCION = "";
    assert.equal(hayQuePagar(), false);
    assert.equal(await laPuerta(pedido()), null);
  });

  test("y con cualquier cosa que no sea «si», también", async () => {
    // Importa: una variable mal escrita tiene que dejar el sitio ABIERTO,
    // no cerrado. Un sitio que se cierra solo por un typo es una caída.
    for (const v of ["no", "true", "1", "SI ", "sí"]) {
      process.env.EXIGIR_SUSCRIPCION = v;
      if (v === "SI ") continue; // esa sí cuenta: se recorta y se baja
      assert.equal(hayQuePagar(), false, `«${v}» no tendría que cerrar el sitio`);
    }
  });

  test("«si», «SI» y « Si » lo prenden", async () => {
    for (const v of ["si", "SI", " Si "]) {
      process.env.EXIGIR_SUSCRIPCION = v;
      assert.equal(hayQuePagar(), true);
    }
  });
});

describe("con el cobro prendido", () => {
  test("sin galletita: 401, y le dice a la página que hay que entrar", async () => {
    const r = await laPuerta(pedido());
    assert.ok(r, "la puerta dejó pasar a alguien sin sesión");
    assert.equal(r.status, 401);
    assert.equal((await r.json()).entrar, true);
  });

  test("con una galletita inventada: 401", async () => {
    // El servidor de mentira contesta 401 cuando no hay guion, que es lo que
    // hace Supabase de verdad con un pase que no sirve.
    const r = await laPuerta(pedido({ cookie: "igrot_s=cualquier-cosa" }));
    assert.equal(r.status, 401);
  });

  test("con sesión pero sin suscripción: 402, que es OTRA cosa que 401", async () => {
    elPaseEsDe("11111111-1111-1111-1111-111111111111", "alguien@ejemplo.com");
    enLaTabla([]);
    const r = await laPuerta(pedido({ cookie: "igrot_s=un-pase" }));
    assert.equal(r.status, 402);
    assert.equal((await r.json()).suscribirse, true);
  });

  test("con la suscripción al día: pasa", async () => {
    elPaseEsDe("22222222-2222-2222-2222-222222222222", "paga@ejemplo.com");
    enLaTabla([{ estado: "al_dia", vence_el: "2099-01-01T00:00:00Z" }]);
    assert.equal(await laPuerta(pedido({ cookie: "igrot_s=un-pase" })), null);
  });

  test("con la suscripción VENCIDA no pasa, aunque diga al_dia", async () => {
    // Pasa de verdad: Mercado Pago deja de cobrar y el último estado que
    // alcanzó a llegar sigue diciendo «autorizada». La fecha es la que manda.
    elPaseEsDe("33333333-3333-3333-3333-333333333333", "vencio@ejemplo.com");
    enLaTabla([{ estado: "al_dia", vence_el: "2020-01-01T00:00:00Z" }]);
    const r = await laPuerta(pedido({ cookie: "igrot_s=un-pase" }));
    assert.equal(r.status, 402);
  });

  test("sin fecha de vencimiento se deja pasar a quien ya pagó", async () => {
    // Una suscripción sin fecha es una que Mercado Pago todavía no informó.
    // Entre dejar afuera a alguien que pagó y darle unos días de más a
    // alguien que no, se elige lo segundo.
    elPaseEsDe("44444444-4444-4444-4444-444444444444", "sinfecha@ejemplo.com");
    enLaTabla([{ estado: "al_dia", vence_el: null }]);
    assert.equal(await laPuerta(pedido({ cookie: "igrot_s=un-pase" })), null);
  });

  test("un estado que no sea al_dia no abre nada", async () => {
    elPaseEsDe("55555555-5555-5555-5555-555555555555", "x@ejemplo.com");
    for (const estado of ["no_al_dia", "pausada", "", null]) {
      enLaTabla([{ estado, vence_el: "2099-01-01T00:00:00Z" }]);
      const r = await laPuerta(pedido({ cookie: "igrot_s=un-pase" }));
      assert.equal(r?.status, 402, `«${estado}» no tendría que abrir`);
    }
  });
});

describe("cuando algo se cae, la puerta NO se abre sola", () => {
  test("si Supabase no contesta quién es: 503, y NO 401", async () => {
    // Esta prueba era permisiva (aceptaba 401 o 503) y tapaba un defecto
    // real, arreglado el 1/1. La diferencia NO es cosmética:
    //
    //   503 → «no se pudo verificar, probá de nuevo». La persona se queda
    //         donde está.
    //   401 → `siCerraronLaPuerta` en app/buscador.js la manda DERECHO a
    //         /entrar, sacándola de la carta que estaba leyendo.
    //
    // O sea que con 401 un hipo de Supabase de dos segundos echaba de la
    // página a alguien con la sesión abierta y la suscripción paga.
    guion.auth.user = { estado: 500, cuerpo: { msg: "se cayó" } };
    const r = await laPuerta(pedido({ cookie: "igrot_s=un-pase" }));
    assert.ok(r, "la puerta se abrió con Supabase caído");
    assert.equal(r.status, 503, "un Supabase caído no puede echar a la gente a /entrar");
  });

  test("pero un pase que Supabase RECHAZA sí da 401", async () => {
    // El otro lado de lo mismo: cuando Supabase contesta de verdad que el
    // pase no sirve (401), mandar a entrar de nuevo es exactamente lo que
    // corresponde. Sin esta prueba, «arreglar» lo de arriba devolviendo
    // siempre 503 dejaría a la gente sin poder volver a entrar nunca.
    guion.auth.user = { estado: 401, cuerpo: { msg: "invalid claim" } };
    const r = await laPuerta(pedido({ cookie: "igrot_s=un-pase" }));
    assert.equal(r?.status, 401);
  });

  test("una caída NO se apunta: cuando Supabase vuelve, la persona entra", async () => {
    // El apunte de treinta segundos era lo que hacía durar el problema: una
    // caída de dos segundos dejaba a la persona afuera medio minuto, porque
    // el «no» quedaba guardado en memoria. Un «no sé» no se guarda.
    guion.auth.user = { estado: 500, cuerpo: { msg: "se cayó" } };
    const caido = await laPuerta(pedido({ cookie: "igrot_s=el-mismo-pase" }));
    assert.equal(caido?.status, 503);

    // Supabase vuelve. Mismo pase, sin tocar el apunte a propósito.
    elPaseEsDe("99999999-9999-9999-9999-999999999999", "volvio@ejemplo.com");
    enLaTabla([{ estado: "al_dia", vence_el: "2099-01-01T00:00:00Z" }]);
    const despues = await laPuerta(pedido({ cookie: "igrot_s=el-mismo-pase" }));
    assert.equal(despues, null, "la caída quedó apuntada y siguió echando a la persona");
  });

  test("si no se puede leer la tabla de suscripciones: 503, no «pase»", async () => {
    elPaseEsDe("66666666-6666-6666-6666-666666666666", "y@ejemplo.com");
    guion.tablas.suscripciones = { estado: 500, cuerpo: { message: "se cayó" } };
    const r = await laPuerta(pedido({ cookie: "igrot_s=un-pase" }));
    assert.ok(r, "la puerta se abrió con la tabla caída");
    assert.equal(r.status, 503);
  });
});

describe("la lista de los que entran siempre", () => {
  test("el dueño entra aunque no haya tabla", async () => {
    // Es la salida de emergencia: si la tabla se borra o la base falla,
    // tiene que haber una manera de entrar a arreglarla.
    process.env.ENTRAN_SIEMPRE = "dueño@ejemplo.com, otro@ejemplo.com";
    assert.equal(
      await estaAlDia({ id: "77777777-7777-7777-7777-777777777777", email: "DUEÑO@ejemplo.com" }),
      true
    );
  });

  test("y la lista no deja entrar a cualquiera", async () => {
    process.env.ENTRAN_SIEMPRE = "dueño@ejemplo.com";
    enLaTabla([]);
    assert.equal(
      await estaAlDia({ id: "88888888-8888-8888-8888-888888888888", email: "colado@ejemplo.com" }),
      false
    );
  });

  test("sin id de usuario no entra nadie", async () => {
    process.env.ENTRAN_SIEMPRE = "dueño@ejemplo.com";
    assert.equal(await estaAlDia({ email: "dueño@ejemplo.com" }), false);
    assert.equal(await estaAlDia(null), false);
  });
});

describe("las galletitas de la sesión", () => {
  test("el javascript no las puede leer", async () => {
    const g = armarGalletita("igrot_s", "un-pase", 3600);
    assert.match(g, /HttpOnly/);
  });

  test("no viajan cuando el pedido lo dispara otro sitio", async () => {
    assert.match(armarGalletita("igrot_s", "x", 3600), /SameSite=Lax/);
  });

  test("en el sitio de verdad van sólo por conexión cifrada", async () => {
    const antes = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "production";
      assert.match(armarGalletita("igrot_s", "x", 3600), /Secure/);
    } finally {
      process.env.NODE_ENV = antes;
    }
  });

  test("en desarrollo no llevan Secure, o nadie podría entrar en localhost", async () => {
    const antes = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "development";
      assert.ok(!/Secure/.test(armarGalletita("igrot_s", "x", 3600)));
    } finally {
      process.env.NODE_ENV = antes;
    }
  });

  test("salir las vacía de verdad (Max-Age=0)", async () => {
    for (const g of galletitasVacias()) assert.match(g, /Max-Age=0/);
  });

  test("se leen del encabezado aunque haya otras al lado", () => {
    const p = new Request("https://x/", {
      headers: { cookie: "otra=1; igrot_s=el%20pase; igrot_r=refresco" },
    });
    assert.equal(galletita(p, "igrot_s"), "el pase");
    assert.equal(galletita(p, "igrot_r"), "refresco");
    assert.equal(galletita(p, "no_esta"), "");
  });

  test("el pase dura lo que diga Supabase y el refresco, un mes", () => {
    const [sesion, refresco] = galletitasDeLaSesion({
      access_token: "a",
      refresh_token: "b",
      expires_in: 900,
    });
    assert.match(sesion, /Max-Age=900/);
    assert.match(refresco, /Max-Age=2592000/);
  });
});

// ---------------------------------------------------------------------------
//  LA FIRMA DEL AVISO DE MERCADO PAGO
// ---------------------------------------------------------------------------

describe("la firma del aviso de Mercado Pago", () => {
  const SECRETO = "una-firma-secreta-de-prueba";

  /** Firma como firma Mercado Pago, para poder probar que lo reconocemos. */
  function firmarComoEllos({ dataId, pedidoId, ts }) {
    const plantilla = armarLaPlantilla({ dataId, pedidoId, ts });
    const v1 = createHmac("sha256", SECRETO).update(plantilla).digest("hex");
    return `ts=${ts},v1=${v1}`;
  }

  test("la plantilla es la que dice la documentación", () => {
    assert.equal(
      armarLaPlantilla({ dataId: "123", pedidoId: "abc", ts: "1704908010" }),
      "id:123;request-id:abc;ts:1704908010;"
    );
  });

  test("el id va en minúscula", () => {
    // La documentación lo dice con un ejemplo: ORD01JQ… pasa a ord01jq…
    assert.match(
      armarLaPlantilla({ dataId: "ORD01JQ4S4KY8", pedidoId: "a", ts: "1" }),
      /^id:ord01jq4s4ky8;/
    );
  });

  test("lo que no llega se SACA de la plantilla, no se deja vacío", () => {
    assert.equal(armarLaPlantilla({ dataId: "", pedidoId: "abc", ts: "9" }), "request-id:abc;ts:9;");
    assert.equal(armarLaPlantilla({ dataId: "7", pedidoId: "", ts: "9" }), "id:7;ts:9;");
  });

  test("la cabecera se parte bien, con espacios o sin ellos", () => {
    assert.deepEqual(partirLaFirma("ts=123,v1=abc"), { ts: "123", v1: "abc" });
    assert.deepEqual(partirLaFirma(" ts=123 , v1=abc "), { ts: "123", v1: "abc" });
    assert.deepEqual(partirLaFirma("basura"), { ts: "", v1: "" });
  });

  test("una firma de verdad se reconoce", () => {
    const cabecera = firmarComoEllos({ dataId: "999", pedidoId: "req-1", ts: "1700000000" });
    assert.equal(
      laFirmaEsBuena({
        cabeceraFirma: cabecera,
        pedidoId: "req-1",
        dataId: "999",
        secreto: SECRETO,
      }),
      true
    );
  });

  test("una firma inventada NO se reconoce", () => {
    assert.equal(
      laFirmaEsBuena({
        cabeceraFirma: "ts=1700000000,v1=" + "0".repeat(64),
        pedidoId: "req-1",
        dataId: "999",
        secreto: SECRETO,
      }),
      false
    );
  });

  test("con el secreto equivocado tampoco", () => {
    const cabecera = firmarComoEllos({ dataId: "999", pedidoId: "req-1", ts: "1700000000" });
    assert.equal(
      laFirmaEsBuena({
        cabeceraFirma: cabecera,
        pedidoId: "req-1",
        dataId: "999",
        secreto: "otro-secreto",
      }),
      false
    );
  });

  test("si cambia UN dato del aviso, la firma deja de valer", () => {
    // Es lo que impide que alguien agarre un aviso real y le cambie el id
    // por el de otra suscripción.
    const cabecera = firmarComoEllos({ dataId: "999", pedidoId: "req-1", ts: "1700000000" });
    assert.equal(
      laFirmaEsBuena({
        cabeceraFirma: cabecera,
        pedidoId: "req-1",
        dataId: "1000",
        secreto: SECRETO,
      }),
      false
    );
  });

  test("sin secreto configurado NO se acepta nada", () => {
    // El lado seguro: si falta la variable, no entra ningún aviso. Lo malo
    // es enterarse tarde de un cobro; lo peor sería regalar el acceso.
    const cabecera = firmarComoEllos({ dataId: "1", pedidoId: "r", ts: "1" });
    assert.equal(
      laFirmaEsBuena({ cabeceraFirma: cabecera, pedidoId: "r", dataId: "1", secreto: "" }),
      false
    );
  });

  test("una cabecera vacía o rota no explota, devuelve false", () => {
    for (const c of ["", null, undefined, "ts=,v1=", "cualquier cosa"]) {
      assert.equal(
        laFirmaEsBuena({ cabeceraFirma: c, pedidoId: "r", dataId: "1", secreto: SECRETO }),
        false
      );
    }
  });
});

describe("cómo se traduce el estado de Mercado Pago", () => {
  test("authorized es el único que abre la puerta", () => {
    assert.equal(comoQuedo("authorized"), "al_dia");
    assert.equal(comoQuedo("AUTHORIZED"), "al_dia");
  });

  test("todo lo demás cierra, incluso lo que no conocemos", () => {
    // Si Mercado Pago agrega un estado nuevo mañana, cae del lado seguro.
    for (const e of ["pending", "paused", "cancelled", "inventado", "", null, undefined]) {
      assert.equal(comoQuedo(e), "no_al_dia", `«${e}» no tendría que abrir`);
    }
  });
});

// ---------------------------------------------------------------------------
//  «NO EXISTE» Y «NO PUDE PREGUNTAR» NO SON LO MISMO
//
//  Este bloque cuida el arreglo del 31/12. Antes, las dos lecturas a Mercado
//  Pago devolvían `null` tanto cuando Mercado Pago contestaba «esa
//  suscripción no existe» como cuando no se lo podía ni preguntar (red
//  caída, corte por tiempo, un 500 de ellos). Y el aviso trataba ese `null`
//  como «listo, nada que hacer» y contestaba 200, que para Mercado Pago
//  significa «recibido, no lo repitas».
//
//  O sea: si Mercado Pago tosía JUSTO cuando llegaba el aviso que dice «esta
//  persona acaba de pagar», ese aviso se perdía para siempre. La persona
//  pagaba y no entraba nunca, y del lado de acá no quedaba ni rastro.
// ---------------------------------------------------------------------------

describe("leer en Mercado Pago: cuándo se cierra y cuándo se pide que insistan", () => {
  const fetchDeVerdad = globalThis.fetch;
  const claveDeVerdad = process.env.MP_ACCESS_TOKEN;

  const contestar = (estado, cuerpo) => {
    globalThis.fetch = async () => ({
      ok: estado >= 200 && estado < 300,
      status: estado,
      text: async () => JSON.stringify(cuerpo ?? {}),
    });
  };

  before(() => {
    process.env.MP_ACCESS_TOKEN = "clave-de-mentira-para-la-prueba";
  });
  after(() => {
    globalThis.fetch = fetchDeVerdad;
    if (claveDeVerdad === undefined) delete process.env.MP_ACCESS_TOKEN;
    else process.env.MP_ACCESS_TOKEN = claveDeVerdad;
  });

  test("si contesta bien, devuelve lo que contestó", async () => {
    contestar(200, { id: "abc", status: "authorized" });
    const s = await leerSuscripcion("abc");
    assert.equal(s.status, "authorized");
  });

  test("un 404 es una respuesta de verdad: devuelve null y NO se tira error", async () => {
    // Mercado Pago contestó. Dijo que no existe. No hay nada que reintentar.
    contestar(404, { message: "not found" });
    assert.equal(await leerSuscripcion("no-existe"), null);
    assert.equal(await leerPagoAutorizado("no-existe"), null);
  });

  test("un 500 de ellos NO devuelve null: tira error para que insistan", async () => {
    contestar(500, { message: "internal" });
    await assert.rejects(() => leerSuscripcion("abc"), /no se pudo leer/);
    await assert.rejects(() => leerPagoAutorizado("abc"), /no se pudo leer/);
  });

  test("si no se les puede ni preguntar, tampoco devuelve null", async () => {
    // Red caída o corte por tiempo: `mercadoPago` devuelve estado 0.
    globalThis.fetch = async () => {
      throw new Error("se cortó la red");
    };
    await assert.rejects(() => leerSuscripcion("abc"), /no se pudo leer/);
  });

  test("el aviso contesta 500 cuando no se pudo leer, para que lo repitan", () => {
    // El `catch` del aviso ya contestaba 500 cuando fallaba la base. Lo que
    // se arregló es que ahora una falla al LEER también llegue hasta ahí, en
    // vez de morir en un 200 silencioso.
    const aviso = leer("app", "api", "suscripcion", "aviso", "route.js");
    const i = aviso.indexOf("catch (e)");
    assert.ok(i > 0, "el aviso ya no tiene un catch al final");
    assert.match(aviso.slice(i, i + 400), /status: 500/);
    // Y que el 200 que queda sea sólo para el caso de «no existe».
    assert.match(aviso, /esa suscripción no existe en Mercado Pago/);
    assert.doesNotMatch(aviso, /nota: "no se pudo leer la suscripción"/);
  });
});

// ---------------------------------------------------------------------------
//  UNA SUSCRIPCIÓN AL DÍA SIEMPRE TIENE QUE VENCER
//
//  `estaAlDia` dice: estado `al_dia` y sin `vence_el` → entra. Así que una
//  fila `al_dia` sin fecha es acceso de por vida que no se revisa nunca.
// ---------------------------------------------------------------------------

describe("hasta cuándo vale un al día", () => {
  test("si Mercado Pago dijo hasta cuándo, se respeta tal cual", () => {
    assert.equal(hastaCuando("al_dia", "2027-03-01T00:00:00Z"), "2027-03-01T00:00:00Z");
  });

  test("al día SIN fecha no queda sin fecha: se le pone una", () => {
    const hasta = hastaCuando("al_dia", null);
    assert.ok(hasta, "quedó al día y sin vencimiento, o sea abierto para siempre");
    const dias = (Date.parse(hasta) - Date.now()) / 86400000;
    assert.ok(dias > 30 && dias < 60, `el margen quedó raro: ${dias} días`);
  });

  test("el que no está al día no necesita fecha", () => {
    // No hace falta: `estaAlDia` corta antes, en el estado.
    assert.equal(hastaCuando("no_al_dia", null), null);
  });

  test("la puerta sigue dejando entrar a quien tiene fecha por delante", () => {
    // Que el arreglo no haya roto lo de siempre: con fecha futura se entra.
    const puerta = leer("app", "lib", "puerta.js");
    assert.match(puerta, /hasta > Date\.now\(\)/);
  });
});

// ---------------------------------------------------------------------------
//  EL CABLEADO: que la puerta esté puesta donde tiene que estar
// ---------------------------------------------------------------------------

describe("la puerta está puesta en todas las rutas que dan cartas", () => {
  for (const ruta of ["buscar", "carta", "facetas", "traducir"]) {
    test(`/api/${ruta} la llama`, () => {
      const fuente = leer("app", "api", ruta, "route.js");
      assert.match(fuente, /laPuerta/, `/api/${ruta} quedó abierta`);
      assert.match(fuente, /const cerrada = await laPuerta\(pedido\);\s*\n\s*if \(cerrada\) return cerrada;/);
    });
  }

  test("y la llama ANTES de tocar la base o a Gemini", () => {
    for (const ruta of ["buscar", "traducir"]) {
      const fuente = leer("app", "api", ruta, "route.js");
      const puerta = fuente.indexOf("await laPuerta(pedido)");
      const primerTrabajo = Math.min(
        ...["await cuerpoJson", "await rpc(", "vectorDeConsulta("]
          .map((x) => fuente.indexOf(x))
          .filter((i) => i > 0)
      );
      assert.ok(puerta < primerTrabajo, `en /api/${ruta} la puerta quedó después del trabajo`);
    }
  });

  test("/api/facetas no se sirve cacheada, que saltearía la puerta", () => {
    // Una respuesta guardada por Next NO vuelve a ejecutar el control: se le
    // serviría igual a quien no pasó. Es la misma trampa del caché de la
    // base del 25/12.
    const fuente = leer("app", "api", "facetas", "route.js");
    assert.ok(!/export const revalidate/.test(fuente));
    assert.match(fuente, /export const dynamic = "force-dynamic"/);
  });

  test("el aviso de Mercado Pago NO pide sesión, que si no no entraría nunca", () => {
    const fuente = leer("app", "api", "suscripcion", "aviso", "route.js");
    assert.ok(!/laPuerta/.test(fuente));
    assert.match(fuente, /laFirmaEsBuena/);
  });

  test("y no se cree lo que dice el aviso: le pregunta a Mercado Pago", () => {
    const fuente = leer("app", "api", "suscripcion", "aviso", "route.js");
    assert.match(fuente, /leerSuscripcion\(/);
  });
});

describe("el portero de las páginas", () => {
  const medio = leer("middleware.js");

  test("deja abierta la pantalla de entrada", () => {
    assert.match(medio, /"\/entrar"/);
  });

  test("y las rutas para entrar, o nadie podría", () => {
    assert.match(medio, /"\/api\/entrada"/);
  });

  test("y el aviso de Mercado Pago, que lo manda un servidor y no trae galletitas", () => {
    assert.match(medio, /"\/api\/suscripcion\/aviso"/);
  });

  test("sólo acepta volver a un camino de este sitio", () => {
    // Sin esto, ?volver_a=https://otro-sitio convertiría la pantalla de
    // entrada en un trampolín con la credibilidad de este dominio.
    assert.match(medio, /nextUrl\.pathname\}\$\{pedido\.nextUrl\.search/);
    const pagina = leer("app", "entrar", "page.js");
    assert.match(pagina, /\/\^\\\/\(\?!\\\/\)\//);
  });

  test("con el cobro apagado no molesta a nadie", () => {
    assert.match(medio, /EXIGIR_SUSCRIPCION/);
    const i = medio.indexOf('process.env.EXIGIR_SUSCRIPCION');
    assert.ok(i > 0, "el portero dejó de mirar la variable");
    assert.match(medio.slice(i, i + 300), /NextResponse\.next\(\)/);
  });
});

// ---------------------------------------------------------------------------
//  ENTRAR CON GOOGLE
//
//  POR QUÉ ESTE CAMINO NECESITA SUS PROPIAS PRUEBAS
//
//  Un botón de «entrar con Google» parece inofensivo y tiene dos maneras
//  clásicas de salir mal, las dos silenciosas:
//
//    1. EL TRAMPOLÍN. Si la dirección «a dónde volver después de entrar» se
//       acepta tal como viene, cualquiera arma un enlace a ESTE sitio que,
//       después de que la persona entra, la manda a otro lado. El enlace
//       parece nuestro, la pantalla de Google es la de Google, y la persona
//       termina en una copia. Es como se arma la mitad de los engaños por
//       correo.
//    2. CREERLE AL PASE. El pase vuelve por el navegador, o sea que pasa por
//       las manos de cualquiera. Si se guardara sin preguntarle a Supabase de
//       quién es, mandar un pase inventado alcanzaría para entrar.
// ---------------------------------------------------------------------------

describe("entrar con Google", () => {
  const ruta = leer("app", "api", "entrada", "google", "route.js");
  const vuelta = leer("app", "entrar", "volviendo", "page.js");
  const sesion = leer("app", "api", "entrada", "sesion", "route.js");

  test("manda a Supabase con el proveedor google", () => {
    assert.match(ruta, /\/auth\/v1\/authorize/);
    assert.match(ruta, /"provider", "google"/);
  });

  test("la vuelta se arma con el host del propio pedido, no con una variable", () => {
    // Así anda igual en el sitio de verdad y en una vista previa de Vercel.
    assert.match(ruta, /new URL\("\/entrar\/volviendo", aca\.origin\)/);
  });

  test("NO es un trampolín: sólo acepta volver a un camino de este sitio", () => {
    assert.match(ruta, /\/\^\\\/\(\?!\\\/\)\//);
    assert.match(vuelta, /\/\^\\\/\(\?!\\\/\)\//);
  });

  test("sin SUPABASE_URL no manda a ningún lado raro", () => {
    assert.match(ruta, /falla=sin_base/);
  });

  test("el pase vuelve por el fragmento, que no viaja al servidor", () => {
    assert.match(vuelta, /window\.location\.hash/);
    assert.match(vuelta, /access_token/);
  });

  test("y el fragmento se borra de la barra antes de cualquier otra cosa", () => {
    // Si no, el pase queda escrito en la dirección, en el historial y en
    // cualquier captura de pantalla.
    const iBorra = vuelta.indexOf("history.replaceState");
    const iManda = vuelta.indexOf('fetch("/api/entrada/sesion"');
    assert.ok(iBorra > 0 && iManda > 0 && iBorra < iManda);
  });

  test("el error de Google se muestra, no se traga", () => {
    assert.match(vuelta, /error_description/);
  });

  test("AL PASE NO SE LE CREE: se le pregunta a Supabase de quién es", () => {
    assert.match(sesion, /dueñoDelPase\(pase\)/);
    // Se busca la LLAMADA, no la línea de importación de arriba.
    const i = sesion.indexOf("dueñoDelPase(pase)");
    const j = sesion.indexOf("galletitasDeLaSesion({");
    assert.ok(i > 0, "ya no se verifica de quién es el pase");
    assert.ok(j > 0, "no se encontró dónde se arma la galletita");
    assert.ok(i < j, "se guardó la galletita antes de verificar");
  });

  test("un pase que no sirve devuelve 401 y no guarda nada", () => {
    assert.match(sesion, /esa sesión no sirve/);
    const i = sesion.indexOf("esa sesión no sirve");
    assert.match(sesion.slice(i, i + 120), /status: 401/);
  });

  test("el pase que llega tiene tope de largo", () => {
    assert.match(sesion, /textoLimpio\(cuerpo\.pase, \d+\)/);
  });

  test("el botón está en la pantalla de entrada y es un enlace", () => {
    const pagina = leer("app", "entrar", "page.js");
    assert.match(pagina, /className="con-google" href=\{`\/api\/entrada\/google/);
    assert.match(leer("app", "globals.css"), /\.con-google\s*\{/);
  });

  test("las rutas de mantenimiento pasan el portero, o /tareas no funciona", () => {
    // `/tareas` estaba abierto pero las dos rutas que LLAMA no. Con el cobro
    // prendido y sin sesión, apretar «Empezar» devolvía el 401 del portero, y
    // app/tareas/page.js lee ese 401 como «la clave no sirve»: un mensaje que
    // manda a buscar un problema de clave que no existe.
    //
    // Abrirlas no afloja nada: las dos se cuidan solas con CLAVE_DE_TAREAS.
    const medio = leer("middleware.js");
    for (const ruta of ["/tareas", "/api/vectorizar", "/api/resumir"]) {
      assert.ok(
        medio.includes(`"${ruta}"`),
        `${ruta} no está en ABIERTAS y la página de tareas se va a romper`
      );
    }
  });

  test("y las rutas de mantenimiento siguen teniendo su propia cerradura", () => {
    // El contrapeso de la prueba de arriba: si alguien las abre en el portero
    // Y ADEMÁS les saca la clave, quedan abiertas de par en par.
    for (const f of ["vectorizar", "resumir"]) {
      const ruta = leer("app", "api", f, "route.js");
      assert.match(ruta, /CLAVE_DE_TAREAS/, `${f} se quedó sin clave propia`);
      assert.match(ruta, /vieneDeOtroSitio\(pedido\)/, `${f} acepta pedidos de otros sitios`);
    }
  });

  test("y las que dan cartas NO están abiertas en el portero", () => {
    const medio = leer("middleware.js");
    for (const ruta of ["/api/buscar", "/api/carta", "/api/facetas", "/api/traducir"]) {
      assert.ok(!medio.includes(`"${ruta}"`), `${ruta} quedó abierta en el portero`);
    }
  });

  test("el portero deja pasar las dos direcciones nuevas", () => {
    // Están debajo de /api/entrada y de /entrar, que ya estaban abiertas.
    const medio = leer("middleware.js");
    assert.match(medio, /"\/api\/entrada"/);
    assert.match(medio, /"\/entrar"/);
    assert.match(medio, /camino\.startsWith\(`\$\{a\}\/`\)/);
  });
});
