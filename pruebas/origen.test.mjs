// ===========================================================================
//  QUE EL SITIO NO LE PAGUE LA CUOTA A OTRO SITIO
//
//  Medido el 25/12 contra el sitio publicado, antes de este arreglo:
//
//      curl -X POST -H "Origin: https://sitio-malicioso.example" \
//           https://igrot.vercel.app/api/buscar   ->  200
//
//  Cualquier página de internet podía poner un `fetch` a /api/buscar o
//  /api/traducir y hacer que CADA VISITANTE suyo gastara una llamada a Gemini
//  de esta cuenta. El navegador le impide a esa página leer la respuesta
//  —eso hace CORS— pero el pedido llega igual y el gasto ya está hecho.
//
//  Y el techo por visitante no tapa esto: cuenta por dirección IP, y cada
//  visitante del sitio ajeno trae la suya.
// ===========================================================================

import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { vieneDeOtroSitio } from "../app/lib/guardias.js";

/** Un pedido de mentira, con las cabeceras que importan. */
function pedido({ origin, host = "igrot.vercel.app" } = {}) {
  const cabeceras = new Headers();
  if (origin) cabeceras.set("origin", origin);
  if (host) cabeceras.set("host", host);
  return { headers: cabeceras };
}

describe("de dónde salió el pedido", () => {
  test("sin Origin pasa: es curl, una app, o un GET del mismo sitio", () => {
    // Bloquear acá no taparía ningún agujero —quien usa curl elige qué
    // Origin mandar— y rompería el uso legítimo desde afuera.
    assert.equal(vieneDeOtroSitio(pedido({})), false);
  });

  test("el mismo sitio pasa", () => {
    assert.equal(
      vieneDeOtroSitio(pedido({ origin: "https://igrot.vercel.app" })),
      false
    );
  });

  test("otro sitio NO pasa", () => {
    for (const malo of [
      "https://sitio-malicioso.example",
      "http://localhost:3000",
      "https://igrot.vercel.app.otro.com",
      "https://notigrot.vercel.app",
    ]) {
      assert.equal(vieneDeOtroSitio(pedido({ origin: malo })), true, malo);
    }
  });

  test("un Origin que no es una dirección tampoco pasa", () => {
    // Un navegador nunca manda esto. Si llega, no es un navegador.
    // `javascript:alert(1)` SÍ es una URL válida para `new URL`, pero su
    // host es vacío: por eso no alcanza con que el `new URL` no explote.
    for (const roto of ["null", "no-es-una-url", "javascript:alert(1)", "https://"]) {
      assert.equal(vieneDeOtroSitio(pedido({ origin: roto })), true, roto);
    }
  });

  test("un Origin de puros espacios es lo mismo que no mandarlo", () => {
    // `Headers` recorta los bordes, así que «   » llega como vacío. No es un
    // caso que mande un navegador; se deja escrito para que quede claro que
    // el camino es el de «sin Origin» y no el de «Origin roto».
    assert.equal(vieneDeOtroSitio(pedido({ origin: "   " })), false);
  });

  test("un dominio que sólo EMPIEZA igual no se cuela", () => {
    // El error clásico de hacer esto con `startsWith`.
    assert.equal(
      vieneDeOtroSitio(pedido({ origin: "https://igrot.vercel.app.atacante.com" })),
      true
    );
  });

  test("el puerto cuenta: otro puerto es otro origen", () => {
    assert.equal(
      vieneDeOtroSitio(pedido({ origin: "https://igrot.vercel.app:8443" })),
      true
    );
  });

  test("ORIGENES_PERMITIDOS deja entrar al dominio propio, si lo hay", () => {
    // Para el día que el sitio viva en dos dominios a la vez.
    process.env.ORIGENES_PERMITIDOS = "cartasdelrebe.com, www.cartasdelrebe.com";
    assert.equal(
      vieneDeOtroSitio(pedido({ origin: "https://cartasdelrebe.com" })),
      false
    );
    assert.equal(
      vieneDeOtroSitio(pedido({ origin: "https://www.cartasdelrebe.com" })),
      false
    );
    // Y no afloja con los demás.
    assert.equal(
      vieneDeOtroSitio(pedido({ origin: "https://sitio-malicioso.example" })),
      true
    );
    delete process.env.ORIGENES_PERMITIDOS;
  });

  test("una lista vacía o con basura no abre la puerta", () => {
    for (const lista of ["", "   ", ",,,", " , , "]) {
      process.env.ORIGENES_PERMITIDOS = lista;
      assert.equal(
        vieneDeOtroSitio(pedido({ origin: "https://sitio-malicioso.example" })),
        true,
        `con la lista [${lista}]`
      );
    }
    delete process.env.ORIGENES_PERMITIDOS;
  });

  test("sin cabecera Host, un Origin ajeno sigue sin pasar", () => {
    assert.equal(
      vieneDeOtroSitio(pedido({ origin: "https://sitio-malicioso.example", host: null })),
      true
    );
  });
});

