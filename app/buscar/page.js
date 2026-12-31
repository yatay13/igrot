"use client";

/* ===========================================================================
   LOS RESULTADOS
   ---------------------------------------------------------------------------
   Acá sí la dirección guarda la búsqueda entera —el texto, los filtros y la
   carta abierta— porque es lo que hace que un enlace compartido funcione, que
   recargar no pierda nada y que el botón «atrás» vuelva a los resultados en
   vez de irse del sitio.

   Los enlaces viejos de la forma `/?q=…` siguen andando: el inicio los manda
   acá con todo lo que traían. Ver el comentario en app/buscador.js.
   =========================================================================== */

import Buscador from "../buscador.js";

export default function Resultados() {
  return <Buscador key="buscar" />;
}
