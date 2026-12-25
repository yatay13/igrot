// ===========================================================================
//  ESPERAR A QUE VUELVA LA CUOTA, SIN QUE HAYA QUE VOLVER A APRETAR NADA
//
//  POR QUÉ ESTE ARCHIVO EXISTE.
//
//  Vectorizar el corpus entero son miles de llamadas a Gemini y la cuota
//  gratuita se agota todos los días, así que el trabajo lleva varios días.
//  Antes la tarea paraba al agotarse la cuota y había que acordarse de
//  entrar al día siguiente a apretar Empezar; con olvidarse una vez, el
//  trabajo quedaba a medias sin que nada pareciera roto.
//
//  Ahora espera sola. Lo único que puede fallar en silencio es la cuenta de
//  CUÁNDO vuelve: si da de menos, se gasta un pedido para que lo rechacen y
//  se vuelve a esperar; si da de más, se pierden horas de cuota. Por eso la
//  cuenta va probada, y sobre todo en los bordes: el cambio de día y el
//  horario de verano de California, que es lo que rompe las cuentas de husos
//  hechas a mano.
// ===========================================================================

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// La función vive dentro de la página, que es un componente de React y no se
// puede importar desde acá. Se la saca del archivo y se la evalúa suelta: lo
// que se quiere probar es la cuenta, no React.
const fuente = readFileSync(new URL("../app/tareas/page.js", import.meta.url), "utf8");
const trozo = fuente.match(/function cuandoVuelveLaCuota[\s\S]*?\n}/);
assert.ok(trozo, "no encontré cuandoVuelveLaCuota en app/tareas/page.js");
const cuandoVuelveLaCuota = eval(`(${trozo[0].replace("function cuandoVuelveLaCuota", "function")})`);

/** Qué hora es en California en ese instante, como número de horas. */
function horaEnCalifornia(fecha) {
  const t = fecha.toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const [h, m] = t.split(":").map(Number);
  return (h % 24) + m / 60;
}

describe("cuándo vuelve la cuota diaria de Gemini", () => {
  const casos = [
    ["media mañana en invierno", "2026-12-25T18:00:00Z"],
    ["media tarde en invierno", "2026-12-25T23:30:00Z"],
    ["diez minutos antes de medianoche", "2026-12-26T07:50:00Z"],
    ["en pleno horario de verano", "2026-07-15T18:00:00Z"],
    ["recién renovada", "2026-12-26T08:30:00Z"],
  ];

  for (const [qué, cuándo] of casos) {
    test(`${qué}: reintenta pasada la medianoche de California`, () => {
      const ahora = new Date(cuándo);
      const vuelve = new Date(cuandoVuelveLaCuota(ahora));

      // Siempre adelante, nunca en el pasado.
      assert.ok(vuelve > ahora, "la hora de reintento quedó en el pasado");

      // Y nunca más de un día: si diera más, se perderían horas de cuota.
      const horas = (vuelve - ahora) / 3600000;
      assert.ok(horas <= 24, `esperaría ${horas.toFixed(1)} h, que es más de un día`);

      // Lo que importa: que allá ya sea pasada la medianoche. Se admite la
      // yapa de quince minutos y nada más, porque llegar antes significa
      // gastar un pedido para que lo rechacen.
      const horaAllá = horaEnCalifornia(vuelve);
      assert.ok(
        horaAllá >= 0.2 && horaAllá <= 0.6,
        `reintentaría a las ${horaAllá.toFixed(2)} de California, no justo pasada la medianoche`
      );
    });
  }

  test("si el navegador no conoce la zona horaria, igual devuelve algo usable", () => {
    const deVerdad = Date.prototype.toLocaleString;
    Date.prototype.toLocaleString = function () {
      throw new Error("este navegador no sabe de zonas horarias");
    };
    try {
      const ahora = new Date("2026-12-25T18:00:00Z");
      const horas = (cuandoVuelveLaCuota(ahora) - ahora) / 3600000;
      assert.ok(horas > 0 && horas <= 24, `esperaría ${horas} h`);
    } finally {
      Date.prototype.toLocaleString = deVerdad;
    }
  });

  test("la página corta después de varias esperas, no gira para siempre", () => {
    assert.match(fuente, /MAXIMAS_ESPERAS_DE_CUOTA\s*=\s*\d+/);
    assert.match(fuente, /esperasDeCuota\s*>\s*MAXIMAS_ESPERAS_DE_CUOTA/);
  });

  test("mientras espera se puede parar: la espera mira quieroParar", () => {
    const bloque = fuente.match(/while \(!quieroParar\.current && Date\.now\(\) < vuelveEn\)/);
    assert.ok(bloque, "la espera no consulta quieroParar, así que el botón Parar no respondería");
  });
});
