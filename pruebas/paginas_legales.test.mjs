// =============================================================================
//  LAS DOS PÁGINAS LEGALES
//
//  POR QUÉ EXISTE ESTE ARCHIVO.
//
//  Google no deja publicar la app de «entrar con Google» sin un enlace
//  público a una política de privacidad. Mientras no la haya publicada, sólo
//  entran las cuentas agregadas a mano como «de prueba»: o sea, el muro de
//  pago se prendería y no podría entrar nadie más que Ariel.
//
//  Eso convierte a estas dos páginas en parte del camino de entrada, no en
//  adorno. Y lo más frágil de todo es que estén EN LA LISTA DE PÁGINAS
//  ABIERTAS del muro: si alguien las saca de ahí limpiando, el día que se
//  prenda el cobro Google deja de poder leerlas y el «entrar con Google» se
//  cae solo, sin error, sin aviso y sin que nadie lo relacione con esto.
//
//  Por eso el test más importante de este archivo es el del middleware.
// =============================================================================

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (x) => readFileSync(join(raiz, x), "utf8");

const privacidad = leer("app/privacidad/page.js");
const terminos = leer("app/terminos/page.js");
const middleware = leer("middleware.js");
const buscador = leer("app/buscador.js");
const sitemap = leer("app/sitemap.js");

describe("las páginas legales existen y dicen lo que tienen que decir", () => {
  test("la de privacidad nombra a los tres servicios que ven datos", () => {
    for (const servicio of ["Supabase", "Mercado Pago", "Gemini", "Vercel"]) {
      assert.ok(
        privacidad.includes(servicio),
        `la política no nombra a ${servicio}, que sí ve datos`
      );
    }
  });

  test("y nombra las dos galletitas por su nombre real", () => {
    assert.ok(privacidad.includes("igrot_s"));
    assert.ok(privacidad.includes("igrot_r"));
  });

  test("dice que los datos de la tarjeta no pasan por el sitio", () => {
    assert.match(privacidad, /tarjeta[\s\S]{0,80}nunca pasan por este sitio/i);
  });

  test("las condiciones dicen de quién es el texto de las cartas", () => {
    assert.ok(terminos.includes("Kehot"));
  });

  test("y avisan que la traducción automática puede equivocarse", () => {
    assert.match(terminos, /inteligencia artificial y[\s\S]{0,40}pueden tener errores/i);
  });

  test("y explican cómo darse de baja", () => {
    assert.match(terminos, /da de baja cuando quieras/i);
  });

  test("las dos se enlazan entre sí", () => {
    assert.ok(privacidad.includes('href="/terminos"'));
    assert.ok(terminos.includes('href="/privacidad"'));
  });
});

describe("el muro NO las puede tapar", () => {
  test("las dos están en la lista de páginas abiertas", () => {
    const lista = middleware.slice(
      middleware.indexOf("const ABIERTAS"),
      middleware.indexOf("];", middleware.indexOf("const ABIERTAS"))
    );
    assert.ok(lista.includes('"/privacidad"'), "falta /privacidad en ABIERTAS");
    assert.ok(lista.includes('"/terminos"'), "falta /terminos en ABIERTAS");
  });

  test("y el porqué quedó escrito al lado, para que nadie las saque", () => {
    assert.match(middleware, /Google exige que la política de privacidad sea/i);
  });
});

describe("se llega a ellas desde el sitio", () => {
  test("el pie del buscador las enlaza", () => {
    assert.ok(buscador.includes('href="/privacidad"'));
    assert.ok(buscador.includes('href="/terminos"'));
  });

  test("y están en el mapa del sitio, que es lo que lee Google", () => {
    assert.ok(sitemap.includes("igrot.vercel.app/privacidad"));
    assert.ok(sitemap.includes("igrot.vercel.app/terminos"));
  });

  test("ninguna de las dos pide que no la indexen", () => {
    assert.ok(!/robots:\s*\{\s*index:\s*false/.test(privacidad));
    assert.ok(!/robots:\s*\{\s*index:\s*false/.test(terminos));
  });
});
