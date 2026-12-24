export const runtime = "nodejs";
export const dynamic = "force-dynamic";
//
// Para saber de un vistazo qué versión está publicada de verdad.
//
// Tres veces seguidas estuvimos discutiendo si un arreglo estaba en Vercel o
// no, mirando de refilón otras respuestas. Con esto se abre la dirección y se
// lee la fecha: si es vieja, el despliegue no pasó, y no hay más que hablar.
const PUBLICADO = "2026-12-24 · revisión completa: tomos, celular, vista previa y el test que fallaba";

export async function GET() {
  return Response.json(
    {
      version: PUBLICADO,
      compilado: process.env.VERCEL_GIT_COMMIT_SHA
        ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)
        : "local",
      tiene: {
        conteos_exactos: true,
        paginado: true,
        total_por_suma_de_tomos: true,
        traducciones_guardadas: true,
        reintento_por_sobrecarga: true,
        guardias_compartidas: true,
        techo_por_visitante: true,
        tiempo_maximo_en_la_base: true,
        clave_de_gemini_en_cabecera: true,
        fondo_del_sitio: true,
        navegacion_con_teclado: true,
        barra_de_lectura: true,
        vectorizacion_sin_colab: true,
        // Diciembre: lo que salió de la revisión completa del sitio.
        tomos_bien_contados: true,
        imagen_para_compartir: true,
        mapa_del_sitio: true,
        atajos_escondidos_en_celular: true,
        banco_de_pruebas_completo: true,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
