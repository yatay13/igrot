/* Una página de resultados NO se indexa, y conviene saber por qué, porque a
   primera vista parece que uno estaría regalando páginas en Google.

   Cada dirección de `/buscar` se arma con lo que escribió un visitante, así
   que no son páginas del sitio: son infinitas, cada una con un pedazo del
   mismo contenido, y todas parecidas entre sí. Google las trata como
   «contenido pobre» y, cuando hay muchas, eso arrastra para abajo a la página
   que SÍ querés que aparezca, que es la portada.

   `follow: true` a propósito: que no se indexe esta página no significa que
   Google tenga que ignorar los enlaces que hay adentro.

   Esto no toca para nada los enlaces compartidos: un enlace a una búsqueda
   sigue abriéndose igual para cualquiera que lo reciba. Lo único que dice es
   que Google no lo liste como si fuera una página del sitio. */
export const metadata = {
  robots: { index: false, follow: true },
};

export default function LayoutDeResultados({ children }) {
  return children;
}