// ===========================================================================
//  Y LO MISMO, PERO CONTRA LAS RUTAS DE VERDAD
// ===========================================================================
import { guion, levantar, limpiarGuion, postJson, vectorFalso } from "./servidores_falsos.mjs";
import * as servicios from "../app/lib/servicios.js";

const { POST: buscar } = await import("../app/api/buscar/route.js");
const { POST: traducir } = await import("../app/api/traducir/route.js");
const { POST: vectorizar } = await import("../app/api/vectorizar/route.js");
const { POST: resumir } = await import("../app/api/resumir/route.js");

let cerrar;
before(async () => {
  cerrar = await levantar();
});
after(async () => {
  await cerrar();
});

const DE_OTRO_SITIO = { Origin: "https://sitio-malicioso.example" };

describe("las rutas que gastan cuota", () => {
  beforeEach(() => {
    limpiarGuion();
    servicios.olvidarModelos();
    process.env.CLAVE_DE_TAREAS = "una-clave-larga-de-prueba-123456";
    guion.rpc.buscar_cartas = { cuerpo: [] };
    guion.rpc.avance_de_vectores = { cuerpo: { faltan: 0, viejos: 0 } };
    guion.rpc.vectores_pendientes = { cuerpo: [] };
  });

  const casos = [
    ["/api/buscar", buscar, { consulta: "algo" }],
    ["/api/traducir", traducir, { texto: "algo", cartaId: "igrot_1" }],
    ["/api/vectorizar", vectorizar, {}],
    ["/api/resumir", resumir, {}],
  ];

  for (const [ruta, manejar, cuerpo] of casos) {
    test(`${ruta} corta el pedido que viene de otro sitio`, async () => {
      const r = await manejar(postJson(ruta, cuerpo, DE_OTRO_SITIO));
      assert.equal(r.status, 403, `${ruta} dejó pasar un pedido ajeno`);
    });

    test(`${ruta} NO llama a Gemini ni a la base cuando corta`, async () => {
      // Lo que se quiere evitar es el GASTO, no sólo la respuesta. Si la
      // ruta cortara después de preguntarle a Gemini, el arreglo no serviría
      // para nada: la cuota ya estaría consumida.
      const { peticiones } = await import("./servidores_falsos.mjs");
      const antes = peticiones.length;
      await manejar(postJson(ruta, cuerpo, DE_OTRO_SITIO));
      assert.equal(
        peticiones.length,
        antes,
        `${ruta} salió a la red igual antes de cortar`
      );
    });

    test(`${ruta} sigue atendiendo al pedido sin Origin`, async () => {
      const r = await manejar(postJson(ruta, cuerpo));
      assert.notEqual(r.status, 403, `${ruta} cortó un pedido legítimo`);
    });
  }
});

// ===========================================================================
//  LA CLAVE DE ESCRITURA
// ===========================================================================
describe("la clave con la que se escribe en la base", () => {
  beforeEach(() => {
    limpiarGuion();
    delete process.env.SUPABASE_KEY_ESCRITURA;
  });

  test("sin la variable puesta, todo va con la clave de siempre", async () => {
    const { peticiones } = await import("./servidores_falsos.mjs");
    guion.rpc.guardar_traduccion = { cuerpo: true };
    await servicios.rpc("guardar_traduccion", { a: 1 });
    const p = peticiones.filter((x) => x.url.includes("guardar_traduccion")).pop();
    assert.ok(p, "no salió la llamada");
    assert.equal(p.cabeceras?.apikey, process.env.SUPABASE_KEY);
  });

  test("con la variable puesta, SÓLO las que escriben la usan", async () => {
    const { peticiones } = await import("./servidores_falsos.mjs");
    process.env.SUPABASE_KEY_ESCRITURA = "clave-de-escritura-de-prueba-9876543210";

    guion.rpc.guardar_chunks_de_carta = { cuerpo: 1 };
    guion.rpc.buscar_cartas = { cuerpo: [] };

    await servicios.rpc("guardar_chunks_de_carta", { a: 1 });
    const escribe = peticiones.filter((x) => x.url.includes("guardar_chunks_de_carta")).pop();
    assert.equal(
      escribe.cabeceras?.apikey,
      "clave-de-escritura-de-prueba-9876543210",
      "la escritura no usó la clave de escritura"
    );

    await servicios.rpc("buscar_cartas", { a: 1 });
    const lee = peticiones.filter((x) => x.url.includes("buscar_cartas")).pop();
    assert.equal(
      lee.cabeceras?.apikey,
      process.env.SUPABASE_KEY,
      "una lectura se llevó puesta la clave de escritura"
    );

    delete process.env.SUPABASE_KEY_ESCRITURA;
  });

  test("la clave de escritura NO se escapa en los errores", async () => {
    // Es mucho más poderosa que la de lectura: si entra a los registros de
    // Vercel en un mensaje de error, el arreglo salió peor que el problema.
    process.env.SUPABASE_KEY_ESCRITURA = "clave-de-escritura-de-prueba-9876543210";
    guion.rpc.guardar_resumen_de_carta = {
      estado: 500,
      cuerpo: { message: "falló con apikey=clave-de-escritura-de-prueba-9876543210" },
    };
    try {
      await servicios.rpc("guardar_resumen_de_carta", { a: 1 });
      assert.fail("tendría que haber fallado");
    } catch (e) {
      const todo = `${e.message} ${e.detalle || ""}`;
      assert.ok(
        !todo.includes("clave-de-escritura-de-prueba-9876543210"),
        `la clave se filtró: ${todo}`
      );
    }
    delete process.env.SUPABASE_KEY_ESCRITURA;
  });
});

