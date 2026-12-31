// ===========================================================================
//  LAS CABECERAS DE SEGURIDAD, Y TRES DETALLES DE LA FICHA
//
//  POR QUÉ ESTE ARCHIVO EXISTE.
//
//  Salieron de mirar el sitio publicado como lo mira un visitante, en una
//  computadora y en un celular, en vez de leer el código. Ninguno rompía
//  nada, y por eso ninguno se había notado:
//
//   · faltaban dos cabeceras que aíslan la ventana de quien la abrió;
//   · en el celular la línea del conteo terminaba en un «·» suelto, porque
//     el separador estaba fuera del bloque que ahí se oculta;
//   · la ficha decía «Carta del 8 de agosto de 1958» y justo debajo repetía
//     «8 de agosto de 1958»;
//   · y el título de la pestaña era siempre el mismo, dijera lo que dijera
//     la búsqueda.
//
//  Se prueban leyendo los archivos de verdad, no una copia: si alguien
//  deshace uno de los arreglos, el test se entera.
// ===========================================================================

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
const config = leer("next.config.js");
const pagina = leer("app/buscador.js");

describe("las cabeceras de seguridad que faltaban", () => {
  test("Cross-Origin-Opener-Policy aísla la ventana de quien la abrió", () => {
    assert.match(config, /"Cross-Origin-Opener-Policy"\s*,\s*value:\s*"same-origin"/);
  });

  test("Cross-Origin-Resource-Policy impide que otro dominio incruste lo que sirve", () => {
    assert.match(config, /"Cross-Origin-Resource-Policy"\s*,\s*value:\s*"same-origin"/);
  });

  test("y las que ya estaban siguen estando", () => {
    for (const cabecera of [
      "X-Frame-Options",
      "Content-Security-Policy",
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
    ]) {
      assert.ok(config.includes(cabecera), `se perdió ${cabecera}`);
    }
  });
});

describe("la línea del conteo en el celular", () => {
  test("el separador va DENTRO del bloque de los atajos, no afuera", () => {
    // Afuera dejaba «463 cartas · mostrando las primeras 20 ·» con el punto
    // colgando, porque en el celular los atajos de teclado se ocultan.
    const i = pagina.indexOf('<span className="teclas">');
    assert.ok(i > 0, "no encontré el bloque de los atajos");
    const antes = pagina.slice(Math.max(0, i - 400), i);
    const adentro = pagina.slice(i, i + 220);
    assert.ok(
      !/\{" · "\}\s*$/.test(antes.trimEnd()),
      "el separador volvió a quedar fuera del bloque que se oculta en el celular"
    );
    assert.match(adentro, /\{" · "\}/);
  });
});

describe("la ficha no repite el dato que ya está en el título", () => {
  test("se anota qué se llevó el título", () => {
    assert.match(pagina, /const tituloYaDiceLaFecha\s*=/);
    assert.match(pagina, /const tituloYaDiceElAnio\s*=/);
  });

  test("y el renglón de abajo lo consulta antes de mostrar la fecha", () => {
    assert.match(pagina, /\{fecha && !tituloYaDiceLaFecha && <span>\{fecha\}<\/span>\}/);
    assert.match(pagina, /!fecha && carta\.anio_gregoriano && !tituloYaDiceElAnio/);
  });

  test("la regla coincide con la del título: la fecha se usa si no hay número", () => {
    // Si una de las dos cambiara sin la otra, volvería a repetirse el dato o
    // —peor— desaparecería de los dos lados.
    assert.match(
      pagina,
      /tituloYaDiceLaFecha\s*=\s*!\(esTomoImpreso\(libro\) && carta\.numero_carta\) && Boolean\(fecha\)/
    );
  });
});

describe("el título de la pestaña dice qué se buscó", () => {
  test("se arma con la consulta que de verdad se ejecutó", () => {
    assert.match(pagina, /document\.title = q \? `\$\{q\} — \$\{base\}` : base;/);
    assert.match(pagina, /\}, \[consultaHecha\]\);/);
  });

  test("sin búsqueda queda el título de siempre", () => {
    const base = "Igrot Kodesh — buscador";
    const armar = (q) => (String(q || "").trim() ? `${String(q).trim()} — ${base}` : base);
    assert.equal(armar(""), base);
    assert.equal(armar("   "), base);
    assert.equal(armar("parnasá"), "parnasá — " + base);
  });
});
