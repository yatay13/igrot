// =============================================================================
//  QUE EL SITIO NO SIRVA UNA COPIA VIEJA DE LA BASE
//
//  POR QUÉ EXISTE ESTE ARCHIVO.
//
//  Next.js guarda las respuestas de `fetch` en su Data Cache. En Vercel ese
//  caché es persistente y se comparte entre invocaciones, así que una
//  respuesta de Supabase puede quedar guardada y servirse después de que la
//  base cambió. Declarar la ruta `force-dynamic` NO alcanza: eso decide si la
//  página se vuelve a armar, no si el `fetch` de adentro sale de verdad.
//
//  CÓMO APARECIÓ. Se corrigieron 3.274 cartas en Supabase (el apóstrofo que
//  el OCR leía como iud). Se comprobó desde DOS sesiones distintas del editor
//  SQL que la base había quedado bien, y el sitio seguía devolviendo el texto
//  viejo. No era el CDN: la respuesta venía con x-vercel-cache: MISS y
//  cambiarle la dirección tampoco servía. Era esta capa, que no mira la
//  dirección de entrada.
//
//  Es la peor clase de falla: no rompe nada, no avisa, y el lector ve datos
//  que ya no existen. Para un corpus que se sigue corrigiendo, la base tiene
//  que ser la única fuente.
//
//  Estos tests leen el archivo. No prueban el comportamiento de Vercel —eso no
//  se puede probar desde acá— sino que la línea que lo evita siga estando, que
//  es lo que de verdad se puede perder en una limpieza.
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const aquí = dirname(fileURLToPath(import.meta.url));
const servicios = readFileSync(join(aquí, "..", "app", "lib", "servicios.js"), "utf8");

// El cuerpo de pedirleALaBase, que es por donde pasan TODAS las lecturas.
const fn = (() => {
  const desde = servicios.indexOf("async function pedirleALaBase(");
  assert.notEqual(desde, -1, "no se encontró pedirleALaBase");
  const hasta = servicios.indexOf("\n}", desde);
  return servicios.slice(desde, hasta);
})();

test("las llamadas a la base piden no-store", () => {
  assert.match(fn, /cache:\s*"no-store"/);
});

test("el no-store se aplica a lo que se manda, no queda de adorno", () => {
  // El riesgo real: declarar la variable y después seguir mandando `opciones`.
  assert.match(fn, /pedirConTiempo\(url,\s*sinCache,/);
  assert.doesNotMatch(
    fn,
    /pedirConTiempo\(url,\s*opciones,/,
    "quedó una llamada que manda las opciones sin el no-store",
  );
});

test("el no-store sale de las opciones que entran, sin pisarlas", () => {
  // Si se escribiera { cache: "no-store", ...opciones } el orden daría vuelta
  // el efecto cuando quien llama mande su propio `cache`.
  assert.match(fn, /\{\s*\.\.\.opciones,\s*cache:\s*"no-store"\s*\}/);
});

test("sigue habiendo reintento: el arreglo no se comió esa parte", () => {
  assert.match(fn, /for \(let i = 0; i < tiempos\.length; i\+\+\)/);
  assert.match(servicios, /export const TIEMPOS_DE_INTENTO_MS/);
});

test("las llamadas a Gemini NO llevan no-store, que ahí no haría falta", () => {
  // Acotar el cambio es parte del cambio: son POST y no se cachean.
  const desde = servicios.indexOf("async function pedirConTiempo(");
  const hasta = servicios.indexOf("\n}", desde);
  assert.doesNotMatch(
    servicios.slice(desde, hasta),
    /no-store/,
    "el no-store tiene que estar en la capa de la base, no en el fetch general",
  );
});

test("el porqué quedó escrito en el código", () => {
  // Sin esto, el día que alguien vea `cache: "no-store"` lo va a borrar por
  // parecer innecesario, y la falla vuelve sin que nadie se entere.
  assert.match(fn, /Data Cache/);
  assert.match(fn, /force-dynamic/);
});