// ===========================================================================
//  EL TECHO POR VISITANTE, QUE SE PODÍA SALTEAR
//
//  La versión anterior leía `x-forwarded-for` y se quedaba con la PRIMERA
//  dirección. Esa cabecera la manda quien quiera, y Vercel le agrega la real
//  detrás: quedarse con la primera es quedarse con la inventada. Mandando un
//  número distinto en cada pedido, cada uno parecía una persona nueva y el
//  techo del día no se alcanzaba nunca.
// ===========================================================================
import { huellaDelVisitante } from "../app/lib/guardias.js";

function conCabeceras(obj) {
  const h = new Headers();
  for (const [k, v] of Object.entries(obj)) if (v != null) h.set(k, v);
  return { headers: h };
}

describe("de qué dirección decimos que viene", () => {
  test("le cree a Vercel y no a lo que mandaron de afuera", () => {
    const inventada = huellaDelVisitante(
      conCabeceras({ "x-forwarded-for": "1.2.3.4", "x-vercel-forwarded-for": "200.0.0.1" })
    );
    const sola = huellaDelVisitante(conCabeceras({ "x-vercel-forwarded-for": "200.0.0.1" }));
    assert.equal(inventada, sola, "se dejó llevar por la cabecera inventada");
  });

  test("dos pedidos con direcciones inventadas distintas son la MISMA persona", () => {
    // Este es el ataque, tal cual: cambiar el número en cada pedido.
    const a = huellaDelVisitante(
      conCabeceras({ "x-forwarded-for": "1.1.1.1", "x-real-ip": "200.0.0.1" })
    );
    const b = huellaDelVisitante(
      conCabeceras({ "x-forwarded-for": "9.9.9.9", "x-real-ip": "200.0.0.1" })
    );
    assert.equal(a, b, "cambiando la cabecera inventada se consigue otra identidad");
  });

  test("dos personas de verdad distintas siguen siendo distintas", () => {
    const a = huellaDelVisitante(conCabeceras({ "x-real-ip": "200.0.0.1" }));
    const b = huellaDelVisitante(conCabeceras({ "x-real-ip": "200.0.0.2" }));
    assert.notEqual(a, b);
  });

  test("sin Vercel delante, toma la ÚLTIMA de la cadena y no la primera", () => {
    const conBasuraAdelante = huellaDelVisitante(
      conCabeceras({ "x-forwarded-for": "1.2.3.4, 5.6.7.8, 200.0.0.1" })
    );
    const limpia = huellaDelVisitante(conCabeceras({ "x-forwarded-for": "200.0.0.1" }));
    assert.equal(conBasuraAdelante, limpia);
  });

  test("cf-connecting-ip ya no se mira: acá sólo podía venir de afuera", () => {
    assert.equal(huellaDelVisitante(conCabeceras({ "cf-connecting-ip": "1.2.3.4" })), null);
  });

  test("sin ninguna cabecera, no se inventa una identidad", () => {
    assert.equal(huellaDelVisitante(conCabeceras({})), null);
  });

  test("la huella no deja leer la dirección", () => {
    // El techo necesita distinguir personas, no saber quiénes son.
    const h = huellaDelVisitante(conCabeceras({ "x-real-ip": "200.0.0.1" }));
    assert.ok(h && !h.includes("200.0.0.1"));
    assert.match(h, /^[0-9a-f]{32}$/);
  });
});
