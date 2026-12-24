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
//  25/12 el registro de /tareas mostró que estaba vectorizando con
//  `gemini-embedding-2-preview`, mientras el corpus estaba hecho con otro. Se
//  midió contra la base y los dos resultaron compatibles — pero eso fue
//  suerte, y la suerte no se testea. Lo que se testea es que la próxima vez
//  el sitio prefiera el modelo que ya hizo el corpus, y que quede anotado
//  cuál usó, que es lo único que permite darse cuenta a tiempo.
// ===========================================================================

import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { conElModeloDelCorpusAdelante } from "../app/lib/servicios.js";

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
