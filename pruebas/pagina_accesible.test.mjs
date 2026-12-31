// =============================================================================
//  LO QUE SE ENCONTRÓ AUDITANDO EL SITIO PUBLICADO
//
//  POR QUÉ ESTE ARCHIVO.
//
//  La auditoría del 31/12 corrió el sitio de verdad con un navegador
//  (Playwright + axe-core) en escritorio y celular, claro y oscuro, y a 320
//  píxeles de ancho. Salió muy limpio: cero errores de consola, cero
//  problemas de contraste, nada que se desborde, ningún botón más chico que
//  el dedo. Pero quedaron cuatro cosas, y las cuatro son invisibles si uno
//  mira la pantalla:
//
//    1. EL BUSCADOR ESTABA FUERA DE TODO PUNTO DE REFERENCIA. axe-core lo
//       marcaba como «todo el contenido tiene que estar dentro de un
//       landmark». En la práctica: quien navega con lector de pantalla salta
//       de región en región, y la caja de buscar —lo único que hay que usar
//       en esta página— no era ninguna región.
//    2. LA BÚSQUEDA NO AVISABA NADA. Como no recarga la página, para el
//       lector de pantalla no pasaba nada: ni «buscando», ni «463 cartas»,
//       ni «no se encontró ninguna».
//    3. NO HABÍA robots.txt. El mapa del sitio existía y nadie lo anunciaba,
//       y /tareas y /api quedaban abiertos al rastreo.
//    4. LA PÁGINA DE «NO ESTÁ» ERA LA DE FÁBRICA, en inglés y sin salida.
//
//  Los tests de acá vigilan que esas cuatro sigan arregladas. Son de
//  lectura del código, no de navegador: lo que hay que evitar es que alguien
//  saque un atributo que «no se ve» porque justamente no se ve.
// =============================================================================

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const aquí = dirname(fileURLToPath(import.meta.url));
const leer = (...p) => readFileSync(join(aquí, "..", ...p), "utf8");

const pagina = leer("app", "buscador.js");
const css = leer("app", "globals.css");

describe("el buscador es una región con nombre", () => {
  test("el formulario lleva role=search", () => {
    assert.match(pagina, /role="search"/);
  });

  test("y un nombre, porque una región sin nombre no sirve para saltar", () => {
    assert.match(pagina, /aria-label="Buscar cartas"/);
  });
});

