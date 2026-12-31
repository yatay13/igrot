// =============================================================================
//  EL INICIO Y LOS RESULTADOS SON DOS DIRECCIONES DISTINTAS
//
//  POR QUÉ ESTE ARCHIVO.
//
//  Hasta el 31/12 el sitio tenía una sola página: `/` era la portada Y los
//  resultados, y la búsqueda se escribía encima («/?q=…&carta=…»).
//  Funcionaba, pero el navegador guarda la última dirección visitada, así que
//  escribir «igrot» en la barra devolvía la última búsqueda con su carta
//  abierta en vez del inicio. Para empezar de cero había que borrar la
//  dirección a mano.
//
//  Ahora son dos: `/` es la portada limpia y `/buscar?…` son los resultados.
//
//  Lo que estos tests cuidan es el detalle que se rompe solo con el tiempo:
//
//    1. QUE EL INICIO NO BUSQUE. Es todo el punto del cambio. Si alguien
//       «simplifica» el componente y saca la bandera, `/` vuelve a quedarse
//       con la última búsqueda encima y nadie se entera hasta usarlo.
//    2. QUE LOS ENLACES VIEJOS SIGAN ANDANDO. Los enlaces de la forma
//       `/?q=…` están en chats y en favoritos de otra gente desde hace meses.
//       Tienen que seguir abriendo la búsqueda, aunque ya no sea ahí.
//    3. QUE EL CAMINO DE VUELTA EXISTA. Si el título deja de ser un enlace,
//       el sitio se queda otra vez sin manera de volver al principio.
//    4. QUE LA PÁGINA DE RESULTADOS NO SE INDEXE. Son infinitas y todas
//       parecidas: indexarlas arrastra para abajo a la portada, que es la que
//       queremos que aparezca.
//
//  Son pruebas de lectura del código. Un test de navegador de verdad sería
//  mejor, pero lo que hay que evitar acá es que alguien borre una línea que
//  «no hace nada visible», y para eso alcanza con mirar que siga estando.
// =============================================================================

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { aLaUrl, desdeLaUrl } from "../app/lib/enlaces.js";

const aquí = dirname(fileURLToPath(import.meta.url));
const ruta = (...p) => join(aquí, "..", ...p);
const leer = (...p) => readFileSync(ruta(...p), "utf8");

const buscador = leer("app", "buscador.js");

