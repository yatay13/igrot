// ===========================================================================
//  UNA CUOTA APARTE PARA EL MANTENIMIENTO
//
//  POR QUÉ ESTE ARCHIVO EXISTE.
//
//  La cuota gratuita de Gemini es del PROYECTO. Hasta ahora las tareas de
//  mantenimiento (vectorizar el corpus, escribir resúmenes) y las búsquedas
//  de los visitantes salían con la misma clave, así que comían del mismo
//  plato: los días en que se vectoriza —y vectorizar el corpus entero lleva
//  varios— el sitio se quedaba sin búsqueda por significado para todo el
//  mundo, y el visitante no tenía manera de enterarse de por qué.
//
//  Con GEMINI_API_KEY_TAREAS puesta, el mantenimiento gasta de su propia
//  cuota. Lo que se prueba acá es lo que importa: que con la variable puesta
//  se use ESA, que sin ella todo siga andando igual que antes, y que la clave
//  nueva no se escape en ningún mensaje de error.
// ===========================================================================

import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  claveDeGeminiParaTareas,
  lasTareasTienenCuotaPropia,
  mensajeParaAfuera,
} from "../app/lib/guardias.js";

describe("de qué plato come el mantenimiento", () => {
  const antes = { ...process.env };
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY_TAREAS;
  });
  afterEach(() => {
    process.env = { ...antes };
  });

  test("sin la variable nueva, se usa la clave de siempre (nada cambia)", () => {
    process.env.GEMINI_API_KEY = "la-de-siempre-1234";
    assert.equal(claveDeGeminiParaTareas(), "la-de-siempre-1234");
    assert.equal(lasTareasTienenCuotaPropia(), false);
  });

  test("con la variable puesta, el mantenimiento usa ESA", () => {
    process.env.GEMINI_API_KEY = "la-de-siempre-1234";
    process.env.GEMINI_API_KEY_TAREAS = "la-de-las-tareas-5678";
    assert.equal(claveDeGeminiParaTareas(), "la-de-las-tareas-5678");
    assert.equal(lasTareasTienenCuotaPropia(), true);
  });

  test("una variable vacía o con espacios no cuenta como clave aparte", () => {
    process.env.GEMINI_API_KEY = "la-de-siempre-1234";
    for (const vacía of ["", "   ", "\n"]) {
      process.env.GEMINI_API_KEY_TAREAS = vacía;
      assert.equal(claveDeGeminiParaTareas(), "la-de-siempre-1234");
      assert.equal(lasTareasTienenCuotaPropia(), false);
    }
  });

  test("si por error se pone la MISMA clave, no se miente diciendo que hay cuota aparte", () => {
    process.env.GEMINI_API_KEY = "la-misma-de-siempre-1234";
    process.env.GEMINI_API_KEY_TAREAS = "la-misma-de-siempre-1234";
    assert.equal(lasTareasTienenCuotaPropia(), false);
  });

  test("la clave de las tareas NO se escapa en un mensaje de error", () => {
    process.env.GEMINI_API_KEY = "clave-publica-abcdefgh";
    process.env.GEMINI_API_KEY_TAREAS = "clave-secreta-de-tareas-xyz";
    const limpio = mensajeParaAfuera(
      new Error("falló con clave-secreta-de-tareas-xyz en la cabecera")
    );
    assert.ok(
      !limpio.includes("clave-secreta-de-tareas-xyz"),
      `la clave se escapó: ${limpio}`
    );
    assert.match(limpio, /···/);
  });
});