describe("la búsqueda se anuncia en voz alta", () => {
  test("hay una región viva en los resultados", () => {
    assert.match(pagina, /role="status"\s+aria-live="polite"/);
  });

  test("la región existe SIEMPRE, no sólo cuando hay algo que decir", () => {
    // Una región viva que aparece junto con su contenido no se anuncia: el
    // lector tiene que haberla visto antes para notar el cambio. Por eso el
    // párrafo se dibuja siempre y lo que cambia es su texto.
    const i = pagina.indexOf('role="status"');
    assert.ok(i > 0);
    const alrededor = pagina.slice(i - 400, i);
    assert.ok(
      !/\{\s*anuncio\s*&&/.test(alrededor),
      "la región viva está condicionada: así no se anuncia"
    );
  });

  test("dice los cuatro estados: buscando, error, sin resultados y cuántas", () => {
    const i = pagina.indexOf("const anuncio");
    assert.ok(i > 0, "no está el texto del anuncio");
    const bloque = pagina.slice(i, i + 900);
    assert.match(bloque, /Buscando/);
    assert.match(bloque, /No se pudo buscar/);
    assert.match(bloque, /No se encontró ninguna carta/);
    assert.match(bloque, /cartas encontradas/);
  });

  test("y no se ve con los ojos", () => {
    assert.match(pagina, /className="solo-lectores"/);
    assert.match(css, /\.solo-lectores\s*\{/);
    // `display:none` y `visibility:hidden` también lo esconden del lector,
    // que es justo lo contrario de lo que hace falta.
    const i = css.indexOf(".solo-lectores");
    const regla = css.slice(i, css.indexOf("}", i));
    assert.ok(!/display:\s*none/.test(regla));
    assert.ok(!/visibility:\s*hidden/.test(regla));
    assert.match(regla, /clip-path|clip:/);
  });
});

describe("robots.txt", () => {
  const robots = leer("app", "robots.js");

  test("existe y anuncia el mapa del sitio", () => {
    assert.match(robots, /sitemap/i);
    assert.match(robots, /igrot\.vercel\.app\/sitemap\.xml/);
  });

  test("deja fuera del rastreo el panel de tareas y las rutas de datos", () => {
    assert.match(robots, /\/tareas/);
    assert.match(robots, /\/api\//);
  });
});

describe("la página de «no está»", () => {
  const noEsta = leer("app", "not-found.js");

  test("está en castellano", () => {
    assert.match(noEsta, /No encontramos esa página/);
    assert.ok(!/could not be found/i.test(noEsta));
  });

  test("ofrece una salida, que es lo único que hace falta ahí", () => {
    assert.match(noEsta, /href="\/"/);
    assert.match(noEsta, /Ir al buscador/);
  });

  test("y no se indexa", () => {
    assert.match(noEsta, /index:\s*false/);
  });
});

describe("el reparo sobre una traducción que no coincide con la ficha", () => {
  test("la página muestra los avisos que manda el servidor", () => {
    assert.match(pagina, /avisosDeTraduccion/);
    assert.match(pagina, /aviso-traduccion/);
  });

  test("y le dice a la persona qué hacer con eso", () => {
    const i = pagina.indexOf("aviso-traduccion");
    const bloque = pagina.slice(i, i + 700);
    assert.match(bloque, /usá la fecha de la ficha/i);
  });

  test("el aviso tiene estilo propio y va antes del texto traducido", () => {
    assert.match(css, /\.aviso-traduccion\s*\{/);
    const iAviso = pagina.indexOf("aviso-traduccion");
    const iTexto = pagina.indexOf("{traduccion}", iAviso);
    assert.ok(iTexto > iAviso, "el aviso quedó después de la traducción");
  });
});

// =============================================================================
//  EL SALTO DEL TECLADO TIENE QUE LLEGAR A ALGÚN LADO (31/12)
//
//  El enlace «Saltar al contenido» vive en el LAYOUT RAÍZ, así que sale en
//  todas las páginas. Hasta hoy apuntaba a `#resultados`, un ancla que existe
//  sólo en la página del buscador: en /privacidad, /terminos, /entrar,
//  /tareas y en la de «no está», el primer tabulador ofrecía un salto que no
//  llevaba a ningún lado.
//
//  No se ve leyendo el código —cada archivo está bien por separado— y no lo
//  encuentra ningún test de los de antes. Lo encontró axe-core corriendo
//  contra el sitio en vivo.
//
//  La regla, y lo que vigila esto: el layout apunta a `#principal`, y CADA
//  página pone ese id en su <main>. Si alguien agrega una página nueva y se
//  olvida, este archivo lo caza.
// =============================================================================
describe("el salto del teclado llega a algún lado en todas las páginas", () => {
  const layout = leer("app", "layout.js");

  test("el layout apunta a #principal", () => {
    assert.match(layout, /href="#principal"/);
    assert.ok(
      !layout.includes('href="#resultados"'),
      "sigue apuntando a #resultados, que no existe fuera del buscador"
    );
  });

  for (const [donde, ...ruta] of [
    ["el buscador", "app", "buscador.js"],
    ["la de «no está»", "app", "not-found.js"],
    ["la de entrar", "app", "entrar", "page.js"],
    ["la de privacidad", "app", "privacidad", "page.js"],
    ["la de condiciones", "app", "terminos", "page.js"],
    ["la de tareas", "app", "tareas", "page.js"],
  ]) {
    test(`${donde} tiene <main id="principal">`, () => {
      assert.match(leer(...ruta), /<main[^>]*id="principal"/);
    });
  }
});

// =============================================================================
//  EL NOMBRE DE UN CONTROL TIENE QUE CONTENER LO QUE SE VE (WCAG 2.5.3)
//
//  El título del sitio es un enlace al inicio, y llevaba
//  aria-label="Volver al inicio". Se ve «אגרות קודש / Buscador de las cartas
//  del Rebe de Lubavitch» y el nombre accesible decía otra cosa: quien maneja
//  la computadora por voz y dice «hacé clic en Igrot Kodesh» no encontraba
//  nada. axe-core lo marca como «serious».
// =============================================================================
describe("el título que es enlace no se renombra", () => {
  test("el enlace al inicio no lleva aria-label", () => {
    const i = pagina.indexOf('className="al-inicio"');
    assert.ok(i > 0, "no se encontró el enlace del título");
    const trozo = pagina.slice(i, i + 160);
    assert.ok(
      !trozo.includes("aria-label"),
      `el nombre accesible tapa al texto visible: ${trozo}`
    );
  });
});
