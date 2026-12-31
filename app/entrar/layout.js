// La pantalla de entrada no se indexa: no tiene contenido que valga la pena
// buscar y, si apareciera en Google, sería la cara del sitio en los
// resultados en vez de la portada.
export const metadata = {
  title: "Entrar — Igrot Kodesh",
  robots: { index: false, follow: false },
};

export default function LayoutDeEntrada({ children }) {
  return children;
}
