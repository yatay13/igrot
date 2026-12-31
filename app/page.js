"use client";

/* ===========================================================================
   EL INICIO
   ---------------------------------------------------------------------------
   Esta dirección —igrot.vercel.app, a secas— es la portada y nada más. No
   trae resultados, no recuerda la última búsqueda y no deja ninguna carta
   abierta: quien entra acá empieza de cero, siempre.

   Antes `/` hacía las dos cosas, portada y resultados, y la búsqueda se
   escribía encima (`/?q=…&carta=…`). El problema no era técnico sino de uso:
   el navegador guarda la última dirección visitada, así que escribir «igrot»
   en la barra devolvía la última búsqueda con su carta abierta, y para volver
   a empezar había que borrar la dirección a mano.

   El buscador de verdad vive en `app/buscador.js` y es el mismo componente
   para las dos páginas. La única diferencia es la bandera `inicio`, que acá
   hace que: (a) no se busque nada al entrar, y (b) buscar lleve a `/buscar`
   en vez de escribir la búsqueda sobre esta dirección.

   El `key` no es decorativo: obliga a React a montar el componente de nuevo
   al pasar de una página a la otra, en vez de reaprovechar el que ya estaba
   con el estado de la página anterior adentro.
   =========================================================================== */

import Buscador from "./buscador.js";

export default function Inicio() {
  return <Buscador key="inicio" inicio />;
}
