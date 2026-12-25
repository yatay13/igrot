export const runtime = "nodejs";
export const dynamic = "force-dynamic";
//
// Para saber de un vistazo qué versión está publicada de verdad.
//
// Tres veces seguidas estuvimos discutiendo si un arreglo estaba en Vercel o
// no, mirando de refilón otras respuestas. Con esto se abre la dirección y se
// lee la fecha: si es vieja, el despliegue no pasó, y no hay más que hablar.
const PUBLICADO = "2026-12-25 · detalles de la ficha, titulo de pestana que dice que se busco, y dos cabeceras mas";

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
        // 25/12: lo que salió de cerrar la revisión.
        escritura_cerrada_para_anon: true,
        etiquetas_de_tema_limpias: true,
        temas_especificos_en_orden_alfabetico: true,
        fichas_con_titulo_que_distingue: true,
        letras_arabes_del_ocr_arregladas: true,
        numero_de_carta_solo_en_tomos_impresos: true,
        pagina_solo_en_tomos_impresos: true,
        titulo_por_tema_cuando_no_hay_mas_datos: true,
        seguir_leyendo_por_el_tomo: true,
        tomo_12_cargado: true,
        resumen_en_hebreo_bien_orientado: true,
        cartas_partidas_fusionadas: true,
        anio_del_mes_hebreo: true,
        anio_corregido_nun_por_iud: true,
        tarea_de_resumenes_y_temas: true,
        // 25/12, al cierre: los 458 del tomo 12 y los 65 sueltos, escritos a mano.
        todas_las_cartas_con_resumen_en_castellano: true,
        todas_las_cartas_con_temas: true,
        vocabulario_de_temas_sin_etiquetas_nuevas: true,
        // 25/12, segunda vuelta. El detector de «qué falta vectorizar» sólo
        // veía 458 de 1.360 cartas, y del castellano no miraba nada.
        vectores_viejos_detectados_por_md5: true,
        vectorizacion_del_castellano: true,
        clave_de_tareas_recordada: true,
        // 25/12, vuelta de seguridad.
        pedidos_de_otros_sitios_cortados: true,
        techo_por_visitante_no_falsificable: true,
        clave_aparte_para_escribir: true,
        // 25/12, los vectores. Dos modelos de embeddings son dos idiomas: si se
        // mezclan, la búsqueda no falla, se vuelve inútil sin avisar.
        modelo_de_embeddings_anotado: true,
        se_prefiere_el_modelo_del_corpus: true,
        // Lo más importante del 25/12: cuando el modelo preferido se quedaba
        // sin cuota, el código pasaba al siguiente modelo y seguía guardando.
        // Cada modelo arma su propio espacio vectorial, así que eso partió el
        // corpus en dos mitades que no se hablaban. Con esta bandera en true
        // se puede confirmar que el arreglo está publicado ANTES de gastar un
        // día de cuota vectorizando.
        la_cuota_no_cambia_de_modelo: true,
        // Con miles de llamadas por delante y cuota diaria, el trabajo lleva
        // varios días. Antes había que acordarse de entrar cada mañana a
        // apretar Empezar. Ahora se deja la pestaña abierta y sigue sola.
        espera_sola_a_que_vuelva_la_cuota: true,
        // Con GEMINI_API_KEY_TAREAS puesta en Vercel, vectorizar el corpus
        // deja de comerle la cuota a las búsquedas de los visitantes.
        cuota_aparte_para_el_mantenimiento: true,
        // De mirar el sitio publicado como lo mira un visitante.
        titulo_de_pestana_con_la_busqueda: true,
        ficha_sin_datos_repetidos: true,
        ventana_aislada_de_quien_la_abrio: true,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