describe("las dos páginas existen y son finitas", () => {
  test("el inicio está en app/page.js", () => {
    assert.ok(existsSync(ruta("app", "page.js")));
  });

  test("los resultados están en app/buscar/page.js", () => {
    assert.ok(existsSync(ruta("app", "buscar", "page.js")));
  });

  test("las dos usan EL MISMO buscador, no dos copias", () => {
    // Dos portadas en paralelo se separan solas: alguien arregla una y se
    // olvida de la otra. Por eso es un componente con una bandera.
    const inicio = leer("app", "page.js");
    const resultados = leer("app", "buscar", "page.js");
    assert.match(inicio, /from "\.\/buscador\.js"/);
    assert.match(resultados, /from "\.\.\/buscador\.js"/);
    // Y ninguna de las dos trae lógica propia: son tres líneas.
    assert.ok(!/useState|useEffect|fetch\(/.test(inicio));
    assert.ok(!/useState|useEffect|fetch\(/.test(resultados));
  });

  test("el inicio pasa la bandera y los resultados no", () => {
    assert.match(leer("app", "page.js"), /<Buscador[^>]*\sinicio\s*\/>/);
    const jsx = (leer("app", "buscar", "page.js").match(/<Buscador[^>]*\/>/) || [""])[0];
    assert.ok(jsx, "no se encontró el <Buscador /> de los resultados");
    assert.ok(!/\binicio\b/.test(jsx), "los resultados no llevan la bandera");
  });

  test("cada una monta de nuevo, no reaprovecha la anterior", () => {
    // Sin `key` distinta, React puede reutilizar el componente al pasar de
    // una página a la otra y quedarse con el estado de la anterior adentro.
    assert.match(leer("app", "page.js"), /key="inicio"/);
    assert.match(leer("app", "buscar", "page.js"), /key="buscar"/);
  });
});

describe("el inicio no se queda con nada encima", () => {
  test("buscar desde el inicio NAVEGA, no busca en el lugar", () => {
    const i = buscador.indexOf("if (inicio) {");
    assert.ok(i > 0, "desapareció la rama del inicio");
    const bloque = buscador.slice(i, i + 300);
    assert.match(bloque, /router\.push/);
    assert.match(bloque, /RUTA_DE_RESULTADOS/);
  });

  test("y corta ahí: no sigue y busca igual", () => {
    const i = buscador.indexOf("if (inicio) {");
    const bloque = buscador.slice(i, buscador.indexOf("setBuscando(true)", i));
    assert.match(bloque, /return;/);
  });

  test("la dirección de una búsqueda se arma contra /buscar, no contra donde uno está", () => {
    // Con `window.location.pathname`, una búsqueda hecha desde el inicio se
    // escribiría sobre `/`, que es exactamente lo que vinimos a arreglar.
    const i = buscador.indexOf("const escribirLaUrl");
    const bloque = buscador.slice(i, i + 400);
    assert.match(bloque, /RUTA_DE_RESULTADOS/);
    assert.ok(!/window\.location\.pathname/.test(bloque));
  });

  test("RUTA_DE_RESULTADOS está escrita una sola vez", () => {
    assert.match(buscador, /const RUTA_DE_RESULTADOS = "\/buscar"/);
  });
});

describe("los enlaces viejos no se rompen", () => {
  // La rama del traslado es la del EFECTO de entrada, no la de `buscar`:
  // hay dos `if (inicio)` en el archivo y hacen cosas distintas.
  const traslado = () => {
    const i = buscador.lastIndexOf("if (inicio) {");
    assert.ok(i > 0, "desapareció la rama del traslado");
    return buscador.slice(i, i + 500);
  };

  test("el inicio manda a /buscar lo que le llegue con una búsqueda encima", () => {
    const bloque = traslado();
    assert.match(bloque, /router\.replace/);
    assert.match(bloque, /window\.location\.search/);
    assert.match(bloque, /RUTA_DE_RESULTADOS/);
  });

  test("es replace y no push, para no dejar a nadie encerrado", () => {
    // Con push, el enlace viejo queda en el historial: el botón «atrás»
    // vuelve a él, que reenvía de nuevo a /buscar, y así para siempre.
    const bloque = traslado();
    assert.ok(!/router\.push/.test(bloque.slice(0, bloque.indexOf("router.replace"))));
  });

  test("y sólo se traslada si de verdad trae una búsqueda", () => {
    assert.match(traslado(), /hayAlgo/);
  });

  test("la dirección vieja y la nueva dicen lo mismo", () => {
    // El traslado es sólo de camino: lo que va después del «?» no se toca.
    const busqueda = aLaUrl(
      { tema: "educación", libro: "", festividad: "", anioDesde: "1960", anioHasta: "" },
      "parnasá"
    );
    const antes = desdeLaUrl(busqueda);
    const despues = desdeLaUrl(busqueda);
    assert.equal(antes.consulta, "parnasá");
    assert.equal(despues.filtros.tema, "educación");
    assert.equal(despues.filtros.anioDesde, "1960");
    assert.equal(antes.hayAlgo, true);
  });

  test("una dirección sin nada no dispara ningún traslado", () => {
    assert.equal(desdeLaUrl("").hayAlgo, false);
    assert.equal(desdeLaUrl("?").hayAlgo, false);
    assert.equal(desdeLaUrl("?basura=1").hayAlgo, false);
  });
});

describe("buscar funciona aunque el javascript no haya cargado todavía", () => {
  // Entre que la página se ve y que termina de despertarse pasa casi un
  // segundo. Sin esto, quien apretaba Enter en ese rato perdía la búsqueda:
  // el navegador mandaba el formulario a la misma dirección y no pasaba nada.
  test("el formulario sabe solo adónde ir", () => {
    const i = buscador.indexOf("<form");
    const bloque = buscador.slice(i, i + 400);
    assert.match(bloque, /action=\{RUTA_DE_RESULTADOS\}/);
    assert.match(bloque, /method="get"/);
  });

  test("y la caja tiene nombre, que es lo que arma la dirección", () => {
    const i = buscador.indexOf("<form");
    const bloque = buscador.slice(i, i + 900);
    assert.match(bloque, /name="q"/);
  });

  test("se llama «q», igual que en la dirección de siempre", () => {
    // Si el nombre de la caja y el de la dirección se separan, el envío sin
    // javascript lleva a una búsqueda vacía y nadie se entera.
    assert.equal(aLaUrl({}, "shabat"), "?q=shabat");
    assert.equal(desdeLaUrl("?q=shabat").consulta, "shabat");
  });

  test("con javascript puesto no se recarga nada", () => {
    const i = buscador.indexOf("<form");
    const bloque = buscador.slice(i, i + 700);
    assert.match(bloque, /onSubmit=\{\(e\) => \{\s*e\.preventDefault\(\);/);
  });
});

describe("el camino de vuelta al inicio", () => {
  test("en los resultados, el título es un enlace a /", () => {
    assert.match(buscador, /className="al-inicio" href="\/"/);
  });

  test("hay además un botón «Inicio» a la vista", () => {
    assert.match(buscador, /className="boton-inicio" href="\/"/);
  });

  test("ninguno de los dos aparece en el inicio", () => {
    // Un enlace a la página en la que ya estás no lleva a ningún lado.
    assert.match(buscador, /\{!inicio && \(\s*<a className="boton-inicio"/);
    assert.match(buscador, /\{inicio \? \(/);
  });

  test("los dos tienen estilo, y el título conserva el foco del teclado", () => {
    const css = leer("app", "globals.css");
    assert.match(css, /\.al-inicio\s*\{/);
    assert.match(css, /\.boton-inicio\s*\{/);
    assert.match(css, /\.al-inicio:focus-visible\s*\{/);
  });
});

describe("los resultados no se indexan, pero sí se comparten", () => {
  const layout = leer("app", "buscar", "layout.js");

  test("noindex", () => {
    assert.match(layout, /index:\s*false/);
  });

  test("pero follow, que los enlaces de adentro sí valen", () => {
    assert.match(layout, /follow:\s*true/);
  });

  test("no se bloquea en robots.txt", () => {
    // Si se bloqueara el rastreo, Google no podría LEER el noindex: sabría
    // que la dirección existe y no podría ver que pide no ser indexada.
    const robots = leer("app", "robots.js");
    assert.ok(!/\/buscar/.test(robots));
  });

  test("el mapa del sitio NO lista los resultados", () => {
    // Antes esto exigía que el mapa tuviera exactamente UNA dirección, y se
    // rompió el 31/12 al sumar /privacidad y /terminos, que tienen que estar
    // ahí para que Google pueda leerlas. El código estaba bien; la prueba
    // medía de más.
    //
    // Lo que de verdad importa es lo de abajo: que `/buscar` no esté. Se arma
    // con lo que escribe cada visitante, así que no son direcciones fijas que
    // tenga sentido listar, y ya pide noindex por su cuenta.
    const mapa = leer("app", "sitemap.js");
    const direcciones = (mapa.match(/url:\s*"([^"]+)"/g) || []).map((x) =>
      x.replace(/url:\s*"|"/g, "")
    );
    assert.ok(direcciones.includes("https://igrot.vercel.app"), "falta la portada");
    assert.ok(
      !direcciones.some((d) => d.includes("/buscar")),
      "los resultados no van en el mapa del sitio"
    );
  });
});

describe("el enlace de «Copiar cita»", () => {
  test("copia la dirección que ya está en la barra", () => {
    // Antes armaba «?carta=<id>» a mano y tiraba la búsqueda. La página de
    // resultados necesita la búsqueda para tener algo que mostrar, así que
    // ese enlace abría una portada vacía: no servía para citar nada.
    const i = buscador.indexOf("async function alCopiar");
    assert.ok(i > 0);
    const bloque = buscador.slice(i, i + 1200);
    assert.match(bloque, /const enlace = window\.location\.href/);
    assert.ok(!/\?carta=\$\{encodeURIComponent/.test(bloque));
  });

  test("y la dirección trae la carta abierta, que la escribe alAbrir", () => {
    assert.match(buscador, /alAbrir=\{\(id, abierta\) =>/);
    const i = buscador.indexOf("alAbrir={(id, abierta) =>");
    const bloque = buscador.slice(i, i + 200);
    assert.match(bloque, /escribirLaUrl\(filtros, consultaHecha, abierta \? id : ""/);
  });
});
