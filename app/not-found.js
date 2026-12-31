// =============================================================================
//  LA PÁGINA DE «NO ESTÁ»
//
//  POR QUÉ EXISTE.
//
//  Sin este archivo, Next.js muestra la suya: un «404 — This page could not
//  be found.» en inglés, con la tipografía del sistema, sin los colores del
//  sitio y, sobre todo, SIN NINGUNA SALIDA. Quien llega ahí desde un enlace
//  viejo o de un error de tipeo se encuentra con una pantalla en blanco en
//  otro idioma y se va.
//
//  Lo que hace falta en una página así no es explicar el código de error:
//  es un camino de vuelta. Por eso lo único que tiene es el enlace al
//  buscador, que es lo que la persona venía a usar.
// =============================================================================

import Link from "next/link";

export const metadata = {
  title: "No encontramos esa página — Igrot Kodesh",
  robots: { index: false, follow: true },
};

export default function NoEstá() {
  return (
    <main id="principal" className="envoltorio no-esta">
      <h1>No encontramos esa página</h1>
      <p>
        Puede que el enlace esté viejo o que tenga algo mal escrito. Las cartas
        se buscan desde la portada.
      </p>
      <p>
        <Link className="principal" href="/">
          Ir al buscador
        </Link>
      </p>
    </main>
  );
}
