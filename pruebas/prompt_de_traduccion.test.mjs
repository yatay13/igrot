// =============================================================================
//  QUE LA TRADUCCIÓN NO INVENTE
//
//  POR QUÉ EXISTE ESTE ARCHIVO.
//
//  Al revisar las 25 traducciones ya guardadas, el contenido central era fiel,
//  pero donde el OCR estaba roto el modelo RELLENABA con algo verosímil en vez
//  de avisar. Tres casos reales, encontrados leyendo traducciones contra su
//  hebreo:
//
//    1. Carta `10) יו"ד - חורף תשט"ו`. El hebreo dice `ב"ה, וי מ"ח, היתשטייו`
//       —OCR estropeado de ו' מר-חשון ה'תשט"ו, o sea 6 de Jeshván de 5715— y
//       la traducción puso «18 de Iyar, 5718». Ni el día, ni el mes, ni el
//       año. ÉSTE ES EL GRAVE: el buscador existe para citar cartas, y una
//       fecha inventada no la verifica nadie porque no parece rota.
//    2. «tisión» donde el hebreo dice ציון (tziún, el Ohel). Palabra inventada
//       que suena parecido.
//    3. «taro de Jasidut», un acrónimo desplegado a la fuerza.
//
//  El prompt YA decía «si una parte es ilegible, poné [ilegible]». No alcanzó,
//  y se entiende por qué: una fecha estropeada no se ve ilegible. Se ven
//  letras hebreas, mal leídas, y el modelo las descifra. Por eso ahora hay
//  reglas aparte para las fechas y para los nombres y acrónimos, que son
//  justo los lugares donde inventar hace daño.
//
//  Estos tests NO prueban que el modelo obedezca —eso no se puede probar sin
//  gastar cuota— sino que las reglas SIGAN EN EL PROMPT. Es lo que hace falta:
//  el riesgo real es que alguien, limpiando, borre una regla que parece
//  redundante y la alucinación vuelva sin que nadie se entere.
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const aquí = dirname(fileURLToPath(import.meta.url));
const servicios = readFileSync(join(aquí, "..", "app", "lib", "servicios.js"), "utf8");

// El cuerpo de armarPrompt, sin los comentarios, para no dar por buena una
// regla que quedó explicada pero no escrita.
const armarPrompt = (() => {
  const desde = servicios.indexOf("function armarPrompt(");
  assert.notEqual(desde, -1, "no se encontró armarPrompt en servicios.js");
  const hasta = servicios.indexOf("\n}", desde);
  return servicios
    .slice(desde, hasta)
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");
})();

test("sigue estando la regla de [ilegible]", () => {
  assert.match(armarPrompt, /\[ilegible\]/);
  assert.match(armarPrompt, /en vez de inventar/);
});

test("las fechas tienen su propia regla, que es el caso que falló", () => {
  assert.match(
    armarPrompt,
    /fechas[\s\S]{0,80}no se adivinan/i,
    "sin una regla explícita para las fechas vuelve el «18 de Iyar, 5718»",
  );
});

test("la regla de las fechas dice qué hacer, no sólo qué no hacer", () => {
  // Una prohibición sola deja al modelo sin salida y elige inventar igual.
  assert.match(armarPrompt, /dejá esa parte en hebreo entre corchetes/);
});

test("la regla de las fechas cubre el día, el mes y el año por separado", () => {
  // En el caso real fallaron los tres. Si la regla hablara sólo «de la fecha»
  // el modelo podría dar por buena una lectura parcial.
  for (const parte of ["día", "mes", "año"]) {
    assert.ok(
      armarPrompt.includes(parte),
      `la regla de fechas no menciona el ${parte}`,
    );
  }
});

test("los nombres y acrónimos tienen regla propia", () => {
  // Esto es «tisión» y «taro de Jasidut».
  assert.match(armarPrompt, /nombres propios/);
  assert.match(armarPrompt, /acrónimos/);
  assert.match(armarPrompt, /Nunca inventes una palabra que suene parecido/);
});

test("no se perdió ninguna de las reglas viejas", () => {
  assert.match(armarPrompt, /hebreo rabínico salido de un OCR/);
  assert.match(armarPrompt, /Conservá los saltos de párrafo/);
  assert.match(armarPrompt, /sin comentarios y sin/);
  assert.match(armarPrompt, /sin completarlo ni resumirlo/);
});

test("el pedido sigue empezando y terminando con la orden de traducir", () => {
  // Está comentado en el código y por buenas razones: cuando las
  // prohibiciones iban adelante y en imperativo, el modelo a veces devolvía
  // el hebreo sin traducir. Las reglas nuevas se agregaron EN EL MEDIO.
  assert.match(armarPrompt, /Traducí al \$\{nombreIdioma\} el siguiente texto/);
  const traducir = armarPrompt.indexOf("Traducí al ${nombreIdioma}");
  const fechas = armarPrompt.indexOf("no se adivinan");
  assert.ok(
    fechas < traducir,
    "las reglas tienen que ir en el arreglo, antes de armar el pedido final",
  );
});

test("las reglas nuevas valen para un tramo y para una carta entera", () => {
  // Las reglas condicionadas a `total > 1` se arman con un ternario. Las de
  // fechas y nombres NO tienen que estar condicionadas: el encabezado con la
  // fecha aparece en el primer tramo, pero también en una carta de una sola
  // parte.
  const renglónFechas = armarPrompt
    .split("\n")
    .findIndex((l) => l.includes("no se adivinan"));
  const anterior = armarPrompt.split("\n")[renglónFechas - 1] || "";
  assert.ok(
    !anterior.includes("total > 1"),
    "la regla de las fechas no puede depender de que sean varios tramos",
  );
});
