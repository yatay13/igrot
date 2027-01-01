# Buscador de las Igrot Kodesh — estado del proyecto

**Versión de este documento: 2026-11-23.**

Esto es para que el proyecto se pueda retomar desde cero, con cualquiera y en
cualquier momento, sin depender de que yo recuerde nada. Mi memoria de trabajo
se borra: ya se borró tres veces durante este proyecto, y las tres veces se
perdieron archivos que no estaban guardados en ningún lado. Este documento es
la defensa contra eso.

**Guardalo en tu Drive, junto a los cuadernos.** Si alguna vez empezás una
conversación nueva conmigo sobre esto, pegame este archivo primero y arrancamos
donde estábamos.

---

## 1. Qué es el proyecto

Un buscador con inteligencia artificial y memoria vectorial sobre las **Igrot
Kodesh**, las cartas del Rebe de Lubavitch. Se puede buscar por significado
(no sólo por palabras exactas) y filtrar por tomo, fecha, año, festividad y
tema. Las cartas se pueden traducir a varios idiomas.

Las cartas empiezan con **ב"ה** y terminan con la firma del Rebe. Eso es lo que
permite cortarlas automáticamente dentro de un tomo.

### Restricciones permanentes

- **No usar nada de la otra conversación** donde se mandó el mismo pedido al
  principio. Todo se rehízo de cero acá.
- Ariel trabaja en **Windows con PowerShell** y tiene poca experiencia de
  terminal y de despliegue. Todo lo que tenga que hacer él va explicado
  **paso a paso, con los clics**, sin suponer conocimientos previos. Esto no
  hace falta pedirlo: va siempre.
- **Un archivo por mensaje**, y decir si es para **PEGAR** (un `.py`, va dentro
  de una celda de Colab) o para **SUBIR** (un `.ipynb`, va con
  `Archivo → Subir notebook`, nunca se abre ni se copia). Esta regla salió de
  un error real: se pegó el JSON de un `.ipynb` dentro de una celda y dio
  `NameError: name 'null' is not defined`.

---

## 2. Dónde está cada cosa

| Qué | Dónde |
|---|---|
| Cuadernos de Colab | El Drive de Ariel |
| PDFs de los tomos | `MyDrive/igrot_cartas` |
| Cartas sueltas (2.152 PDFs) | Drive, carpeta de cartas sueltas |
| Cartas cortadas y enriquecidas | `MyDrive/igrot_enriquecidas/cartas_enriquecidas.jsonl` |
| Vectores | `MyDrive/igrot_enriquecidas/vectores.jsonl` |
| Base de datos | Supabase (tablas `libros`, `cartas`, `chunks`, `traducciones`) |
| Sitio web | Repositorio `github.com/yatay13/igrot`, desplegado en Vercel |

### Los cuadernos

1. **`02_segmentar_cartas.ipynb`** — corta los PDFs en cartas. Secciones 15 a 19
   son las de las cartas sueltas.
2. **`03_enriquecer_con_gemini.ipynb`** — le pide a Gemini el resumen en
   castellano, los temas, el destinatario y la fecha cuando falta.
3. **`04_vectores_y_base.ipynb`** — genera los vectores y sube todo a Supabase.

### Los módulos de código

Viven **embebidos dentro de los cuadernos** con `%%writefile`, y es así a
propósito: el cuaderno es lo único que sobrevive a que se recicle el contenedor.

- `segmentador.py` — corta un tomo en cartas. Tiene la tabla
  `FESTIVIDADES_TEXTO` con los 23 nombres canónicos de festividad.
- `cartas_sueltas.py` — corta las cartas sueltas, que son otro problema
  (ver sección 4).
- `enriquecedor.py` — arma el pedido a Gemini y aplica la respuesta.
- `cargador.py` — arma las filas y las sube a Supabase.
- `texto_legado.py` — arregla el hebreo mal codificado.

---

## 3. En qué estado está (al 2026-10-09)

| Cosa | Estado |
|---|---|
| Cartas en la base | **7.717** en **18 libros** |
| Con fecha | 6.710 (86%), de 1924 a 1981 |
| Con resumen en castellano | 7.717 (100%) |
| Vectores en español | 7.717 (100%) |
| **Vectores en hebreo** | **7.717 (100%)** — terminado el 2026-10-11 |
| Pedazos vectorizados en total | 19.178 (7.719 en español, 11.461 en hebreo) |
| Tiempo de una búsqueda | 0,06 s (antes del arreglo del 11/10: 11,46 s) |
| Etiquetas de tema | 175 |
| Fechas/festividades | 29 |
| Cartas sin ningún tema | 57 |
| Cartas invisibles a los dos filtros | 2 (ya venían así de Gemini) |
| Tomos escaneados sin OCR | 15 (tomos 3 a 9 y 13 a 19), 7.139 páginas |

---

## 4. Las decisiones técnicas que costaron encontrar

Esta es la sección que más vale. Cada una de estas salió de un error real y
volver a tropezar con ellas cuesta horas.

### El hebreo mal codificado
Los PDFs viejos traen bytes **cp1255 leídos como mac_roman**. Se arregla con
`linea.encode('mac_roman').decode('cp1255')`. Y la letra **נ se convierte en
U+F8FF**, un carácter privado de Apple que **se pierde al copiar y pegar**.

### Orden visual contra orden lógico
Son **dos problemas distintos** y se confunden fácil:
- renglón entero al revés → lo arregla `texto_legado`;
- palabras en orden invertido → lo arregla el segmentador.

El detector más confiable, porque no depende del contenido, son las **letras
finales ךםןףץ**: si aparecen al principio de una palabra, el texto está
espejado.

### Las cartas sueltas NO se cortan con `sg.segmentar`
`sg.segmentar` está hecho para un tomo y **devuelve 0 cartas** en una carta
suelta de verdad, porque `descartar_introduccion` tira los bloques que no
tienen número impreso, fórmula de cierre y firma. Hay que usar las piezas de
abajo (`_construir_documento`, `encontrar_limites`, `_analizar_carta`)
directamente, que es lo que hace `cartas_de_un_archivo`.

### El corte por numeración no sirve en un PDF de una página
Hay dos evidencias para cortar: los marcadores **ב"ה** y la **cadena de
numeración correlativa**. En un PDF de una página la cadena no significa nada
—agarra años y números de página— y producía 5 "cartas" donde había 2. De ahí
`solo_aperturas_bh=True`.

### Los meses del nombre del archivo cuentan desde Tishrei
`5718-03-06` → mes 3 = **Kislev**. Medido: 91% de acuerdo sobre 122
comparables, ~90% sobre 1.948, y confirmado contra dos cartas reales.

### Un solo rango de años válido, en los tres módulos
`ANIO_MIN, ANIO_MAX = 5680, 5755` (1920–1995). Que el enriquecedor usara otro
rango produjo el informe absurdo «AÑOS CUBIERTOS: de 1924 a 2021».

### El `drive.mount` de Colab
Los tres controles de Colab corren **antes** de mirar `force_remount`, así que
`force_remount=True` **no sirve** para montar sobre una carpeta con archivos:
sólo sirve para rehacer un montaje que ya existe. Lo único que resuelve una
carpeta que estorba es **correrla a un lado**. Y hay que comprobar
`os.path.ismount`: sin eso, una carpeta común llamada `MyDrive` se hace pasar
por Drive y todo lo demás busca los archivos en una carpeta vacía.

### Supabase y PostgREST
- `select=count` dispara un `count(*)` completo → **timeout 57014**. Para saber
  si una tabla existe hay que preguntar `select=*` con `limit=1`.
- **`42703`** («no existe la columna») significa que la **tabla sí existe**.
  404 es la tabla que falta.
- `traducciones` tiene clave compuesta `(carta_id, idioma)` y **no tiene `id`**.
- El editor SQL de Supabase muestra **filas**, no `raise notice`, y sólo el
  resultado de la **última** instrucción. Todo diagnóstico tiene que ser una
  consulta que devuelve filas.

### Las dos ortografías de las festividades
**Esta es la trampa más sutil del proyecto.** Los temas los escribe Gemini y las
festividades las detecta `segmentador.py` del hebreo, con dos transliteraciones
distintas:

| Tema (Gemini) | Festividad (canónica) |
|---|---|
| Yud Tet Kislev | Iud-Tet Kislev |
| Jánuca | Janucá |
| Yom Kipur | Iom Kipur |
| Lag Baomer | Lag BaOmer |
| Rosh Jodesh | Rosh Jódesh |
| Yud Shevat | Iud Shvat |
| Yud Bet Tamuz | Iud-Bet Tamuz |

Comparar los dos textos literalmente da **cero coincidencias** y hace parecer
que ninguna carta tiene la festividad anotada. Yo me comí ese error y por poco
dejo el desplegable con pares de entradas gemelas.

### El filtro de festividades miraba una sola columna
`buscar_cartas` filtraba sólo por `c.festividades` y `facetas_de_cartas` armaba
el desplegable sólo con esa columna. **`festividades_mencionadas` no la leía
nadie**, con cientos de cartas adentro. Ya está arreglado: las dos funciones
leen las dos columnas.

Lo que quieren decir las dos columnas:
- `festividades` → la carta está **fechada** en esa festividad;
- `festividades_mencionadas` → la carta **habla** de esa festividad.

### El índice vectorial estaba y la consulta no lo usaba

Al subir los vectores en hebreo, toda búsqueda empezó a cortarse por tiempo
(`57014 statement timeout`). **Es la trampa más cara del proyecto y la más
difícil de ver**, porque todo parecía estar en su lugar.

Medido parte por parte, la rama semántica se llevaba **15,72 segundos** y las
otras tres juntas 0,74. Y el índice `chunks_embedding_idx` **ya existía**: no
faltaba nada.

La culpa era de la FORMA de la consulta:

    order by min(ch.embedding <=> consulta_embedding)   -- sobre un group by

Cuando el orden se calcula sobre un resultado **agrupado**, un índice vectorial
no se puede usar. Postgres lo ignoraba y leía los 364 MB de vectores en cada
búsqueda. Antes andaba porque la tabla entraba en la memoria del plan gratuito;
al subir el hebreo dejó de entrar.

El arreglo son dos pasos en vez de uno: primero `cercanos` pide los N vectores
más parecidos sin agrupar y **sin filtrar** —esa es la única forma que el
índice sabe resolver—, y recién después se agrupa por carta y se aplican los
filtros. Resultado: de 11,46 s a **0,06 s**.

**Y el filtro tiene que ir DESPUÉS, no adentro del `where`.** Lo probé de las
dos maneras: con el filtro adentro y un filtro ANCHO el índice se usa, pero con
un filtro ANGOSTO —el caso que más importa— el planificador decide recorrer
todo y vuelve a los 15 segundos. No se puede forzar desde la consulta.

Lo que eso cuesta: al filtrar después, la parte semántica mira los más
parecidos de todo el corpus y recién ahí descarta. Con un filtro angosto quedan
pocos. Se amortigua con `alter role anon set hnsw.ef_search = 200`.

**Y una medición vale por dos teorías.** La primera vez diagnostiqué «falta el
índice» y era falso; el índice estaba. Reproducir la tabla con 19.178 vectores
de 1536 dimensiones y mirar el plan de ejecución fue lo que lo resolvió.

### Cómo medir tiempos dentro de una consulta

Las CTE **no garantizan orden de ejecución**. Un diagnóstico que tomaba la hora
entre una parte y la siguiente con CTE encadenadas me dio un tiempo
**negativo**. Para medir hay que usar un bloque `do`, donde las instrucciones
sí corren en orden, y volcar los resultados a una tabla temporal que se
consulta al final.

### ⚠️⚠️ ESTO YA PASÓ, Y NO AVISÓ

El 12 de octubre una carga dejó la base como estaba una semana antes: 226
etiquetas de tema en vez de 175, las fechas de vuelta entre los temas, y las
1.780 cartas sin su fecha/festividad. **Nada avisó.** Se descubrió de casualidad
porque un número de un resumen no cerraba.

Las tres señales de que pasó, para reconocerlo rápido:

| | Arreglado | Si volvió atrás |
|---|---|---|
| Etiquetas de tema distintas | 122 | 226 |
| Cartas sin ningún tema | 58 | 2 |
| `mujeres de Jabad` | no existe | 13 cartas |

**La defensa es `despues_de_cada_carga.sql`**: un solo archivo que rehace los
tres arreglos en orden. Correlo DESPUÉS DE CADA CARGA que toque `cartas`. Es
idempotente: si no hay nada que rehacer, toca 0 cartas.

### ⚠️ La sección 7 del cuaderno 04 borra el trabajo manual
`fila_de_carta` escribe `temas` y `festividades` **leyendo el .jsonl**. Así que
subir con la sección 7 **deshace** cualquier arreglo hecho por SQL sobre esas
dos columnas — como el movimiento de las 1.780 cartas.

**Regla:** después de cada carga con la sección 7, correr
`despues_de_cada_carga.sql` — **ese solo archivo, no dos.** Su paso 1 pliega
las 84 etiquetas y su paso 2 mueve las 22 fechas de `temas` a `festividades`,
así que ya incluye lo que antes hacían `plegar_temas_sinonimos.sql`,
`normalizar_temas_2026_10.sql` y `mover_fechas_de_temas_a_festividades.sql`
por separado. Es idempotente: si no hay nada que rehacer, toca 0 cartas.
(El 19/10 le dije a Ariel que había que correr dos archivos. Era la nota
vieja de esta sección, escrita antes de que los tres se consolidaran en uno.)

---

## 5. Los archivos SQL, y para qué sirve cada uno

Todos se corren en **supabase.com → SQL Editor → New query → pegar → Run**.

| Archivo | Qué hace | ¿Cambia datos? |
|---|---|---|
| `arreglar_filtro_de_festividades.sql` | Reemplaza `buscar_cartas` y `facetas_de_cartas` para que lean las dos columnas | No toca filas |
| `mover_fechas_de_temas_a_festividades.sql` | Saca las etiquetas de fecha de `temas` y las pone en `festividades`, traduciendo la ortografía | **Sí.** Tiene freno: `values (false)` |
| `control_despues_del_movimiento.sql` | Lista todos los temas, todas las fechas y tres números de salud | No |
| `diagnostico_temas_y_festividades.sql` | Mide por qué los temas clasifican mal | No |
| `normalizar_temas_2026_10.sql` | Plegó 30 etiquetas sinónimas (226 → 196). Ya aplicado | **Sí.** Con freno |
| **`despues_de_cada_carga.sql`** | **Rehace los tres arreglos de temas y fechas. CORRELO DESPUÉS DE CADA CARGA** | **Sí.** Con freno |
| `estado_despues_de_cargar_las_sueltas.sql` | El estado general de la base | No |
| `arreglar_la_busqueda_lenta.sql` | Reescribe la rama semántica para que use el índice, y sube `hnsw.ef_search`. **Ya aplicado el 11/10** | No toca filas |
| `medir_por_que_tarda_la_busqueda.sql` | Mide las cuatro partes de `buscar_cartas` por separado | No |
| `control_despues_de_los_vectores.sql` | Vectores por idioma, si el movimiento de fechas sigue en pie, índices | No |

**El freno de mano:** los que cambian datos tienen, cerca del principio, un
renglón `opciones(aplicar) as (values (false)),`. Así como está sólo muestra lo
que haría. Para aplicarlo se cambia `false` por `true` y se corre de nuevo.

---

## 6. El sitio web

`github.com/yatay13/igrot`, Next.js 14 (App Router), desplegado en Vercel.

### Cómo está armado
- `app/page.js` — toda la interfaz. Es un componente de cliente.
- `app/lib/servicios.js` — **todo lo que habla con Supabase y Gemini**. Sólo
  corre en el servidor: las claves nunca llegan al navegador.
- `app/api/buscar`, `carta`, `facetas`, `traducir`, `version` — las cinco rutas.
- `app/globals.css` — los estilos.
- `app/layout.js` — las tipografías y los metadatos.

### Las tres variables de entorno
Van en **Vercel → Settings → Environment Variables**, no en un archivo:
`SUPABASE_URL`, `SUPABASE_KEY` (la **anon**, nunca la service_role) y
`GEMINI_API_KEY`.

### Los arreglos de seguridad del 2026-10-08
Están explicados en detalle en `CAMBIOS.md`, dentro del repositorio. En
resumen: falta de `.gitignore`, envenenamiento del caché de traducciones,
entradas sin tope, errores crudos filtrados al navegador, cabeceras de
seguridad, y nueve archivos viejos en la raíz.

### Cómo sube Ariel los cambios
**Por la web de GitHub**, no con git: no tiene una copia local conectada. Eso
significa dos cosas:
1. La web **sólo agrega y reemplaza, nunca borra**: los archivos a borrar hay
   que borrarlos a mano, uno por uno.
2. Al subir hay que arrastrar **el contenido** de la carpeta, nunca la carpeta
   misma, o queda anidada y el sitio se rompe.

---

## 7. Lo que falta, en orden

### Terminado

- ~~Vectores en hebreo~~ — 7.717 de 7.717, subidos el 11/10.
- ~~La búsqueda que se cortaba por tiempo~~ — arreglada el 11/10, 0,06 s.
- ~~El plegado de sinónimos de los temas~~ — aplicado el 12/10: 175 → 122
  etiquetas, 75 cartas. Ya está incluido en `despues_de_cada_carga.sql`.
- ~~Subir el sitio a GitHub~~ — hecho el 12/10. Subió dos veces el contenido
  en vez de la carpeta; se arregló borrando la raíz por lista blanca y
  editando a mano los cinco archivos anidados.
- ~~La prueba del OCR~~ — sección 20, 20 páginas, el 12/10:
  `gemini-flash-lite-latest`, 100% hebreo, 1.290 + 689 tokens por página,
  7,6 s por página, DPI 200 alcanza. Unos US$10 si se paga; gratis, entre 8 y
  36 días según el límite diario real, que no se puede averiguar de otra
  manera que chocándose.

- ~~El OCR de los 14 tomos~~ — **TERMINADO el 15/10: 6.627 páginas.**
  543+558+379+400+428+400+368+556+592+496+410+398+607+492. El tomo 12 sigue
  afuera a propósito. Entre el 22% y el 30% de las páginas quedaron marcadas
  por letras de otro alfabeto dentro de palabras hebreas: eso es lo que mide
  la sección 22, y se decide antes de seguir.

### Pendiente

> **LO QUE QUEDA ABIERTO AL 19/10, en orden** (lo de abajo es el historial
> completo, que es largo; esto es el frente de trabajo de hoy):
>
> 1. **El filtro de festividades en dos grupos** («Pésaj — fechadas» /
>    «Pésaj — la mencionan»), que es la decisión 1 de Ariel. **Bloqueado
>    esperando la salida de `que_funciones_usa_el_sitio.sql`**, que ya está
>    en manos de Ariel. Hay que cambiar `facetas_de_cartas` y
>    `buscar_cartas` DENTRO de Supabase, más el código del sitio. **Es el
>    único cambio de esta semana que puede romper el sitio**, y Ariel ya
>    está avisado de eso.
> 2. **La cola larga de 249 etiquetas** (decisión 2), incluidas las 12
>    formas rotas de `emuná`. Falta un archivo que LISTE las 249 para que
>    Ariel decida las de criterio; la parte mecánica (caracteres de otro
>    alfabeto) la propongo sola.
> 3. **Meter el plegado de tildes dentro de `despues_de_cada_carga.sql`**,
>    entre el paso 1 y el paso 2, para que no haya que acordarse de
>    correrlo aparte.
> 4. **Los vectores en hebreo**: 7.717 de 13.613 (sección 5b del cuaderno
>    04). Son opcionales y van por tandas de cuota.
> 5. **Las 21 cartas del tomo 19 con `תש"יכ`** — el año queda 10 años
>    corrido. Es un UPDATE de SQL, chico.
> 6. **Re-cortar los tomos 25 a 32** para que las 116 cartas en ruso
>    lleguen al sitio.
> 7. Chicos y viejos: el límite de pedidos de Vercel en `/api/traducir`,
>    las 4 páginas a 120 DPI del tomo 5, y `inheritdoc` en la página 204
>    del tomo 14.

1. ~~Arreglar las letras de otro alfabeto~~ — **APLICADO el 16/10:
   5.934 palabras en 29 archivos.** Las copias quedaron como
   `<archivo>.antes-de-arreglar`. Queda confirmar con la sección 22 que
   «palabras mezcladas» bajó a 1.530 exactas.
   Los arreglos se reparten en tres grupos de magnitud muy distinta, lo que
   delata **tres procedencias de OCR**: los 14 tomos nuevos (Gemini vision)
   suman 5.693 (275 a 563 cada uno); los tomos 23 a 32 suman 241 (5 a 50); y
   los tomos **1, 2, 20, 21 y 22 tienen CERO** — ésos cinco, además, son los
   únicos cuyo nombre de archivo conserva el `.pdf` en el medio. Hipótesis:
   no fueron transcriptos por un modelo de visión sino de una capa de texto,
   y por eso no tienen contaminación entre alfabetos.
   Versión anterior, para referencia: medía 5.934 de 7.464 (79,5%). Las 1.530 que quedan son el 0,049% de las palabras
   del corpus: una cada 2.034. Hace copia (`.antes-de-arreglar`) antes de
   escribir. **Va antes de segmentar.**
   Lo que queda sin arreglar (1.530 apariciones, 0,049% de las palabras) es,
   casi todo, alfabetos sueltos que la tabla no cubre —siríaco (`ܒ` BETH), tailandés (`า` SARA AA), katakana, coreano, y
   nombres cirílicos y armenios que faltan: `BE`, `YU`, `GHE`, `VO`, `XEH`—.
   Agregarlos es sólo tabla, sin lógica nueva, y recuperaría tal vez un
   tercio. **No vale otra vuelta**: la ganancia es 0,017% de las palabras y
   cada vuelta en este archivo es otra oportunidad de meter un error (ya metí
   dos graves). Si alguna vez molesta en una búsqueda real, se hace entonces.
2. ~~Revisar el OCR antes de cortarlo~~ — hecho el 15/10, ver más abajo. —
   `PEGAR_EN_02_SECCION_22_REVISAR_EL_OCR.py`, enviada el 15/10. No gasta
   cuota y no escribe nada. Mide si las letras intrusas son siempre las
   mismas (si sí, hay tabla de reemplazos; si no, hay que decidir otra cosa),
   y de paso controla huecos de páginas y páginas donde el modelo explicó en
   vez de copiar. **Esto va antes de segmentar**: arreglar el texto después
   obliga a rehacer segmentación, enriquecido y vectores.
2. ~~Rehacer las cartas en ruso y las 7 contaminadas~~ — **HECHO el 16/10:
   122 de 123 páginas.** Las 116 rusas, todas, con **47.074 letras cirílicas
   recuperadas** (406 por página en promedio; la más larga, 1.249, en el tomo
   29 página 270). Antes había CERO: el texto estaba como latinas imitadas,
   ilegible e inencontrable. Y 6 de las 7 contaminadas con código.
   La que falta: **tomo 14, página 204**, que volvió con `inheritdoc` otra
   vez. Con `temperature: 0` el modelo es casi determinista, así que
   reintentar con el mismo modelo va a dar lo mismo; habría que cambiar de
   modelo. Es UNA palabra basura en UNA página de 13.456: se deja.
   `vale_la_pena_cambiar` rechazó esa única página. Sin ese control se habría
   guardado igual y nadie se habría enterado.
   Copias en `<archivo>.antes-de-rehacer`.
3. **EL CORPUS AHORA ES TRILINGÜE** (hebreo, ídish en letras hebreas, y ruso
   en cirílico), y eso toca lo que viene: la segmentación corta por ב״ה y por
   la firma, y 84 de las 116 rusas tienen encabezado hebreo, así que deberían
   cortarse bien; el enriquecido y los vectores son multilingües y no
   deberían sufrir; pero **una búsqueda escrita en castellano o hebreo no va
   a encontrar léxicamente una carta en ruso**. Hay que mirar cómo se
   comportan en el buscador una vez cargadas.
   `PEGAR_EN_02_SECCION_26_REHACER_LAS_RUSAS.py`, enviada el 16/10 con el
   freno `CONFIRMO_REHACER = False`. 116 páginas en ruso + 7 con código =
   123 páginas, unos 10 minutos y 123 pedidos de cuota. **LA CAUSA FUE EL
   PEDIDO QUE ESCRIBÍ YO**: la sección 21 le dice «Escribí SIEMPRE con letras
   hebreas», así que enfrentado a una página en cirílico el modelo no tenía
   permitido escribir cirílico e imitó con las letras que podía. No alucinó:
   obedeció una instrucción mal escrita. El `PEDIDO_CON_RUSO` nuevo nombra la
   imitación con las letras («no escribas «n» por «п»»).
   Protección clave: `vale_la_pena_cambiar` — ninguna página se guarda si no
   es mejor que la que había. **Mide LETRAS HEBREAS, no caracteres**: la
   primera versión medía caracteres y habría rechazado los arreglos
   correctos, porque quitarle las etiquetas `<div class=…>` a una página la
   acorta de manera legítima.
4. ~~Inventario antes de cortar~~ — hecho el 16/10 —
   `PEGAR_EN_02_SECCION_25_INVENTARIO_ANTES_DE_CORTAR.py`, enviada el 16/10.
   Lee todo, no escribe nada. Contesta las cuatro cosas que hacen falta para
   escribir la celda que rehaga las páginas: dónde están las alucinaciones de
   código en las 13.456 páginas, qué páginas son cartas en ruso (con tomo y
   número), qué páginas no son texto y hay que excluir, y **si están los PDF
   de los tomos 25 a 32 en la carpeta compartida** — sin la imagen no se
   puede rehacer nada, y eso hay que saberlo antes.
5. ~~Mirar las 148 páginas raras~~ — hecho el 16/10 —
   `PEGAR_EN_02_SECCION_24_VER_LAS_PAGINAS_RARAS.py`, enviada el 16/10. No
   gasta cuota, no escribe nada: clasifica las páginas con menos del 80% de
   hebreo (código alucinado, ruso, portadas, casi vacías) y muestra el texto
   de las peores. **Va antes de segmentar**: una página de código se
   convierte en una carta falsa. Rehacer las 148 cuesta 148 pedidos de
   Gemini, o sea nada; lo que no se puede es decidir sin mirarlas.
6. **Las 4 páginas a 120 DPI del tomo 5** (353, 354, 361, 364) — quedaron
   degradadas y NO se repararon, porque la corrida final usó la versión
   2026-10-13d y no la 2026-10-14 que las rehace. El tomo figura TERMINADO,
   así que nadie las va a volver a pedir solo. Están anotadas en
   `rescatadas_a_revisar.json`; la 2026-10-14 las rehace si se corre.
7. **Saber qué hay en la base antes de cortar** — `que_hay_en_la_base.sql`,
   versión 2026-10-16b. Sólo mira. Lista cartas por tomo (con años, fechas,
   temas, festividades y vectores), y detecta **si el texto de la base es el
   de antes de los arreglos** buscando letras árabes, que no tienen ninguna
   razón legítima para estar en una carta del Rebe. Trae un control del
   propio detector: un «0» puede ser «ya está arreglado» o «el detector no
   funciona», y hay que poder distinguirlos.
   **⚠️ EL ESQUEMA DE VERDAD ESTÁ EN `cargador.py`**, en `fila_de_libro`,
   `fila_de_carta` y `fila_de_chunk`. Las columnas son `libros(id, archivo,
   titulo, numero, paginas, total_cartas)`, `cartas(id, libro_id,
   orden_en_libro, numero_carta, numero_carta_valor, pagina_inicio,
   pagina_fin, encabezado, fecha_hebrea_texto, dia_hebreo, mes_hebreo,
   anio_hebreo, fecha_gregoriana, anio_gregoriano, lugar, destinatario,
   festividades, festividades_mencionadas, temas, resumen_es, formula_cierre,
   firma, n_palabras, flags, texto)` y `chunks(carta_id, idioma, idx, texto,
   embedding)`. **No hay columna `libro`: es `libro_id`**, y el id es
   `igrot_<número>`.
   **La primera versión falló con `42703 column c.libro does not exist`, y el
   error fue de MÉTODO:** la probé contra un Postgres de verdad pero con una
   tabla que me inventé, así que la prueba sólo demostró que la consulta era
   coherente consigo misma. La regla que sale de esto: **el esquema de prueba
   se GENERA desde `cargador.py`**, no se escribe a mano.
   **Dos trampas de Postgres anotadas ahí:** `array_length` de un arreglo
   vacío devuelve NULL y no 0, así que `array_length(temas,1) = 0` nunca es
   verdadero y hay que usar `cardinality`; y **el regex de Postgres no
   entiende `\u0600`**, así que los rangos Unicode van con los caracteres de
   verdad adentro de los corchetes.
8. **LO QUE HAY EN LA BASE, medido el 16/10** (con
   `que_hay_en_la_base.sql`):
   · **18 libros, 7.717 cartas, 19.178 vectores** (es: 7.717 · he: 11.461).
     Las 7.717 tienen vectores en los dos idiomas: no falta ninguna.
   · Los libros son los tomos **1, 2, 10, 11, 20, 21, 22, 23, 24, 25, 26, 27,
     28, 29, 30, 31, 32** más **«90) אגרות נוספים»** con 3.090 cartas, que no
     es un tomo sino el libro de las cartas sueltas que armó la sección 17.
   · `libros.total_cartas` coincide con las cartas que hay en los 18. Ninguna
     carga quedó a medias.
   · **EL CRUCE QUE DECIDE TODO:** en el cache y no en la base están los
     tomos **3, 4, 5, 6, 7, 8, 9, 13, 14, 15, 16, 17, 18, 19** — exactamente
     los 14 recién transcriptos, 6.627 páginas. **Cargarlos no duplica
     nada.** El tomo 12 queda afuera a propósito.
   · **⚠️ Los tomos 10 y 11 están en la base pero su `_paginas.json` NO está
     en `igrot_cache`.** Son 799 cartas cuyo texto original ya no está: si
     alguna vez hubiera que volver a segmentarlas, habría que rehacer su OCR.
   · **El texto viejo NO hay que recargarlo:** 1 carta de 7.717 tiene una
     letra árabe. La cuenta cierra sola: de los 5.934 arreglos de letras,
     5.693 fueron en los tomos 3 a 19, que no están en la base; a los diez
     tomos viejos que sí están les tocaron 241.
     (Cuidado con el alcance: el detector ve árabe y cirílico. Un intruso
     LATINO en un tomo viejo no se puede distinguir de una palabra latina
     legítima, así que «1 de 7.717» no es «el texto viejo está impecable»,
     es «no tiene letras árabes».)
   · **⚠️ ABIERTO: las cartas invisibles pasaron de 2 a 24.** El 7/10 eran 2;
     hoy son 24 cartas sin ningún tema Y sin ninguna fecha/festividad, o sea
     que no aparecen en ninguno de los dos filtros del sitio. Los archivos
     SQL viejos cuentan con `cardinality`, bien, así que el 2 estaba bien
     medido y el cambio es real. No lo pude explicar: hay que listar esas 24
     y ver de qué tomo son y qué les pasó. Sospecha a confirmar: la pérdida
     de datos del 12/10 y su recuperación.
     De paso, las cartas con fecha/festividad subieron de 664 a 1.436, que
     sí era esperable porque `despues_de_cada_carga.sql` rehace el
     movimiento de fechas desde cero.
9. ~~La segmentación de los 14 tomos nuevos salió sospechosa~~ — **ERA UNA
   FALSA ALARMA MÍA, Y DOBLE. Medido el 16/10 con la sección 27:**
   · **El 95% de cartas marcadas es NORMAL en este proyecto.** Los tomos que
     YA están cargados y funcionando en el sitio dan 88% en conjunto, y los
     tomos **27, 28, 30, 31 y 32 dan 99-100%**. Los nuevos dan 95%. Las dos
     banderas más frecuentes —`sin_cierre_detectado` 28% y `sin_dia` 23%—
     son IDÉNTICAS en los dos grupos.
   · **El «71% con fecha contra 87-90%» comparaba etapas distintas.** El 71%
     es del `.jsonl` recién segmentado; el 87-90% es de la BASE, después de
     enriquecer. Comparando `.jsonl` contra `.jsonl`: **71% los nuevos
     contra 75% los cargados.** Cuatro puntos, no quince.
   · Y hay una regla nueva que sale de ahí, medida en los 17 tomos sin una
     sola excepción: **la base tiene +12,5 puntos más de fechas que el
     `.jsonl`**, porque `fecha_gregoriana` se completa en el ENRIQUECIDO, no
     al segmentar. Así que esperar ~83% para los nuevos después de enriquecer.
   · Lo único que sí distingue de verdad: `anio_fuera_del_tomo` **10% en los
     nuevos contra 1% en los cargados** (unas 600 cartas), que es lo que
     produce los rangos imposibles del tipo «1923-1994» en el tomo 15. Está
     marcado con bandera, así que se puede buscar en la base después de
     cargar; no es un bloqueo.
   · `sin_numero_de_carta` da 13% en los nuevos contra 47% en los cargados:
     los nuevos tienen MÁS números de carta detectados, no menos.
   · El tomo 12 tiene un `.jsonl` parcial de 54 cartas. Sigue afuera
     (`SALTEAR = ['12)']` en la sección 4 del cuaderno 03).
   · El «90) אגרות נוספים» tiene 3.348 cartas en el `.jsonl` y 3.090 en la
     base: hay 258 filtradas entre una cosa y la otra, por la sección 19.
10. **⚠️ EL PATRÓN DE MIS ERRORES DE ESTA SEMANA, para reconocerlo antes.**
   Cinco falsas alarmas, todas de la misma familia: **un detector que
   encuentra algo legítimo, o dos números medidos en etapas distintas.**
   `.com` y `www.` marcaron las páginas de créditos; `||` marcó las rayas de
   las portadas; «ruso mal transcripto» marcó 116 cartas verdaderas; el
   «15 puntos peor en fechas» comparaba el `.jsonl` contra la base; y los
   «1.688 años mal escritos» de la sección 28 eran, en su mayoría, índices
   de años y verbos hebreos corrientes (punto 12). La regla:
   **antes de alarmar, medir lo mismo en el grupo que ya funciona.** La
   sección 27 está escrita así a propósito, y por eso se desarmó sola.
   **Y la regla hermana, que me faltaba:** antes de alarmar, **mirar si el
   detector mide la unidad que decide**. La 28 contaba tokens en el texto
   de las páginas cuando lo que decide son fechas de cartas, y por eso un
   número grande no significaba nada. Un detector que cuenta la unidad
   equivocada no se equivoca por poco: se equivoca por un factor.
   **OJO, Y ESTO ES IMPORTANTE: la quinta no era una falsa alarma.** Al
   medir bien dieron 204 cartas con la fecha mal contra 9 en los cargados:
   el defecto era real y había que arreglarlo. Lo que estaba mal era la
   UNIDAD, no la alarma. Así que la regla no es «desconfiar de las
   alarmas» —desconfiar por costumbre es otra forma de decidir por
   corazonada— sino **cambiar la unidad y medir los dos grupos, y después
   creerle al número que salga**, para cualquier lado que salga.
   **Tercera regla, de la misma vuelta:** cuando lo que hay que saber es qué
   hace un código nuestro, **correrlo**, no deducirlo de la expresión
   regular. El bloque A de la sección 29 le pregunta a `sg.leer_anio` y la
   respuesta —que `תשיז` no se lee como año— es la que desarmó la alarma.
   Es la misma lección que el `c.libro` inventado: ahí también me faltó
   mirar el código de verdad (`cargador.py`) en vez de suponerlo.
11. **⚠️⚠️ LAS 116 CARTAS EN RUSO NO LLEGARON AL `.jsonl`.** Las páginas se
   rehicieron en `igrot_cache` el 16/10, pero los tomos donde están —**25 a
   32**— ya estaban cargados, así que la sección 10 no los volvió a cortar
   (corrió sólo con los 14 nuevos). Sus `.jsonl` siguen siendo los de antes
   del arreglo, y la base también. **Hoy el rescate del ruso no se ve en el
   sitio.** Lo mismo vale para los 241 arreglos de letras de los tomos 23-32.
   Para que llegue: volver a cortar los tomos 25 a 32 (1.838 cartas).
   **ANTES DE PAGAR NADA, COMPARAR LOS CONTEOS.** El id de cada carta es
   `f"{libro}::{orden:05d}"` (segmentador.py, líneas 1474 y 1845), o sea que
   depende del ORDEN dentro del libro. Si al re-cortar salen las mismas
   cantidades (171, 369, 357, 164, 153, 204, 211, 209), los ids no se mueven
   y **alcanza con actualizar el texto: no hay que re-enriquecer ni pagar**.
   Si alguna cantidad cambia, los ids de ese tomo se corren y hay que
   re-enriquecer (368 llamadas) y reemplazar sus filas en la base, usando
   `RECORTADOS_DE_NUEVO` en la sección 4 del cuaderno 03 para sacar lo
   enriquecido viejo.
12. **⚠️ EL AÑO HEBREO MAL ESCRITO POR EL OCR, Y POR QUÉ VA ANTES DE
   ENRIQUECER.** La prueba 5c mostró este caso en el tomo 13, página 205:

       el encabezado dice ....... ב"ה, י"ב סיון, תש"יז
       las reglas leyeron ....... תש"י  = 5710 = 1950
       el tomo es ............... קיץ תשט"ז = verano de 5716

   `תש"יז` está mal escrito: **la gershayim va antes de la ÚLTIMA letra**
   (`תשי"ז`). Puesta un lugar antes, el lector de fechas toma `תש"י` y pierde
   la ז: siete años de error. Es del mismo tipo que las letras intrusas:
   mecánico y arreglable en el texto, sin Gemini.
   **Y el enriquecedor NO lo arregla.** Verificado en `enriquecedor.py`
   (`aplicar`, líneas 494-545): sólo pisa la fecha si el modelo devuelve un
   año válido Y de ahí sale una fecha gregoriana, lo que exige un MES
   canónico. En ese caso el modelo devolvió `None None 5716` — sin mes — así
   que la fecha quedó en 1950.
   **EL ORDEN IMPORTA Y ES IRREVERSIBLE:** el id de cada carta es
   `libro::00042`, o sea que depende del ORDEN. Arreglar el texto DESPUÉS de
   enriquecer obliga a volver a cortar, los ids se corren y hay que pagar las
   1.194 llamadas de nuevo. Arreglado antes: cortar de nuevo es gratis y se
   enriquece una sola vez.
   Lo mide `PEGAR_EN_02_SECCION_28_MEDIR_LOS_ANIOS_MAL_ESCRITOS.py` (16/10),
   sin cuota y sin escribir. Dos lecciones de su prueba:
   · **los años llevan prefijo** (`בתשי"ד` = «en 5714»), y el patrón que
     exigía que no hubiera ninguna letra hebrea antes no los encontraba;
   · **el apóstrofo simple (`תשי׳ז`) NO es un error**: el segmentador lo lee
     bien porque su expresión de año acepta `"` y `'`. Lo tenía en la lista
     y la propia función lo descartaba sola. Marcarlo habría sido inventar
     un problema.

   **⚠️ Y EL VEREDICTO DE LA 28 ESTABA MAL PLANTEADO. Es la quinta falsa
   alarma de la misma familia (ver el punto 10), y la escribí yo.** Midió
   1.688 tokens (21,3% de los años) en los 14 nuevos y 1.086 (14,2%) en los
   cargados, y su propia regla —«menos de 50 seguí, más de 50 arreglá»—
   mandó tocar el texto de 6.627 páginas. **Contaba la unidad equivocada:
   tokens en el texto de las páginas, no fechas de cartas.** Tres cosas, las
   tres medidas y no razonadas:

   · **QUÉ LEE EL SEGMENTADOR DE VERDAD** (corrido contra `sg.leer_anio`,
     no deducido de la expresión regular):

         תשי"ז   -> 5717            bien
         תש"יז   -> 5710  ⚠️        MAL: la única forma que hace daño
         תשיז    -> ningún año      no la lee como año: a lo sumo falta fecha
         ה'תשיז  -> 5717            con la ה' del milenio ya la lee bien
         תשוב    -> ningún año      no confunde verbos con fechas

     O sea que **de los 1.688, los 1.456 «sin gershayim» no pueden producir
     una fecha equivocada**: el segmentador no los lee. Sólo los 232
     «gershayim adelantada» pueden, y únicamente si caen en un encabezado.
   · **EL PATRÓN «sin gershayim» MARCA PALABRAS HEBREAS CORRIENTES.** Busca
     תר/תש + dos letras, y eso también describe verbos que caen justo en el
     rango: `תשוב` («volverás») = 5708, `תשיב` («responderás») = 5712,
     `תשלח` («enviarás») = 5738. **Arreglar ese grupo a ciegas le metería
     una comilla en el medio a verbos comunes de todo el corpus**, que es
     exactamente el daño que el freno de la sección 23 evitó en su momento.
     El patrón solo no puede decidir; el corpus sí (abajo).
   · **MUCHOS ESTÁN EN PÁGINAS DE ÍNDICE.** En el tomo 13 página 39 los
     «años mal escritos» eran `תרפא תרפב תרפג תרפד …`, una lista corrida de
     años, y la 40 seguía con `תשיא תשיב תשיג`. Es el índice del tomo: ahí
     no hay fecha de ninguna carta que arreglar.

   Lo mide bien `PEGAR_EN_02_SECCION_29_DONDE_ESTAN_LOS_ANIOS_MAL.py`
   (17/10), sin cuota y sin escribir. Cambia la unidad y el método:
   · le **pregunta al segmentador** qué lee en cada forma, en vez de que yo
     lo explique (bloque A, la tabla de arriba);
   · le **pregunta al corpus** si cada token es un año con la comilla caída
     o una palabra: cuenta cuántas veces aparece el año BIEN escrito
     (`תשי"ז`) contra cuántas veces aparece el token como palabra limpia.
     Si el año bien escrito no aparece nunca y el token aparece seguido, es
     una palabra. Es el mismo juez de la sección 23. **Suma los prefijos**
     (`ותשוב`, `בתשוב`) al contar el apoyo del token: sin eso, un verbo que
     en el corpus viene siempre con la ו pegada se quedaría sin apoyo y
     pasaría por año;
   · cuenta **sólo los que están en el `encabezado` de una carta ya
     cortada**, leyendo los `.jsonl` de `igrot_cartas`, porque el
     segmentador saca la fecha del encabezado y de ningún otro lado;
   · y de ésos distingue **FECHA MAL** (leyó justo el año equivocado),
     **FECHA PERDIDA** (no leyó ninguno, y eso lo levanta el enriquecedor)
     y **YA LO LEE BIEN**, comparando con el `anio` que la carta trae
     guardado en `fecha_hebrea`;
   · y lo mide **en los 14 nuevos y en los ya cargados**, que es la regla
     del punto 10.
   Pedida el 17/10. La decisión de tocar o no el texto depende de su bloque
   E: cuenta **cartas con la fecha mal leída**, no tokens.

   **RESULTADO DE LA 29 (17/10). MI SOSPECHA ERA FALSA Y EL DEFECTO ES
   REAL.** Medido sobre las 14.103 cartas ya cortadas:

       cartas nuevas con la fecha MAL LEÍDA ....  204 de 5.969  (3,42%)
       cartas ya cargadas, lo mismo ............    9 de 8.134  (0,11%)
       cartas nuevas que quedaron SIN año ......   16
       de los 1.688 tokens, en un encabezado ...  242

   **31 veces más en los nuevos que en los cargados, medido de los dos
   lados con la misma regla: eso no es una falsa alarma.** Lo que sí se
   confirmó de mi revisión es el reparto del daño: de los 1.688, sólo 242
   están en un encabezado, y el grupo «sin gershayim» (1.456) no produce
   ninguna fecha equivocada porque el segmentador no lo lee como año.
   Lo que NO se confirmó: la hipótesis del índice. `parece_indice` clasificó
   las 841 páginas como texto corrido, **ninguna** como índice. Y el juez
   del corpus respaldó 1.167 de los «sin gershayim» como años de verdad,
   contra 36 palabras y 253 dudosos: eran muchos menos verbos de lo que yo
   suponía. Me equivoqué en la magnitud; el método (medir los dos grupos,
   preguntarle al código) es lo que dio el número correcto.
   La causa está a la vista en la lista de cartas: **el tomo 14 es
   `חורף תשי"ז`**, así que casi todas sus cartas llevan ese año en el
   encabezado y el OCR escribe `תש"יז` una y otra vez. Un error sistemático
   por tomo produce cientos de fechas mal. Los dos tomos siguientes
   (15 = `קיץ תשי"ז`) repiten el patrón.
17. **Mover la comilla del año** —
   `PEGAR_EN_02_SECCION_30_MOVER_LA_COMILLA_DEL_ANIO.py` (17/10), enviada
   con `CONFIRMO_MOVER_LA_COMILLA = False`. **ESCRIBE** sobre los
   `_paginas.json`; copia en `<archivo>.antes-de-los-anios`.
   Toca **sólo** la forma «gershayim adelantada» (`תש"יז` -> `תשי"ז`), 232
   apariciones, y sólo las que el corpus respalda. **NO toca los 1.456 «sin
   gershayim»**: no producen ninguna fecha mal (bloque A de la 29) y ese
   patrón también describe verbos (`תשוב` = 5708, `תשיב` = 5712), así que
   arreglarlos sería romper texto para ganar 16 fechas que el enriquecedor
   da gratis.
   **El invariante que hace esto seguro: el arreglo no agrega, no borra ni
   cambia ninguna letra; sólo mueve la comilla.** `תש"יז` y `תשי"ז` tienen
   las mismas letras y la misma comilla en otro orden, así que la celda
   compara **la lista de letras hebreas en orden** (no el total: un texto
   dado vuelta tiene el mismo total) y la cantidad de comillas, y descarta
   la página si algo no coincide. Más un control que se cierra solo: los
   años bien escritos del corpus tienen que subir exactamente en la
   cantidad de arreglos.
   **⚠️ EL JUEZ DEL CORPUS SOLO NO ALCANZÓ, y lo vi recién en la primera
   corrida (versión `2026-10-17b`).** Entre los 8 tokens aceptados venía:

       17  תש"יכ  ->  תשי"כ  (5730)   el corpus lo respaldaba 20 veces

   **`תשי"כ` no es un año**: 730 se escribe `תש"ל` (ל = 30), nunca 10+20.
   Las 20 apariciones que lo «respaldaban» eran **el mismo error del OCR
   repetido**, así que el juez confirmaba una basura con otra basura. Es el
   límite del método: un juez de frecuencia no distingue un error
   sistemático de un uso legítimo.
   El control que lo frena: **escribir el año en hebreo como se escribe de
   verdad y comparar letra por letra** (`escribir_numero_hebreo` +
   `es_anio_canonico`). Unifica las letras finales, porque 5720 se escribe
   `תש"ך` con kaf final y si no las unificara rechazaría un año correcto;
   y respeta que **15 y 16 se escriben טו y טז**, no יה ni יו (forman el
   Nombre), así que `תשט"ז` —el título del tomo 13— pasa.
   Y el error de verdad de `תש"יכ` es otro: **sobra una י** (el gershayim
   leído como yod) y el año es `תש"כ` = 5720, justo el título del tomo 19.
   Eso es **borrar** una letra, no moverla, y borrar es lo que casi arruinó
   el corpus en la sección 23: la celda los lista aparte y no los toca. Se
   arreglan después con un UPDATE, que es reversible. Son 17 + 4 = 21
   apariciones.
   El reemplazo guarda el prefijo en un grupo y reusa **la misma comilla**
   que vino (recta o hebrea), para no cambiar ningún carácter: sin el grupo
   del prefijo, `בתש"יד` habría quedado `תשי"ד` y se perdía la ב.
   Probado de punta a punta: una página con `תש"יז` que el segmentador leía
   **5710** pasa a leerse **5717** después del arreglo.
   **Corrida frenada del 17/10, los números finales:** 18 tokens distintos y
   247 apariciones; el corpus más el control de año canónico respaldan **7
   tokens, 212 apariciones** (`תשי"ב` 62, `תשי"ז` 37, `תשי"ד` 32, `תשי"ח`
   27, `תשי"ג` 25, `תשי"ט` 22, `תשי"א` 7), en 14 tomos: **211 en los nuevos
   y 1 en el tomo 2**. Confirmación independiente de que son fechas de
   verdad: **cada token cae en el tomo cuyo título es ese mismo año**
   (`חורף תשי"ב`, `חורף תשי"ז`, `תשי"ט`…).
   **El tomo 19 (`תש"כ`) queda sin un solo arreglo**, porque sus 17 casos
   son todos de la familia de la י de más. Sus cartas conservan el año mal
   hasta el UPDATE posterior.
   Conteos de cartas por tomo ANTES de volver a cortar, para comparar
   después (suman 5.969): 3)=372, 4)=454, 5)=373, 6)=348, 7)=400, 8)=367,
   9)=345, 13)=486, 14)=618, 15)=456, 16)=392, 17)=373, 18)=510, 19)=475.
   **APLICADO el 17/10: 212 años en 195 páginas**, y el control cerró
   exacto — los años bien escritos del corpus pasaron de **12.779 a
   12.991**, +212, sin una sola página descartada. Copias en
   `<archivo>.antes-de-los-anios`.
18. **Volver a cortar los 14 tomos nuevos** —
   `PEGAR_EN_02_SECCION_31_VOLVER_A_CORTAR_LOS_NUEVOS.py` (17/10). Reemplaza
   a la sección 10 para este paso y la razón es el orden de las
   operaciones: **la 10 corta y guarda de una**, así que si el corte saliera
   distinto el `.jsonl` viejo ya estaría sobreescrito y no quedaría con qué
   comparar. La 31 corta **en memoria**, compara, y escribe sólo si
   coincide; copia en `<nombre>.antes-del-recorte`.
   **El control es la HUELLA del corte, no el total**: la lista de
   (página de inicio, número de carta) de cada carta, en orden, una contra
   una. Contar no sirve — una carta partida en dos y dos pegadas en una dan
   el mismo total y los ids quedarían mal en silencio. Cuando no coincide
   dice **cuál es la primera carta que se corrió**.
   Y mide el efecto esperado del arreglo: **las cartas que leían 5710**
   (lo que devuelve el segmentador con la comilla adelantada) tienen que
   bajar unas 204, junto con `anio_fuera_del_tomo`. Si no bajan, el arreglo
   no llegó al corte y hay que entenderlo antes de gastar las llamadas.
   Probada de punta a punta con 14 tomos de juguete: con un corrimiento
   simulado en un tomo **no escribió ningún archivo**, ni los 13 que sí
   coincidían.
   **CORRIDA DEL 17/10: los 14 tomos cortaron en los MISMOS lugares.**
   Huella idéntica carta por carta, 5.969 cartas, los ids no se movieron.
   Efecto del arreglo, medido antes y después:

       cartas que leían 5710 ....  421 -> 236   (-185)
       con anio_fuera_del_tomo ..  578 -> 400   (-178)
       sin año hebreo .......... 1080 -> 1080   (sin cambio, esperado)

   **El `sin año` sin cambio es la confirmación de que no tocamos el grupo
   equivocado**: los «sin gershayim» eran los que dejaban cartas sin fecha y
   no se tocaron, así que ese número no tenía que moverse.
   Y la bajada de 185 contra las 204 que había contado la sección 29 **cuadra
   con las 21 apariciones de la familia `תש"יכ` que dejamos afuera a
   propósito** (las que faltan deben estar en el cuerpo y no en un
   encabezado). Las 236 que siguen leyendo 5710 incluyen las legítimas: el
   tomo 3 es `תש"ט-תש"י`, o sea 5709-5710.
   `.jsonl` escritos, copias en `<nombre>.antes-del-recorte`.
19. **⚠️ EL CONTROL DE `ya_estaban` NO SE VE ANTES DE PAGAR.** Lo veníamos
   repitiendo como si fuera un freno, y no lo es: `ya_estaban` sale en el
   resumen que `enriquecer_en_tandas` imprime **al terminar**, o sea después
   de las dos horas y de las llamadas pagadas. Si el archivo de enriquecidos
   no se encontrara, la corrida pagaría las 8.080 de nuevo y nos
   enteraríamos al final.
   Lo arregla `PEGAR_EN_03_SECCION_5d_CUANTO_VA_A_PAGAR.py` (17/10), que va
   entre la sección 4 y la 6 y hace la misma cuenta antes, sin gastar:
   reparte con la misma lógica que `enriquecer_en_tandas` y lee el archivo
   con **la misma función** (`en.ids_ya_hechos`), no con una copia.
   Y controla el re-corte **desde el otro lado**: cuántos ids ya pagados no
   existen entre las cartas cargadas. Si el corte hubiera movido un id, ese
   enriquecido quedaría colgado y aparecería ahí, con su libro. Son dos
   controles independientes de lo mismo: la sección 31 compara los cortes
   entre sí, la 5d compara contra lo que ya está pagado.
   **CORRIDA DEL 17/10, y el número correcto es 8.073, no 8.080.** El
   archivo `igrot_enriquecidas/cartas_enriquecidas.jsonl` (30,3 MB) tiene
   **8.073** cartas, y los 7 que faltaban para el 8.080 que yo venía
   repitiendo están identificados en la propia salida: son los pendientes de
   tomos YA CARGADOS — **2 del tomo 27, 2 del 28 y 3 del libro de las
   sueltas**. La cuenta cierra exacta: 5.969 (los 14 nuevos) + 7 = 5.976
   pendientes, y 8.073 + 7 = 8.080.
   O sea que **no se perdió nada con el re-corte** (el bloque C lo confirma:
   cero enriquecidos colgados): esas 7 cartas nunca se habían enriquecido,
   probablemente por un corte de cuota en alguna corrida vieja que no se
   reintentó. Se enriquecen ahora junto con el resto, y cuesta dos llamadas
   más. Total de la corrida: **5.976 cartas, 1.196 llamadas, unas 2 horas.**
   Lección: el 8.080 era un número que yo arrastraba de una medición de la
   BASE, no del archivo de enriquecidos. Dos cosas parecidas medidas en
   etapas distintas — la quinta vez esta semana.
20. **⚠️ CUÁNTO TARDA DE VERDAD EL ENRIQUECIDO: 21 s POR LLAMADA, NO 6.**
   Medido en la corrida del 17/10: **198 llamadas en 70 minutos**, o sea
   710 cartas. Yo había dicho 2 horas y son **9 o 10**. El 6,0 que puse en
   la sección 5d lo arrastraba "de corridas anteriores" sin verificar de qué
   etapa eran: otra vez un número de un contexto aplicado a otro.
   **Y la causa de los 21 s es la misma que la de las fallas**: `llamar`
   reintenta hasta 5 veces con esperas de 2, 4, 8 y 16 segundos ante
   429/500/502/503/504. Con la capa gratuita congestionada, buena parte del
   reloj son esperas, no el modelo pensando. Las fallas son las tandas que
   agotaron los 5 intentos, y por eso **suben de 5 en 5**: el `except` de
   afuera cuenta `len(grupo)`.
   **LO IMPORTANTE: una carta que falla NO se escribe en el archivo de
   salida** (verificado en `enriquecer_en_tandas`, líneas 739-806: sólo se
   escribe lo que vuelve con respuesta). Así que queda pendiente y **volver
   a ejecutar la misma celda la recupera**. Nada se pierde y nada se paga
   dos veces. Ritmo observado: ~12% de cartas fallando en la primera pasada.
   Y el archivo se escribe con `flush()` después de CADA carta, así que una
   desconexión de Colab cuesta como máximo una tanda.
   **TERMINADO el 18/10: las 14.049 cartas están enriquecidas.** La segunda
   pasada devolvió `ya_estaban: 14048, hechas: 1, fallaron: 0`, o sea que
   las fallas de las pasadas anteriores se barrieron solas volviendo a
   ejecutar la celda, como decía el código. **Confirmado en la práctica: una
   carta que falla queda pendiente y se recupera gratis.**
21. **Mirar cómo salió el enriquecido** —
   `PEGAR_EN_03_SECCION_7b_COMO_SALIO_EL_ENRIQUECIDO.py` (18/10), que
   reemplaza a la sección 7 para esta vuelta. La 7 mide las 14.049 juntas
   —los 14 nuevos y los 18 que ya andan en el sitio en el mismo promedio—,
   que es el error del punto 10 otra vez. La 7b pone **las dos columnas una
   al lado de la otra**, con porcentajes para que grupos de distinto tamaño
   sean comparables.
   Controla además cuatro cosas que deciden el paso siguiente:
   · **ids repetidos en el archivo**: se escribe agregando al final a lo
     largo de muchas corridas, y un id duplicado haría que el cargador
     meta la carta dos veces o se quede con la versión equivocada;
   · **el `tipo` de cada bloque**, que es por donde filtra la sección 19 del
     cuaderno 02;
   · **cuántas cartas quedaron en 1950**, que es el rastro del error de la
     comilla (la 31 lo dejó en 236, y el tomo 3 es `תש"ט-תש"י`, así que ahí
     1950 es correcto);
   · **los bloques de más de 20.000 caracteres y su tipo**: el de 33.619 de
     la prueba 5c quedó con `tipo: carta`, así que la sección 19 no lo saca
     y hay que mirarlo a mano.

   **RESULTADO DE LA 7b (18/10). Todo bien, y el detalle importa:**
   · 5.969 nuevas + 8.080 viejas = 14.049, **ningún id repetido y ningún id
     colgado** — la cuenta cierra por los dos lados;
   · `tipo: carta` en **98,7% de los nuevos contra 95,5% de los viejos**: 76
     bloques no son cartas y los saca la sección 19;
   · **fecha gregoriana: 82,7% en los nuevos contra 84,9% en los viejos.**
     Dos puntos de diferencia, medido like-for-like. (Comparar con la falsa
     alarma de los "15 puntos peor" del punto 10: era el `.jsonl` contra la
     base.);
   · **la IA corrigió 803 fechas en los nuevos y 60 en los viejos.** Trece
     veces más: el OCR nuevo trae más errores de fecha que los que arreglamos
     con la comilla, y el enriquecedor tapó buena parte;
   · **los 4 bloques enormes salieron `tipo: indice`**, incluido el de 33.619
     que en la prueba 5c había salido `carta` con confianza 0,95. Esta vez el
     modelo acertó, así que la sección 19 los saca a todos y el riesgo que
     temíamos no está;
   · **1950 bajó de 236 a 194**, y el reparto por tomo lo explica entero:
     **93 son del tomo 4 (`תשי"א` = 5711, que empieza en septiembre de 1950,
     o sea que ahí 1950 es CORRECTO)** y 84 del tomo 3 (`תש"ט-תש"י`, también
     correcto). Quedan 11 en el tomo 19 —justo la familia `תש"יכ` que
     dejamos afuera a propósito— y 6 sueltas. Mi nota en la celda sólo
     mencionaba el tomo 3: me faltaba el 4, y los datos lo corrigieron.
22. **⚠️ DOS DEFECTOS DE FECHA MÁS, ENCONTRADOS LEYENDO TRES RESÚMENES.** El
   bloque F de la 7b muestra tres cartas al azar para mirarlas con los ojos,
   y de las tres salieron dos defectos nuevos, los dos verificados corriendo
   el segmentador:

       8) ח - חורף תשי"ד · pág 255 · fecha None
       encabezado: ב"ה, כ"ה אד"ר, תשיי"ד

   · **`תשיי"ד` lleva un yod de más**: el año es 5714 y el segmentador lee
     **5724**. No pierde la fecha, la lee **diez años tarde y en silencio**
     (el yod vale 10). Es la misma familia del `תש"יכ` de la sección 30.
   · **`אד"ר` no está en la lista de meses** (`buscar_mes` lo devuelve como
     None), y es la abreviatura corriente de Adar Rishon. Sin mes no hay
     fecha gregoriana, y por eso esa carta quedó sin fecha aunque el año
     estuviera. Lo mismo con `אד"ש` (Adar Sheni). Verificado: `אדר`,
     `אדר א`, `אדר ראשון`, `אדר ב` y `אדר שני` sí están; las dos
     abreviaturas con comilla, no.
   Los dos se arreglan **con reglas, sin Gemini y sin volver a cortar**: la
   fecha sale del `encabezado`, que ya está guardado en cada carta
   enriquecida, así que se puede corregir el archivo enriquecido en el lugar
   y los ids no se mueven.
   **EL PELIGRO DEL ARREGLO DEL YOD, y está probado que pasa:** sacar el yod
   a lo bruto convierte `תשי"ז` (correcto, 5717) en `תש"ז` = 5707, diez años
   para el otro lado y en silencio. Lo único que lo hace seguro es el mismo
   control de año canónico de la sección 30: **se toca sólo si el año como
   está NO está bien escrito y el arreglado SÍ** (`תשייד` = 724, que se
   escribe `תשכד` → candidato; `תשיז` = 717, que se escribe `תשיז` → no se
   toca).
   Lo mide `PEGAR_EN_03_SECCION_7c_LAS_FECHAS_QUE_FALTAN.py` (18/10), que no
   estima: **recalcula** la fecha con los arreglos usando el segmentador de
   verdad y la compara con la que cada carta tiene hoy. Caso real probado de
   punta a punta: esa carta pasa de **sin fecha** a **1954-02-28**.

   **MEDIDO el 19/10:**

       yod de más en el año ....... 823 encabezados nuevos,  2 viejos
       אד"ר (Adar Rishon) .........  80 nuevos,  70 viejos
       אד"ש (Adar Sheni) ..........  88 nuevos,  65 viejos

       fechas que se recuperarían ..  92 nuevas, 43 viejas
       cartas que cambiarían de año   28 nuevas,  5 viejas
       la fecha que ya tienen ...... 704 nuevas, 72 viejas

   **De los 823 con el yod de más, 704 ya tienen la fecha bien**: el
   `corregir_anios_por_orden` del segmentador los rescata solo (prueba qué
   pasa si borra una letra y mira el orden cronológico del tomo) y el
   enriquecedor tapó otros. O sea que el arreglo no toca 823 cartas sino
   **120**, las que se le escaparon a los dos.
   **Y los arreglos se confirman contra el título del tomo**, que es
   evidencia independiente del OCR de la página: `תשטי"ז` en el tomo 13
   (`קיץ תשט"ז` = 1956) se leía 1966; `תשיי"ז` en el tomo 14
   (`חורף תשי"ז`) se leía 1966 y queda en octubre de 1956, que es
   Marjeshván de 5717. Las dos veces el error era de **exactamente diez
   años**, porque el yod vale 10.
23. **Arreglar esas fechas** —
   `PEGAR_EN_03_SECCION_7d_ARREGLAR_LAS_FECHAS.py` (19/10), con el freno
   `CONFIRMO_ARREGLAR_LAS_FECHAS = False`. Reescribe
   `cartas_enriquecidas.jsonl` en el lugar (copia en
   `.antes-de-las-fechas`, y escribe a un temporal + `os.replace` para que
   una desconexión no deje el archivo partido). **No hace falta re-cortar ni
   re-enriquecer**: la fecha sale del `encabezado`, que ya está guardado en
   cada carta, así que los ids no se mueven.
   `aplicar_fecha` toca **sólo** `fecha_hebrea`, `fecha_gregoriana`,
   `anio_gregoriano` y las banderas (saca `sin_anio`, `sin_dia` y
   `anio_fuera_del_tomo`, agrega `fecha_arreglada_por_reglas` para poder
   encontrarlas después en la base). El texto, el resumen y los temas quedan
   intactos, y eso está probado campo por campo.
   **⚠️ LAS CARTAS SUELTAS NO SE TOCAN A CIEGAS.** Varias de las que
   cambiarían de año son del `90) אגרות נוספים`, y ahí el nombre del archivo
   trae su propia fecha (está en el id y en `fecha_del_nombre`). En cuatro
   casos, en cuatro carpetas de años distintos, el nombre dice
   5715/5716/5717/5718 y el encabezado dice `תשי"ט` en todos: eso huele a
   encabezado contaminado, no a nombres mal. Así que la celda aplica la
   **misma regla que ya usa el enriquecedor**: donde el nombre del archivo y
   el texto no coinciden, gana no inventar. Esas cartas se saltean y se
   listan aparte.
   Control que se cierra solo: los renglones del archivo tienen que ser los
   mismos y las cartas con fecha tienen que subir **exactamente** en la
   cantidad de fechas recuperadas.

   **CORRIDA FRENADA DEL 19/10:** 210 cartas se tocarían — **135 fechas
   nuevas y 75 corregidas** (160 de los tomos nuevos, 50 de los cargados).
   Las 4 cartas sueltas ambiguas quedaron salteadas, como corresponde:
   el nombre dice 5709/5716/5720/5723 y el encabezado `תש"ח`/`תשי"ד`/
   `תשי"א`/`תשי"ט`.
   **DOS AJUSTES QUE SALIERON DE MIRAR ESA CORRIDA (versión `2026-10-19b`):**
   · **a la celda le faltaba marcar de quién es la fecha de hoy.** De las
     210, **70 tienen una fecha que puso la IA** y el arreglo por reglas se
     la pisa. En la 7c eso se mostraba y en la 7d me lo había olvidado. Los
     tres casos verificables salieron todos a favor de las reglas: la IA
     había puesto Nisán donde el encabezado dice `אדר ב'` con todas las
     letras, agosto de 1957 donde dice Marjeshván de 5717 (= octubre de
     1956) y Adar I donde dice `אד"ש`. La bandera
     `fecha_arreglada_por_reglas` queda justamente para poder revisarlas en
     la base después.
   · **46 de las 75 «corregidas» no cambian de año sino de mes**, y por eso
     este número era mayor que el de la 7c: la 7c comparaba sólo el año
     (`greg[:4]`) y la 7d compara la fecha entera. No era una
     contradicción, eran dos medidas distintas mal etiquetadas por mí.
   **Un riesgo que verifiqué antes de soltarla:** `אד"ש` → `אדר ב` en un año
   que NO es bisiesto. El segmentador lo resuelve bien: en 5718 (común)
   tanto `אדר א` como `אדר ב` caen en el único Adar y devuelve la fecha
   marcada como aproximada, sin inventar un mes que no existe.
   **APLICADO el 19/10: 210 cartas tocadas**, y el control cerró exacto —
   14.049 renglones antes y después, cartas con fecha de **11.795 a 11.930,
   +135**, que es justo la cantidad de fechas recuperadas. Copia en
   `cartas_enriquecidas.jsonl.antes-de-las-fechas`.
24. **⚠️ LA «SECCIÓN 19» NO HACÍA FALTA: ERA UNA SUPOSICIÓN MÍA.** Venía
   anotado como pendiente «filtrar los no-cartas con la sección 19 del
   cuaderno 02». Fui a leer las dos cosas y:
   · la **sección 19 del cuaderno 02 filtra por CANTIDAD DE PALABRAS**
     (menos de 10), no por `tipo`, y trabaja sobre los `.jsonl` de
     `igrot_cartas`;
   · la **sección 4 del cuaderno 04 YA filtra por `tipo`**:
     `cartas = [c for c in todas if c.get('tipo', 'carta') == 'carta']`, y
     de paso ya deja afuera el tomo 12.
   O sea que los 76 bloques que no son cartas se van solos en el paso
   siguiente, donde corresponde. El pendiente estaba escrito sobre una
   suposición sobre nuestro propio código, que es el error del punto 10.
   **Y la sección 4 del cuaderno 04 trae un control que valida gratis el
   arreglo de las fechas**: imprime el rango de años y avisa si alguno cae
   fuera de 1919-1996. Si el arreglo del yod hubiera metido un año
   imposible, aparece ahí.
   **La sección 5 (vectores) sí muestra el número ANTES de pagar**:
   `cg.cobertura()` se imprime antes del freno, al contrario de lo que pasaba
   con `ya_estaban` en el enriquecido (punto 19). Y `embeber_cartas` reanuda
   por `piezas_ya_hechas`, así que una corrida cortada no se paga dos veces.
25. **VECTORES EN ESPAÑOL: HECHOS, 19/10.** De **7.717 a 13.613 de 13.613,
   0 fallaron**, en varias pasadas (la última, de 904 vectores, tardó 8
   minutos). La aritmética cierra: 13.613 − 7.717 = 5.896 generados, y 5.896
   contra las 5.893 cartas nuevas — los 3 de más son de las 7 cartas viejas
   que se enriquecieron en esta vuelta y nunca habían tenido vector.
   Y el estado de la sección 4 del cuaderno 04 antes de cargar:
   **14.049 bloques → 13.613 cartas** (436 afuera: 258 notas editoriales,
   86 introducciones, 65 índices, 27 ilegibles), **13.613 con resumen
   (el 100%)**, 11.761 con fecha (86,4%), y el rango de años quedó en
   **1924-1993**, todo dentro de lo posible — que es la validación
   independiente del arreglo de fechas del punto 23.
   **Los vectores del hebreo (sección 5b) siguen pendientes y son
   opcionales**: el orden que recomienda el propio `embeber_cartas` es
   español de TODAS las cartas primero, y recién después hebreo.
26. **⚠️ LA CARGA SE CORTÓ: LA SECCIÓN 7 DEL CUADERNO 04 NO SUBE `cartas`.**
   Subió 19.150 chunks y se cortó repitiendo:

       HTTP 409 · 23503 · Key (carta_id)=(13) יג…::00003) is not present
       in table "cartas" · violates foreign key constraint

   La causa la imprime la propia celda (versión `2026-10-09`, **más nueva
   que la copia que hay en este repo**, dato a tener en cuenta: para
   cuaderno 04 sección 7 el repo está desactualizado):

       SE VA A SUBIR: chunks
          (las cartas NO, a propósito: no cambiaron, y subirlas otra vez
           deshace el movimiento de las etiquetas de fecha)

   **Esa protección era correcta cuando se escribió y hoy es falsa.** Era
   cierto que las cartas «no cambiaron» cuando la tabla tenía las 7.717 de
   siempre; ahora hay **5.896 cartas nuevas que nunca estuvieron en la
   base**, y `chunks` tiene una clave ajena que exige que cada vector
   apunte a una carta existente. Los 19.150 que entraron son exactamente
   los de las 7.717 que ya estaban.
   **Es una variante del patrón del punto 10**: una defensa escrita para un
   estado del mundo, aplicada a otro. No fue un error de código sino de
   vigencia.
   Lo arregla `PEGAR_EN_04_SECCION_7b_SUBIR_TAMBIEN_LAS_CARTAS.py` (19/10),
   con freno `CONFIRMO_SUBIR_LAS_CARTAS = False`: sube **libros → cartas →
   chunks** en ese orden (cada uno apunta al anterior), descarta los
   vectores cuya carta no está en la lista, y **si `libros` o `cartas`
   fallan corta antes de intentar los chunks**, porque sin ellos los
   vectores van a chocar contra la misma regla.
   Estado del archivo de vectores al momento de la carga: **25.076 vectores
   — 13.615 en español (13.613 de 13.613 cartas) y 11.461 en hebreo (7.717
   de 13.613)**. Los 2 de más son de bloques que no son cartas.
27. **CARGADO Y ANDANDO, 19/10. El sitio pasó de 7.717 a 13.613 cartas.**
   32 libros, 13.613 cartas, 25.074 chunks, **cero errores**. Después,
   `despues_de_cada_carga.sql`: plegó 168 cartas, movió la festividad a su
   columna en **2.708**, y las invisibles bajaron de 24 a **3**. La sección 8
   da `CARTAS BUSCABLES: 13613 de 13613` y la prueba de búsqueda devuelve
   cinco cartas pertinentes sobre educación.
28. **⚠️ EL VOCABULARIO DE TEMAS SE TRIPLICÓ: 122 ETIQUETAS → 376.** Lo
   delató la prueba de búsqueda de la sección 8: de los cinco resultados,
   cuatro decían `educación de los hijos` y uno `educacion de los hijos`,
   sin tilde. **Son dos etiquetas distintas para el mismo tema y el filtro
   del sitio las muestra separadas.**
   La causa: el enriquecido de los 14 tomos nuevos inventó etiquetas —el
   pedido lo permite, «agregá otras si hace falta»— y el mapa de plegado de
   `despues_de_cada_carga.sql` cubre 84: las que existían cuando se
   escribió. Otra defensa escrita para un estado del mundo anterior.
   Medido con `temas_repetidos_por_la_tilde.sql` (19/10, sólo mide):
   · **29 grupos** de la misma etiqueta escrita distinto, unas **566
     apariciones** en la forma minoritaria. En todos gana una por lejos:
     `estudio de Torá` 4.058 contra `estudio de Tora` 36 y `estudio de tora`
     1; `emuná y confianza` 1.626 contra `emuna` 320, `emúná` 28, `Emuná` 3
     y `emúna` 1; `yeshivá` 1.070 contra `Yeshivá` 60; `aliyá` 196 contra
     `Aliyá` 16;
   · y una cola larga: **249 de las 376 etiquetas tienen una o dos cartas**
     (298 apariciones, el 2% del uso). Ahí hay inventos de una sola vez
     (`alentamiento`, `arrepentimiento`, `campaña de mitzvot`) y hasta una
     basura de otro alfabeto (`alර්ථה`, 1 carta).
   Lo pliega `plegar_las_tildes_de_los_temas.sql` (19/10), que **calcula el
   mapa de los datos** en vez de traerlo escrito: agrupa por la forma sin
   tildes y en minúsculas y **gana la que más cartas tiene**. Así, si en la
   próxima carga aparece una quinta forma de `tzedaká`, la pliega sin que
   haya que tocar el archivo — que es justamente lo que le falló al mapa a
   mano.
   Tres cosas que salieron de CORRERLO y que no habría visto leyéndolo:
   · **las cadenas.** La cuenta manda `emúnah y confianza` → `emunah y
     confianza`, y la lista de casos especiales manda `emunah` → `emuná`.
     Con un solo salto, `emúnah` terminaba en una de las formas que
     queríamos sacar. Ahora las cadenas se resuelven con un `with
     recursive`, con un tope de 6 pasos como seguro contra un ciclo;
   · **los empates.** Con dos formas de 1 carta cada una, el desempate
     alfabético elegía `tefilin` sobre `tefilín`. Ahora ante un empate gana
     la que lleva tilde o mayúscula. En los datos de verdad no hay empates
     entre los 29 grupos, pero los habrá en la cola larga;
   · y **el informe mentía en modo prueba**: el bloque «las 15 más usadas
     después de plegar» leía `cartas`, que todavía estaba sin plegar. Ahora
     lee la tabla proyectada.
   **NO toca la cola larga de 249 etiquetas, a propósito**: decidir si
   `arrepentimiento` es `teshuvá` es una decisión de contenido, no de
   ortografía. Y no borra etiquetas de ninguna carta: sólo reemplaza una
   forma por otra, y si una carta queda con la misma dos veces, deja una.
   Conserva el orden (el enriquecedor las pone de la más específica a la más
   general) por la primera posición de cada una.
29. **⚠️ MI PROPIO SQL MIDIÓ MAL «LAS INVISIBLES»: DECÍA 30 Y SON 3.**
   `temas_repetidos_por_la_tilde.sql` v1 contaba `temas` vacío y
   `festividades` vacío, pero el sitio lee **las dos** columnas de
   festividades (`buscar_cartas` y `facetas_de_cartas` se arreglaron para
   eso), así que la condición correcta incluye `festividades_mencionadas`,
   como ya hacía `despues_de_cada_carga.sql`. No era una contradicción entre
   la base y el SQL: eran dos consultas mías midiendo cosas distintas con el
   mismo nombre. Corregido. **Regla: cuando dos archivos míos reportan el
   mismo renglón, tienen que compartir la condición, no parecerse.**
30. **AHORA LOS .sql SE PRUEBAN CONTRA UN POSTGRES DE VERDAD.** Es el cierre
   del agujero que produjo el `c.libro`. En el contenedor hay PostgreSQL 16:
   · `pruebas_sql/esquema_de_prueba.sql` — el esquema con las columnas que
     escribe `cargador.py`, más datos de juguete que incluyen a propósito un
     empate de etiquetas y cartas sin temas;
   · `pruebas_sql/probar_el_sql.sh archivo.sql` — arma un Postgres temporal
     (como usuario `pgtest`, porque Postgres no corre como root), carga el
     esquema y corre cada archivo con `ON_ERROR_STOP=1`;
   · `test_esquema_de_prueba.py` — compara el esquema contra
     `fila_de_carta`, `fila_de_libro` y `fila_de_chunk` y falla si falta una
     columna, así el esquema de prueba no se queda viejo en silencio. Ya
     encontró una: `chunks.embedding` no estaba.
   Y encontró un error en mí mismo: la primera versión de ese comparador
   leía un nombre por renglón y el esquema tiene renglones con dos columnas,
   así que reportó 15 columnas faltantes que estaban todas ahí. **El que
   medía mal era el medidor** — la misma familia que el punto 10, esta vez
   adentro de una prueba.
31. **⚠️ Y AUN PROBÁNDOLO CONTRA POSTGRES, SUPABASE LO RECHAZÓ:**

       ERROR: 42P01: relation "plegado_final" does not exist

   El archivo armaba `plegado`, después `plegado_final`, y los renombraba.
   **Eso corría bien en mi Postgres de las dos formas** —mandando las
   sentencias de a una (`psql -f`) y mandando todo junto en una sola
   consulta (`psql -c "$(cat …)"`, que imita al editor de Supabase)— y en
   Supabase falló igual. No sé por qué, y **no lo averigüé**: saqué el
   renombrado, que era un truco que no hacía falta. Ahora son dos tablas con
   nombres distintos, `plegado_crudo` y `plegado`, y ninguna se renombra.
   La lección no es sobre Supabase: **cuando una construcción no es
   necesaria, la forma de arreglarla es borrarla, no entenderla.** Y la
   segunda: probar contra un Postgres propio sube mucho la confianza pero no
   la vuelve certeza — el entorno de verdad es el de Ariel.
   De paso, los datos de juguete ahora ejercitan a propósito los dos casos
   que me fallaron: un EMPATE de etiquetas (`mezuza`/`mezuzá`) y una CADENA
   (`emúnah` → `emunah` → `emuná`).
   **CORRIDA EN MODO PRUEBA (19/10): 40 etiquetas se reemplazan, 528 cartas
   cambian, 376 → 336.** Revisé las 40 direcciones una por una y todas van a
   la forma que manda. La cadena funcionó sobre datos de verdad: las SEIS
   variantes de `emuná y confianza` —`emuna` (320), `emúná` (28), `emúnah`
   (16), `emunah` (4), `Emuná` (3), `emúna` (1)— caen todas en `emuná y
   confianza`, y `emúnah` va directo al final sin quedarse en `emunah`.
   El control `destinos que todavía habría que plegar` dio 0.
   **Y la aritmética cierra contra la medición anterior, incluidos los
   descuentos**: `estudio de Torá` suma 4.095 apariciones pero el proyectado
   dice 4.094, `difusión de las fuentes` 1.783 contra 1.782 y `Eretz Israel`
   935 contra 933. Esas 4 de diferencia son **cartas que llevaban DOS formas
   de la misma etiqueta** y quedan con una: es el deduplicado haciendo su
   trabajo, no un error de cuenta.
   **Queda pendiente** meter este plegado dentro de
   `despues_de_cada_carga.sql`, para que corra solo después de cada carga.
   Mientras no esté, hay que acordarse — y acordarse es justo lo que falla.
   **APLICADO el 19/10: 40 etiquetas reemplazadas, 528 cartas, 376 → 336.**
32. **DÓNDE QUEDÓ TODO, 19/10 (el estado para empezar la próxima vez).**
   El sitio tiene **13.613 cartas de 32 libros**, todas con resumen y todas
   buscables en español. Lo que falta, en orden de lo que más conviene:
   1. **meter `plegar_las_tildes_de_los_temas.sql` dentro de
      `despues_de_cada_carga.sql`**, entre el paso 1 (plegar) y el paso 2
      (mover las fechas): el plegado tiene que dejar `Januca` como `Janucá`
      ANTES de que el paso 2 lo busque. Mientras sean dos archivos, depende
      de acordarse;
   2. **los vectores del hebreo de los 14 tomos nuevos** (sección 5b del
      cuaderno 04): hoy están 7.717 de 13.613. Es opcional y mejora la
      búsqueda escrita en hebreo;
   3. **las 21 cartas del tomo 19 con el año 10 años corrido** (la familia
      `תש"יכ` del punto 23, que dejamos afuera a propósito porque el arreglo
      es borrar una letra). Se arreglan con un UPDATE, ya cargadas;
   4. **volver a cortar los tomos 25 a 32** para que las 116 cartas en ruso
      lleguen al sitio (punto 11), comparando los conteos primero;
   5. **la cola de 249 etiquetas de uno o dos usos** (punto 28): decisión de
      criterio, no mecánica;
   6. el límite por IP en `/api/traducir` (Vercel → Firewall);
   7. las 4 páginas a 120 DPI del tomo 5 y el `inheritdoc` del tomo 14
      página 204.
   **Lo que NO pude verificar yo**: desde este entorno no puedo abrir
   igrot.vercel.app —el proxy lo bloquea y el navegador tampoco llega—, así
   que si el filtro de temas quedó bien y si las cartas nuevas se ven es algo
   que tiene que mirar Ariel.
33. **⚠️ ARIEL MIRÓ EL SITIO Y ENCONTRÓ DOS COSAS. UNA ES UN DEFECTO REAL
   QUE NINGUNA DE MIS MEDICIONES HABÍA TOCADO.**
   · el filtro de TEMAS seguía mostrando `emuna y confianza` separado —puede
     ser la página vieja en el navegador o algo guardado del lado del sitio,
     y el bloque A de la medición nueva lo contesta;
   · y el filtro de FESTIVIDADES da **982 cartas en «Rosh Jódesh»**, con las
     dos primeras fechadas el 2 de mayo de 1930 y el 28 de febrero de 1932,
     que no son Rosh Jódesh.
   **EL MECANISMO, reproducido contra `segmentador.py`:**
   `detectar_festividades` busca cada festividad como **subcadena suelta**
   (`if patron in texto`), y en la lista hay entradas de dos letras:

       הר"ח     = «el Rav Jaim»   -> detecta Rosh Jódesh ✗
       מוהר"ח   = otro honorífico -> detecta Rosh Jódesh ✗
       בשר"ה                      -> detecta Rosh Hashaná ✗
       ר"ח ניסן                   -> correcto ✓

   **Y el propio segmentador ya sabe de este problema en otro lado**: su
   `RE_ROSH_JODESH`, el que usa para leer la FECHA, exige `(?<![א-ת])` antes
   del `ר`. `detectar_festividades` no hace esa comprobación. Una defensa que
   existe en un lugar y falta en el de al lado.
   **Esto no lo encontró ninguna medición mía**: medí cuántas cartas tenían
   festividad y cuántas no, nunca si la festividad era CIERTA. El filtro del
   sitio, usado por una persona, lo mostró en diez segundos. Anotarlo como
   recordatorio de que mirar el producto no es opcional.
   Lo mide `por_que_hay_982_rosh_jodesh.sql` (19/10), probado contra el
   Postgres local con cartas que imitan los casos reales. Para distinguir
   usa `\m` (principio de palabra), porque Postgres no tiene lookbehind:
   en `הר"ח` la `ר` no está al principio de palabra y no pasa.
   El arreglo tendrá dos partes: un UPDATE que saque la etiqueta donde no
   corresponda, y el borde de palabra en `detectar_festividades` para que no
   vuelva a pasar al cortar.
34. **⚠️⚠️ Y LA REGLA QUE YO HABÍA PROPUESTO PARA ARREGLARLO ESTABA MAL.**
   Propuse exigir que `ר"ח` estuviera **al principio de una palabra**, igual
   que hace `RE_ROSH_JODESH`. Los ejemplos reales mostraron que esa regla
   tira la mitad de las buenas:

       ער"ח טבת    = VÍSPERA de Rosh Jódesh de Tevet  -> la rechazaba ✗
       מער"ח שבט   = desde la víspera de R.J. de Shvat -> la rechazaba ✗
       מר"ח מנ"א   = desde R.J. de Menajem Av          -> la rechazaba ✗
       לר"ח תשרי   = para R.J. de Tishrei              -> la rechazaba ✗

   **Son los mismos prefijos que ya me habían hecho tropezar con los años**
   (`בתשי"ד` = «en 5714», punto 12). En hebreo casi nada aparece pelado, y
   ya lo había aprendido una vez.
   Sobre los once ejemplos que pegó Ariel, mi regla acertaba **2**; la nueva
   acierta **9**.
   **LA REGLA QUE SÍ DISTINGUE MIRA LO QUE VIENE DESPUÉS, NO LO DE ANTES.**
   `הר"ח` («el Rav Jaim») y `ר"ח` (Rosh Jódesh) son la misma cadena de
   letras: lo de antes no puede decidir. Lo que decide es que **Rosh Jódesh
   es el comienzo de un mes y casi siempre lleva el mes al lado**:

       הר"ח מואלאזין -> un lugar  => nombre      ✗
       ר"ח ניסן      -> un MES    => Rosh Jódesh ✓

   Es la misma idea que el segmentador ya usa para los años abreviados
   (`leer_anio_abreviado`): aceptar una sigla de dos letras **sólo pegada al
   mes**, porque fuera de ahí no se distingue de nada.
   Lo arregla `arreglar_rosh_jodesh_y_rosh_hashana.sql` (19/10), con freno y
   probado contra el Postgres local con los casos reales: **saca 4 de 4
   nombres y conserva 5 de 5 formas legítimas**, y es idempotente.
   **LA CORRIDA DE VERDAD (982 cartas) ENSEÑÓ TRES COSAS MÁS:**
   · **`ר"ח` también es Rabeinu Jananel.** En las discusiones halájicas
     aparece `לדברי ר"ח` y `דר"ח אוסר`: no es una fecha, es un comentarista
     del siglo XI. Yo no lo había considerado y la regla del mes los saca
     igual, por el mismo motivo por el que saca los nombres.
   · **`ר"ח` está adentro de los AÑOS.** `זיטומיר תר"ח` es el año 5608 de
     una edición, y `תר"ח` contiene `ר"ח`. La regla del mes también lo saca.
   · **y el texto guardado tiene `ר'ח` con apóstrofo**, porque
     `detectar_festividades` corre sobre el texto NORMALIZADO y la base
     guarda el original. Mi expresión buscaba sólo `"` y `״`, y por eso una
     carta salía con `(sin ר"ח)`: el tag estaba bien puesto y mi regla no
     encontraba de dónde venía. Agregado el apóstrofo.
   **Y un error de cuenta que delató un error de lógica:** 982 no era
   748 + 201, faltaban 33. `dia_hebreo = 1` da **NULL** cuando no hay día
   leído, y `falso or falso or NULL` es NULL, que no es ni true ni false: 33
   cartas no caían en ninguna de las dos ramas y el UPDATE no las habría
   tocado. Resuelto con `coalesce(..., false)`.
   **Una cuenta que no cierra es siempre un error, nunca un redondeo** — y
   ésta la encontré sumando dos renglones del informe que yo mismo escribí.
   Versión `2026-10-19b`: los siete casos reales clasifican bien (4 se
   sacan, 3 se quedan, incluido `מער"ח ירחא תליתאי`, «la víspera del Rosh
   Jódesh del tercer mes», que es Siván en arameo).
   **Versión `2026-10-19c`, con las dos últimas de la segunda corrida:**
   · **`ר"ח` también es Rabí Jaim Vital**, el discípulo del Arizal
     (`תלמידו ר"ח וויטל`). Tercer nombre propio distinto escondido en dos
     letras, después de Rabeinu Jananel y Rav Jaim de Volozhin.
   · **`ר"ח הרחמים`** es «Rosh Jódesh del mes de la misericordia», o sea
     Elul: el mes está ahí pero escrito por su apodo. Agregado `הרחמים` a la
     lista de meses.
   · **Y LAS COMILLAS SON TRECE, NO TRES.** `normalizar()` unifica
     `" ״ “ ” ″ ʺ ׳ ‘ ’ ′ ʹ \`` a `"` o `'`, **y además convierte `''` (dos
     apóstrofos) en una comilla doble**. `detectar_festividades` corre sobre
     el texto normalizado y la base guarda el original, así que una carta con
     `ר''ח אלול` tenía la etiqueta bien puesta y mi regla no encontraba de
     dónde venía: salía como `(sin ר"ח)`. Mi expresión miraba tres de los
     trece caracteres.
   Los once casos reales clasifican bien: salen el año, los tres nombres
   propios y las dos citas; se quedan las seis formas legítimas.
   **Tres iteraciones sobre la misma regla, y cada una salió de mirar la
   corrida anterior.** De 2 aciertos sobre 11 a 11 sobre 11. Ninguna de las
   tres correcciones se me habría ocurrido leyendo el código.
   **Y una cuarta, `2026-10-19d`, por un efecto que no había previsto:** al
   salir tres casos de la lista de 15, entraron otros tres que antes no se
   veían. Iterar sobre una ventana de 15 no termina nunca. Lo nuevo:
   · **`אדר"ח` = `א' דר"ח`**, el primer día de Rosh Jódesh, que el
     segmentador ya reconoce en `RE_ROSH_JODESH`. Entra sin pedirle el mes,
     igual que `ער"ח`. **El `דר"ח` pelado NO**, porque ése es «que Rabeinu
     Jananel»: la `א` adelante es justo lo que los separa;
   · **`מ"ח` = `מרחשון`**, que aparece en encabezados de verdad
     (`ב"ה, אדר"ח מ"ח, תשי"ז`) y es una carta FECHADA, de las que más caro
     sale perder.
   Y la lista de ejemplos pasó de 15 a 40, para dejar de descubrir de a tres.
   **Y con los 40 a la vista, la regla se dio vuelta entera (`2026-10-19e`).**
   Los 44 casos reales (los 40 de la corrida más los de antes) están
   guardados en `pruebas_sql/casos_reales_rosh_jodesh.py`, clasificados a
   mano: **16 son Rosh Jódesh de verdad y 28 no**. Y las 28 son once
   familias, no una:

       10  honoríficos (הר"ח, הרר"ח, רהר"ח, מהר"ח: «el Rav Jaim…»)
        5  Rabeinu Jananel (דר"ח אוסר, לדברי ר"ח)
        4  Rabí Jaim Vital (ר"ח ווייטל)
        2  otros nombres
        1  el Gaón Rabí Jaim de Brisk (הגר"ח מבריסק)
        1  el Pri Jadash (הפר"ח), un libro de halajá
        1  un AÑO (זיטומיר תר"ח)
        3  citas de libros y tratados

   **La regla del mes perdía 10 de las 16 buenas**: «לאחר ר"ח» («después de
   Rosh Jódesh»), «ושבת ור"ח שמח» y «כן ר"ח כולל בתוכו» —una carta que
   EXPLICA qué es Rosh Jódesh— no llevan mes y son Rosh Jódesh igual.
   La regla nueva es al revés: **se queda salvo que sea una de las familias
   conocidas**. Y decide **aparición por aparición, no por carta**: una
   carta puede nombrar a Rabeinu Jananel en un párrafo y hablar de Rosh
   Jódesh en otro, y con la regla por carta se perdía
   `מר"ח ושבת ר"ח (הכו`, que tiene las dos cosas.
   Resultado contra los 44: **41 aciertos, y los 3 que falla los deja
   PUESTOS**, que es el lado seguro. Antes: 34, perdiendo 10 buenas.
   **La lección, y es la que más vale de todo el día:** la regla «pedir el
   mes» era *precisa* y la nueva es *generosa*, y para un buscador la
   diferencia importa. Perder una carta que sí habla de Rosh Jódesh es un
   daño invisible —nadie sabe que falta— y dejar una de más sólo cuesta un
   resultado raro que se ve y se corrige. **Cuando el error es asimétrico,
   la regla tiene que serlo también**, y yo había elegido la dirección
   equivocada cuatro versiones seguidas.

   **Sexta y última vuelta (`2026-10-19f`), con una familia más:**
   `א' דר"ח` y `ב' דר"ח` («el primer/segundo día de Rosh Jódesh»), que la
   `ד` de delante hacía caer en la exclusión de Rabeinu Jananel. Cuatro
   casos, **dos de ellos encabezados** —`ב"ה, ל' תשרי, א' דר"ח מרחשון` y
   `ב"ה בי דר"ח אד"ר`—, que son los más caros de perder. En el segundo el
   apóstrofo de `ב'` salió como una `י`, así que la expresión lo acepta.
   También salió el paréntesis de la lista de exclusiones: sacaba
   `בר"ח (סוכה לה, א)` (una cita) pero también `קודס ר"ח (ובודאי` («antes
   de Rosh Jódesh»). **Una exclusión que acierta una y falla otra no paga.**
   **Resultado final: 48 de 52, y las 4 que falla las deja PUESTAS. Cero
   cartas perdidas.**
   Queda como banco de pruebas permanente:
   `pruebas_sql/casos_reales_rosh_jodesh.py` (los 52 textos clasificados a
   mano) y `pruebas_sql/probar_la_regla_rosh_jodesh.py`, que **saca las
   expresiones del propio `.sql`** —no una copia— y falla si alguna vez se
   pierde una carta buena.
   **Corrida final de Rosh Jódesh: de 982 saca 94**, y las 40 que muestra
   son todas correctas — veinte honoríficos, seis de Jaim Vital, cuatro de
   Rabeinu Jananel, dos del Pri Jadash, `סי' תר"ח` (el *simán* 608 del
   Shulján Aruj, no una fecha), y `ודר"ח: ודרכי חסידות`, que es una lista de
   abreviaturas explicándose a sí misma. Quedan 5 casos `(sin ר"ח)` sin
   explicar; la hipótesis es que el `ר"ח` estaba en las notas del editor que
   el enriquecedor recorta DESPUÉS de que el segmentador calculó las
   festividades (`notas_editoriales_recortadas`).
38. **⚠️ Y CASI APLICO UNA REGLA QUE NUNCA MIRÉ.** El mismo archivo sacaba
   **326 de 1.023 Rosh Hashaná**, el 32%, con una regla que escribí en la
   PRIMERA versión y no revisé ni una vez — mientras le daba seis vueltas a
   la de Rosh Jódesh contra 52 ejemplos. Me di cuenta sumando los dos
   renglones del informe.
   **Es el mismo error de forma que vengo corrigiendo todo el día, pero
   peor**: no es que la regla estuviera mal, es que estaba **sin mirar**, y
   la iba a aplicar escondida detrás de otra que sí había validado. Que una
   parte de un archivo esté bien probada no dice nada de la otra.
   Versión `2026-10-19g`: Rosh Hashaná pasa a tener **su propio freno,
   apagado** (`tocar_rosh_hashana = false`). El informe cuenta sus casos y
   muestra 25 ejemplos, pero no toca nada. Se aplica cuando su regla esté
   mirada con el mismo cuidado.
39. **⚠️⚠️ Y HABER FRENADO ROSH HASHANÁ EVITÓ BORRAR 326 ETIQUETAS BUENAS.**
   De los 25 ejemplos que mostró, **23 decían «(no dice ר"ה)»**: la carta
   tiene la etiqueta y su texto no contiene la abreviatura por ningún lado.
   La explicación está en nuestro propio código:
   · **`Rosh Hashaná` está en la lista de TEMAS del enriquecedor**
     (`enriquecedor.py`, junto a Pésaj, Purim, Jánuca…), así que Gemini se
     lo pone a una carta **leyéndola**, sin que el hebreo diga `ר"ה`;
   · y el **paso 2 de `despues_de_cada_carga.sql`** mueve ese tema a la
     columna de festividades (`('Rosh Hashaná', 'Rosh Hashaná')` y
     `('saludos de año nuevo', 'Rosh Hashaná')` están en su mapa).
   **Esas etiquetas no vienen del detector de subcadenas: vienen del modelo
   que leyó la carta. Son las mejores que hay, no las peores.** Y el mapa
   tiene también `('Rosh Jodesh', 'Rosh Jódesh')`, así que las 5
   `(sin ר"ח)` de Rosh Jódesh eran lo mismo.
   **La regla nueva (`2026-10-19h`), y es la más importante de todas:
   si el texto NO contiene la abreviatura, la regla no juzga.** Una regla
   sólo puede opinar sobre lo que ella misma podría haber producido.
   Resultado: Rosh Jódesh baja de 94 a 89 y Rosh Hashaná, cuando se mire,
   va a quedar en una fracción de 326.
   **Dos lecciones del mismo hallazgo:**
   · frenar lo no validado no fue prudencia abstracta: **evitó borrar 326
     etiquetas correctas**, y las habría borrado en el mismo UPDATE que una
     regla que sí estaba bien;
   · y la explicación no estaba en los datos sino **en nuestro propio
     código, en dos archivos distintos que se combinan**. Los 23 «(no dice
     ר"ה)» eran la pregunta; la respuesta estaba en `enriquecedor.py` y en
     `despues_de_cada_carga.sql`.
   La prueba `probar_la_regla_rosh_jodesh.py` también hubo que arreglarla:
   leía sólo las condiciones `~` y no las `!~`, así que daba por perdida una
   carta que la regla conserva. **El medidor otra vez atrasado respecto de
   lo medido** — tercera vez en el día.
   Los catorce casos reales clasifican bien: salen el año, los tres nombres
   propios y las dos citas; se quedan las ocho formas legítimas.
   **La lección de las cuatro vueltas:** una regla sobre texto hebreo de OCR
   no se termina de escribir en el escritorio. Cada corrida mostró una
   familia que yo no sabía que existía — Rabeinu Jananel, los años `תר"ח`,
   las trece comillas, el mes por su apodo. Y la ventana de ejemplos tiene
   que ser más grande que la cantidad de familias que uno espera encontrar.
40. **✅ APLICADO (19/10): `arreglar_rosh_jodesh_y_rosh_hashana.sql`, versión
   `2026-10-19i`. Rosh Jódesh 982 → 912 (sacó 70) y Rosh Hashaná
   1.023 → 1.000 (sacó 23).** Los dos frenos encendidos.
   Los dos últimos arreglos fueron **el mismo error mío por tercera vez**:
   · Rosh Jódesh: `דר"ח ניסן, תשל"ג` (encabezado de `igrot_28 p219`) se
     perdía porque la `ד` estaba prohibida (por `דר"ח אוסר` = Rabeinu
     Jananel) y no había א ni ב delante. Excepción nueva: **`דר"ח` seguido
     del nombre de un MES se queda.** Sólo agrega cartas, nunca saca, así
     que no puede romper lo ya validado. Recuperó 2 (72 → 70).
   · Rosh Hashaná: la regla permitía **un** prefijo (`[בלמוהשכע]?`) y por eso
     tiraba `יום א דר"ה`, `בער"ה`, `כשר"ה`, `שבר"ה` y `דר"ה לאילנות` (que es
     Tu BiShvat). Pasó al mismo esquema que terminó funcionando para `ר"ח`:
     **lista corta de letras PROHIBIDAS pegadas antes —`ה ג ר ת`— en vez de
     lista de prefijos permitidos.** En hebreo casi nada aparece pelado; es
     la tercera vez que esto me muerde (`בתשי"ד`, `מער"ח`, ahora `דר"ה`).
   **Las 23 de Rosh Hashaná, revisadas una por una, son cuatro familias y
   ninguna es una fecha:** `הר"ה מפאריטש` ×6 (Hilel de Paritch), los
   honoríficos `הר"ה"ח` / `הר"ה"ג` / `מוהר"ה` / `הגר"ה`, `כתר"ה` (= כבוד
   תורתו הרמה, el tratamiento al destinatario) y `תר"ה` / `רסתר"ה` (un año y
   un *simán*).
   **Y un hallazgo que cierra el círculo con la sección de los años:**
   `הר"ה"ח` es `הרה"ח` **con la comilla corrida de lugar por el OCR**.
   Escrito bien, `הרה"ח` no contiene `ר"ה` por ningún lado y nunca habría
   recibido la etiqueta. Cinco cartas estaban etiquetadas como Rosh Hashaná
   **por una comilla mal puesta** — exactamente el defecto `תש"יז` de los
   años, en otra columna.
   Infraestructura nueva: `pruebas_sql/reglas_del_sql.py` saca las
   expresiones del `.sql` partiéndolo por el nombre de la columna
   (`as rj_se_queda`) en vez de por «tiene una ח», que funcionaba de
   casualidad; `pruebas_sql/casos_reales_rosh_hashana.py` +
   `probar_la_regla_rosh_hashana.py` (15 de 15, 0 perdidas); y el esquema de
   prueba tiene los casos `k*` y `m*`, así el `דר"ח ניסן` y los tres nombres
   de `ר"ה` se verifican también **contra un PostgreSQL de verdad**, no sólo
   con el motor de regex de Python.
   Rosh Jódesh: **52 de 56 casos, 0 perdidas.** Las 4 de más (`לדברי ר"ח`,
   `בר"ח שי היראה`, `שר"ח ס"ה`, `בר"ח (סוכה לה, א)`) se dejan a propósito:
   una etiqueta de más se ve, una de menos no.

37. **LAS DOS DECISIONES QUE TOMÓ ARIEL EL 19/10:**
   1. **El filtro de festividades va a mostrar LOS DOS GRUPOS SEPARADOS**:
      «Pésaj — fechadas (110)» y «Pésaj — la mencionan (1.147)». Se conserva
      todo y el visitante elige. Hay que cambiar `facetas_de_cartas` (arma el
      desplegable) y `buscar_cartas` (filtra), las dos **dentro de Supabase,
      no en el repositorio de GitHub**, más lo que haga falta en el sitio.
   2. **Se arregla TODA la cola larga de 249 etiquetas**, no sólo las 12
      formas rotas de `emuná`. La parte mecánica —las que tienen caracteres
      de otro alfabeto— la puedo proponer sola; la de criterio (¿es
      `arrepentimiento` lo mismo que `teshuvá`?) la decide Ariel sobre una
      lista.
   Primer paso del punto 1: `que_funciones_usa_el_sitio.sql` (19/10), que
   devuelve el código de esas funciones con `pg_get_functiondef`. **No las
   voy a reescribir de memoria**: una función que no leí es una función que
   no conozco, que es la misma lección del `c.libro`.
35. **LA PREGUNTA DE PRODUCTO QUE DESTAPÓ TODO ESTO.** De las 982 de Rosh
   Jódesh, **417 están FECHADAS en la festividad y 565 sólo la MENCIONAN**.
   Y no es sólo ésa: Pésaj tiene **1.257 cartas y sólo 110 fechadas**. El
   sitio lee las dos columnas para el filtro (se arregló así a propósito,
   ver «El filtro de festividades miraba una sola columna»), de modo que
   **el filtro está dominado 5 a 1 por menciones de pasada**. Eso es lo que
   lo hace sentir roto, más que los falsos positivos. Es una decisión de
   Ariel, no mía: filtrar por «fechada en» es preciso y chico, filtrar por
   «habla de» es amplio y ruidoso. Una salida intermedia: mostrar las dos
   cosas separadas en el desplegable.
36. **LA FAMILIA `emuná` ESTÁ CORROMPIDA A NIVEL DE LETRA, NO DE TILDE.**
   Después del plegado quedan **13 formas**, 12 de ellas rotas, 23 cartas en
   total: `emund`, `emunar`, `emuno`, `emuntá`, `emunة` (¡con una TEH
   MARBUTA árabe adentro!), `emuna_y_confianza`, `emunak vebitajon`,
   `emunak`, `emundá`, `emúnָh` (con un niqud hebreo), `emunidad`, `emunt`.
   **Es la misma contaminación entre alfabetos que arreglamos en el texto
   hebreo en la sección 23, ahora adentro de una etiqueta en español**: el
   modelo escribió la etiqueta mirando un texto contaminado. El plegado por
   tildes no las toca porque no son tildes. Pendiente, y hace falta otra
   regla: agrupar por las palabras que NO están rotas (todas terminan en
   `y confianza`) o por cercanía contra las etiquetas limpias.
13. **Enriquecer los 14 tomos nuevos** — cuaderno 03. La sección 4 carga
   TODOS los `.jsonl` menos el 12 (**14.049 cartas**), y
   `enriquecer_en_tandas` saltea las ya hechas por `ids_ya_hechos`, así que
   **`ya_estaban` tiene que decir 8.080** y sólo se enriquecen las **5.969**
   nuevas: 1.194 llamadas a 5 cartas por tanda, unas 2 horas.
   **Si `ya_estaban` sale cerca de 0, hay que parar**: significaría que va a
   volver a pagar 8.080 cartas ya enriquecidas.
   OJO: en el cuaderno guardado, la sección 6 ya tiene `CONFIRMO = True`.
   **La sección 5 prueba `cartas[:3]`, que son del TOMO 1** —ya enriquecido y
   cargado— así que no dice nada sobre los 14 nuevos. La celda
   `PEGAR_EN_03_SECCION_5c_PROBAR_CON_LAS_NUEVAS.py` (16/10) prueba 6 cartas
   elegidas de los tomos nuevos, una por caso que puede salir mal: una
   normal de largo típico, una con `anio_fuera_del_tomo`, una sin fecha, una
   sin ב״ה, la más corta y la más larga. La «normal» se toma del MEDIO del
   reparto de largos a propósito: tomando la primera resultaba ser también la
   más corta y dos de los seis casos se pisaban.
   **Resultado de la 5c (16/10), 5 casos:** la normal del tomo 8 salió
   perfecta (fecha, temas, resumen); **la basura dio `tipo: ilegible` y la
   lista de números dio `tipo: indice`, sin inventar resumen** — eso es la
   propiedad que más importaba y pasó. Falla: una «carta» del tomo 18 de
   **33.619 caracteres** que empieza con una lista de numerales (כט ל לא)
   recibió `tipo: carta`, un resumen convincente y confianza 0,95. Es el
   aparato del principio del tomo, no una carta. El `tipo` del enriquecido
   es el filtro para sacarlas después (sección 19 del cuaderno 02).
14. **Después del enriquecido**: vectores (cuaderno 04) → sección 7 →
   `despues_de_cada_carga.sql`.
15. **El límite por IP en `/api/traducir`** — Vercel → Firewall → Rate Limiting,
   unos 20 pedidos por minuto.
3. ~~Sacar el parche del tiempo~~ — resuelto el 12/10: el límite de `anon`
   quedó en **10 s** y la búsqueda anda holgada adentro. Si alguna vez hay que
   cambiarlo, son dos líneas y la segunda es imprescindible:
   `alter role anon set statement_timeout = '10s';` y después
   `notify pgrst, 'reload config';` — **sin el `notify`, la API no se entera**,
   que es lo que nos hizo perder medio día el 11/10.
5. **Los 4 tomos ya traducidos** (`מתורגמות`, 1.633 páginas) — postergado hasta
   medir cuánto se solapan con lo que ya hay.

### Si algún día la búsqueda vuelve a ponerse lenta

Correr `medir_por_que_tarda_la_busqueda.sql`, que mide las cuatro partes por
separado. De los 0,06 s de hoy, la parte de vectores es apenas una décima: el
resto se lo llevan las ramas de texto y el **conteo de coincidencias** (0,46 s
medidos), que es lo que permite decir «184 cartas» en vez de «muchas». Ése es
el próximo candidato a optimizar, y sólo si molesta.

---

## 8. Cosas conocidas que no están resueltas

- **`ת'נ'צ'ב'ה'`** termina en `ב' ה'` y se lee como una apertura falsa.
- El **encabezado corrido del kuntres** (`<número>` + `מכתב`) no se saca nunca,
  así que algunos encabezados son en realidad un número de página.
- **408 cartas** son colas rescatadas de cartas que empiezan en otro archivo.
- **302 cartas** son pasajes sin ב"ה: el kuntres los publicó empezando en mitad
  de una oración.
- **El tomo 12 queda afuera** a propósito: su OCR está cortado en la página 82
  de 512.
- **NO hay un tope diario que se note.** El 12/10 sumé 20 + 476 + 4 = 500
  exactos y concluí «la cuota diaria es 500». **Estaba mal**: el 13/10 pasaron
  988 páginas en un día. Un número redondo que cierra una vez es una
  coincidencia, no una medición. Lo que frena de verdad son **rachas de
  congestión** (`503 overloaded`) y **límites por minuto** (`429 PerMinute`),
  los dos pasajeros: se resuelven esperando, no rindiéndose. La cuota diaria
  existe en los mensajes de Gemini (`PerDayPerProjectPerModel`) y es por
  modelo, pero no la vimos actuar.
- **Una página que falla NO se arregla haciéndola más chica.** La idea de
  bajar el DPI ante una falla nunca se demostró útil (la 421 falló igual a 238
  y a 159 kB) y el 13/10 degradó cuatro páginas del tomo 5 al disparar sobre
  un `429 por minuto`, donde el tamaño de la imagen no juega ningún papel.
  Sacado de la sección 21. Las cuatro se rehacen solas desde
  `rescatadas_a_revisar.json`.
- **Un límite por minuto no debe gastar intentos.** No es una falla del
  pedido, es un «todavía no». El 13/10 siete páginas quedaron sin hacer y la
  corrida se detuvo por una racha que habría pasado sola. Ahora las esperas
  doblan (30 s, 1, 2, 4 min) y no consumen intento.
- **La página 421 del tomo 4 costó tres corridas y salió a 120 DPI.** Falló
  con `503` y con la conexión cortada a los 60 s, con los dos modelos, tres
  veces seguidas. **No era el tamaño:** la imagen pesa 238 kB a 200 DPI, y a
  120 DPI pesaba 159 kB y recibió el mismo 503. Salió al cuarto intento, a
  120 DPI. No sé por qué esa página; lo que importa es que una sola página
  rebelde ya no paraliza la corrida.
- **Una página rescatada a menor DPI queda en el corpus para siempre.** Una
  vez en el `_paginas.json`, `que_falta` no la vuelve a pedir nunca. Por eso
  la sección 21 las anota aparte en `rescatadas_a_revisar.json`: sin eso, la
  pérdida de calidad es invisible y no se puede rastrear.
- **Un freno que no distingue «falla la página» de «falla el mundo» paraliza
  todo.** El del 12/10 («cero páginas en este tomo → parar») convirtió una
  página rebelde en 6.172 páginas sin hacer. Lo correcto es saltear la página
  —no queda en el archivo, así que `que_falta` la vuelve a pedir— y parar sólo
  si fallan cinco seguidas.
- **Un corte de red NO es un modelo sobrecargado.** `HTTPSConnectionPool`
  pasa entre Colab y Google y no dice nada del modelo; `503 This model is
  currently overloaded` sí. El 13/10 los tenía en la misma bolsa, y por eso
  la celda abandonó `flash-lite` (476 páginas seguidas sin un error el día
  anterior) por un corte de red.
- **Cambiar de modelo tiene que poder DESANDARSE.** El `cual_modelo += 1` del
  13/10 era de ida nomás: una vez en `flash-latest`, que estaba congestionado,
  no había vuelta. 23 de los 24 errores de ese día fueron del modelo al que se
  cambió. La cuota agotada sí es definitiva (no vuelve hasta mañana); la
  sobrecarga no.
- **`gemini-flash-latest` gratuito se congestiona por rachas** y devuelve
  `503` muchas veces seguidas. `gemini-flash-lite-latest` aguantó 476 páginas
  seguidas sin un error. Ante la duda, el lite.
- **Un informe que miente es peor que no informar.** El 13/10 la celda paró
  por sobrecarga y dijo «se acabó la cuota de hoy; hoy entraron 3 páginas: ése
  es tu límite diario». Las dos frases falsas, y la segunda convertía un
  número sin sentido en un dato del proyecto. Cada motivo para parar necesita
  su propio aviso: **ninguno puede hablar en nombre de otro.**
- **No buscar `rate` dentro del texto de un error de Gemini.** Cuando se
  acaba la cuota del día, el mensaje dice «please mig**rate** to a paid plan».
  Y «per day» va pegado y con mayúsculas intercaladas (`PerDayPerProject`).
  Comparar sobre el texto sin espacios ni signos, y nunca con `rate` solo.
- **EL CORPUS TIENE 29 TOMOS Y 13.456 PÁGINAS**, no 14 y 6.627. En
  `igrot_cache` están también los tomos 1, 2 y 20 a 32, de las corridas
  viejas. Medido el 15/10 con la sección 22.
- **Las letras intrusas NO son al azar: son el MISMO alfabeto semítico.**
  Medido el 15/10 sobre las 13.456 páginas: 4.169 páginas (31%) afectadas,
  7.464 palabras rotas de 3,1 millones (0,24%), 14.587 letras intrusas de
  12,5 millones (0,12%), 425 caracteres distintos. Las 20 más frecuentes
  explican sólo el 68% — y **ése era el criterio equivocado**. Lo que importa
  no es cuántos caracteres hay sino si cada uno tiene reemplazo determinado,
  y lo tiene: `و` WAW→ו VAV, `ي` YEH→י YOD, `ر` REH→ר RESH, `ل` LAM→ל LAMED,
  `م` MEEM→מ MEM, `ن` NOON→נ NUN, `ب` BEH→ב BET, `ه` HEH→ה HE. El modelo no
  se equivoca de forma: se equivoca de abecedario. Lo mismo con el griego
  (ι→י, δ→ד) y el cirílico (м→מ, и→י).
- **Pero la tabla sola no alcanza, y el juez es el corpus.** El árabe tiene
  una sola `ت` donde el hebreo tiene ת y ט: `לקוتي` con la tabla da `לקותי` y
  la palabra real es `לקוטי`. La sección 23 prueba todas las combinaciones y
  **sólo acepta la que ya existe entre las palabras limpias del propio
  corpus**, con al menos 3 apariciones y ganando 4 a 1 a la segunda. Si no
  puede verificar, no toca.
- **⚠️ BORRAR UNA LETRA NO PUEDE COMPETIR DE IGUAL A IGUAL CON REEMPLAZARLA.**
  El peor error del proyecto, y lo frenó el freno. Al permitir que «borrar
  esta letra» fuera una candidata más, y siendo el juez la frecuencia en el
  corpus, **borrar ganaba siempre**, porque en hebreo la palabra más corta es
  casi siempre más frecuente:
  `ויהי` → `י` (15.018 contra 2.367, en 95 páginas), `למה` → `מה` (3.922
  contra 558), y `וברכה` quedaba sin arreglar porque `ברכה` le empataba.
  El freno de «más prueba cuanto más se adivina» NO lo detecta, porque la
  candidata falsa tiene muchísima prueba.
  **La regla:** el corpus sabe juzgar entre candidatas COMPARABLES, no entre
  una palabra y un pedazo de otra. Las candidatas se agrupan por cuántas
  letras se borraron, y los niveles se miran en orden: reemplazar todo
  primero; borrar una letra sólo si en el nivel anterior no hubo nada.
- **Al deducir del nombre Unicode se perdieron las latinas de una letra.**
  `LATIN SMALL LETTER N` no tiene nombre semítico, así que `n`, `m`, `r`,
  `s`, `t`, `b`, `d` se quedaron sin reemplazo y `ברוקליn` dejó de
  arreglarse. Las de una sola letra van a mano, siempre.
- **El nombre Unicode de una letra dice qué letra semítica es**, en todos los
  alfabetos que descienden del fenicio: `ETHIOPIC SYLLABLE LA` es lamed,
  `ARMENIAN SMALL LETTER HO` es he, `GEORGIAN LETTER SHIN` es shin, `THAI
  CHARACTER DO DEK` es dalet. Eso ahorra escribir una tabla por alfabeto y
  cubre los que todavía no aparecieron. El coreano es la excepción: sus
  signos se llaman MIEUM, RIEUL, SIOS, y van a mano.
- **Hay que buscar sin nikud y devolver con nikud.** `אַהבת` no estaba en el
  corpus porque el corpus casi no tiene vocales; la vocal es parte del libro
  y se conserva en lo que se escribe.
- **Candidatas repetidas = «empate» contra sí misma.** `candidatas('ברוקליn')`
  devolvía `ברוקלין` dos veces (una por la tabla `n`→ן, otra por la regla de
  formas finales sobre la variante con נ), y el juez lo leía como dos rivales
  parejas y se negaba a arreglar. Miles de palabras habrían quedado sin tocar.
  Hay que deduplicar las candidatas.
- **✅ EL ARREGLO DE LETRAS, VERIFICADO el 16/10.** Palabras mezcladas
  7.464 → **1.530 exactas** (lo predicho). Páginas afectadas 4.169 → 1.276
  (31% → 9,5%). Letras intrusas 14.587 → 3.444. Y las cuentas del bloque B
  cierran solas: el hebreo ganó 9.921 letras, los otros alfabetos perdieron
  11.143, y el total bajó 1.222 — o sea 9.921 reemplazos y 1.222 borrados, y
  el borrado fue el 11% del arreglo, que es lo que se espera de un último
  recurso. Esa cuenta cruzada es la verificación, no el «se arreglaron 5.934».
- **⚠️⚠️ LAS 104 PÁGINAS «EN RUSO» SON CARTAS DE VERDAD, NO BASURA.**
  Leído el texto el 16/10: la del tomo 29 página 254 tiene número de carta
  (יא׳קצד), fecha hebrea (כ״ז תמוז ה׳תשל״ד), ב״ה y Brooklyn, y el cuerpo
  `Xa6afl Xay3 KnHBnaHfl IIIonoM H Bpoxo` es «Хабад Хаус Кливленд — Шолом и
  Брохо». **Son las cartas que el Rebe escribió en ruso**, y hoy no se pueden
  encontrar porque el OCR puso latinas parecidas en lugar de las cirílicas.
  **Yo estuve a punto de recomendar borrarlas** por haber clasificado sin
  leer. Se concentran en los tomos 25 a 32 (27 en el 27, 36 en el 28, 23 en
  el 29). Hay que REHACERLAS pidiéndole a Gemini que transcriba el cirílico
  como cirílico, que es lo que el PEDIDO actual no dice.
- **⚠️ UNA LISTA DE SEÑAS DE BASURA NO PUEDE CONTENER NADA QUE UN LIBRO
  TENGA IMPRESO.** Esta lección la aprendí DOS VECES el mismo día: `.com` y
  `www.` marcaron las páginas de créditos (`www.kehot.com` está impreso), y
  `||` marcó las portadas y los índices, donde las rayas del marco se leyeron
  como barras verticales. De las 13 «alucinaciones» del inventario, 6 eran
  esto. Las 7 verdaderas (`npmjs`, `inheritdoc`, `resourceUrl`,
  `hasOwnProperty`, y tres con etiquetas `</div`) están en los tomos 14, 15,
  18 y 19, o sea los que se transcribieron con Gemini vision esta semana:
  7 de 6.627 páginas, el 0,1%.
- **Las 7 páginas de «código alucinado» eran PÁGINAS DE CRÉDITOS.** Mi lista
  de señas incluía `.com` y `www.`, y encontró `www.kehot.com` impreso de
  verdad en el libro. Buscar señas de código y encontrar una dirección real
  es un error de la lista, no del OCR. Lección: una lista de señas de basura
  no puede contener nada que un libro pueda tener impreso.
- **Las 18 de «párrafos en alfabeto latino» son FACSÍMILES** (`פאקסימיליות`):
  fotos de cartas manuscritas con el membrete legible y el resto ilegible.
  Ningún OCR las va a leer. Se excluyen, no se rehacen.
- **⚠️ Y SÍ HAY ALUCINACIONES DE CÓDIGO, pero no ahí.** En los ejemplos de la sección 22
  `וinheritdoc`, `נresourceUrl`, `שnpmjs` y `בhasOwnPropertyוננתם` están en
  el corpus, y ésos sí son nombres de programación que ningún libro tiene.
  Están en páginas con MUCHO hebreo, así que no entran en el bloque C y la
  sección 24 las buscó donde no estaban. Los busca la sección 25, en las
  13.456.
- **⚠️ Y PÁGINAS EN RUSO MAL TRANSCRIPTO**, con latinas que imitan las
  cirílicas: `דרגאJJpyrHMH` (ДРУГИМИ), `nncaHHOM` (написанном), `עTpyflHO`
  (трудно), `ברכותj1arocn0BeHHa` (благословенна). «n» por «п», «H» por «н»,
  «fl» por «д», «0» por «о», «1» por «л».
- **148 páginas (1,10%) tienen menos del 80% de hebreo** y son más graves que
  cualquier palabra rota: una página en castellano ensucia la búsqueda. Se
  concentran en los tomos 25 a 32. La página 2 de los tomos 29, 30, 31 y 32
  da 0% con unos 1.000 caracteres: casi seguro portada o créditos.
- **Letras de otro alfabeto dentro de palabras hebreas** en lo que devuelve el
  OCR: `להקriv`, `ועלينو`. Medido en 2 de las 3 páginas de muestra del 12/10.
  La «proporción de hebreo» **no lo detecta**: once letras latinas sobre
  cuarenta y tres hebreas siguen dando 99%, así que hay que contar las letras
  intrusas aparte (`esta_sospechosa` en la sección 21 lo hace). No se arregla
  automáticamente a propósito: no hay forma de saber qué decía `להקriv` sin
  mirar el original.

---

## 9. Errores que cometí yo, para que no se repitan

Los dejo escritos porque el patrón se repite y reconocerlo ahorra tiempo.

- **Generalizar desde un ejemplo.** Me pasó tres veces: la receta de
  codificación de la sección 18 (era falsa: los archivos son extractos), el
  arreglo de las fechas entre corchetes (recuperó 34, no 334), y la hipótesis
  del cajón de sastre.
- **Medir mal y creerle a la medición.** Comparé la fecha del nombre contra
  todas las cartas del PDF en vez de la que la fecha, y contra la ortografía
  equivocada en el bloque B del diagnóstico.
- **Avisar de más.** Predije que 10 cartas quedarían sin tema (fueron 0), que
  un freno iba a saltar (no podía), y que un número bajaría de 55 a 42 (se
  quedó en 55, y tenía que quedarse).
- **Un arreglo peor que el problema.** Mi primer control de «Drive ya está
  montado» aceptaba una carpeta vacía: cambié una negativa ruidosa y correcta
  de Colab por un estado equivocado y silencioso.
- **Una prueba que no probaba nada.** Mi `drive.mount` de juguete se portaba
  distinto del real justo en lo que la prueba decía probar.
- **Dar instrucciones para una herramienta que Ariel no tiene.** Le expliqué
  cómo usar git y GitHub Desktop cuando sube los archivos por la web.
- **Contar la unidad equivocada y decidir con ese número.** La sección 28
  contó 1.688 «años mal escritos» en el texto de las páginas y su veredicto
  mandó tocar 6.627 páginas. Lo que decide son las fechas de las cartas, y
  ésas se leen sólo del encabezado: la mayoría de esos 1.688 eran índices de
  años y verbos hebreos (`תשוב`, `תשיב`). Peor: escribí los umbrales del
  veredicto («menos de 50 / más de 50») **antes** de haber mirado dónde
  vivían los tokens. Una regla sobre un número no es una regla sobre el
  problema.
- **Deducir qué hace nuestro código en vez de correrlo.** Dos veces: el
  `c.libro` que no existe (la verdad estaba en `cargador.py`) y la lectura
  del año (la verdad estaba en `sg.leer_anio`, que no lee `תשיז` como año).
  Las dos veces la respuesta estaba a una corrida de distancia.

La regla que sale de todo esto: **medir antes de construir, y cuando no se
puede medir, decirlo en vez de elegir por corazonada.** Y medir **la unidad
que decide**, preguntándole al código y al corpus, no a mi lectura de ellos.

---

## 10. La campaña del 19 al 22 de octubre de 2026

Diez arreglos aplicados a producción en cuatro días, más tres archivos de
control por etapa. Todo con freno de mano, respaldo y vuelta atrás.

### Lo que se aplicó, con números

| Qué | Cartas tocadas | Archivo |
|---|---|---|
| Rosh Jódesh y Rosh Hashaná mal clasificadas | 70 + 23 quitadas | `arreglar_rosh_jodesh_y_rosh_hashana.sql` |
| Filtro de festividades en dos grupos («fechadas» / «la mencionan») | 0 · 51 opciones, **sin cambiar el sitio** | `filtro_de_festividades_en_dos_grupos.sql` |
| La cola larga de etiquetas: 336 → 227 | 188 | `plegar_la_cola_larga.sql` |
| Cuadraditos y HTML en los resúmenes | 56 | `arreglar_los_cuadraditos.sql` |
| Festividades reclasificadas y sacadas de `temas` | 1.133 | `poner_las_festividades_en_su_lugar.sql` |
| `tefilí` → `tefilín`, `tefil◻` → `tefilá` | 2 | `reparar_tefili_y_el_chip.sql` |
| Permisos: `anon` sin escritura, vistas con `security_invoker` | — | `cerrar_los_permisos.sql` |
| Cuota diaria en la base + `guardar_traduccion` | — | `poner_limite_y_cerrar_la_escritura.sql` |
| Letras de otro alfabeto adentro de palabras hebreas | 1.398 | `limpiar_el_texto_hebreo.sql` |
| **La comilla escrita como dos yods** | **5.365** | `arreglar_la_comilla_por_tandas.sql` |

### El filtro en dos grupos, sin tocar el sitio

`buscar_cartas` recibe un solo parámetro de festividad, así que el grupo se
codifica como sufijo del nombre (`Pésaj — fechadas`, `Pésaj — la mencionan`) y
la función lo parsea. `facetas_de_cartas` devuelve las 51 opciones ya armadas.
Cero cambios en el sitio: el desplegable se llena solo.

### La comilla, el defecto de mayor alcance encontrado hasta hoy

En 13 tomos el OCR escribió la comilla doble `"` como dos yods `יי`. El hebreo
abrevia con comillas todo el tiempo, así que eran decenas de miles de palabras
que **no se encontraban al buscarlas**:

```
בייה → ב"ה (2.066)   ·   כייק → כ"ק (1.419)   ·   אדמוייר → אדמו"ר (1.363)
הנייל → הנ"ל (976)   ·   מוייח → מו"ח (971)   ·   שליטייא → שליט"א (392)
```

De 12.073 palabras distintas con `יי` (115.016 apariciones), se aprobaron
**991** (35.463 apariciones). Resultado en producción:

```
cartas con «הרהייח»              300 → 0
cartas con «ב"ה»               9.866 → 11.900   (+2.034)
cartas con «בייה» palabra entera 2.049 → 9
```

**Las tres condiciones de aprobación**, que es lo que hay que copiar en
cualquier arreglo parecido:

1. la versión con comilla **existe** en el corpus, 20 veces o más;
2. la palabra rota aparece **casi sólo en los tomos del lote malo** (10% o
   menos en los limpios) — esto sale de la provenencia, no de un umbral;
3. no está en la lista de intocables.

La condición 2 es la que de verdad separa, y la prueba está en los números:
las abreviaturas rotas tienen 0-1% en tomos limpios, y las palabras de verdad
—`אייר` (Iyar, el mes), `זיין`, `חיים`, `קיין`, `שייך`— tienen **56-73%**.
No hay zona grisa: hay un hueco entre el 10% y el 56%.

**La barra que casi apliqué era peligrosa.** La primera versión aprobaba si la
corregida aparecía 3 veces o más, y con eso entraban `זיין → ז"ן` (4.343
rotas, 3 corregidas), `אייר → א"ר` (1.859 · 37) y `קיין → ק"ן` (542 · 5).
Habría destruido unas 8.000 apariciones de palabras correctas, **el nombre de
un mes entre ellas**.

**Las rachas de tres yods.** `אי"א` roto es `איייא`: la comilla puede ser el
primer par o el segundo, así que se arman las dos versiones y gana la que el
corpus confirma. `א"יא` no existe, `אי"א` sí. Igual `השייית → השי"ת`,
`זיייע → זי"ע`, `תשיייד → תשי"ד`.

**`\m` y `\M` (bordes de palabra) funcionan con letras hebreas en Postgres**,
comprobado. Sin ellos `ובייהם` («y en ellos») se convierte en `וב"הם`.

**Los `ח"ו` quedan sin arreglar a propósito** (651 casos): `חייו` es a la vez
«Dios no lo permita» abreviado y «su vida» escrito normal, y no se pueden
distinguir sin leer la oración. Mejor perder el arreglo que destruir «su vida».

### Los controles por etapa

| Etapa | Archivo | Estado |
|---|---|---|
| 1 · el texto (OCR) | `que_tan_limpio_esta_el_texto.sql` + `que_letra_reemplaza_a_cual.sql` | hecho |
| 2 · el cortado | `estan_bien_cortadas_las_cartas.sql` | hecho |
| 3 · el enriquecido | `controles_del_enriquecimiento.sql` | hecho |
| 4 · los vectores | — | **falta** |

`controles_del_enriquecimiento.sql` no inventa qué debería decir cada carta:
comprueba **las promesas que `enriquecedor.py` hace y son verificables**,
copiadas de su código — `MESES_CANONICOS`, `ANIO_MIN/ANIO_MAX` (5680-5755),
`MINIMO_DESTINATARIO` (5), los topes de 200 y 80 caracteres, el corte en 8
temas. Más tres controles que salen del corpus: el mes hebreo contra el mes
gregoriano, el año hebreo contra el gregoriano (H-3761 o H-3760), y el orden
cronológico del tomo con mediana. El veredicto final **se calcula contando la
tabla de controles**, no se escribe a mano.

Resultado al 22/10 sobre 13.613 cartas: **17 controles pasaron, 10 fallaron,
9 informativos**. Pasaron limpios los siete que cuidan los arreglos de la
semana (cero HTML, cero cuadraditos, cero etiquetas rotas, cero festividades
genéricas, y las tres coherencias de fecha).

### Los archivos SQL nuevos

| Archivo | Qué hace | ¿Cambia datos? |
|---|---|---|
| `arreglar_rosh_jodesh_y_rosh_hashana.sql` | Quita RJ/RH donde la fecha no cae ahí | **Sí.** Con freno |
| `filtro_de_festividades_en_dos_grupos.sql` | Las dos funciones del sitio, con el filtro en dos grupos | No toca filas |
| `la_cola_larga_de_etiquetas.sql` | Mide la cola larga de `temas` | No |
| `plegar_la_cola_larga.sql` | Pliega 109 etiquetas por esqueleto, familia y mapa | **Sí.** Con freno |
| `que_son_los_cuadraditos.sql` / `la_carta_del_cuadradito.sql` | Miden los caracteres de control | No |
| `arreglar_los_cuadraditos.sql` | Recupera la letra perdida desde el corpus | **Sí.** Con freno |
| `limpiar_y_medir_las_festividades.sql` | Mide festividades contra la fecha | No |
| `poner_las_festividades_en_su_lugar.sql` | Reclasifica y saca festividades de `temas` | **Sí.** Con freno |
| `auditar_la_seguridad_de_la_base.sql` / `que_son_las_otras_tablas.sql` | Auditan permisos, RLS y vistas | No |
| `cerrar_los_permisos.sql` | Revoca escritura a `anon`, `security_invoker` en las 7 vistas | **Sí.** Con freno y `volver_atras` |
| `poner_limite_y_cerrar_la_escritura.sql` | `uso_diario`, `limites`, `consumir_cuota`, `guardar_traduccion` | **Sí.** Dos frenos |
| `estan_bien_cortadas_las_cartas.sql` | Control de la etapa 2 | No |
| `que_tan_limpio_esta_el_texto.sql` / `que_letra_reemplaza_a_cual.sql` | Controles de la etapa 1 | No |
| `limpiar_el_texto_hebreo.sql` | Reemplaza letras de otro alfabeto confirmadas | **Sí.** Con respaldo |
| `refrescar_los_indices_de_busqueda.sql` | Comprueba si `texto_tsv`/`busqueda_es` quedaron viejos | **Sí.** Con freno |
| `controles_del_enriquecimiento.sql` | Control de la etapa 3, 36 controles con veredicto | No |
| `por_que_hay_cartas_de_1992.sql` | Mide las fechas imposibles y qué paso las metió | No |
| `que_le_pasa_al_adar_y_al_anio.sql` | El `אדר ב` en años no bisiestos y los años mal formados | No |
| `que_dice_la_pagina.sql` | Le pregunta a cada carta qué dice su propio texto | No |
| **`arreglar_la_comilla_por_tandas.sql`** | **La comilla, por tandas. Correr hasta que diga LISTO** | **Sí.** Con respaldo |
| `terminar_la_comilla.sql` | Verifica con la cuenta de caracteres y cierra las sueltas | **Sí.** Con freno |

### El sitio: dos archivos cambiados

- `app/lib/servicios.js` — `consumirCuota(servicio)` (falla abierto ante
  errores, respeta un `false` explícito) y `guardarTraduccion({...})`. La
  cuota se chequea al principio de `vectorDeConsulta` y de `traducir`.
- `app/api/traducir/route.js` — llama a `guardarTraduccion` en vez de
  escribir directo en `traducciones`, y registra cuando la base rechaza.

**El contador de cuota vive en la base, no en el sitio**, porque Vercel corre
varias instancias con memoria separada. El límite está en la tabla `limites`,
nunca se pasa como parámetro.

---

## 11. El estado al 6 de noviembre, y lo que falta

### Las fechas, que es el bloque más grande (todo medido, nada aplicado)

**28 cartas de 9.092 con fecha están fuera de la banda de su tomo (±15 años).**
No son 2.127 como dijo un control mío mal calibrado: con una banda honesta son
28. Y se parten en dos familias, las dos de una sola letra hebrea:

- **`ב` por `כ` · 14 cartas.** `תשב"א` no es un año que exista: después de
  `תש` va la letra de las decenas, y las decenas son `י כ ל מ נ ס ע פ צ`. La
  `ב` vale 2 y no puede estar ahí. Leyendo `תשכ"א` el año sube 18 y cae
  **exactamente** en su tomo: `תשכ"א`→1961→tomo 20, `תשכ"ב`→1962→tomo 22,
  `ה'תשכ"ו`→1966→tomo 24. De 36 cartas con `ב` en ese lugar, 14 tienen el año
  fuera del tomo y son **las mismas 14** que +18 repara.
- **`נ` por `י` · 10 cartas.** Fechadas en 1989-1993 dentro de los tomos 3 a 7.
  Acá el texto trae la comilla bien puesta y un año que existe (`תשנ"ב`), así
  que **desde la base no se puede saber** si el OCR se equivocó o si son
  cartas de verdad de los años 90 metidas en el tomo equivocado. Hay que mirar
  la página. Son 10 y están identificadas con tomo y página.

**16 cartas más tienen `אדר א`/`אדר ב` en un año que no es bisiesto**, y un año
es bisiesto cuando `(7·año + 1) mod 19 < 7`. Las 16 son problema de **año**, no
de mes (ver la sección 12, «cuando dos defectos se superponen»).

**Qué paso del programa metió el dato:** de las 28, **14 traen
`fecha_corregida_por_ia`** y 11 traen `anio_fuera_del_tomo`. O sea que el
enriquecedor marcó el año como dudoso, le dejó al modelo reemplazar la fecha,
y el modelo puso un año que **igual pasa el control de rango** porque el rango
del enriquecedor es 5680-5755 (todo el período de las Igrot Kodesh) y no el
rango del tomo. **Ahí está el arreglo de raíz:** comparar el año propuesto
contra `libros.anios_hebreos`, que ya está en la base.

El arreglo necesita recalcular la fecha gregoriana, y eso requiere el
conversor de calendario hebreo que está en Python. **Va en una celda de
Colab, no en SQL.**

### Lo demás que falta, en orden de valor

1. **Las 9 cartas de la comilla** en tomos que no llegaron al 5%
   (`terminar_la_comilla.sql`, medido, sin aplicar).
2. **249 destinatarios de 1 a 4 caracteres**: `הרה`, `מוה`, `ה`, `מו` — el
   prefijo honorífico cortado. El enriquecedor tiene un freno
   (`MINIMO_DESTINATARIO`, descartó 2.257) pero sólo mira la propuesta del
   modelo: éstos entraron por el camino de las reglas del segmentador, que no
   tiene mínimo. Mejor vaciarlos que mostrar un dato falso.
3. **51 de los 72 lugares distintos aparecen una sola vez, y casi todos son
   variantes de ברוקלין con ruido del OCR**: `ברוק,לין`, `ברוקליו.`,
   `ברוקלין, נ.*.`, `ברוקליר`, y uno con una `ل` árabe. Es el mismo plegado de
   los temas aplicado a `lugar`, y se ve en el chip de cada carta.
4. **176 cartas están en el grupo «fechadas» del filtro sin ninguna fecha
   hebrea**, que es justo lo que ese grupo promete.
5. **«Shabat» es a la vez tema (272 cartas) y festividad.** Hace falta
   decidir cuál de las dos cosas es. Es la etiqueta que el guardarraíl del
   plegado habría salteado en silencio.
6. **69 cartas sin ningún tema** (invisibles para el filtro).
7. **96 de 212 etiquetas de tema volvieron a tener una sola carta**: la cola
   larga se rearma y conviene plegar cada tanto.
8. **28 resúmenes repetidos palabra por palabra.** No es un defecto del
   resumen: son **cartas duplicadas** que el control encontró de rebote.
9. 3 resúmenes de menos de 40 caracteres · 1 con `&#257;` sin decodificar.
10. **El control de la etapa 4 (los vectores)**, que nunca se escribió.
11. **5.896 cartas sin vector hebreo** (7.717 de 13.613), y las 1.398 que
    cambiaron de texto tienen el vector viejo.
12. **1.852 cartas sin fecha gregoriana.** De ésas, 796 tienen un año `תש...`
    escrito en el texto y 750 tienen `anio_hebreo` leído, pero **ninguna
    tiene día, mes y año a la vez**, así que no se pueden convertir con
    aritmética: hace falta parsear el texto.
13. **El diseño y la foto del Rebe.** Bloqueado: hace falta que Ariel aporte
    una imagen que pueda usar (no se pueden descargar desde acá, y las fotos
    las administra JEM / Lubavitch Archives). El hueco del fondo está
    pensado: opacidad baja, posición fija, degradado para proteger la lectura,
    y no se carga en teléfonos.
14. **La monetización.** Bloqueada por los derechos: el texto de las Igrot
    Kodesh es de Kehot / Agudas Chasidei Chabad. Caminos que no venden el
    texto: dedicatorias y sponsoreo, las traducciones (que son de Ariel),
    licenciar la herramienta, acceso institucional con permiso de Kehot.
15. **Las 90 cartas pegadas** y **el orden visual invertido en los tomos
    23-27**: no se arreglan con SQL, hay que volver a cortar.
16. Los 21 `תש"יכ` del tomo 19 · volver a cortar los tomos 25-32 para que las
    116 cartas en ruso lleguen al sitio · `Iud Shvat` tiene sólo 18 fechadas
    de 205 (sospechoso, sin mirar) · 4 páginas a 120 DPI en el tomo 5 ·
    `inheritdoc` en el tomo 14 p204.

---

## 12. Reglas de método que salieron de octubre

Son las que más veces me hicieron perder tiempo o casi romper datos. Están
acá para no volver a aprenderlas.

- **⚠️ `like '%palabra%'` encuentra la palabra ADENTRO de otras, y en hebreo
  eso pasa siempre** porque los prefijos van pegados: `בפאריז`, `לפאריז`,
  `מפאריז` contienen `פאריז`. **Me pasó cuatro veces en una semana**, la
  última en el renglón que verificaba un arreglo: decía «2.066 → 15» y
  parecía que había fallado, cuando los 15 eran `ובייהם`, la palabra correcta
  que el arreglo protege. Para palabra entera: `\mpalabra\M` o
  `plainto_tsquery`.
- **Una banda generosa sólo puede condenar, nunca absolver.** Mi banda de ±15
  años está hecha para encontrar lo imposible, y la usé para declarar que un
  año «encaja con su tomo». Un error de dos años pasa por ahí sin que se
  note. Son dos preguntas distintas.
- **Cuando dos defectos se superponen, el diagnóstico del segundo no vale
  hasta arreglar el primero.** Medí el `אדר` sobre un texto que todavía tenía
  la comilla rota, y le dije a 7 cartas «el mes está mal» cuando su página
  decía `אד"ש` — `אדר שני` abreviado — escrito `אדייש`. **No había manera de
  verlo hasta arreglar la comilla.** El orden es de abajo hacia arriba:
  primero el texto, después lo que se lee del texto.
- **Nunca preguntarle a dos campos pegados lo que hay que preguntarle a cada
  uno.** Pegué `fecha_hebrea_texto`, `encabezado` y `texto` con un espacio, y
  un encabezado que termina en `אדר` seguido del `ב"ה` del texto formaba
  `אדר ב"`: una coincidencia que no está en la página, la fabricó mi pegado.
- **Un canario que frena el arreglo vale más que un filtro.** La lista de
  intocables tiene las palabras de verdad que ya vimos. Si alguna pasa las
  condiciones de datos, el archivo **no aplica nada**: si el filtro hace
  falta, el filtro está mal y hay que verlo.
- **Buscar una verificación que no mire palabras.** Cada arreglo de la
  comilla cambia dos caracteres por uno, así que acorta el texto en
  exactamente un carácter: el total que pierde el corpus tiene que ser igual
  a las apariciones arregladas. Se comprueba contra el respaldo sin mirar ni
  una palabra, y es la verificación más difícil de engañar del proyecto.
- **Medir y arreglar en el mismo archivo lo hizo cortar.** El arreglo de la
  comilla armaba el vocabulario (1-2 minutos) **y** hacía 42 reescrituras de
  la tabla, y Supabase contestó «Failed to fetch». Ahora el mapa se guarda en
  una tabla y cada corrida aplica una tanda. **Un arreglo que se puede repetir
  sin consecuencias se puede cortar sin miedo.**
- **No poner el texto literal del interruptor en los comentarios.** `false as
  aplicar` aparecía tres veces en el archivo y la primera estaba en un
  comentario: Ariel cambió el comentario y el arreglo no se aplicó. Ahora el
  interruptor está en el renglón 9 y la palabra aparece **una sola vez en todo
  el archivo**. Y el informe dice el modo en el **primer** renglón, no sólo al
  final.
- **Una prueba con un número escrito a mano se rompe cada vez que el corpus de
  prueba crece**, y eso entrena a ignorarla. Las expectativas se calculan.
- **`ט"ו` y `ט"ז` son las formas correctas del 15 y el 16** (9+6 y 9+7), para
  no escribir las letras del Nombre. Mi regla de «año imposible» las marcaba
  como error: 1.461 cartas, dos años enteros, y el título del tomo 13 en la
  tabla `libros` dice `קיץ תשט"ז`.
- **`אד"ש` es `אדר שני` y `אד"ר` es `אדר ראשון`**, abreviados, y son la forma
  más común en las cartas. `אד"ש` suelto en el cuerpo puede ser «אחר דרישת
  שלום», un saludo: la regla abreviada sólo vale en el renglón de la fecha.
- **`reltuples` devuelve -1 antes de ANALYZE** (usar `query_to_xml` para
  contar exacto) · **`\set` es un metacomando de psql** que el editor web no
  entiende (usar una tabla temporal de una fila) · **las tablas temporales
  mueren con la conexión**, así que las comprobaciones se pegan al mismo .sql ·
  **`cmd | grep ... || fallar` mira el estado del grep, no del comando**.

---

## 13. Lo que se perdió el 6 de noviembre, y la lección

El contenedor de la sesión se reinició y se llevó la carpeta de trabajo. Lo
que estaba en el repo se recuperó entero. Lo que **no** estaba:

- **`pruebas_sql/`, el banco de pruebas.** Siete guiones de prueba y
  `esquema_de_prueba.sql` con todas las fixtures de todos los defectos que
  encontramos en el año. **Existía sólo en el contenedor.** Hay que
  reconstruirlo, y esta vez subirlo al repo.
- Las secciones 10 a 12 de este documento, que se reescribieron de memoria.

Los archivos SQL no se perdieron de verdad: Ariel los descargó uno por uno
para pegarlos en Supabase. Los cuadernos y el código del canal
(`segmentador.py`, `enriquecedor.py`, `cargador.py`) viven en su Drive.

**La lección:** un archivo que existe en un solo lugar no existe. El banco de
pruebas era la herramienta que encontró la mitad de mis errores de octubre, y
lo dejé fuera del repo durante semanas sabiéndolo. **Todo lo que se construye
va al repo el mismo día.**

---

## 14. Del 12 al 17 de noviembre: seguridad, banco de pruebas y la vectorización sin Colab

**Esta sección cubre cinco días de trabajo que no están en ninguna otra
parte.** Si estás retomando el proyecto, esto es lo más reciente.

### 14.1 El punto de partida: Colab dejó de andar

Colab no conectaba a ningún entorno de ejecución, y eso trababa dos cosas: el
arreglo de las fechas hebreas y la vectorización del corpus. Las dos se
resolvieron **sacando a Colab del medio**, no esperando a que volviera.

La idea, que vale para lo que venga: *la herramienta que no anda no siempre es
imprescindible; a veces es sólo la que teníamos a mano.*

### 14.2 El calendario hebreo, adentro de Postgres

El conversor de fecha hebrea a gregoriana estaba en Python, en el cuaderno. Se
reescribió en PL/pgSQL. El calendario hebreo es aritmética pura: el molad de
Tishrei sale de una fórmula, las cuatro dehiyot son cuatro condiciones, y el
largo de cada mes sale del largo del año. No necesita ninguna tabla.

- Archivo: **`conversor_de_fechas_hebreas.sql`**
- Crea `heb_bisiesto`, `heb_dias_hasta_rosh` y `heb_a_gregoriana`
- El desplazamiento de la época se calibró con **una sola** fecha del corpus
  (1 de Tishrei de 5720 = 1959-10-03) y dio exactamente **-1373429**, que es
  la constante de libro. No se ajustó hasta que diera: salió sola.
- Se verifica contra **19 fechas del propio corpus**, de los tomos 1, 2, 3, 4,
  8, 14, 18, 19, 21 y 22, incluyendo años bisiestos con `אדר א` y `אדר ב`.
  Las 19 coinciden, y las pruebas corren cada vez que se aplica el archivo.

**ESTE ARCHIVO ESTÁ ESCRITO Y PROBADO PERO NUNCA SE CORRIÓ EN PRODUCCIÓN.**
Ariel no llegó a pegarlo en Supabase. Queda pendiente, y con él las 14 cartas
del `ב` por `כ` y las 16 del `אדר` en año no bisiesto.

### 14.3 La pasada de seguridad del backend

Se revisaron `servicios.js` y las cinco rutas. Diez problemas, nueve de código
y uno de la base.

**Se rompía de verdad** (comprobado corriendo el código, no suponiendo):

1. `{"filtros": null}` en `/api/buscar` tiraba un 500. El valor por omisión
   sólo actúa si el campo falta, no si viene nulo, y `Object.values(null)`
   explota.
2. Si la base devolvía nulo, `resultados.length` explotaba. Otro 500.
3. `consulta` aceptaba cualquier cosa: `{"consulta":{"a":1}}` le mandaba a
   Gemini el texto literal `[object Object]`, y se pagaba esa llamada.

**Puerta al gasto y a la caída:**

4. El tope de tamaño del cuerpo se revisaba *después* de leerlo. Ahora
   `cuerpoJson` mira `content-length` primero y además cuenta los bytes
   mientras lee, porque esa cabecera la elige quien llama y puede mentir.
5. **Ninguna de las cuatro llamadas a Supabase tenía tiempo máximo.** Si
   Supabase se colgaba, la función esperaba hasta que Vercel la mataba a los
   60 s y devolvía HTML en vez de JSON — el mismo error que ya estaba
   arreglado para Gemini, pero por el otro lado.
6. `/api/buscar` no declaraba `maxDuration`.

**Seguridad:**

7. La clave de Gemini viajaba **en la dirección** (`?key=...`), y el texto
   crudo de un error de red termina en la pantalla del visitante. Ahora va en
   la cabecera `x-goog-api-key`, y todo mensaje que sale pasa por
   `limpiarMensaje`, que tapa lo que tenga forma de clave.
8. Había una función `guardar()` exportada que escribía **cualquier tabla con
   cualquier contenido** y no la usaba nadie. Se eliminó.
9. El techo de gasto era uno solo para todos y por día: **una sola persona
   podía gastarle el día a todos los demás.** Se agregó un techo por
   visitante (`techo_por_visitante.sql`), con huella irreversible en vez de
   la IP.
10. El estado de RLS en la base **nunca se verificó**: `revisar_la_seguridad_
    de_la_base.sql` está escrito y probado, y **tampoco se corrió**. Queda
    pendiente, y es lo único de los diez que sigue abierto.

### 14.4 El banco de pruebas: 220 tests

Está en **`pruebas/`** y corre con `npm test`. No hay dependencias nuevas: usa
el `node --test` que ya viene con Node 22.

**Cómo está armado, que es lo que lo hace valer.** No hay simulacros de
`servicios.js`. Se levantan **un Supabase y un Gemini de mentira de verdad**,
servidores HTTP en la misma máquina, y se apunta la aplicación hacia ellos con
`SUPABASE_URL` y `GEMINI_BASE`. Así los tests recorren el camino completo
—ruta, guardias, servicios, red, respuesta— y pueden provocar cosas que con un
simulacro no se pueden: que la base se cuelgue y no conteste nunca, que Gemini
devuelva 503 dos veces y a la tercera ande, que la respuesta venga en HTML.

Lo que lo hizo posible estaba en el propio código: `servicios.js` ya tenía
`GEMINI_BASE` puesta «para poder apuntar a un servidor de prueba».

**Los archivos:**

| archivo | qué cubre |
|---|---|
| `pruebas/servidores_falsos.mjs` | el Supabase y el Gemini de mentira |
| `pruebas/guardias.test.mjs` | cada control de entrada, uno por uno |
| `pruebas/enlaces.test.mjs` | la búsqueda en la dirección y el resaltado |
| `pruebas/rutas.test.mjs` | las cinco rutas de punta a punta |
| `pruebas/seguridad.test.mjs` | los ataques: claves, cuerpos hostiles, inyección |
| `pruebas/vectorizar.test.mjs` | la ruta que escribe, y el partido en tramos |

**Lo que encontraron, que es la prueba de que sirven:**

- **El reintento anulaba el tope de tiempo.** Cuando la base no contestaba, el
  primer intento esperaba 12 s y el reintento otros 12: la ruta tardaba 24, más
  de lo que da Vercel. El tope fallaba justo en el caso para el que se puso.
- **`idioma: ["es"]` pasaba la lista blanca.** Un arreglo usado como nombre de
  propiedad se convierte a texto, así que `["es"]` se vuelve `"es"` y
  `hasOwnProperty` lo aprueba. Después ese arreglo se guardaba en una columna
  de texto. A ojo no se ve.
- **El respaldo de `/api/facetas` se caía con una fila rara** — el respaldo,
  que existe justamente para cuando algo anda mal.
- **La carta de 27 tramos** (34.529 caracteres, la más larga del corpus) nunca
  habría entrado en una tanda de vectorización, y habría trabado el trabajo
  entero sin que nada pareciera roto.

### 14.5 La búsqueda en la dirección, y lo visual

El hueco más grande no era estético: **la dirección del navegador no reflejaba
la búsqueda.** Eso significaba que no se podía compartir una búsqueda, que
recargar perdía todo, y que el botón «atrás» **se iba del sitio**.

- Archivo nuevo: **`app/lib/enlaces.js`** (puro, sin React, con sus tests)
- `igrot.vercel.app/?q=cartas+a+un+médico&tomo=igrot_13` ahora funciona
- Un enlace a una búsqueda es además una **cita** que se puede poner en un
  trabajo

Lo demás: fichas de los filtros puestos que se quitan de un toque; resaltado de
lo buscado (con tildes o sin ellas, en los dos sentidos); esqueleto de carga;
**copiar cita** con tomo, página, número, fecha hebrea y enlace directo; A+/A−
para la letra hebrea; interruptor de tema claro/oscuro (el CSS ya lo sabía
hacer y no había ningún botón que lo tocara); portada que se achica cuando hay
resultados; buscador pegado al techo; navegación con `j`/`k` y `Enter`; barra
de lectura; `/` para volver a la caja.

El original en hebreo pasó a estar tratado como una hoja, con su canto de tinta
del lado derecho (el del lomo en un libro hebreo).

**Dos defectos que aparecieron mirando, no leyendo:**

- **El hueco de la foto de fondo nunca funcionó.** `body::before` está en
  `z-index: -2`, o sea detrás de `body`, y `body` tenía el color del papel
  encima: cargaba la imagen y quedaba tapada. Nadie se dio cuenta porque nunca
  hubo foto puesta — una capa invisible con una imagen invisible se ven igual.
  Arreglado moviendo el color del papel a `html`. **Si alguien le vuelve a
  poner `background` a `body`, el fondo desaparece de nuevo.**
- La hoja del hebreo tenía el ancho de lectura y quedaba apoyada contra la
  derecha con media ficha vacía. La medida la lleva ahora el texto, no el papel.

### 14.6 La foto del Rebe: por qué no hay una

Casi todas las fotos del Rebe que circulan son de **Jewish Educational Media
(JEM)** o del Archivo de Lubavitch. No están en dominio público, y **JEM le
inició juicio a RebbeDrive en 2024** exactamente por esto. La foto de la
Wikipedia está amparada en «uso legítimo», que es una figura de la Wikipedia y
no se traslada a este sitio.

El camino correcto es pedirla: <https://jemcentral.org/submit-your-request/>

Mientras tanto, el fondo es **un dibujo a línea del frente de 770 hecho a
mano** (no es el calco de ninguna foto), guardado como data URI dentro de
`globals.css`. Se apaga o se cambia en un renglón:

```css
--fondo-del-sitio: none;                       /* sin fondo */
--fondo-del-sitio: var(--dibujo-de-770);       /* como está ahora */
--fondo-del-sitio: url("/rebe.jpg");           /* con una foto con permiso */
```

La opacidad se midió sacando cuatro capturas de la misma pantalla: a 0,09 un
dibujo de línea no se ve, a 0,24 compite con el texto. Quedó en **0,20**. Y en
modo oscuro el dibujo se da vuelta con `invert(1)`, porque trazo oscuro sobre
fondo oscuro no se ve a ninguna opacidad.

### 14.7 La vectorización sin Colab

Colab tenía que hacer tres cosas: partir el hebreo en tramos, pedirle los
vectores a Gemini y guardarlos. **El sitio ya sabía hacer las tres.**

**La mitad que vive en la base** — `preparar_la_vectorizacion.sql`:

- `vectores_pendientes(n)` — qué cartas faltan
- `guardar_chunks_de_carta(carta, idioma, chunks)` — guarda los tramos,
  **comprobando adentro de la base que cada uno sea de verdad un pedazo de esa
  carta**, igual que `guardar_traduccion`
- `avance_de_vectores()` — cuánto falta
- Se comprueba el esquema antes de crear nada, y se cancela entero si no
  coincide. Seis pruebas propias que corren solas.

**La mitad que vive en el sitio:**

- `app/lib/tramos.js` — el partido en tramos, con los mismos números del
  cuaderno (1.500 caracteres, 200 de solape). **No cambiarlos**: en la base ya
  hay tramos calculados con esos valores, y mezclar granularidades hace que el
  orden de los resultados dependa de cuándo se vectorizó cada carta.
- `app/api/vectorizar/route.js` — la tanda. **Es la única ruta del sitio que
  escribe en el corpus.**
- `app/tareas/page.js` — la página que la maneja, con barra de avance y
  registro.

**Los tres cercos de esa ruta:**

1. **No existe** si no está `CLAVE_DE_TAREAS` en Vercel: contesta 404.
2. Pide esa clave en una cabecera, comparada en tiempo constante.
3. La base revisa cada tramo. Ese control no se puede saltear.

**Dos errores míos que vale tener presentes:**

- La primera versión usaba `vectorDeConsulta`, que pasa por el techo diario de
  búsquedas. Vectorizar seis mil cartas habría dejado al sitio **sin búsqueda
  por significado para todo el mundo durante días**. Por eso existe
  `vectorDeTexto`, que es el embebido pelado. Hay un test que lo vigila.
- La primera versión paralelizaba los **tramos** de cada carta, procesando las
  cartas una tras otra. Como la carta mediana tiene un solo tramo, eso no
  paralelizaba nada: seis cartas tardaban 23 segundos. **Mis tests no lo
  vieron porque el Gemini de mentira contestaba al instante**, y seis esperas
  de cero siguen siendo cero. Ahora hay un test que le pone demora de verdad y
  mide el reloj.

### 14.8 EL ERROR MÁS CARO: el filtro de ids

En la pasada de seguridad le puse a `idDeCarta` un filtro que sólo aceptaba
letras latinas, números y unos pocos signos. **Los ids del corpus son el
nombre del archivo original:**

```
13) יג - קיץ תשט"ז::00003
27) כז - תשל"א-תשל"ב::00214
```

Ese filtro **rechazaba las cartas de verdad**. Con él puesto, «Traducir
entera» contestaba «falta el id de la carta» para todo el corpus, y la fecha
hebrea y el lugar no aparecían al abrir una carta.

**El error de fondo no fue el regex: fue inventarme la forma del dato en vez
de ir a mirarla.** Y apareció de casualidad, porque una medición de otra cosa
mostró un id real.

La defensa que yo creía estar agregando ya estaba en otro lado: los valores
viajan a PostgREST por `URLSearchParams`, que los escapa. Lo que quedó en
`idDeCarta` es lo único que de verdad no puede aparecer en un nombre de
archivo: caracteres de control.

### 14.9 La cuota de Gemini, que es el límite real

El modelo que usa el sitio para embeddings es **`gemini-embedding-001`**. En
el plan gratuito tiene dos límites y **son cosas distintas**:

- **por minuto** — «fuiste muy rápido». Se espera un minuto y sigue.
- **por día** — esperar un minuto **no sirve**.

Los dos llegan como HTTP 429, y mi código los trataba igual porque tiraba el
cuerpo del error. Resultado: la pausa de 60 segundos se repetía contra las
mismas tres cartas, sin avanzar ninguna.

Ahora se lee el `quotaId` del cuerpo (`...PerDay...` o `...PerMinute...`) y se
actúa distinto. Y hay un seguro que no depende del texto de Google: **si dos
pausas seguidas no vectorizan ni una carta, para igual.**

El ritmo está frenado a propósito a 700 ms entre llamadas (~85 por minuto)
para quedarse debajo del techo, porque cada 429 cuesta una pausa de un minuto:
ir más rápido termina más tarde.

### 14.10 Dónde está todo

**En el repositorio** (github.com/yatay13/igrot):

```
.github/workflows/pruebas.yml   corre los 220 tests en cada subida
app/lib/guardias.js             todos los controles de entrada
app/lib/enlaces.js              la búsqueda en la dirección, el resaltado, la cita
app/lib/tramos.js               el partido en tramos
app/lib/servicios.js            Gemini y Supabase
app/api/vectorizar/route.js     la vectorización por tandas
app/tareas/                     la página que la maneja
pruebas/                        los 220 tests
```

**Los SQL** (se pegan en el editor de Supabase; no están en el repo):

| archivo | estado |
|---|---|
| `despues_de_cada_carga.sql` | la regla de siempre, después de cada carga |
| `arreglar_la_comilla_de_nuevo.sql` | **aplicado** |
| `arreglar_lugar_y_destinatario.sql` | **aplicado** |
| `techo_por_visitante.sql` | **aplicado** |
| `estado_de_los_vectores_hoy.sql` | medición, se puede correr siempre |
| `preparar_la_vectorizacion.sql` | **aplicado** |
| `conversor_de_fechas_hebreas.sql` | escrito y probado, **sin correr** |
| `revisar_la_seguridad_de_la_base.sql` | escrito y probado, **sin correr** |

**Las variables de entorno en Vercel:**

```
SUPABASE_URL        SUPABASE_KEY        GEMINI_API_KEY
CLAVE_DE_TAREAS     (habilita /api/vectorizar; sin ella, 404)
SAL_DE_VISITANTES   (opcional, para la huella del techo por visitante)
```

Cualquier cambio de variable necesita **Redeploy**: no se toma solo.

### 14.11 El estado al 17 de noviembre

- **13.613 cartas** en 32 tomos
- **Vectores en español**: 13.613 de 13.613 (100%)
- **Vectores en hebreo**: 9.302 de 13.613 — faltan 4.311 sin vector y 2.053
  con vectores viejos (del arreglo de la comilla)
- **220 tests** en verde
- El cuello de botella es la cuota diaria de embeddings

### 14.12 Lo que queda pendiente, en orden

1. **Terminar la vectorización** desde `/tareas`. Unas 6.364 cartas, ~8.800
   tramos. Se corta solo cuando se agota la cuota del día; se retoma al día
   siguiente. La alternativa es habilitar facturación (son centavos).
2. **Correr `revisar_la_seguridad_de_la_base.sql`** y pegar el resultado.
   Hace falta saber si RLS está prendido: si no lo está, ninguna mejora de las
   rutas sirve, porque quien entra por ahí no pasa por las rutas.
3. **Correr `conversor_de_fechas_hebreas.sql`** y arreglar las fechas: 14
   cartas del `ב` por `כ`, 16 del `אדר`, y 10 de 1989-1993 que necesitan que
   alguien mire la página impresa.
4. **Actualizar `despues_de_cada_carga.sql`** para que rehaga la comilla, la
   limpieza del hebreo y lugar/destinatario.
5. **Reconstruir `pruebas_sql/`** y subirlo al repo (ver sección 13).
6. Los 9 destinatarios que quedaron sin limpiar.
7. El resto del backlog de la sección 11.

### 14.13 La regla de método que sale de estos cinco días

Las cuatro veces que me equivoqué feo, el patrón fue el mismo: **supuse la
forma de algo en vez de ir a medirla.**

- Supuse el formato de los ids → rompí «Traducir entera» para todo el corpus.
- Supuse que paralelizar tramos alcanzaba → el trabajo daba once horas.
- Supuse que una opacidad de foto servía para un dibujo → no se veía.
- Supuse que `body::before` se dibujaba → la capa estaba tapada hacía meses.

Y las cuatro veces lo que lo destapó fue **mirar la cosa real**: una salida de
SQL, una corrida de verdad, una captura de pantalla. Las pruebas que
contestan al instante no ven los problemas de tiempo, y los comentarios que
describen lo que el código *debería* hacer no ven lo que hace.

**Medir antes de construir, y mirar el resultado después.**

---

## 15. Del 22 al 23 de noviembre: la búsqueda rota, y dos días midiendo el lugar equivocado

### 15.1 El síntoma

Después de terminar la vectorización, la búsqueda escrita dejó de funcionar.
El sitio devolvía *«La base no respondió bien»* y, en los registros de Vercel,
`57014: canceling statement due to statement timeout`.

La búsqueda **con filtros** seguía andando perfecta. La traducción también. Lo
único roto era escribir una pregunta en la caja de texto.

Andaba **una de cada diez veces**.

### 15.2 La causa, en una línea

En el plan de ejecución de la consulta real:

```
->  Nested Loop
      ->  CTE Scan on candidatas  (rows=1)      <-- cree que hay 1
      ->  Limit (rows=1000)
            ->  Index Scan using chunks_embedding_idx
```

`candidatas` devuelve **13.613** filas y Postgres estimaba **una**. Con esa
estimación la puso del lado de afuera de un bucle y ejecutó la búsqueda
vectorial **una vez por cada carta candidata**: trece mil seiscientas
búsquedas en el índice HNSW para resolver una sola consulta. **19.484 ms.**

Estima mal **sólo cuando llama PostgREST**. Los filtros se comparan contra
`_.filtro_libro`, `_.filtro_tema`, etc., que son columnas que salen del
`json_to_record` con que PostgREST desarma el cuerpo del pedido. Para columnas
así no hay estadísticas: Postgres aplica selectividad por omisión, una por
cada filtro, y multiplicándolas llega a «una fila».

Llamada con parámetros —desde el SQL Editor, o desde plpgsql— los filtros
tienen valor conocido, la estimación es 13.613, y el planificador elige otro
plan. **Eran dos planes distintos para la misma función.**

### 15.3 El arreglo

Una palabra, en `buscar_cartas`:

```sql
cercanos as materialized (
```

Una subconsulta `with` usada una sola vez se mete adentro de la consulta y
queda a merced del plan. Con `materialized` se calcula **una vez, aparte**, y
recién después se une con lo demás. El nodo pasa a tener `loops=1`.

**19.484 ms → 1.130 ms.** No cambia ninguna condición, ningún orden, ningún
límite: las mismas cartas en el mismo orden. Lo único que cambia es cuántas
veces corre la parte cara.

Y es exactamente lo que ya decía el comentario escrito en la propia función
desde octubre —*«1. `cercanos` pide los N vectores más parecidos... 2. recién
después se agrupa y se aplican los filtros»*—. La intención estaba bien; lo
que faltaba era obligar al planificador a respetarla.

### 15.4 El error de método, que es lo que hay que recordar

Tardé **dos días y trece hipótesis equivocadas**. Las trece fueron sobre la
base de datos, y las trece se cayeron. Esto es lo que las produjo:

**Medí cuarenta veces desde el SQL Editor y ni una sola vez desde donde pasa
el problema.** Cada medición era correcta y describía un plan de ejecución que
el sitio nunca usaba.

Las formas concretas que tomó el mismo error:

- **Vector sacado de la tabla.** `select embedding from chunks limit 1` es un
  nodo del grafo HNSW: el índice le cae encima en dos saltos. El vector de
  Gemini es un punto nuevo. Probé seis variantes sintéticas y las seis
  resultaron baratas.
- **`count(*)` en vez de las columnas.** Contar filas no obliga a Postgres a
  producir la salida. La función devuelve el texto completo de veinte cartas.
- **Leer `Execution Time` e ignorar `Planning Time`.** Mi propio extractor
  decía `regexp_match(plan, 'Execution Time: ...')`. (Resultó no ser la causa
  —47 ms— pero durante un día no lo supe.)
- **Medir en caliente creyendo medir en frío.** Cada medición calentaba la
  siguiente. La diferencia real entre frío y caliente es de 3.000 veces.
- **Dos o tres mediciones por hipótesis.** Con una instancia cuya latencia
  varía entre 15 ms y 5.700 ms, dos o tres mediciones alcanzan para
  «confirmar» casi cualquier cosa.

**Lo que finalmente lo rompió no fue una idea mejor.** Fue poner un
instrumento adentro de la aplicación que anotara, en cada llamada a Supabase,
los bytes enviados, los recibidos y el tiempo. El primer renglón útil fue:

```
base · buscar_cartas · mandé 232 B · volvieron 2 B · 200 · 5906 ms
```

Eso contradecía todas mis mediciones y obligó a buscar el plan real, que
Postgres había guardado solo en `auto_explain` con `duration: 19484.675 ms`.

**Regla: cuando la medición y el síntoma se contradicen, el error está en la
medición. Instrumentar desde donde pasa el problema va primero, no cuarto.**

### 15.5 Lo demás que se arregló en el camino

Todo esto es real y vale aparte del arreglo principal:

- **`avance_de_vectores()`: 23.119 ms → 648 ms.** Para contar los tramos
  «viejos» comparaba el principio de cada uno de los 19.059 tramos contra el
  texto completo de su carta: leía unos 230 MB en una memoria de 224 MB, o
  sea que **vaciaba la cache entera cada vez que corría**. Ahora compara dos
  huellas md5 de 32 caracteres. Mismas respuestas, exactas: se comprobó
  contra la cuenta vieja antes de aceptarla.
- **`vectores_pendientes`: 1.611 ms → 323 ms.** Misma comparación por huellas,
  y además se pregunta primero por las que faltan —la pregunta barata— y sólo
  se mira la rama de los viejos si sobró lugar en la tanda.
- **Dos columnas generadas en `cartas`:** `texto_md5` y `tiene_texto`. La
  segunda existe porque `coalesce(btrim(texto),'') <> ''` obliga a Postgres a
  descomprimir los 13.613 textos completos para mirar si están vacíos: 45.577
  bloques, 356 MB, 139 ms, para contar trece mil filas. Con la columna
  generada: 256 bloques, 4,7 ms. **El planificador no ve el costo de
  descomprimir, así que ningún índice lo arregla; hay que no preguntárselo al
  texto.**
- **Tabla `vectores_de_carta`**, la libreta de qué versión del texto produjo
  los vectores de cada carta. Va por carta y no por tramo a propósito: en
  `chunks` habría obligado a reescribir 588 MB.
- **La instancia pasó de Nano a Micro**, que en el plan Pro es gratis (mismo
  precio por hora, el doble de memoria). No arregló la búsqueda —el problema
  era el plan— pero la cache del índice pasó de 28% a 57%.
- **Reintento y respaldo en `/api/buscar`:** si el pedido con vector no vuelve,
  se busca sin la parte semántica y se avisa, en vez de devolver un error.
  Con el arreglo ya casi no se dispara, pero queda como red.
- **El vector de la consulta viaja como enteros** (×100.000, redondeado):
  21 KB → 9 KB. La distancia coseno mide el ángulo, no el largo, así que no
  cambia ni qué cartas salen ni en qué orden. Hay un test que lo comprueba con
  la cuenta hecha a mano.
- **Instrumento permanente, callado:** `servicios.js` anota una llamada a la
  base sólo si tarda más de dos segundos. Fue lo que encontró esto; se queda
  puesto para la próxima.

### 15.6 Cosas que quedaron medidas y conviene no volver a discutir

- `buscar_cartas` con vector, como la llama el sitio: **1.130 ms**.
- `chunks_embedding_idx`: 275 MB. `chunks`: 588 MB. `cartas`: 200 MB.
  `shared_buffers`: 224 MB. **No entra, y no va a entrar en Micro.**
- Con `hnsw.ef_search` en 40, pedir `limit 1000` devuelve **40 filas**. Subir
  el cupo a 1.000 llevó una consulta de 17 ms a 14.999 ms.
- Los techos de tiempo quedaron en **15 s** para `anon`, `authenticated` y
  `authenticator`. Estaban en 10/8/8. **El que mandaba era `authenticator`**, y
  cambiar sólo `anon` no hace nada. Después de cambiarlos hay que correr
  `notify pgrst, 'reload config';` o la capa de adelante sigue con los viejos.
- `consumir_cuota_por_visitante` devuelve **404**: `techo_por_visitante.sql`
  nunca se aplicó. El código lo tolera —lo trata como «falta correr el SQL»—
  pero es un cabo suelto real.

### 15.7 Si vuelve a pasar algo parecido

1. **Instrumentar la aplicación primero.** Bytes, tiempo, estado, por llamada.
2. **Buscar el plan real**, no uno reproducido: Supabase → Logs → los renglones
   de `postgres` con `duration: ... plan: ...`. Ahí está la consulta tal como
   la mandó PostgREST, con sus parámetros reales.
3. **Si la medición y el síntoma se contradicen, la medición está mal.**
4. Recién entonces, hipótesis.

---

## 16 · Diciembre 2026: los vectores, y con qué modelo se hacen

### 16.1 El agujero del detector (hallazgo central de la tanda)

`vectores_pendientes` decidía si los vectores de una carta estaban viejos
**por posición del texto**: miraba si el principio del tramo guardado seguía
apareciendo dentro del texto de la carta. Mientras el texto sólo crecía o se
acomodaba, eso alcanzaba.

Dejó de alcanzar el día que se corrigieron de golpe las letras árabes y
cirílicas metidas en los resúmenes. Ese arreglo tocó **las dos cosas a la vez**
—la carta y el tramo— así que volvieron a coincidir, mientras el embedding
seguía siendo el del texto roto. El detector los veía iguales. Estaban mal.

**Medido, no supuesto:** de las 902 cartas cuyo md5 no coincidía, el método
viejo detectaba **0**. Pasó de ver 458 pendientes a ver 1.360.

El arreglo (`sql/vectores_al_dia.sql`) compara por md5, y —esto es lo que
evita el bucle infinito— `guardar_chunks_de_carta` **anota el md5 al guardar**.
Sin eso, una carta se vectoriza, se guarda, y al minuto vuelve a aparecer como
pendiente: gasta cuota para siempre sin avanzar nunca.

### 16.2 El castellano nunca se revectorizaba

Los 13.398 tramos en castellano los calculó Colab una vez y nadie los volvió a
tocar, aunque los resúmenes y los temas cambiaran. Medido: 854 con el resumen
cambiado, 3.497 con los temas cambiados, 458 sin tramo.

De 4.385 aparentes, **8.728 tenían exactamente los mismos temas escritos en
otro orden**. Rehacerlos habría sido gastar cuota para obtener el mismo vector,
así que los temas se comparan como **conjunto ordenado** y no como texto.
Quedaron 4.351 de verdad.

### 16.3 Con qué modelo se hace cada vector

El 25/12 el registro de /tareas mostró que estaba vectorizando con
`gemini-embedding-2-preview`. El corpus se había hecho con otro.

**Por qué importa.** Un vector no quiere decir nada por sí solo: quiere decir
algo relativo a los demás vectores del mismo modelo. Dos modelos son dos
idiomas. Si media biblioteca queda en uno y media en otro, la búsqueda **no
falla con un error**: devuelve cosas que no tienen nada que ver, para siempre,
sin que nadie se entere. Es la peor clase de falla que puede tener esto.

**Se midió antes de tocar nada.** Similitud coseno entre pares de tramos:

| | similitud media |
|---|---|
| hechos hoy, entre sí | 0,4782 |
| hechos antes, entre sí | 0,5057 |
| **cruzados** | **0,4651** |

Si fueran idiomas distintos, la cruzada daría cerca de cero. **Son
compatibles: esta vez zafamos.** Las normas también coincidían (rangos
0,691–1,000 en los dos grupos).

Zafar no es un plan, así que ahora:

- `vectores_de_carta.modelo` dice con qué modelo se hizo cada carta.
- `modelo_de_embeddings_del_corpus()` dice cuál manda, y `vectorYModelo` lo
  pone **primero** en la lista. Se prefiere, no se obliga: si Google lo jubila,
  se sigue con los demás. Quedarse sin vectorizar sería peor que mezclar,
  porque eso se nota enseguida y esto no.
- `avance_de_vectores()` devuelve `modelos_distintos`. **Mientras sea 0 ó 1,
  el corpus habla un solo idioma.** Si pasa a 2, hay que mirar.

Nada de esto cambió una firma: el nombre del modelo viaja adentro del jsonb que
ya se mandaba. Cambiar la firma obliga a borrar la función y crear otra, y en
el medio el sitio queda sin poder guardar.

### 16.4 Seguridad, la vuelta del 25/12

Lo que ya estaba bien y conviene no volver a revisar: las 24 tablas con RLS,
ninguna función `security definer` sin `search_path`, `anon` sin INSERT /
UPDATE / DELETE en ninguna tabla, CSP estricto, HSTS de 2 años,
`frame-ancestors 'none'`, y ninguna clave filtrada al HTML.

Dos agujeros **reales**, medidos contra el sitio publicado:

1. **Cualquier sitio podía gastar la cuota de Gemini.** `POST /api/buscar` con
   `Origin: https://sitio-malicioso.example` devolvía **200**. El navegador le
   impide leer la respuesta, pero el pedido llega y el gasto ya está hecho:
   CORS protege los datos, no la billetera. Y el techo por visitante no servía,
   porque cada visitante del otro sitio trae su propia IP. Ahora las cuatro
   rutas cortan **antes** de tocar la base o Gemini: 403.
2. **El techo por visitante se podía saltear.** Leía `x-forwarded-for` y tomaba
   la **primera** entrada, que es la que inventa quien llama: Vercel no la
   borra, le agrega la real detrás. Mandando un número distinto cada vez, cada
   pedido parecía una persona nueva. Ahora sólo cree en las cabeceras que pone
   Vercel.

Un tercero **encontrado y no cerrado a propósito**: las tres funciones que
escriben las puede ejecutar `anon`, y al ser `security definer` se saltean todo
lo revocado. Cerrarlo dejaría al sitio sin poder guardar nada. La salida está
programada y apagada: poner `SUPABASE_KEY_ESCRITURA` en Vercel y recién
entonces correr `sql/cerrar_las_funciones_de_escritura.sql`, que **se niega a
correr hasta que alguien lo lea**.

### 16.5 La cuota de Gemini, y una trampa que cuesta plata

La vectorización para por `HTTP 429 · se agotó la cuota DEL DÍA`. No es un
error del sitio: la cuota diaria vuelve cuando Google la renueva, cerca de las
5 de la mañana de Buenos Aires.

**Dos pestañas de /tareas abiertas a la vez compiten por la misma cuota.** No
rompen nada —`guardar_chunks_de_carta` borra e inserta en una transacción— pero
pueden darse la misma carta y duplicar el trabajo, y sobre todo agotan la cuota
al doble de velocidad. Una sola pestaña por vez.

### 16.6 Lo que quedó sin hacer

- **Las cartas cuyo texto empieza a mitad de frase.** *(Actualizado el 25/12:
  esto ya se trabajó. Se hicieron dos tandas de fusión —49 cartas reparadas— y
  las 27 candidatas que quedaban con el criterio fuerte se leyeron una por una
  y se descartaron. Ver 17.8.)*
- La carpeta `מתורגמות` y el tomo תשל"ט, sin ingerir.
- 1.411 cartas sin año gregoriano.
- 73 cartas con cirílico en el cuerpo, dejadas a propósito (son citas).
- 40 archivos sueltos en la raíz del repo.

### 16.7 Una corrección que sigue en pie

El 24/12 se reportó que **503 cartas tenían el año gregoriano mal**. **Era
falso.** La premisa (que el año del nombre del archivo es el año de la carta)
estaba equivocada. `heb_a_gregoriana(dia, mes, anio)` reproduce **2.648 de
2.659** fechas guardadas. No hay nada que arreglar ahí.

---

## 17 · 25 de diciembre: el corpus estaba partido en dos, y por qué

Esta sección es la más importante del documento. Si tenés que leer una sola,
leé ésta.

### 17.1 Lo que pasaba

Un vector no significa nada por sí solo. Significa algo **en relación con los
otros vectores del mismo modelo**. Dos modelos distintos son dos idiomas: no
dan error, no rompen nada que se vea, y vuelven la búsqueda silenciosamente
inútil.

El corpus estaba hecho con **dos modelos**:

```
entre los de gemini-embedding-2      0,7472
entre los de gemini-embedding-001    0,7486
CRUZADO                              0,0051   <-- sin relación
```

0,0051 no es «parecido bajo». Es **ortogonal**: no tienen nada que ver.

Reparto sobre las 13.488 cartas:

| espacio | cartas | % |
|---|---:|---:|
| gemini-embedding-2 | 8.758 | 64,9 % |
| gemini-embedding-001 | 4.730 | 35,1 % |

**Qué significaba para quien buscaba:** la pregunta se vectoriza con *un*
modelo. Las cartas del otro espacio no salían mal ordenadas: **no salían**. Un
tercio del corpus era invisible.

Y el castellano también, que pesa más, porque la búsqueda por significado
compara la pregunta contra los resúmenes en castellano, no contra el hebreo:
1.827 de 13.806 tramos estaban en el espacio equivocado.

### 17.2 El día anterior se midió mal y dio «está todo bien»

El 24/12 se midió exactamente esto y dio «compatibles» (cruzado 0,4651). La
medición estaba mal: comparaba **por fecha** —«vectorizados hoy» contra
«vectorizados antes»— y resultó que los dos grupos tenían el **mismo** modelo.
Medía un espacio contra sí mismo.

**La lección:** antes de concluir «está bien», hay que preguntarse si la
medición puede dar ese resultado *aunque el problema exista*. Acá podía, y dio.

### 17.3 Cómo se clasificó el resto, y cómo se comprobó

13.439 cartas no tenían anotado el modelo. Se las clasificó por el **parecido
máximo** con cada espacio, no por el promedio: un vector ortogonal a un
espacio no se parece a *ninguno* de sus vectores, así que el máximo separa y el
promedio no. (Los espacios son del modelo, no del idioma, así que los tramos
en castellano se clasifican contra las mismas referencias hebreas.)

Antes de escribir nada se intentó **refutar** la clasificación. Tres pruebas
independientes:

1. **Validación cruzada dejando una afuera.** A cada una de las 49 cartas que
   tenían el modelo anotado *de verdad* por el sitio se la clasificó usando
   sólo las otras 48, nunca ella misma. **49 aciertos de 49**, cero errores,
   separación media 0,7973.
2. **La forma de la distribución.** De 20.000 pares de tramos en castellano,
   8.758 (44 %) dieron por debajo de 0,1. Es justo lo que predice un reparto
   65/35: 2 × 0,65 × 0,35 = 45 %.
3. **La más fuerte, sin usar la columna `modelo` ni las referencias:** 123
   pares de tramos **seguidos de la misma carta** con parecido casi cero. Son
   pedazos del mismo texto corrido: no pueden no parecerse. El modelo cambió
   en medio de la carta.

Lo que **no** explica el corte: la fecha. El 22/11 hay 37 % de un espacio y
63 % del otro **el mismo día**. No eran dos corridas con dos modelos: era
alternancia dentro de cada corrida.

### 17.4 La causa, que es lo que de verdad había que arreglar

En `vectorYModelo` (app/lib/servicios.js), el bucle probaba hasta cuatro
modelos. Si el preferido devolvía **429 (sin cuota)**, pasaba al siguiente
modelo **y guardaba igual**.

Cambiar de modelo por falta de cuota:

- **no arregla nada**, porque la cuota es **del proyecto** y la comparten todos
  los modelos;
- y **parte el corpus en dos**, porque cada modelo tiene su propio espacio.

Como la cuota se agota todos los días, **volvía a pasar en cada tanda**. Si se
hubiera vectorizado sin arreglar esto primero, se habrían tirado días de cuota
generando vectores inservibles.

El arreglo es una línea:

```js
if (r.status === 429) break;   // sin cuota: parar, NO cambiar de modelo
```

Un 404 (el modelo no existe) sí sigue probando el siguiente, que es el caso
para el que ese bucle fue escrito.

Está probado de punta a punta con un `fetch` de mentira que mira **qué llamadas
salen**, no lo que el código dice de sí mismo. Y se comprobó que el test sirve:
quitando el arreglo, falla.

### 17.5 Qué se hizo en la base

- Se borraron **49 filas huérfanas** de `vectores_de_carta` (los pedazos
  borrados al fusionar; esa tabla **no** tiene borrado en cascada).
- Se anotó el espacio de cada carta en la columna `modelo`, con el sufijo
  ` (deducido)` para distinguir lo medido de lo que el sitio escribió.
- Las del espacio minoritario quedaron marcadas con
  `md5_del_texto = 'rehacer-espacio-equivocado'`. **Se marcan con un md5
  imposible, no se borra la fila:** si se borrara, el detector no las vería ni
  como «falta» ni como «viejo» y se escaparían para siempre.
- **Un hueco que apareció después:** la clasificación miraba sólo el *primer*
  tramo de cada carta. 97 cartas tienen tramos en los dos espacios, y 44 tenían
  el primero en el espacio bueno, así que no se habían marcado. Quedaron con
  `'rehacer-espacio-mezclado'`. **Total marcado: 4.774.**
- Los 1.827 tramos en castellano del espacio malo se **sacaron del índice** en
  vez de marcarse, porque el detector del castellano no mira el md5: lo que no
  está, lo vuelve a calcular. Respaldo del texto (sin el vector, que es lo que
  no sirve) en `respaldo_castellano_espacio_malo_2026_12_25`.
- `modelo_de_embeddings_del_corpus()` **quita el sufijo** antes de devolver el
  nombre. Es importante: el sitio busca ese nombre en la lista de Gemini, y con
  el sufijo no lo encontraría nunca, se quedaría sin preferencia y volvería a
  alternar.

Archivos: `sql/los_dos_espacios_de_vectores.sql` y
`sql/anotar_el_modelo_de_los_vectores.sql`, los dos aplicados.

### 17.6 La tarea ahora espera sola a que vuelva la cuota

Quedan unas 8.600 llamadas a Gemini: 4.774 cartas en hebreo, 1.761 resúmenes
en castellano que faltan y 2.082 con el vector viejo. Con la cuota gratuita
diaria eso son **varios días**.

Antes, al agotarse la cuota la tarea paraba y había que acordarse de entrar al
otro día a apretar Empezar. Con alcanzar que uno se olvide una vez, el trabajo
quedaba a medias sin que nada pareciera roto.

Ahora **espera sola**: calcula cuándo renueva Google (medianoche hora del
Pacífico, más quince minutos de yapa), duerme hasta entonces y sigue. Se deja
la pestaña abierta y listo. El botón Parar sigue respondiendo mientras espera,
y a las siete esperas corta sola para no quedar girando si algo anda mal.

La cuenta de la hora no se hace a mano —el horario de verano rompe esas
cuentas—: se le pregunta al navegador qué hora es en California. Va probada en
los bordes, incluido el cambio de día y el verano.

### 17.7 Cómo confirmar, en cinco segundos, que todo esto está publicado

Antes de gastar un día de cuota, abrir `igrot.vercel.app/api/version` y mirar
que estén en `true`:

- `la_cuota_no_cambia_de_modelo`
- `espera_sola_a_que_vuelva_la_cuota`

Si no están, el despliegue no pasó y vectorizar sería tirar el día.

### 17.8 Lo que NO vale la pena hacer

Anotado para no volver a empezarlo:

- **Las 1.411 cartas sin año gregoriano.** 479 tienen sólo el año hebreo, que
  es ambiguo entre dos años gregorianos; elegir uno sería inventarlo. Las otras
  919 no tienen ni año hebreo. No hay fuente. **Cerrado.**
- **Las cartas que no abren con ב"ה.** Se hicieron dos tandas de fusión (49
  cartas reparadas) y las 27 candidatas que quedaban se leyeron **una por una**
  y se descartaron. El resto son cartas reales sin ב"ה legible. **Agotado.**
- **Las 66 etiquetas de tema usadas en menos de 5 cartas.** No molestan a
  nadie, y unificarlas a la fuerza perdería distinciones reales.
- **Un cron de Vercel** para que vectorice solo. En el plan Hobby un cron corre
  una vez por día y la función corta a los 60 segundos: serían unas 55 cartas
  por día, o sea más de cinco meses. La espera automática de 17.6 resuelve el
  mismo problema mejor.

### 17.9 Dos falsas alarmas de esta misma jornada

Anotadas para no volver a investigarlas:

- Pareció que filtrar por tema **sin escribir nada** devolvía cero, y que el
  total no cambiaba al filtrar. En la interfaz real **las dos cosas andan**:
  sólo por tema da 4.085 cartas, y «parnasa» + tema da 164 contra 478 sin el
  tema. Era un artefacto de llamar a `/api/buscar` con un cuerpo que la página
  no manda. **Si vas a probar una API por fuera de la interfaz, fijate primero
  qué manda la interfaz.**
- La ya contada en 17.2: el 24/12 se concluyó que los dos modelos eran
  compatibles, con una medición que no podía detectar el problema.

### 17.10 Integridad, verificada después de todo esto

| qué | resultado |
|---|---|
| cartas / filas en `vectores_de_carta` | 13.488 / 13.488 |
| huérfanos en `vectores_de_carta` y en `chunks` | 0 y 0 |
| tramos con el vector en nulo | 0 |
| duplicados de (carta, idioma, idx) | 0 |
| cartas sin resumen en castellano | 0 |
| temas fuera del vocabulario | 0 |
| contadores `libros.total_cartas` mal | 0 |
| traducciones guardadas | 34 |

Banco de pruebas: **312 tests**, todos en verde.

### 17.11 Cómo hacer que vectorizar no le robe la búsqueda a los visitantes

La cuota gratuita de Gemini es **del proyecto de Google**, no de la llamada. Y
hasta ahora el mantenimiento (vectorizar, resumir) y las búsquedas de los
visitantes salían con la misma clave, o sea que comían del mismo plato: **los
días en que se vectoriza, el sitio se queda sin búsqueda por significado para
todo el mundo**, y quien entra no tiene manera de enterarse de por qué. Con
8.600 llamadas por delante, eso son varios días seguidos de buscador degradado.

Se puede separar, y es gratis:

1. Entrar a **aistudio.google.com**, con la misma cuenta de Google.
2. Crear un proyecto **nuevo** (esto es lo que importa: la cuota va por
   proyecto, así que una clave nueva dentro del mismo proyecto no sirve de
   nada) y sacarle una API key.
3. En **vercel.com → proyecto igrot → Settings → Environment Variables**,
   agregar `GEMINI_API_KEY_TAREAS` con ese valor.
4. **Volver a desplegar** (en Vercel las variables recién toman efecto en el
   despliegue siguiente).

A partir de ahí `/api/vectorizar` y `/api/resumir` usan esa clave, y
`/api/buscar` y `/api/traducir` —las que usan los visitantes— siguen con la de
siempre, con su cuota entera.

**No es obligatorio.** Sin la variable, todo funciona exactamente como antes.
El panel de `/tareas` avisa en pantalla cuál de las dos situaciones es la
actual, así que se ve de un vistazo antes de arrancar una tanda larga.

Comprobado que la clave nueva no se escapa en ningún mensaje de error: se tapa
igual que las demás.

## 18. LAS TRADUCCIONES (24/12)

### 18.1 Qué se revisó y qué dio

Se revisaron las traducciones en dos planos: si las que ya están guardadas
están BIEN, y si las que faltan se van a hacer BIEN.

Lo estructural, todo verificado en la base:

| Qué | Cuánto |
| --- | --- |
| Filas en `traducciones` | 34 |
| Traducciones distintas (carta + idioma) | 25 |
| Cartas distintas traducidas | 25 |
| Idiomas | castellano 33, francés 1 |
| Huérfanas (de una carta que ya no está) | **0** |
| Con el texto vacío | **0** |
| Incompletas (falta una parte) | **0** |
| Con un pedazo salteado en el medio | **0** |
| Que no coinciden en cuántas partes son | **0** |
| Desactualizadas (de un texto que cambió) | **0** |
| Más cortas que la mitad del hebreo | **0** |

Las 25 están COMPLETAS: las partes van de 1 a N sin huecos y todas dicen el
mismo total. Lo de «desactualizadas» se midió cruzando contra los cuatro
respaldos de cartas que se tocaron (la deduplicación, las dos tandas de
fusión y el aparato editorial). Aparecía una sola, y al comparar el texto
viejo con el de ahora dio idéntico —542 caracteres los dos—: de esa carta
cambiaron los metadatos, no el cuerpo.

Modelos usados: `gemini-3.1-flash-lite` y `gemini-3.5-flash-lite`. Fechas:
del 29/9 al 24/12.

### 18.2 EL PROBLEMA DE CALIDAD: el modelo inventa donde el OCR está roto

Esto no sale de ninguna consulta. Salió de leer traducciones al lado de su
hebreo. El contenido central de las tres que se leyeron era fiel. El problema
está en los bordes, y es serio:

**1. Una fecha inventada.** Carta `10) יו"ד - חורף תשט"ו`. El hebreo dice
`ב"ה, וי מ"ח, היתשטייו`, que es el OCR estropeado de `ו' מר-חשון ה'תשט"ו`
—6 de Jeshván de 5715—. La traducción guardada dice **«18 de Iyar, 5718»**.
No se parece a ninguna lectura posible: no coincide ni el día, ni el mes, ni
el año.

Éste es el grave de los tres. El buscador existe para encontrar y CITAR
cartas. Una fecha que falta la nota cualquiera; una fecha inventada no la
verifica nadie, porque no parece rota.

**2. «tisión»**, en la misma carta, donde el hebreo dice ציון (tziún, el
Ohel). Una palabra que no existe, que suena parecido.

**3. «taro de Jasidut»**, en `13) יג - קיץ תשט"ז`. Un acrónimo desplegado a
la fuerza en vez de dejarlo.

**4.** Menor: `ב"ה` se traduce («Con el nombre de Dios») en una carta y se
deja tal cual en otra.

### 18.3 Por qué el prompt no lo frenaba

El prompt YA tenía la regla: *«Si una parte es ilegible, poné [ilegible] en
vez de inventar»*. Y aun así inventó.

La razón, al mirarlo de cerca, es que **una fecha estropeada por el OCR no se
ve ilegible**. Se ven letras hebreas, mal leídas pero legibles, y el modelo
hace lo que hace con cualquier texto: las interpreta. No siente que esté
inventando; siente que está descifrando.

Por eso ahora hay reglas APARTE para los dos lugares donde inventar hace daño:

- las fechas del encabezado no se adivinan ni se «corrigen»; el día, el mes y
  el año se traducen como están, y lo que no se entienda va en hebreo entre
  corchetes;
- los nombres propios, los acrónimos y los títulos honoríficos, igual.

Las dos dicen QUÉ HACER, no sólo qué no hacer. Una prohibición sola deja al
modelo sin salida y termina inventando igual.

Las reglas van en el medio del pedido, no adelante: eso ya estaba resuelto y
documentado en el código, porque cuando las prohibiciones iban primero y en
imperativo, el modelo a veces elegía lo más seguro —devolver el hebreo sin
traducir—. Las nuevas respetan ese orden.

Lo guardan 8 tests en `pruebas/prompt_de_traduccion.test.mjs`. No prueban que
el modelo obedezca —eso no se puede probar sin gastar cuota—, sino que las
reglas SIGAN AHÍ. Es lo que hace falta: el riesgo real es que alguien,
limpiando, borre una regla que parece redundante.

### 18.4 El segundo agujero: nada avisaba si una traducción quedaba vieja

Una traducción guardada se muestra tal cual, sin volver a traducir. Pero la
tabla `traducciones` **no guardaba de qué texto salió**. Si mañana se corrige
el OCR de una carta ya traducida, al lector se le sigue dando la traducción
del texto viejo y nada lo avisa. No falla: miente en silencio.

Es exactamente el mismo error que casi arruina los vectores.

Arreglado en `sql/traducciones_al_dia.sql`, ya aplicado:

- `traducciones.md5_del_texto`, una columna nueva;
- las 34 filas quedaron anotadas con el md5 de ahora, porque se verificó una
  por una que corresponden al texto actual;
- un disparador `anotar_el_texto_traducido` lo pone solo en cada alta o
  cambio, así que ninguna traducción futura queda sin anotar;
- `traducciones_desactualizadas()` para preguntarlo en cualquier momento.

Se hizo con un disparador y no modificando `guardar_traduccion` por dos
razones: reescribir una función grande para agregarle una línea es la clase
de cambio que rompe cosas, y el disparador cubre cualquier vía por la que
entre una traducción, hoy y el día que se agregue otra.

Al aplicarlo: 34 con md5, 0 sin anotar, **0 desactualizadas**.

### 18.5 Lo que NO se hizo, a propósito

**No se volvieron a traducir las 25.** Están completas, corresponden al texto
actual y su contenido central es fiel. Rehacerlas gastaría cuota que ahora
mismo hace falta para los vectores, y el prompt nuevo recién se va a notar en
las que vengan.

**No se corrigió a mano la fecha inventada.** Vale la pena tenerlo anotado
acá: si alguna vez se rehace esa traducción con el prompt nuevo, se arregla
sola. Corregirla a mano en la base dejaría una traducción que no coincide con
lo que produciría el sistema, que es peor de mantener.

**No se unificó `ב"ה`.** Es una diferencia de criterio, no un error, y
cualquiera de las dos formas se entiende.

## 19. LAS 78 CORRECCIONES A LAS TRADUCCIONES (25/12)

Ariel pidió corregir todas las traducciones que estuvieran mal. Sin cuota de
Gemini se hizo como se hicieron los 458 resúmenes del tomo 12: **a mano,
leyendo el hebreo**.

### 19.1 Cómo se bajaron (sirve para la próxima)

El editor SQL de Supabase sólo muestra once filas a la vez, así que no sirve
para leer 86.000 caracteres. El camino bueno resultó ser **la API del propio
sitio**: `POST /api/traducir` devuelve la traducción guardada sin tocar
Gemini cuando ya está en la base (`deLaBase: true`), y
`GET /api/carta?con_texto=1&id=...` trae el hebreo. Con eso se bajaron las 34
filas con su carta al lado, desde el contenedor, sin gastar un peso.

**Dato que costó encontrar:** los ids de las cartas llevan **dos apóstrofos**
(`10) יו''ד - חורף תשט''ו::00039`), no una comilla doble. Con comilla doble
la API contesta «esa carta no existe». Se sacaron en base64 desde el SQL para
no pelear con el escapado.

### 19.2 El control cruzado que lo hizo posible

La base ya guarda `dia_hebreo`, `mes_hebreo` y `anio_hebreo` bien parseados.
Comparar la fecha que escribió cada traducción contra esas columnas destapó de
una las fechas inventadas, que a ojo no se ven porque suenan bien.

### 19.3 Las 78 correcciones, por familia

| Familia | Ejemplos |
| --- | --- |
| **Fechas inventadas** | «18 de Iyar, 5718» por 6 de Marjeshván de 5715; «18 de Adar II» por Rosh Jódesh de Marjeshván; año 5694 por 5690; «Adar I» donde el original dice Adar a secas |
| **Palabras inventadas** al desplegar abreviaturas | «tisión» (ציון, el Tziún), «taro de Jasidut» (הוו"ח), «Respetam» (שו"ת, responsa), «grillo» (גרעין, semilla), «MALAJ» (המל"ח, el Merkos), «JIT"SHUL» y «Tav-Zayin» (números), «Penei Neshamá» (פ"נ, pidión nefesh), «pilar de los afectos» |
| **Millares perdidos** en números de carta | 459 por 4569; 384 por 3384; 4809 por 4909; 85 por 5085; 5737 por 837 |
| **Nombres y títulos mal** | «Rejovot» por Rajman (apellido), «Shei» tomado por nombre (es שי', «que viva»), «Shmarotzahn» por Schneerson, «Jidushei Jatam Sofer» por un שו"ת que no lo nombra |
| **Tratados y libros mal** | «Nidá 66b» por Nazir 58b; «Ieshayahu 18» por Melajim Alef 18; «Tosefta» por וש"נ; «anotaciones gramaticales» por el *Dikdukei Sofrim* |
| **Parentesco agregado** | «mi suegro, el Rebe (Rashab)» — el Rashab era el padre del suegro, no el suegro |
| **Sentido invertido** | צ"ע («hace falta estudiarlo») traducido «une question évidente» |
| **Errores sistemáticos** | «secesión» por siman, once veces en una sola carta; «el Admón» por Admur, cuatro veces |
| **Encabezados sin traducir** | tres cartas tenían la fecha entera en hebreo |
| **Tipeos y letras sueltas** | «uBraIá», «uBraGá», «immaculado», «c'ens», y una letra árabe (ش) en medio de «Mezritch» |

La más grave sigue siendo la fecha. Una fecha que falta la nota cualquiera;
una fecha inventada no la verifica nadie, porque no parece rota, y el buscador
existe justamente para citar cartas.

### 19.4 Cómo se escribió

Dos archivos, `sql/traducciones_corregidas.sql` (52) y
`sql/traducciones_corregidas_2.sql` (26), con **el motivo de cada cambio
escrito encima**. Reglas que se respetaron:

- cada texto viejo tiene que aparecer **el número exacto de veces** que se
  contó al leer (una, salvo los errores sistemáticos, donde el número va
  escrito). Si alguno no coincide, se levanta una excepción y, como todo es
  una transacción, **no se escribe nada**;
- un control final comprueba que no quedó ningún texto viejo;
- **no se crea ninguna tabla**, ni siquiera temporal: Supabase avisa de RLS
  cada vez que se crea una, y la regla de la casa es no abrir esa puerta.

Resultado: 78 arreglos, 95 reemplazos, 26 filas tocadas, 0 desactualizadas.
Verificado después en el sitio en vivo: ninguna de las 27 invenciones
conocidas sigue ahí, las 34 filas siguen enteras.

### 19.5 Lo que NO se tocó, y por qué

**El resto del texto.** Son 86.000 caracteres de cartas rabínicas con el OCR
roto. Se corrigió lo que se pudo verificar: una invención que se ve, un número
que no cierra, una fecha que la base desmiente, un tratado que no es ése. No
se tocó lo que haría falta rehacer entero, ni se reescribieron párrafos
«porque suenan mejor»: eso sería cambiar una opinión por otra sin manera de
comprobar cuál es mejor.

**Un error del corpus, no de la traducción:** la carta
`4) ד - תשי''א::00263` tiene en el encabezado תש"א (5701), pero habla del
Rebe anterior como ya fallecido, y el Rayatz falleció en 5710. El tomo es
תשי"א (5711). O sea que el año del original está mal leído por el OCR, y la
traducción lo copió bien. **Esto hay que arreglarlo en la carta, no en la
traducción**, y queda anotado acá para no perderlo.

**La traducción al francés** se corrigió igual que las castellanas (seis
arreglos), aunque es la única en ese idioma.

## 20. REVISIÓN DEL TEXTO DE TODAS LAS CARTAS (25/12)

Ariel pidió revisar los errores de todo tipo en las cartas, no sólo en las
traducciones. Se barrió el corpus entero —13.488 cartas, no una muestra—.

### 20.1 El hallazgo grande: el apóstrofo leído como iud

En hebreo rabínico el apóstrofo cierra abreviaturas: `שי'` (que viva), `כו'`
(etcétera), `הי'` (fue), `הק'` (el santo). **El OCR lo lee como la letra iud**,
así que `שי'` se vuelve `שיי` y la palabra deja de existir.

No es sólo prolijidad. Rompe la búsqueda por texto —quien busca `שי'` no
encuentra esas cartas— y, sobre todo, **es la causa de errores de traducción
reales**: la revisión de ayer encontró «Sr. Arie Yehuda **SHEI** HaCohen»,
donde el modelo tomó `שיי` por un nombre propio. Arreglarlo en el texto evita
que vuelva a pasar en las ~13.400 cartas que todavía falta traducir.

### 20.2 El primer método estuvo MAL, y conviene dejarlo escrito

Buscar `שיי` como subcadena da **83% del corpus «roto»**. Es un disparate, y
mirando diez casos reales se ve por qué: agarra `שייך` (corresponde),
`שייכות` (relación) y `שיינען` (brillar, en ídish), que son palabras de
verdad.

El método que sí sirve tiene dos patas:

1. **Palabra completa**, no subcadena.
2. **Un diccionario de control.** Las cartas sueltas (`igrot_90`) vienen de
   texto digital limpio, sin OCR. Ahí la forma con apóstrofo gana por goleada:
   **5.838 `שי'` contra 8 `שיי`**. Si una palabra con apóstrofo es frecuente
   allí y su versión con iud casi no aparece, la versión con iud es artefacto.

El criterio separa los dos grupos solo, sin elegir a dedo:

| Artefacto | veces | en el texto limpio | | Palabra de verdad | en el texto limpio |
| --- | --- | --- | --- | --- | --- |
| וכוי | 2.470 | **0** | | ידי (por medio de) | 281 |
| שיי | 2.203 | **0** | | כדי (para) | 221 |
| כוי | 2.020 | **0** | | בחיי | 123 |
| היי | 1.186 | **3** | | חיי (vida de) | 88 |
| הקי | 487 | **0** | | גוי | 35 |
| שיהיי | 469 | **0** | | סיי (ídish) | 32 |

Además se leyeron **34 casos reales con los ojos**: 34 de 34 resultaron ser el
apóstrofo. La casa exige 95% antes de escribir sin mirar.

El gradiente por origen del texto confirma todo: en los tomos con OCR propio
(1, 2, 10, 11, 12) la forma rota se lleva el **89%**; en las cartas sueltas, el
**0,14%**.

### 20.3 Qué se hizo

`sql/apostrofo_leido_como_iud.sql`, aplicado: **8.835 apariciones corregidas
en 3.274 cartas** (24% del corpus). No se tocó `igrot_90`, que es el
diccionario de control y hay que dejarlo sano para la próxima medición.

Controles del archivo: respaldo completo en `respaldo_apostrofo_2026_12_25`;
corta si el respaldo no guarda las cartas esperadas; al final exige que no
quede ninguna forma rota **y** que ninguna carta haya cambiado de largo, que
es la manera de comprobar que el reemplazo fue uno a uno.

**Costo:** la cola de vectorización pasó de 4.774 a **7.409** cartas, porque
2.635 que estaban al día cambiaron de texto. Es el precio de tener el texto
bien, y esas cartas se revectorizan solas cuando Ariel corra `/tareas`.

Las 7 traducciones cuya carta cambió se comprobaron una por una: el único
cambio son los apóstrofos (mismo largo, mismo texto al quitar iud y
apóstrofo), y además son justo las que se leyeron y corrigieron a mano contra
el hebreo. Se les volvió a anotar el md5: quedan 0 desactualizadas.

### 20.4 EL OTRO HALLAZGO: el sitio servía una copia vieja de la base

Al verificar el arreglo apareció algo peor. La base estaba corregida
—comprobado desde **dos sesiones distintas** del editor SQL— y el sitio seguía
devolviendo el texto viejo.

No era el CDN: la respuesta venía con `x-vercel-cache: MISS` y cambiarle la
dirección tampoco servía. Era el **Data Cache de Next.js**: las respuestas de
`fetch` quedan guardadas, en Vercel ese caché es persistente y se comparte
entre invocaciones, y **declarar la ruta `force-dynamic` no alcanza**, porque
eso decide si la página se vuelve a armar, no si el `fetch` de adentro sale de
verdad a la base.

Es de la peor clase de falla: no rompe nada, no avisa, y el lector ve datos que
ya no existen. Para un corpus que se sigue corrigiendo, la base tiene que ser
la única fuente.

Arreglado en `pedirleALaBase`, que es por donde pasan todas las lecturas:
`cache: "no-store"`. Acotado a la capa de la base; las llamadas a Gemini no lo
llevan porque son POST y no se cachean. Lo guardan 6 tests en
`pruebas/sin_cache_de_la_base.test.mjs`, incluido uno que comprueba que el
`no-store` se aplique a lo que se manda y no quede declarado de adorno.

### 20.5 Lo demás que se midió

| Qué | Cartas | Estado |
| --- | --- | --- |
| Letras árabes | **0** | ya estaba limpio |
| Letras cirílicas | 73 | pendiente, acotado |
| Letras griegas | 120 | pendiente, acotado |
| Caracteres de control | 2 | pendiente |
| Texto de menos de 200 caracteres | 161 | revisar |
| Texto de más de 20.000 | 6 | revisar |

Las cirílicas y griegas **no son texto en ruso o griego**: son letras sueltas
metidas dentro de palabras hebreas, reemplazando letras parecidas. Ejemplos
leídos: `הקдеш` por `הקודש`, `העיюн` por `העיון`, `ומסוגλ` por `ומסוגל`,
`זει"ע` por `זי"ע`.

Son **169 palabras distintas en 212 apariciones**. Se puede resolver con el
mismo método del diccionario —para cada palabra con letras ajenas, buscar su
forma hebrea en el corpus limpio—, pero hay que mapearlas una por una y
**todavía no se hizo**. Queda anotado acá con el método, no como una idea
vaga.

## 21. LOS AÑOS HEBREOS, Y LO QUE NO SE PUEDE ARREGLAR (25/12)

### 21.1 El iud duplicado en los años

Los años son el lugar donde más daño hace el OCR, porque es justo donde las
traducciones inventaron fechas. Dos familias, las dos con la misma prueba de
control (`igrot_90`, el texto digital limpio, donde la forma rota da **cero**):

| rota | veces | buena | veces | buena en limpio | **rota en limpio** |
| --- | --- | --- | --- | --- | --- |
| תשיי"ד | 277 | תשי"ד | 639 | 232 | **0** |
| תשיי"ז | 225 | תשי"ז | 895 | 197 | **0** |
| תשיי"ח | 186 | תשי"ח | 681 | 235 | **0** |
| תשיי"ט | 129 | תשי"ט | 598 | 313 | **0** |
| תשיי"ב | 28 | תשי"ב | 622 | 137 | **0** |
| תשיי"ג | 16 | תשי"ג | 561 | 160 | **0** |

Y aparte, el año entero roto: `היתשכייב` por `ה'תשכ"ב`, donde fallan las dos
marcas, el apóstrofo de los cinco mil y la gershayim. `היתש` no es una palabra
hebrea: sólo puede ser un año mal leído.

Lo del iud duplicado no es una lectura alternativa: **en la numeración hebrea
el 20 se escribe כ, nunca יי**, así que `תשיי"ד` no es notación válida.

**Aplicado** (`sql/anios_hebreos_rotos.sql`): **1.025 cartas**, respaldo en
`respaldo_anios_2026_12_25`, cero formas rotas al terminar.

**La confirmación más linda de toda la revisión:** la carta cuya traducción
decía «18 de Iyar, 5718» tenía el año escrito `היתשטייו`. Ahora el texto dice
`ה'תשט"ו`, que es 5715 — exactamente el año que se había deducido a mano
leyendo el encabezado, por un camino completamente distinto. Las dos lecturas
coinciden.

Esa traducción fue la única que quedó marcada; se comprobó que el único cambio
son las marcas del año y se le volvió a anotar el md5. Quedan 0.

### 21.2 El editor de Supabase corta a los 60 segundos

El archivo entero no entraba y dio «SQL query ran into an upstream timeout».
**La transacción volvió atrás sola y no se escribió nada** —se verificó que la
tabla de respaldo no existía—, que es exactamente para lo que está el `begin`.

Para la próxima: un cambio que toca miles de filas hay que **partirlo en pasos
sueltos** (respaldo, arreglo, control), no mandarlo como una transacción
grande.

### 21.3 LO QUE NO SE PUEDE ARREGLAR, y conviene que quede escrito

**La gershayim en general: NO SE TOCA.** Se midió y el resultado fue el
contrario del esperado. Las palabras más frecuentes con doble iud son
**legítimas**, y abundan en el texto limpio:

| palabra | veces | en el texto limpio | qué es |
| --- | --- | --- | --- |
| זיין | 4.353 | 359 | ídish, «ser» |
| חיים | 3.025 | 707 | Jaim / vida |
| אייך | 1.917 | 180 | ídish, «a ustedes» |
| אייר | 1.841 | 426 | el mes de Iyar |
| צייט | 1.040 | 85 | ídish, «tiempo» |
| שייך | 652 | 94 | «corresponde» |

Un arreglo masivo convertiría זיין en ז"ן y **destruiría el texto**. Sólo se
tocan los años, que se reconocen porque empiezan con תש.

**תשייג y תשייב (sin gershayim): AMBIGUOS.** Pueden ser תש"ג (5703) o תשי"ג
(5713). El corpus cubre los dos períodos y no hay manera de elegir sin leer la
carta. Se dejan.

**Las letras de otros alfabetos: el método del diccionario NO sirve acá.** Se
intentó reemplazar cada letra ajena por un comodín y buscar en el vocabulario
del corpus. Falla: para `הפсах` (que es `הפסח`) propone `הפועל`, porque hay 144
candidatos y elige el más frecuente. Y encima el OCR a veces cambia la
longitud, así que ni siquiera coinciden los largos.

Las 169 palabras (212 apariciones) **siguen pendientes**, y ahora se sabe que
hay que mapearlas a mano, una por una: no hay atajo automático confiable.

## 22. LOS ÚLTIMOS ARREGLOS DEL TEXTO, Y LA HERRAMIENTA QUE QUEDÓ (25/12)

### 22.1 Los caracteres de control: 2 cartas

En `90) אגרות נוספים::...Terumo 5772` no eran caracteres sueltos. La carta
tiene el cuerpo legible —se lee perfecto hasta
«…ותלמודו (ירושלים, תשי"ח)»— y después **una cola entera donde cada letra se
convirtió en un carácter de control**. Es texto perdido en la codificación: un
carácter de control no guarda qué letra era, así que no se puede recuperar.

Se quitaron los controles y los espacios que quedaban colgando: 2.726 → 2.534
caracteres. **No se tocó una sola letra legible**; lo que se fue es invisible
por definición, y mientras estaba ahí ensuciaba el índice de búsqueda y hacía
figurar la carta con más texto del que tiene. La otra carta tenía uno solo.

### 22.2 Las letras griegas y cirílicas: 16 de 169

**Qué NO funcionó, para no repetirlo.** Reemplazar cada letra ajena por un
comodín y quedarse con la candidata más frecuente del vocabulario: para
`הפсах` (que es `הפסח`) propone `הפועל`, porque hay 144 candidatas. Y encima
el OCR a veces cambia la longitud, así que ni los largos coinciden.

**Qué sí funciona.** El mismo comodín, pero aceptando **sólo si hay UNA
candidata**, y exigiendo además que esa candidata aparezca **2 o más veces**.
Lo segundo importa: si apareciera una sola vez podría ser ella misma otra
palabra rota, y el arreglo propagaría el error.

De las 169, **18 pasan el filtro**. Se leyeron las 18 y se descartaron 2 a
mano:

- `חιריק` → `חטריק`: lo esperable era `חיריק` (la vocal *jirik*), así que la
  candidata es a su vez un OCR roto.
- `שδתוה` → `שהתוה`: no es una palabra reconocible.

Las 16 restantes son claras: `ליכτικייט`→`ליכטיקייט`, `יוξאין`→`יוצאין`,
`פאדеруנג`→`פאדערונג`, `תשלωמין`→`תשלומין`, `נצτοוה`→`נצטווה`,
`הכλλלי`→`הכלכלי`, `כσנתים`→`כשנתים`… Aplicadas sobre 18 cartas.

**Las otras 151 siguen pendientes** y necesitan mapeo a mano. Queda escrito
que no hay atajo automático confiable.

### 22.3 LA HERRAMIENTA: la tabla `vocabulario_hebreo`

Calcular el vocabulario al vuelo (un `unnest` sobre las 13.488 cartas) era lo
que hacía lentas todas las consultas de palabras, al punto de que el editor
cortaba por tiempo. Ahora está materializado:

```
vocabulario_hebreo (palabra, veces, veces_en_limpio, largo)
174.831 palabras distintas · 3.222.446 apariciones
```

`veces_en_limpio` cuenta las apariciones en `igrot_90`, que es el texto
digital sin OCR y por eso sirve de **diccionario de control**: una forma que
casi no aparece ahí es un artefacto. Es el criterio que resolvió el apóstrofo
leído como iud (8.835 casos) y los años hebreos (1.025 cartas).

Hay que regenerarla después de cada corrección grande del texto; el bloque
para hacerlo está en `sql/alfabetos_y_control.sql`.

### 22.4 Dónde quedó el corpus

| | |
| --- | --- |
| Cartas | 13.488 |
| Con el apóstrofo arreglado | 3.274 |
| Con los años arreglados | 1.025 |
| Con letras ajenas arregladas | 18 |
| Con caracteres de control | 0 |
| Traducciones desactualizadas | 0 |
| Pendientes de vectorizar | ~7.750 |

## 23. LAS FECHAS, QUE ERAN EL AGUJERO MÁS GRANDE QUE QUEDABA (27/12)

Hasta acá los arreglos fueron del texto. Esta vuelta fue de las FECHAS, que
es peor: una carta con una palabra mal se encuentra igual; una carta con la
fecha mal **no aparece cuando la buscás por fecha y aparece donde no va**.

### 23.1 El control que hace posible todo esto

Los tomos están ordenados cronológicamente. Entonces la fecha de una carta
tiene que caer **entre la de la carta anterior y la de la siguiente**. Es una
prueba independiente del texto: una fecha inventada no la pasa.

Ese control es el que permitió escribir sin adivinar, en los dos arreglos de
abajo. Vale para cualquier arreglo de fechas futuro, y quedó escrito como
consulta en `sql/fechas_de_rosh_jodesh_y_anios.sql`.

### 23.2 אדר"ח leído como el mes de Adar: 39 cartas

En el encabezado, `אדר"ח` es `א' דראש חודש` — «el primer día de Rosh Jódesh
de *tal mes*». **El mes viene después.** El analizador agarró las tres
primeras letras (א-ד-ר) y las tomó por el mes de Adar, tirando el mes real.

La carta `22) כב::00013` dice `אדר"ח מ"ח` (Rosh Jódesh de Marjeshván) y
figuraba en Adar: cuatro meses más tarde. Cuatro del tomo 17 —que es el de
**verano**— figuraban en febrero.

Se leyeron los 67 encabezados que tienen `אדר"ח` y mes de Adar guardado:

| | |
| --- | --- |
| El mes de verdad era otro (מ"ח, אייר) | 14 |
| Dice אד"ש (Adar II) y estaba como Adar I | 7 |
| Dice אד"ר (Adar I): se desambiguó la etiqueta | 11 |
| Sólo les faltaba el día (ahora tienen fecha) | 7 |
| Estaban bien (es el cuerpo, no el encabezado) | 28 |

**La confirmación:** de las 38 en tomos impresos, 37 quedan después de su
carta anterior y 35 antes de la siguiente; las que no, fallan por uno a tres
días. `6) ו::00002` a `00006` son las primeras cartas del tomo de **verano**
de תשי"ב y ahora dan 1 de Iyar. `16) טז::00034` cae el 26/10/1957 entre dos
del 24/10/1957, cuando decía febrero de 1958.

Lo que **no** se tocó: `א' דר"ח` es en rigor el día 30 del mes anterior. El
corpus entero lo guarda como día 1 del mes nombrado, así que se siguió esa
convención para no dejar 14 outliers. La diferencia es de un día.

### 23.3 Años que caen fuera del tomo: 118 cartas

175 cartas tenían un `anio_hebreo` **imposible**: fuera del rango del propio
tomo. Una carta del tomo de תשי"ד fechada en 1944.

La causa es la gershayim de siempre: el OCR escribe תשי"ד como `תשייד`, el
analizador lee `תש"ד` y **se pierden exactamente diez años**. Por eso el
salto más común es de 10 (73 casos) y el siguiente de 9 (`תשט"ז`→`תש"ז`, 8).
El resto es la misma familia con otras letras: כ leída ב (`תשבייא` por
תשכ"א), ל leída י (`תשל"ז` por תשי"ז), y el año tomado del pie de
publicación en vez del encabezado.

**El método.** No se adivina el año leyendo el encabezado roto: eso ya se
probó dos veces y da 88%, que no alcanza. Se prueban **todos** los años del
rango del tomo, se calcula la fecha con `heb_a_gregoriana`, y se acepta sólo
si **uno solo** cae entre las dos vecinas sanas.

De las 175, **118 tienen un único año posible** — 118 de 118, ninguna
ambigua. Las 57 restantes no se tocan; 34 no tienen día ni mes, así que no
hay fecha que probar.

**Se leyeron 50 a mano antes de escribir** (las 37 cuyo salto no es de 9 ni
10, más 13 al azar): 50 de 50 correctas. Varias se confirman solas porque el
encabezado dice el año bueno con todas las letras y el guardado venía del
pie de página.

El más lindo: `'א-תשל''ב::00073` decía 5701 porque el año está escrito como
**cronograma** —«שנת כ"י תש"א את ראש בני ישראל», el versículo de Ki Tisá— y
el analizador leyó תש"א. Es תשל"א (5731), que es justo el tomo.

Después: cero de las 118 sigue fuera de rango, y el año máximo de los tomos
impresos bajó de 1981 a **1979**, que es lo que cubre el tomo 32.

### 23.4 Las letras de otros alfabetos: 80 palabras más

Lo que se entendió ahora y cambia todo: **no es sustitución de letra por
letra**. El OCR, cuando no puede leer un pedazo, lo escribe **transliterado
fonéticamente** en griego o cirílico:

```
הקдеш   = ha-ko-DESH   ->  הקודש
בруклин = BRUKLIN      ->  ברוקלין
ומתхила = u-mat-JI-LA  ->  ומתחילה
הפсах   = ha-PE-SAJ    ->  הפסח
```

Por eso el método del comodín fallaba (los pedazos no miden lo mismo) y por
eso ahora sí se pueden leer: hay que **pronunciarlas**, no mapearlas.

Las 142 palabras rotas se pusieron **numeradas** en una tabla, y las
correcciones se escribieron contra el número: así nunca hay que volver a
tipear la palabra rota, que es donde se cuela un error invisible.

**El control que encontró errores de verdad** fue leer la palabra *en su
frase*. De 24 miradas en contexto, 4 estaban mal:

| Propuesta que sonaba bien | Lo que dice la frase |
| --- | --- |
| התקפה (el ataque) | **התקווה**: «שאז התקווה חזקה» |
| נעמעץ | **נעמען**: «שעמען זיך נעמען צדקה» |
| עצמות | **עצמם**: «להשיגם בכח עצמם» |
| לקודש | **לקדש**: «הבא לקדש עצמו מעט» |

Las cuatro sonaban bien y las cuatro eran falsas. El vocabulario dice que la
palabra **existe**, no que sea **la de esa frase**.

Resultado: 80 palabras en 89 cartas; las rotas pasaron de 142 (157
apariciones) a **62 (65 apariciones)**.

Una de esas 89 tenía traducción, y saltó en `traducciones_desactualizadas()`.
El único cambio del hebreo era el número de carta `ו'תתקכג`, y la traducción
decía **6823** cuando ese número es **6923**: el modelo se había comido la
letra ק, que el OCR había escrito como `κ`. Corregido, y md5 vuelto a anotar.

### 23.5 Lo que se revisó y NO hacía falta tocar

- **Las 161 cartas de menos de 200 caracteres.** No están rotas: 72 son
  extractos de la colección de cartas sueltas, 12 son las notas de editores
  del tomo 12 (ya marcadas como tales en su resumen), y el resto son cartas
  cortas de verdad, con su ב"ה, su fecha, su destinatario y el «. . .» con
  que Igrot Kodesh imprime un extracto.
- **Las 6 de más de 20.000 caracteres.** Son los מכתבים כלליים (las cartas
  generales de Rosh Hashaná y similares), que de verdad son largas. Dos
  abarcan 26 y 30 páginas y traen varios ב"ה adentro, así que probablemente
  tengan material pegado — pero partirlas con una regla automática está muy
  por debajo del 95% que la casa exige, y una partición mal hecha destruye
  una carta. Quedan anotadas, no tocadas.

### 23.6 Dónde quedó el corpus

| | |
| --- | --- |
| Cartas | 13.488 |
| Con fecha gregoriana | 11.880 (88%) |
| Años imposibles (fuera del rango del tomo) | 57, de los cuales 34 no tienen día ni mes |
| Palabras con letras de otros alfabetos | 62 (65 apariciones) |
| Sin resumen · huérfanos · traducciones viejas | 0 · 0 · 0 |
| Pendientes de vectorizar | ~6.470 |

**Lo único que necesita a Ariel sigue siendo el mismo:** igrot.vercel.app/tareas
→ pegar la `CLAVE_DE_TAREAS` → Empezar → dejar la pestaña abierta.

## 24. LOS NÚMEROS DE CARTA, Y LAS ÚLTIMAS PALABRAS ROTAS (27/12, segunda vuelta)

### 24.1 Los números de carta: 1.598 recuperados de la propia serie

Igrot Kodesh numera las cartas **de corrido en toda la colección**, no por
tomo: el tomo 1 va de la 1 a la 168, el 2 de la 169 a la 405, el 26 termina
en la 9.981. Esa numeración es la que permite recuperar lo que el OCR perdió.

**La premisa, medida antes de tocar nada.** Dentro de cada tomo el número
crece siempre con el orden de la carta: **5.999 pares consecutivos, 0 que no
crecen, 0 repetidos**.

Con eso un hueco queda **forzado por aritmética**: si entre la carta número A
y la número B hay k cartas sin número, y `B − A − 1 = k`, esas k cartas son
A+1 … B−1. No hay otra posibilidad; no se adivina nada.

Censo de los 1.840 huecos (4.579 cartas sin número):

| | huecos | cartas |
| --- | --- | --- |
| **Exactos** (B−A−1 = k) → se llenan | 1.067 | **1.782** |
| Sobran números (faltan cartas en el corpus) | 382 | 1.279 |
| Imposibles (más cartas que números) | 363 | 1.197 |
| Al principio de un tomo | 13 | 250 |
| Al final | 15 | 71 |

**La confirmación independiente.** En el libro el número va impreso arriba de
cada carta, y a veces el OCR lo agarró aunque el extractor no lo guardara. Se
escribió `numero_hebreo(n)`, que arma el numeral (`ב'קנב` = 2152, `ה'נח` =
5058), y se validó **contra los 6.539 números que ya estaban guardados:
reproduce 6.448, el 98,6%** (los 91 restantes son ruido del dato guardado: la
palabra «על» tomada por 100, un iud de más por el apóstrofo —`ד'קע` escrito
`דיקע`—).

Aplicada a los 1.782 deducidos:

- **228 cartas arrancan con el numeral deducido, exacto**
- 11 arrancan con el del vecino
- 2 con uno al azar (n−10), que es el nivel de ruido

228 contra 2 de ruido no es casualidad. Y los 11 «contradictorios» se explican
solos: en uno el hueco es de **una** carta entre 7.349 y 7.351 —o sea que
forzosamente es 7.350— y el texto arranca con 7.349, que es el número de la
carta **anterior**, impreso al pie por la maquetación del libro. Igual, por
las dudas, esos 11 huecos enteros quedaron sin llenar.

### 24.2 El error que apareció después, y por qué se deshizo parte

Al controlar contra la **serie global** apareció algo que el control de dentro
del tomo no puede ver: en los tomos 5, 17 y 18 hay tiras enteras de cartas con
números **imposibles**, menores que el máximo del tomo anterior. El tomo 5
arranca con 35, 36, 37… cuando el tomo 4 ya llega a 1215.

La causa es el **millar perdido**: el libro escribe `א'קמב` (1142) y el
extractor guardó `קמב` (142), tirando el `א'`. Son 306 cartas.

Como esas tiras son coherentes entre sí, el método de los huecos las usó de
ancla y dedujo números igual de bajos para **162 cartas**. Esas 162 **se
deshicieron** (número de nuevo en blanco) y las 306 originales quedaron
marcadas con la bandera `millar_perdido_sospechoso`. No se arreglaron porque
el millar exacto no se puede determinar: ninguna trae el numeral completo en
el texto.

Lo mismo pasa en los tomos 27 al 32, que están en los 10.000 y guardaron sólo
el resto. **El tomo 27 sí se arregló**, porque 14 de sus 20 números traen el
prefijo `י'` escrito (`י'א`, `י'ב`, `י'ג`) y los otros 6 están intercalados
entre ellos (`י'ג`, `יד`, `י'ה`): a `יד` sólo le falta el prefijo. Se les sumó
10.000: el tomo pasó a ir de 10.001 a 10.042, que engancha con el 26 (termina
en 9.981). Los tomos 28 al 32 no tienen ni un prefijo escrito, así que no se
tocan.

| | |
| --- | --- |
| Con número (tomos impresos) | 6.031 → **7.629** |
| Sin número | 4.579 → 2.981 |
| Marcadas `numero_deducido_por_la_serie` | 1.598 |
| Marcadas `millar_perdido_sospechoso` | 306 |
| Crece siempre y sin repetidos | 0 violaciones |

### 24.3 Regalo aparte: un detector nuevo de cartas partidas

Los 363 huecos **imposibles** —donde hay más cartas que números disponibles—
no se pueden llenar, pero dicen algo: ahí **sobran registros**. O una carta
quedó partida en dos, o hay material del editor sin número en el medio.

Sacando los tomos 27 al 32 (millar perdido, no cuentan), sobran unos **390
registros**, y se concentran justo donde el otro método —el de las cartas que
no abren con ב"ה— ya había marcado problemas: tomos 14 (53), 19 (36), 5 (33),
13 (33), 15 (29), 16 (29), 18 (23). **Dos métodos independientes señalando los
mismos tomos.**

### 24.4 Las palabras con letras de otros alfabetos: de 142 a 15

Con el método fonético ya entendido (sección 23.4), se leyeron las 62 que
quedaban **en su frase** y se arreglaron 46 más:

```
כגזрן     -> כגרזן      «כגרזן ביד החוצב בו» (como hacha en mano del leñador)
נוϊד      -> נזיד       «נזיד עדשים של לאומיות» (plato de lentejas)
דשתνייר   -> דשתייר     «דשתייר עשירי בדיר» (lo que quedó en el corral)
המиמר     -> המאמר      «וקיצור המאמר»
המקква    -> המקווה     «שצריכה המקווה להעשות»
השωועים   -> השומעים    «שיבינו השומעים גם בשכל אנושי»
שבאλבוס   -> שבאלבום    «שבאלבום זה יראו התפתחות הכפר»
שיבсроניי -> שיבשרוני   «ותקותי שיבשרוני טוב»
פייγγελשטאק -> פייגעלשטאק   (apellido)
```

Más `שכאו"א`, `שבכאו"א`, `והשי"ת`, `זי"ע`, `רמ"ב`, `לאוי"ט` — abreviaturas
donde el alfabeto ajeno se había comido una letra. Y `בруклin`, que tenía
cirílico **y** latín en la misma palabra, quedó `ברוקלין`.

**Quedan 15** (una aparición cada una): pedazos de ídish, un par de numerales
de carta rotos y casos donde ni la frase alcanza.

### 24.5 Dónde quedó el corpus

| | |
| --- | --- |
| Cartas | 13.488 |
| Con número de carta (tomos impresos) | 7.629 de 10.610 |
| Con fecha gregoriana | 11.880 |
| Palabras con letras de otros alfabetos | 15 |
| Sin resumen · huérfanos · traducciones viejas | 0 · 0 · 0 |
| Pendientes de vectorizar | ~6.480 |

## 25. LAS ÚLTIMAS PALABRAS ROTAS: de 169 a 3 (27/12, tercera vuelta)

Quedaban 15 palabras con letras griegas o cirílicas. Se leyeron las 15 **con
150 a 330 caracteres de contexto** —no con 70 como antes— y así salieron 12.
El contexto largo es lo que las resolvió; varias se contestan solas porque la
frase repite la palabra buena unas líneas después.

### Las que la frase resolvió sola

| Rota | Buena | Lo que dice la frase |
| --- | --- | --- |
| `הΰיד` | **הי"ד** | «…שלמדו בהם הנרצחים הי"ד» — el honorífico que va después de nombrar a asesinados |
| `שמיμιהם` | **שמימיהם** | «שמימיהם של אבותינו לא פסקה ישיבה מהם» — la frase de Iomá 28b |
| `מבκριס` | **מבכרים** | «מבכרים את הרווחים של המפלגה על חשבון ההפסד» — prefieren las ganancias del partido |
| `וכשלриמות` | **ובשלימות** | «חלקה נדפס בלקו"ש ח"ז… ובשלימות בחכ"ג» — la fórmula de las notas del editor |
| `בוкових` | **בוויכוחים** | «אין לו להכנס בוויכוחים בזה», y tres palabras antes el texto dice «וכל שקו"ט» |
| `שδתוה` | **שדוחה** | «מצוה שא"א לעשותה ע"י אחרים שדוחה ת"ת» — es la sugiá de Moed Katán, y dos renglones después la carta nombra «הלכות ת"ת לרבנו הזקן» |

`מבכרים` y `שמימיהם` encima dan **exacto letra por letra** con el mapeo ya
conocido (κ=כ, ρ=ר, ι=י, μ=מ, ς=ם).

### Las otras seis

`אפהπייניג`→**אפהענגיג** (14 en el corpus), `אנגסטרעнгנען`→**אנשטרענגען** (7),
`בסעдна`→**בסעדנא** (1, en otra carta), `וכαכלל`→**וכאכלל** (1),
`מδמסביר`→**מדמסביר** (un solo carácter ajeno, δ=ד, que es el mapeo que ya se
usó en 24 palabras de esta misma tanda), y un caso distinto:

`עמмах` no era una palabra mal leída sino **la misma palabra leída dos veces**:
el texto decía «נמצא עמмах עמהם לדבר עמהם». Se borró la copia rota y quedó
«שעדיין נמצא עמהם לדבר עמהם מהקל אל הכבד», que es lo que el renglón dice.

### LAS 3 QUE NO SE TOCAN, y por qué

- `אויבעργעווייטק` — «ווען דאס ניט גוטע שיינט צו האבען די אויבעργעווייטק… מוז
  דאס גוטע נעמען די אויבערהאנט». El **sentido** está claro (tener la ventaja) y
  la lectura más probable es `אויבערגעוויכט`, que coincide en 11 de 13 letras.
  Pero ni `אויבערגעוויכט` ni `געוויכט` ni `אויבערגעוואלט` aparecen **ni una vez**
  en todo el corpus, así que la grafía no se puede confirmar. Saber qué quiere
  decir no alcanza para escribir una palabra: una grafía inventada es un error
  igual que la rota.
- `חпка` — es un **número de carta** dentro de una nota del editor («לעיל ח"ט
  ב'חпка»). El tomo 9 va de la 2623 a la 2964, así que el numeral tiene que
  empezar con ת y no con ח; o sea que hay más de una letra mal. Se buscó la
  carta a la que remite (מו"ה יוסף גולדשטיין, סינסינטי) en el tomo 9 para sacar
  el número de ahí: no aparece.
- `וסκριפ` — «מוסג"פ העתק מכ' הכללי… וסκριפ בתור דרג"ש». No hay lectura que
  cierre.

### Dónde quedó

| | |
| --- | --- |
| Palabras con letras de otros alfabetos | 169 → **3** |
| Apariciones | 212 → 3 |
| Cartas · sin resumen · huérfanos · traducciones viejas | 13.488 · 0 · 0 · 0 |
| Con número de carta (tomos impresos) | 7.629 |
| Pendientes de vectorizar | ~6.480 |

Respaldos de las tres tandas: `respaldo_alfabetos_2026_12_27`, `…_27b` y
`…_27c`. La lista numerada con la corrección de cada una, en
`alfabetos_2026_12_27`.

**Anotado y no tocado:** en la carta de `שדוחה`, el OCR escribe `ת"י` donde el
libro dice `ת"ת` (תלמוד תורה) — dos veces. No se corrigió porque `ת"י` es
también una abreviatura legítima (תרגום יונתן) y un cambio global rompería
otras cartas.

---

## 26. EL BLINDAJE DE LA TRADUCCIÓN, Y LA AUDITORÍA DEL SITIO (31/12)

Ariel pidió: «mejorá la página en todos los aspectos que puedas… y fijate
hacerlo de alguna manera para que siempre la IA traduzca bien las cartas».
Son dos trabajos distintos y salieron los dos.

### 26.1. POR QUÉ LA IA SE EQUIVOCABA CON LAS FECHAS

La raíz del problema no era que el modelo tradujera mal. Era que le
estábamos pidiendo que **descifrara un dato que la base ya tiene**.

Hasta hoy, a Gemini se le mandaba el texto hebreo pelado. El encabezado de
una carta escaneada viene así:

    ב"ה, כ"ז תשרי, תש"ז

donde ese `תש"ז` es un `תשי"ז` al que el escáner le comió el iud. El modelo
leía lo que estaba escrito —5707— y lo ponía en la traducción. Hacía bien su
trabajo: el original decía eso. Pero la ficha de esa carta dice 5717, porque
el 27/12 arreglamos justamente esos años mirando el tomo.

O sea: la base ya sabía la fecha buena y no se la estábamos diciendo.

**El arreglo** (`app/lib/servicios.js`): ahora, antes del texto y antes de
las reglas, el pedido lleva los datos ciertos:

    LA FECHA DE ESTA CARTA YA ESTÁ VERIFICADA: 6 de Jeshvan de 5715 (1954-11-02).
    Si el encabezado del original está roto por el OCR, usá ESTA fecha,
    no la que te parezca leer.
    NÚMERO DE CARTA: 2847.

Para eso hizo falta una función nueva, `datosDeLaCarta`, que trae el texto
**y** la fecha y el número (antes `textoDeLaCarta` traía sólo el texto). Los
datos sólo van en el tramo 1, que es donde está el encabezado.

### 26.2. EL CONTROL QUE REVISA LO QUE VOLVIÓ

Decirle al modelo la fecha no alcanza: hay que comprobar que la usó. Eso lo
hace `revisarTraduccion`, que mira los primeros 220 caracteres del tramo 1 y
compara contra la ficha tres cosas: el mes, el año hebreo y el año
gregoriano. Si no coinciden, **se le vuelve a pedir una sola vez**, con el
reclamo adentro del pedido:

    IMPORTANTE: la respuesta anterior puso el mes «Av» y la fecha verificada
    dice «Jeshvan». Corregilo.

Si la segunda tampoco coincide, se guarda igual —una traducción imperfecta es
mejor que ninguna— pero vuelve con una lista de `avisos`, y entonces:

- el servidor lo escribe en el registro (`console.warn`), y
- **la página le avisa a la persona**, arriba del texto traducido, en un
  recuadro: «Ojo con la fecha del encabezado… Para citarla, usá la fecha de
  la ficha».

Esto último es lo que más importa: el que lee ya no puede citar una fecha
inventada sin enterarse.

Tres detalles que costaron:

- El reintento no se disparaba en las pruebas, porque el presupuesto de
  tiempo del banco de pruebas es de 4 segundos y yo exigía 5 libres. Bajado a
  3, y agregada la variable `mejor`, que guarda la primera respuesta por si
  el reintento se queda sin tiempo: así nunca se pierde una traducción.
- Adentro de `pedir` había un `const datos = await r.json()` que tapaba el
  parámetro `datos`. Error en vivo: «Cannot access 'datos' before
  initialization». Renombrado a `respuesta`.
- Adar, Adar I y Adar II no se marcan entre sí, y el año gregoriano se
  compara con un año de tolerancia, porque el hebreo cruza el 1° de enero.

### 26.3. EL GLOSARIO DE ABREVIATURAS

Aparte de la fecha, hay 29 abreviaturas que el modelo venía traduciendo mal
de forma repetida, y las elegí mirando traducciones reales, no inventando una
lista. Las peores:

| abreviatura | lo que ponía | lo que es |
|---|---|---|
| `ס'` | «secesión» (11 veces) | ספר, libro |
| `הוו"ח` | «taro de Jasidut» | el honorífico והוותיק וחסיד |
| `המל"ח` | «MALAJ» | מחנה ישראל (una organización) |
| `שו"ת` | «Respetam» | שאלות ותשובות, preguntas y respuestas |
| `פ"נ` | «Penei Neshamá» | פדיון נפש |
| `אדמו"ר` | «el Admón» | el Rebe |

Van al final del pedido, como tabla, y sólo las que de verdad fallaron.

### 26.4. LAS TRADUCCIONES QUE YA ESTABAN HECHAS

Corrí el control nuevo en SQL contra las 26 traducciones de tramo 1 que hay
guardadas. Marcó 6. Las leí una por una contra el hebreo:

- **4 eran falsas alarmas mías.** Mi expresión buscaba el mes «av» sin
  frontera al final, y enganchaba «**Av**ec», «**av**iso», «**av**rej». Una
  quinta marcó «Jeshván» porque la palabra aparecía en el CUERPO de la carta
  («su carta del 20 de Jeshván»), no en el encabezado.
- **2 eran errores de verdad**, y los dos del mismo tipo: traducciones hechas
  ANTES de que arregláramos los años, que quedaron con el año viejo. `::00041`
  decía 5707 (ficha: 5717) y `::00263` decía 5701 (ficha: 5711). Corregidas.
- **1 era un error de la BASE, no de la traducción**, y esto es lo mejor que
  pasó hoy: ver 26.5.

### 26.5. EL DÍA DE LA SEMANA LEÍDO COMO DÍA DEL MES

La traducción de `::00020` decía «miércoles 16 de Iyar» y la ficha decía
«4 de Iyar». Fui al hebreo:

    ב"ה, די ט"ז אייר, התרייץ

Eso es `יום ד' ט"ז אייר`: **miércoles** (cuarto día de la semana), 16 de
Iyar. El `ד'` es el día de la SEMANA. El que leyó la fecha se quedó con el
primer número que encontró y puso 4. La traducción estaba bien y la ficha
estaba mal, 12 días corrida.

Buscado el patrón en las 7.362 cartas —día ≤ 7 y un segundo numeral con
comillas en el encabezado— salieron 11 candidatas. Leídas a mano: **6 estaban
mal** y 5 eran correctas (`ז' בטבת` sí es «7 de Tevet»). Arregladas las 6, más
una séptima (`יום ב' ב' לחדש תמוז`, que decía 3), con la fecha gregoriana
recalculada y respaldo en `respaldo_dia_de_semana_2026_12_31`.

La familia ancha —cualquier encabezado con la palabra `יום`— son 80 cartas.
Leí 13 y sólo 2 estaban mal: **ahí el patrón no alcanza** para escribir sin
mirar, así que quedan 78 sin revisar y la consulta para encontrarlas está
anotada en `sql/arreglos_del_31_12.sql`. Regla de la casa: si no hay 95% de
certeza, no se escribe.

### 26.6. EL APÓSTROFO, OTRA VEZ, PERO EN LAS COLUMNAS QUE SE VEN

El arreglo del 25/12 (שיי → שי') se había aplicado **sólo a `cartas.texto`**.
Medido hoy, seguían rotos: **778 destinatarios**, 37 encabezados, 37
fecha_hebrea_texto y 1 resumen. Son justamente los campos que la página
muestra en la ficha, o sea lo primero que se ve.

La prueba de que es el escáner y no una variante de escritura: los 778 están
todos en tomos impresos y hay **0 en las cartas sueltas**, que vienen de
texto digital; y 2.507 destinatarios ya traían la forma buena. Aplicado el
mismo arreglo a las 4 columnas: 791 filas, 0 formas rotas restantes.

También quedaban 12 destinatarios con letras árabes sueltas (el arreglo de
árabe anterior, otra vez, había sido sólo sobre `texto`). Arreglados 10,
reemplazando sólo el token afectado y eligiendo cada palabra por conteo en el
corpus (`גזע תרשישים` 16 veces contra `גזר` 1). Los 2 que quedan no tienen
arreglo: les falta texto, no una letra.

### 26.7. LA AUDITORÍA DEL SITIO PUBLICADO

Corrido con navegador de verdad (Playwright + axe-core) en escritorio y
celular, claro y oscuro, y a 320 píxeles de ancho.

**Lo que ya estaba bien** (y conviene no romper): consola limpia, cero fallos
de red, sin barra horizontal ni a 320 px, cero desbordes, ningún botón más
chico que el dedo, `lang="es"`, cero imágenes sin alt, cero botones sin
nombre, cero campos sin etiqueta, el enlace «Saltar a los resultados», el
respeto por `prefers-reduced-motion`, los estilos de impresión, j/k para
moverse con el teclado, las etiquetas de redes completas, `/tareas` ya con
noindex, `/api/*` con `no-store`, y cabeceras fuertes (CSP, HSTS a dos años,
COOP/CORP). Peso total 487 KB.

**Lo que estaba mal, y se arregló:**

1. **El buscador no estaba dentro de ninguna región.** axe lo marcaba. Para
   quien usa lector de pantalla, la caja de buscar —lo único que hay que usar
   en esta página— no se podía encontrar saltando de región en región. Ahora
   el formulario es `role="search"` con nombre.
2. **La búsqueda no anunciaba nada.** Como la página no se recarga, el lector
   no se enteraba de nada: ni «buscando», ni «463 cartas», ni «no se encontró
   ninguna». Ahora hay un párrafo invisible con `role="status"` que dice los
   cuatro estados. Está SIEMPRE dibujado, porque una región viva que aparece
   junto con su contenido no se anuncia.
3. **No había robots.txt.** El mapa del sitio existía y nadie lo anunciaba, y
   `/tareas` y `/api` quedaban abiertos al rastreo. Nuevo `app/robots.js`.
4. **La página de «no está» era la de fábrica**, en inglés y sin salida.
   Nuevo `app/not-found.js`, en castellano y con enlace al buscador.

### 26.8. EL BANCO DE PRUEBAS

340 → **376 pruebas, todas en verde**. Dos archivos nuevos:

- `pruebas/traduccion_contra_la_base.test.mjs` (22): que los datos ciertos
  viajen en el pedido, que el control marque EL CASO REAL («18 de Iyar, 5718»
  contra 6 de Jeshván de 5715), que la ruta reclame una sola vez, que una
  carta sin fecha no reclame, y que el cableado siga puesto.
- `pruebas/pagina_accesible.test.mjs` (14): las cuatro cosas de arriba. Son
  pruebas de lectura del código, porque lo que hay que evitar es que alguien
  saque un atributo «que no se ve» justamente porque no se ve.

---

## 27. EL INICIO APARTE, Y EL MURO DE SUSCRIPCIÓN (31/12, segunda vuelta)

Dos pedidos de Ariel en el mismo día: que el sitio tenga una portada que se
quede en su lugar, y que haya que pagar para entrar.

### 27.1. EL INICIO Y LOS RESULTADOS, SEPARADOS

**El problema, que no era técnico sino de uso.** Había UNA sola página: `/`
era la portada y también los resultados, y la búsqueda se escribía encima
(`/?q=…&carta=…`). Como el navegador recuerda la última dirección visitada,
escribir «igrot» en la barra devolvía la última búsqueda con su carta
abierta. Para empezar de cero había que borrar la dirección a mano.

**Ahora** el inicio vive en `/` y los resultados en `/buscar?…`. Es el mismo
componente (`app/buscador.js`, que era el `app/page.js` de antes) con una
bandera `inicio`; dos archivos de tres líneas lo montan en cada dirección. Se
hizo así y no con dos portadas porque dos portadas en paralelo se separan
solas: alguien arregla una y se olvida de la otra.

**Los enlaces viejos no se rompen.** Los `/?q=…` que están en chats y
favoritos de otra gente desde hace meses siguen andando: el inicio los manda
a `/buscar` con todo lo que traían, con `replace` y no `push` para que el
botón «atrás» no los devuelva al enlace viejo y los deje rebotando.

**El camino de vuelta.** En los resultados, el título del sitio es un enlace
a `/` —que es lo que la gente intenta sola— y además hay un botón «Inicio»
al lado del interruptor de tema, para quien no lo intenta.

**Dos cosas que aparecieron verificándolo en el navegador y se arreglaron:**

1. El enlace de «Copiar cita» armaba `?carta=<id>` a mano y **tiraba la
   búsqueda**. La página de resultados necesita la búsqueda para tener algo
   que mostrar, así que ese enlace le abría al que lo recibía una portada
   vacía: el enlace para citar una carta no servía para citar nada. Ahora
   copia la dirección que ya está en la barra, que trae todo.
2. Entre que la página se ve y que termina de despertarse pasa casi un
   segundo, y en ese rato apretar Enter mandaba el formulario como lo manda
   el navegador de toda la vida: a ningún lado. **La búsqueda se perdía.** Se
   le puso `action="/buscar"`, `method="get"` y `name="q"` a la caja, así el
   envío crudo cae justo donde tiene que caer. Ahora el buscador anda aunque
   el javascript no haya cargado.

`/buscar` lleva `noindex` (cada dirección se arma con lo que escribe un
visitante: son infinitas y todas parecidas, y eso arrastra para abajo a la
portada) pero `follow: true`, y NO se bloquea en robots.txt, porque si se
bloqueara el rastreo Google no podría leer el `noindex`.

### 27.2. EL MURO: HAY QUE PAGAR PARA ENTRAR

Ariel eligió: Mercado Pago, suscripción mensual, todo cerrado. Antes de
armarlo se le dijo por escrito que el texto de las Igrot Kodesh lo publica
Kehot y que cobrar por el acceso es distinto a tenerlo abierto; eligió
seguir igual.

**LO MÁS IMPORTANTE DE TODO ESTO: se sube APAGADO.** Mientras la variable
`EXIGIR_SUSCRIPCION` no valga `si`, la puerta deja pasar a todo el mundo y el
sitio funciona exactamente como antes. Verificado con el sitio compilado y
corriendo: sin la variable, `/` da 200, `/buscar` da 200 y `/api/buscar`
llega a la base. Un cambio de esta clase que se sube y cierra el sitio en el
mismo segundo no se puede probar: o anda, o te quedaste afuera vos también.

**Las piezas:**

| Archivo | Qué hace |
|---|---|
| `app/lib/cuentas.js` | Sesiones: pedir el código, canjearlo, renovar, galletitas |
| `app/lib/puerta.js` | `laPuerta(pedido)`: la única función que decide quién pasa |
| `app/lib/suscripciones.js` | Mercado Pago: abrir la suscripción, leerla, validar la firma |
| `middleware.js` | La cortina: manda a `/entrar` a quien no tiene sesión |
| `app/entrar/` | La pantalla: correo → código → suscripción |
| `app/api/entrada/*` | Pedir el código, canjearlo, salir, preguntar quién soy |
| `app/api/suscripcion` | Abre el pago y devuelve adónde ir |
| `app/api/suscripcion/aviso` | El aviso de Mercado Pago |
| `sql/cuentas_y_suscripciones.sql` | La tabla y la única función que la escribe |

**LA PUERTA ESTÁ EN EL SERVIDOR, NO EN LA PANTALLA.** Esconder el buscador
con javascript no cierra nada: cualquiera abre la consola y le pega directo a
`/api/buscar`. Las cuatro rutas que dan cartas (`buscar`, `carta`, `facetas`,
`traducir`) llaman a `laPuerta` como primera línea, antes de tocar la base y
antes de gastarle una llamada a Gemini a nadie. El middleware es la cortina,
no la cerradura: sin él, quien no entró vería una pantalla de búsqueda que no
le funciona y no entendería por qué.

**Un detalle que podría haber dejado un agujero:** `/api/facetas` estaba
declarada `revalidate = 60`. Una respuesta cacheada por Next **no vuelve a
ejecutar el control**: se le serviría igual a quien no pasó la puerta, y eso
deja ver los temas, los tomos y el tamaño del corpus sin pagar. Es la misma
trampa del caché de la base del 25/12. Se le sacó el `revalidate`.

**Dos puertas distintas, y la diferencia importa:** 401 es «no hay sesión» y
402 es «hay sesión pero no está paga». Un 403 para los dos casos obligaría a
la página a adivinar, y mandar a pagar a alguien que lo único que tiene es la
sesión vencida es la peor manera de perder a alguien que ya estaba pagando.

**Sin contraseñas.** Se entra con un código de seis dígitos que llega por
correo. Las llaves de la sesión viven en galletitas `httpOnly`, que el
javascript no puede leer: en `localStorage` cualquier script que se cuele se
las lleva.

**El camino de Mercado Pago que se eligió, y por qué.** Tienen dos: con plan
y sin plan. Con plan la documentación exige `card_token_id`, o sea tokenizar
la tarjeta nosotros —meter el formulario de la tarjeta DENTRO del sitio— y
además el plan tiene un solo `external_reference` para todos, así que cuando
llegara el aviso del cobro no habría manera de saber de quién es. Sin plan,
con `status: "pending"`, se crea una suscripción por persona con SU
referencia y Mercado Pago devuelve el `init_point` de su propia pantalla de
pago. **Los datos de la tarjeta no tocan este servidor en ningún momento.**

**LA FIRMA DEL AVISO es lo único que separa un cobro real de un POST
inventado**, porque esa dirección es pública. La plantilla sale de la
documentación de Mercado Pago, leída para esto y no de memoria:

    id:[data.id_url];request-id:[x-request-id_header];ts:[ts_header];

con el `data.id` sacado de la DIRECCIÓN (no del cuerpo), en minúscula, las
partes que no lleguen sacadas de la plantilla, HMAC-SHA256 en hexadecimal con
la firma secreta, y la comparación **en tiempo constante**: comparar con `===`
termina apenas encuentra una diferencia, así que cuánto tarda en decir que no
cuenta cuántos caracteres acertó, y con suficientes intentos se adivina la
firma de a un carácter por vez.

**Y NI CON LA FIRMA BUENA SE LE CREE AL AVISO.** La firma prueba que el
mensaje salió de Mercado Pago, no que lo que cuenta siga siendo cierto:
reintentan el mismo aviso cada quince minutos durante horas, así que uno
viejo puede llegar mucho después de que la persona se dio de baja. El aviso
sólo dice QUÉ MIRAR; el estado se lee siempre preguntándole a Mercado Pago.

**Dónde cae la duda.** Si Supabase no contesta o la tabla no se puede leer,
la puerta **no se abre**: una puerta que se abre sola cuando se cae el
portero no es una puerta. Y cualquier estado de Mercado Pago que no sea
`authorized` —incluso uno que inventen mañana— cuenta como «no al día».

**La salida de emergencia:** la variable `ENTRAN_SIEMPRE` (correos separados
por coma) deja entrar sin mirar la tabla. Va en Vercel y no en la base porque
es la única manera de que, si la base se cae o la tabla se borra por error,
el dueño pueda entrar a arreglarla.

**El banco de pruebas pasó de 404 a 451.** `pruebas/la_puerta.test.mjs` (47)
es el archivo más importante del banco: un error en la búsqueda se ve, uno en
la puerta no. Si queda abierta, el sitio funciona perfecto y entran todos
gratis; si queda cerrada de más, alguien que pagó escribe enojado una semana
después. Las dos fallas son silenciosas y las dos cuestan plata. Se prueba el
camino completo contra los servidores de mentira —a los que hubo que
enseñarles a contestar `/auth/v1/*`— y no un simulacro de la puerta.

**Un error propio que casi pasa:** `señalConTiempo` devuelve la señal sola, no
un objeto `{señal, listo}`. Escrito mal, TODA llamada a Supabase Auth tiraba
una excepción y la puerta contestaba 503 siempre. Lo encontraron los tests al
primer intento, que es exactamente para lo que están.

---

## 28. LAS 79 QUE HABÍAN QUEDADO SIN LEER (31/12, tercera vuelta)

En la sección 26 quedó anotado que el patrón del «día de la semana leído como
día del mes» tenía una familia ancha de 79 cartas que **no se podía escribir a
ciegas**: de 13 leídas al voleo, sólo 2 estaban mal. La regla de la casa dice
que entonces hay que leerlas a mano. Se leyeron **las 79**.

**21 tocadas, 58 que estaban bien.** Y las 58 lo estaban por motivos que
conviene conocer, porque son exactamente los que hacen fallar a un detector:

- `יום ו' לחדש אלול` **no** es «viernes»: es «el día 6 del mes de Elul». La
  misma letra es día de la semana o día del mes según la frase que la rodea.
- `יום ג' ב' שבט` sí trae los dos: martes, 2 de Shevat. El bueno es el segundo.
- `א' דר"ח אדר` es día 1 por la convención de la casa (sección 23).
- Y en varias, la palabra `יום` aparece en el **cuerpo** de la carta —«su carta
  del martes»— y no en el encabezado.

**Lo que se corrigió:**

| | |
|---|---|
| 10 cartas | el día estaba escrito y era otro (`יום ב' ט"ז לחדש תמוז` → 16, no 2) |
| 2 cartas | el mes también estaba mal |
| 10 cartas | el encabezado **no trae ningún día del mes**: sólo el día de la semana y la parashá |

**La confirmación más linda, por un camino independiente.** Cuatro de las diez
se fechan por festividad: «2º día de Janucá», «2º día de Shavuot» (tres veces),
«2º día de Rosh Hashaná». Al recalcular la fecha gregoriana con el día leído,
las cuatro caen **exactamente** sobre esa festividad: Janucá el 14/12/1971,
Shavuot el 17/5/1975, el 20/5/1972 y el 3/6/1968, Rosh Hashaná el 16/9/1966. Si
una lectura hubiera estado mal, la fecha habría caído en cualquier otro lado.

Lo mismo con el mes: una carta decía `אור ליום א' דר"ח אדר הסמוך לניסן, ה'תשכ"ה`
y la base tenía el mes en **Nisán**. «El Adar pegado a Nisán» es la fórmula que
se usa para desambiguar en año bisiesto, y 5725 es bisiesto (verificado con
`heb_bisiesto`): es **Adar II**. La fecha pasó del 3/4/1965 al 5/3/1965, que es
Rosh Jodesh de Adar II — Purim de ese año cayó catorce días después, el 18/3.

**A las 10 sin día se les puso el día en blanco, y con él la fecha.** El mes y
el año se conservan. Es la misma decisión del 25/12 con las 1.411 cartas sin
año: **no se le inventa un día a una carta.** Una fecha equivocada que se
muestra como exacta es peor que una que falta, porque la falta se ve y el error
no: alguien la cita, y queda citada mal para siempre.

**7 quedaron sin tocar** y está escrito por qué: tres tienen el numeral roto por
el OCR (`יום א' + שבט`), dos no tienen encabezado, y dos traen un día que no
coincide con nada del encabezado y habría que rastrear de dónde salió.

### Hallazgo de paso: 17 cartas con fecha y sin día, y están bien

Controlando apareció algo que a primera vista parece imposible: 17 cartas con
`fecha_gregoriana` y `dia_hebreo` en blanco. Se leyeron las 17 y **todas** dicen
`ערב ראש השנה`. El ingestor calculó bien la fecha —la víspera de Rosh Hashaná— y
dejó el día vacío porque el encabezado no trae ningún numeral.

**No hay que «arreglarlas».** El mes guardado es Tishrei, porque así se nombra
el año que empieza, pero la víspera de Rosh Hashaná es el **29 de Elul del año
anterior**. Poner `dia_hebreo = 29` con el mes en Tishrei haría que el conversor
devuelva una fecha un mes más tarde y rompería las 17 fechas, que hoy están
bien. Queda anotado para que a nadie se le ocurra completarlas.

Respaldos en `respaldo_yom_2026_12_31` (las 21 como estaban) y la lista
numerada de las 79 en `revisar_yom_2026_12_31`. El procedimiento y el deshacer,
en `sql/dia_de_semana_segunda_vuelta.sql`.

---

## 29. EL DÍA QUE SE CERRÓ LA PUERTA DE SERVICIO (31/12, tarde)

Tres cosas, y las tres salieron de leer código viejo con ojos nuevos.

### 29.1 El muro de pago tenía una puerta de servicio abierta

`sql/cerrar_las_funciones_de_escritura.sql` se escribió el 25/12 y listaba
**tres** funciones `security definer` a las que había que quitarles el permiso
de ejecución. `anotar_suscripcion` nació después, el 31/12 a la mañana, junto
con el muro — así que nunca entró en esa lista.

Esa función es **la que decide quién puede entrar al sitio** cuando el cobro
esté prendido. Mientras `anon` pudiera ejecutarla, alguien con la clave
pública podía marcarse a sí mismo —o a cualquiera— como suscripto al día, sin
pasar por Mercado Pago. El muro se habría subido con una puerta de servicio
abierta desde el primer día.

Ahora son cuatro y no tres.

### 29.2 El permiso no venía de `anon`: venía de `PUBLIC`

Al correr la revocación, el control final falló: tres de las cuatro funciones
seguían abiertas. El motivo es una trampa clásica de Postgres y conviene que
quede escrita: **`CREATE FUNCTION` le da `EXECUTE` a `PUBLIC` por defecto**.
Revocarle a `anon` y a `authenticated` no sirve de nada mientras `PUBLIC` lo
tenga, porque lo heredan igual.

```
anotar_suscripcion        =X/postgres | anon=X | authenticated=X | ...
                          ↑ eso es PUBLIC
```

El orden correcto, y el que quedó en el archivo:

1. `grant execute ... to service_role` — explícito, porque revocarle a
   `PUBLIC` también se lo sacaría a `service_role` si sólo lo tenía por ahí;
2. `revoke execute ... from public, anon, authenticated`.

Comprobado después, función por función: `anon` no, `authenticated` no,
`service_role` sí.

### 29.3 Y antes de cerrar, la prueba que no se puede saltear

`SUPABASE_KEY_ESCRITURA` quedó puesta en Vercel con la clave secreta de
Supabase (de Supabase a Vercel por el portapapeles, sin pasar por ningún
lado). **Antes** de revocar nada se tradujo una carta al francés y se verificó
en la base que la fila se hubiera guardado. **Después** de revocar se tradujo
la misma al portugués y se verificó otra vez. Las dos se guardaron: el sitio
escribe con la clave fuerte y `anon` ya no puede.

El orden importa. Revocar primero y probar después deja el sitio sin poder
guardar nada y sin saber por qué.

---

## 30. EL AGUJERO DEL BLINDAJE: la fecha a medias (31/12, tarde)

Esto apareció de casualidad, traduciendo una carta para probar otra cosa.

`datosParaElPedido` —el blindaje que le pasa al modelo la fecha ya verificada—
era **todo o nada**: exigía día, mes **y** año. Si faltaba uno solo de los
tres, no decía **nada**, y el modelo traducía como si la base no supiera nada.

Son **376 cartas** con el día o el mes comprobados que traducían a ciegas.

### Cómo se vio

La carta `igrot_1 ...::00004` dice en el encabezado `כ"ח טבת תרפ"ט` —28 de
Tevet— y en la base tiene **día 28 y mes Tevet, con el año en blanco**.

| idioma | qué salió | |
|---|---|---|
| francés | «28 Tevet 5689» | bien |
| portugués | «25 de Tevet» | **mal** |

El mismo texto, el mismo pedido, dos resultados. El modelo leyó mal el numeral
hebreo —en hebreo el día va con letras, y `כ"ח` mal leído es otro número sin
que nada se vea roto— y **no tenía con qué contrastarlo**. La base sabía que
era 28. Nadie se lo dijo.

### Y los controles no lo cazaron

`revisarTraduccion` comparaba mes, año hebreo y año gregoriano. **No comparaba
el día del mes**, que es justo lo más fácil de leer mal. Los tres controles
pasaron, porque el mes y el año estaban bien.

### Los dos arreglos

**Uno.** El aviso se arma con las partes que haya, y además **nombra lo que no
está verificado**, para que el silencio sobre el año no se lea como permiso
para inventarlo:

> DE LA FECHA DE ESTA CARTA YA ESTÁ VERIFICADO: el día es 28, el mes es Tevet.
> Usá eso aunque el encabezado del original se lea distinto… el año no está
> verificado: copialo tal como esté escrito, y si no se entiende dejalo en
> hebreo entre corchetes en vez de deducirlo.

**Dos.** Control del día: se busca un número de una o dos cifras pegado antes
del nombre del mes, con lo que haya en el medio en cada idioma («28 de Tevet»,
«le 28 Tevet», «28. Tevet»). Un año de cuatro cifras no entra, así que 5689 no
se confunde nunca con un día.

### Verificado en vivo

Borrada la traducción mala y repetida: salió **«28 de Tevete»**, y el año que
no pudo leer lo dejó en hebreo entre corchetes `[טרפ"]` en vez de inventarlo.
11 pruebas nuevas, banco en **473**.

### La trampa al probar, para la próxima

`/api/traducir` **devuelve la traducción guardada si ya existe**
(`deLaBase: true`) sin llamar a Gemini. Probando un cambio del pedido se
recibe la vieja, idéntica, y parece que el código nuevo no corre. Hay que
**borrar la fila primero**. Me costó un rato creer que el arreglo funcionaba.

### De paso: no hay traducciones cortadas

Sumando todos los tramos contra el largo del hebreo: el castellano sale 1,76
veces más largo (lo normal), el francés 2,19 y el portugués 2,17. **Cero**
por debajo del umbral. El primer intento del detector marcó dos, pero
comparaba el tramo 1 contra la carta entera — era el detector el que estaba
mal, no las traducciones.

---

## 31. ENTRAR CON GOOGLE, ANDANDO DE VERDAD (31/12, tarde)

El muro necesitaba una manera de que entrara gente que no fuera Ariel. El
correo de fábrica de Supabase manda **2 por hora y sólo a la casilla del
dueño**, así que la salida era Google. Hoy quedó completo y comprobado.

### Lo que se hizo

1. Proyecto **«Igrot Kodesh»** (`igrot-kodesh`) en Google Cloud, nuevo, para
   no tocar la configuración del proyecto del curso de historia.
2. Pantalla de consentimiento: nombre, correo de asistencia, **usuarios
   externos**, correo de contacto.
3. Cliente OAuth **«Igrot Kodesh - entrar con Google»**, tipo aplicación web,
   con la URI `https://dsolvmsqnigirwgzpkhn.supabase.co/auth/v1/callback`.
4. ID y secreto pegados en **Supabase → Authentication → Providers → Google**,
   que quedó **ENABLED**.
5. **App publicada: «En producción».** Sin este paso sólo entran las cuentas
   agregadas a mano como «de prueba», y el muro se habría prendido dejando
   afuera a todo el mundo.

**Verificado en vivo:** `/api/entrada/google` lleva a la pantalla real de
Google, con `scope=email+profile` y la dirección de vuelta correcta. Si el ID
de cliente estuviera mal, Google contestaría `Error 401: invalid_client`.

### Dos trampas, anotadas para la próxima

**La pestaña vieja.** Ariel tildó la casilla del acuerdo y apretó Crear, pero
no se guardó: la pestaña llevaba horas abierta y el botón no hizo nada. La
pantalla seguía diciendo «Aún no se configuró Google Auth Platform». Hubo que
rearmar el formulario en una pestaña nueva. **Si algo del panel de Google no
responde, lo primero es abrir una pestaña limpia.**

**El dominio que no se borra.** Google agrega solo `…supabase.co` a los
dominios autorizados, por la URI de redirección. Al cargar `igrot.vercel.app`
se pisó, y hubo que devolverlo: **van los dos**.

### Por qué no hace falta verificación

Dos dominios, sin logotipo y con permisos básicos (email y perfil). Subir un
logotipo obligaría a mandar la app a verificar, que tarda semanas.

---

## 32. LAS DOS PÁGINAS LEGALES (31/12)

Para publicar la app, Google exige una política de privacidad y unas
condiciones **públicas**. No existían. Se escribieron: `app/privacidad` y
`app/terminos`.

Pero el trámite es la excusa, no el motivo. Desde que el sitio guarda correos
y cobra, hay datos de otras personas adentro, y la gente tiene derecho a saber
qué se guarda antes de contratar nada.

### La regla para mantenerlas

**No se escribe ahí nada que no sea verdad en el código.** Cada afirmación se
puede ir a verificar: las galletitas en `app/lib/cuentas.js`, la tabla de
suscripciones en `sql/cuentas_y_suscripciones.sql`, y que no haya ningún
rastreador se comprueba buscando «analytics» en `app/` y no encontrando nada
(se comprobó: cero).

Si algún día se agrega algo que toque datos de la gente, **se cambian esas
páginas en el mismo cambio**. Una política vieja es peor que ninguna, porque
afirma cosas que ya no son ciertas.

### Lo más frágil, y por eso tiene pruebas

Las dos están en la lista `ABIERTAS` del `middleware.js`. Si alguien las saca
de ahí limpiando, el día que se prenda el cobro **Google deja de poder leer la
política y el «entrar con Google» se cae solo**: sin error, sin aviso, y sin
que nadie lo relacione con esto. Lo cuidan 15 pruebas en
`pruebas/paginas_legales.test.mjs`, y el porqué quedó escrito al lado del
código.

Y sacando el trámite: una condición de servicio que hay que pagar para leer no
es una condición, es una trampa.

---

## 33. LA CUOTA DEL MANTENIMIENTO, SEPARADA (31/12)

Hasta hoy, vectorizar el corpus comía **la misma cuota de Gemini que las
búsquedas de los visitantes**: mientras corría el mantenimiento, el sitio se
quedaba sin búsqueda por significado.

Se creó una segunda clave en AI Studio, **«Igrot mantenimiento»**, dentro del
proyecto `igrot-kodesh` —que al ser otro proyecto tiene **su propia cuota
gratuita**— y se puso en Vercel como `GEMINI_API_KEY_TAREAS`, que es la que ya
leía `app/lib/guardias.js`. Los dos trabajos dejaron de pelearse el plato.

### De paso, el estado real de los vectores

**Cero cartas sin vector.** Lo que queda son **5.165 vectores viejos** (texto
corregido después, o calculados con otro modelo y en otro espacio), 1.761
resúmenes sin vector y 2.082 resúmenes cambiados. Unas tres horas.

**Y una trampa que costó entender:** Chrome **duerme la pestaña de `/tareas`**
cuando queda en segundo plano, y la vectorización se frena sin avisar. Pasó
hoy a las 552 cartas. No se pierde nada —sigue desde donde iba— pero hay que
dejar la pestaña a la vista o volver a apretar «Empezar» cada tanto.

---

## 34. LOS 116 DESTINATARIOS LARGUÍSIMOS: NO ERAN UN DEFECTO (31/12)

Estaba anotado desde hace días como pendiente: «116 destinatarios de más de
90 caracteres (cadenas de honoríficos)». Se leyeron.

**No hay nada que arreglar en los datos.** Son largos porque la carta
realmente va dirigida a mucha gente:

| | |
|---|---|
| 25 | listas de varios destinatarios, con dos o más comas |
| 20 | colectivos: «a todos los participantes del farbrenguen de Iud-Tes Kislev…» |
| 30 | cadenas de títulos honoríficos delante del nombre |

Ejemplos reales: una carta a **siete alumnos de la ieshivá de Pittsburgh,
nombrados uno por uno**; otra a «todos los participantes y participantas del
farbrenguen de Iud-Tes Kislev… en Kfar Jabad»; y una de 198 caracteres que
termina en `מוהר"ר מאיר שליט"א אביחצירא רב ראשי דק"ק ארפוד`.

### Por qué recortarlos habría sido un error

En una cadena de honoríficos **el nombre va al final**. Cortar el campo por
los primeros 90 caracteres habría dejado los títulos y **se habría comido a
la persona**. Y en las listas habría borrado destinatarios enteros.

Es exactamente la clase de «limpieza» que la regla del 95% existe para
frenar: el detector encontró 116 casos reales, pero lo que encontró no era un
error.

### Lo que sí era un problema, y se arregló

Ese campo va **adentro del `<h2>`** de cada tarjeta de resultado. Un título de
198 caracteres ocupa seis renglones y tapa las tarjetas de al lado.

Se corta **en la pantalla, con CSS** (`-webkit-line-clamp: 3`), no en los
datos. El texto completo sigue en la página: los lectores de pantalla lo leen
entero, el buscador del navegador lo encuentra, y copiar y pegar lo trae todo.

El porqué quedó escrito al lado del CSS y lo cuidan 3 pruebas, para que a
nadie se le ocurra «arreglarlo» en la base.

---

## 35. ESTADO DEL CORPUS AL CERRAR EL 31/12

Medido, no estimado:

| | |
|---|---|
| 13.488 | cartas |
| **0** | sin resumen en castellano |
| **0** | sin texto |
| **0** | sin vector |
| **0** | traducciones desactualizadas |
| 12 | sin temas (son las notas de editores, a propósito) |
| 42 | traducciones guardadas |
| 1.395 | sin año gregoriano |
| 5.351 | sin número de carta |

**Los dos últimos no son deuda, son una decisión.** No se les inventa ni la
fecha ni el número: una carta sin fecha se nota, una con fecha inventada no.

---

## 36. La auditoría de accesibilidad con axe-core (31/12/2026)

Hasta hoy la accesibilidad se revisaba leyendo el código y con las pruebas de
`pruebas/pagina_accesible.test.mjs`, que miran el texto de los archivos. Eso
alcanza para lo que uno ya sabe que tiene que mirar, y no alcanza para lo que
no. Así que esta vez se midió el sitio **andando**, con la herramienta que usa
todo el mundo para esto: **axe-core**, la misma que está detrás de las
extensiones de accesibilidad de Chrome.

### Cómo se hizo

Se levantó un navegador de verdad (Playwright + Chromium), se cargó cada página
del sitio en vivo, se le inyectó axe-core y se le pidió el informe. Seis
páginas: la portada, una búsqueda con resultados, la pantalla de entrada,
privacidad, términos y la de «no existe».

### Lo que apareció

**1. El enlace de salto no llevaba a ningún lado (en 4 de las 6 páginas).**

Arriba de todo, invisible hasta que apretás Tab, hay un enlace que dice «Saltar
al contenido». Es para quien navega con el teclado: en vez de pasar por todo el
encabezado tecla por tecla, aprieta Tab una vez, Enter, y cae en el contenido.

El enlace vive en `app/layout.js`, o sea que **sale en todas las páginas**. Pero
apuntaba a `#resultados`, y ese `id` existía solamente en `app/buscador.js`. En
privacidad, en términos, en la pantalla de entrada y en la de «no existe», el
enlace apuntaba a un ancla inexistente: apretarlo no hacía nada.

Arreglo: el ancla pasó a llamarse `#principal`, y las **seis** páginas le
pusieron `id="principal"` a su `<main>`. Un nombre genérico para un enlace
genérico; el nombre viejo describía una sola página.

**2. El título del encabezado se llamaba de otra manera de la que se ve.**

El título «אגרות קודש / Buscador de las cartas del Rebe de Lubavitch» es, en las
páginas de resultados, un enlace al inicio. Tenía `aria-label="Volver al
inicio"`, con buena intención: explicar a dónde lleva.

El problema es que eso rompe el criterio **2.5.3 de la WCAG**. El nombre
accesible de un control tiene que **contener** el texto que se ve. Acá se ve una
cosa y el nombre decía otra, así que alguien que maneja la computadora por voz y
dice «hacé clic en Igrot Kodesh» —que es lo que está leyendo en la pantalla— no
encontraba nada. axe-core lo marcó como **serious**, el segundo nivel más grave.

Arreglo: se sacó el atributo. Sin él, el nombre accesible pasa a ser el texto
visible, que es exactamente lo que hace falta. Que además lleve al inicio no se
pierde: al lado hay un botón «Inicio» que lo dice con todas las letras.

**3. Faltaba el `<main>` en algunas páginas** (regla `region`). Se resolvió solo
con el arreglo 1, porque poner el `id` obligó a revisar que cada página tuviera
su `<main>`.

### La lección del día: las pruebas no compilan

Al arreglar el punto 2 se metió un comentario `{/* ... */}` adentro de una rama
de ternario de JSX. Una rama de ternario admite **una sola expresión**, así que
el archivo dejó de compilar.

**Y las 496 pruebas siguieron pasando en verde.** Porque leen los archivos como
texto —con `readFileSync`— y nunca los compilan. El sitio entero se habría caído
en el despliegue con todas las pruebas felices.

**Regla nueva, entonces: después de tocar cualquier archivo con JSX hay que
correr `npx next build` además de `npm test`.** Las pruebas dicen si la lógica
está bien; el build dice si el archivo existe como código. Son dos preguntas
distintas y hacen falta las dos.

(Para correr el build en el contenedor hay que parchear `app/layout.js` y sacarle
las fuentes de Google, porque `fonts.googleapis.com` está bloqueado. El original
se guarda en `/tmp/layout.original.js` y **se restaura antes de subir**. Se
verifica con `grep -c "next/font/google" app/layout.js`, que tiene que dar 1.)

### Archivos tocados

`app/layout.js`, `app/buscador.js`, `app/not-found.js`, `app/entrar/page.js`,
`app/privacidad/page.js`, `app/terminos/page.js`, `app/tareas/page.js` y
`pruebas/pagina_accesible.test.mjs` (dos describes nuevos: que las seis páginas
tengan el ancla del salto, y que el título no se renombre).

---

## 37. Dos agujeros en el cobro, encontrados antes de que cobre un peso (31/12)

El código de Mercado Pago está escrito, probado contra servidores de mentira y
a punto de manejar plata de verdad. Nunca se ejecutó contra la API real. Ese es
exactamente el momento de leerlo línea por línea, porque después los errores no
se descubren leyendo: se descubren cuando alguien escribe enojado.

Aparecieron dos, y son simétricos: uno deja afuera a quien pagó, el otro deja
adentro a quien no.

### Agujero 1: el aviso que se perdía para siempre

Las dos lecturas a Mercado Pago (`leerSuscripcion` y `leerPagoAutorizado`)
terminaban así:

```js
return r.bien ? r.cuerpo : null;
```

Un solo `null` para dos situaciones **completamente distintas**:

- Mercado Pago contestó y dijo «esa suscripción no existe» (404).
- No se le pudo ni preguntar: se cayó la red, se cortó por tiempo, contestaron
  500.

Y del otro lado, el aviso hacía:

```js
const s = await leerSuscripcion(suscripcionId);
if (!s) return recibido({ nota: "no se pudo leer la suscripción" });
```

`recibido` contesta **200**. Y 200, para Mercado Pago, significa «recibido, no
hace falta que lo repitas».

Entonces: si Mercado Pago tosía —o nuestra propia lectura se cortaba por
tiempo— **justo** cuando llegaba el aviso que dice «esta persona acaba de
pagar», ese aviso se cerraba con un 200 y no volvía nunca más. La persona
pagaba, la tabla nunca se enteraba, y no entraba. Del lado de acá no quedaba
ni un error: el aviso se había procesado «bien».

Lo peor es que el archivo ya tenía la regla correcta escrita cinco líneas más
abajo, para la base de datos:

> *Un error nuestro SÍ merece el reintento: si la base estaba caída, queremos
> que vuelvan a avisar en quince minutos.*

Una falla al LEER es exactamente el mismo tipo de problema —transitorio, se
arregla solo reintentando—, pero no llegaba hasta ahí.

**El arreglo** separa los dos casos en una función, `loQueContesto`:

- 404 → `null`. Mercado Pago contestó. No hay nada que reintentar, 200 y chau.
- cualquier otra falla → se tira un error, que cae en el `catch` que ya estaba,
  contesta 500, y Mercado Pago vuelve a avisar en quince minutos.

Dicho de una vez: **se contesta «recibido» sólo cuando de verdad se entendió el
aviso. Ante la duda, que lo repitan.**

### Agujero 2: el «al día» sin vencimiento, que no vencía nunca

La puerta, en `estaAlDia`, dice:

```js
if (s.estado !== "al_dia") return false;
if (!s.vence_el) return true;        // ← acá
```

O sea que una fila `al_dia` **sin fecha** es acceso de por vida, que no se
vuelve a revisar jamás. Y el aviso guardaba:

```js
venceEl: s.next_payment_date || null
```

Normalmente Mercado Pago manda `next_payment_date` y no pasa nada. Pero si
alguna vez no lo manda —un estado nuevo, una suscripción rara, un campo que
cambia de nombre—, esa persona quedaba adentro para siempre sin pagar un peso
más. Y la única manera de corregir la fila era que llegara otro aviso… que es
justamente lo que el agujero 1 podía estar perdiendo. Los dos defectos se
potenciaban.

**El arreglo** (`hastaCuando`): cuando el estado es «al día» y no sabemos hasta
cuándo vale, se le pone **40 días**. Si la suscripción está viva de verdad, el
cobro del mes que viene trae su propio aviso y la fecha se corre sola antes de
llegar. Y si no está viva, el acceso se apaga solo en cuarenta días en vez de
durar para siempre.

Es la regla de la casa de siempre, aplicada al tiempo: ante la duda no se abre,
y menos se deja abierto.

### Las pruebas, y la prueba de las pruebas

Nueve pruebas nuevas en `pruebas/la_puerta.test.mjs` (banco en **505**). Para
probar las lecturas se reemplaza `globalThis.fetch` y se le hace contestar 200,
404, 500 y una caída de red, y se verifica que sólo el 404 devuelva `null`.

Y después se hizo lo que hay que hacer siempre con una prueba nueva: **se
deshicieron los dos arreglos a propósito** y se corrió el banco. Fallaron los
dos bloques nuevos, 503 de 505. Una prueba que nunca se vio fallar no es una
prueba, es una decoración.

### Nota sobre la subida

Dos de los tres archivos no entraron en el primer intento (la trampa conocida
de apretar «Commit changes» mientras GitHub todavía está subiendo). Se detectó
comparando archivo por archivo contra `origin/main`. Durante unos minutos
`main` tuvo las pruebas nuevas con el código viejo, que es la combinación que
pone todo en rojo — y está bien que lo haya puesto.

---

## 38. El mismo error, tres veces más: un fallo no es una respuesta (1/1/2027)

Los dos agujeros del cobro de ayer (sección 37) tenían la misma forma:
**confundir «no» con «no pude preguntar»**. Una vez es un descuido. Así que
hoy se buscó ese patrón a propósito, en todo el código, y apareció tres veces
más. Las tres arregladas.

Conviene escribir la regla de una vez, porque ya no es un caso suelto:

> **Un fallo al preguntar nunca se convierte en una respuesta. Y un fallo no
> se guarda en memoria.**

### 38.1 · Un Supabase caído echaba a la gente de la página

`dueñoDelPase`, en `app/lib/cuentas.js`, terminaba así:

```js
const usuario = r.bien && r.cuerpo?.id ? { id: ..., email: ... } : null;
apuntar(pase, usuario);
```

Ese `null` sale en dos casos: Supabase contestó «este pase no sirve», o no se
le pudo preguntar. Y ese `null` viaja hasta `laPuerta`, que contesta **401**.

Acá está lo que lo vuelve grave: un 401, del lado de la pantalla, no muestra
un error. `siCerraronLaPuerta` en `app/buscador.js` **manda la persona derecho
a `/entrar`**. O sea que un hipo de Supabase de dos segundos sacaba de la
carta que estaba leyendo a alguien con la sesión abierta y la suscripción al
día. Y como el `null` se apuntaba treinta segundos, lo seguía echando aunque
Supabase ya hubiera vuelto.

Ahora: 401 o 403 de Supabase → el pase no sirve de verdad, se apunta y se
devuelve `null`. Cualquier otra falla → se tira un error, no se apunta nada, y
los tres que llaman a esa función contestan **503** «no se pudo verificar la
sesión», que es la verdad y no echa a nadie.

(Había una prueba que cubría esto y aceptaba `[401, 503]`. Era permisiva y por
eso tapaba el defecto. Ahora exige 503, y hay otra al lado que exige 401
cuando Supabase SÍ rechaza el pase — si no, «arreglarlo» devolviendo siempre
503 dejaría a la gente sin poder volver a entrar nunca.)

### 38.2 · El portero tapaba las rutas de mantenimiento

`/tareas` está en la lista de páginas abiertas del `middleware.js`, con su
comentario: «tiene su propia clave, y no muestra cartas». Correcto. Pero las
**dos rutas que esa página llama** —`/api/vectorizar` y `/api/resumir`— no
estaban.

Entonces, el día que se prenda `EXIGIR_SUSCRIPCION`: la página de tareas
abre, se aprieta «Empezar», y el portero devuelve 401 antes de que la ruta
llegue a ejecutarse. Y `app/tareas/page.js` lee `r.status === 401` como **«la
clave no sirve»**. O sea: un mensaje que manda a buscar durante media hora un
problema de clave que no existe.

Abrirlas en el portero no afloja nada, porque el portero nunca fue lo que las
protegía. Las dos: no existen (404) si no está puesta `CLAVE_DE_TAREAS`,
exigen esa clave en la cabecera `x-clave-de-tareas`, cortan si el pedido viene
de otro sitio, y no devuelven ni una carta. Quedaron tres pruebas: que las
tres rutas estén abiertas, que las dos conserven su propia cerradura, y que
las cuatro que dan cartas NO estén abiertas.

### 38.3 · El que podía volver a partir el corpus en dos

El más caro de los tres, aunque el menos visible.

`cualModeloUsaElCorpus` le pregunta a la base con qué modelo está hecho el
corpus, y esa respuesta decide con cuál se calculan los vectores nuevos. Si
dice «no sé», se usa el orden que venga de Gemini, que puede ser **otro
modelo** — y los vectores de otro modelo caen en un espacio distinto, donde
las distancias con el resto del corpus no significan nada.

El código era:

```js
try { ... } catch { /* se sigue sin preferencia */ }
modeloDelCorpus = { sabido: true, valor };   // ← se apunta TAMBIÉN el fallo
```

Un corte por tiempo al arrancar una instancia de Vercel quedaba grabado como
«este corpus no tiene preferencia» **para toda la vida de esa instancia**. Y
una instancia que vectoriza durante horas iba a escribir miles de vectores con
el modelo equivocado sin que nada avisara.

Que es exactamente la manera en que el corpus se partió en dos espacios la
primera vez: 8.758 cartas contra 4.730, parecido cruzado 0,0051, un tercio del
corpus invisible para la búsqueda, y horas de recalcular para arreglarlo.

Ahora sólo se apunta cuando la base contestó. Que conteste «ninguno» también
es una respuesta y se apunta; que no se pueda preguntar, no.

### 38.4 · Una clave que no estaba en la lista de las que se tapan

`mensajeParaAfuera` es la función que arma el texto que **ve el visitante**
cuando algo falla. Tapa por valor exacto las claves que conoce, y conocía
tres: las dos de Gemini y la de LECTURA de Supabase. Faltaba
`SUPABASE_KEY_ESCRITURA`, que entró el 31/12 y es la única que puede
**cambiar** la base.

**Y acá hay que ser honesto: esto no era un agujero abierto.** La forma
`sb_secret_…` ya la tapa una de las expresiones de `FORMAS_DE_CLAVE`, y
`servicios.js` limpia por valor antes de tirar el error —con un comentario que
dice «LAS DOS CLAVES, NO UNA» y lo explica—. O sea que la clave estaba cubierta
por dos redes distintas.

Lo que había era una **inconsistencia con la regla que el propio proyecto se
escribió**: la función de servicios la cumplía y la de guardias no, porque
nació antes que la clave de escritura y nadie la actualizó.

Vale arreglarlo igual, por lo que dice el comentario de `limpiarMensaje`: tapar
por valor exacto «no depende de que la clave tenga la forma que yo esperaba».
Supabase **ya cambió de formato una vez** —de los JWT `eyJ…` a `sb_secret_…`,
que es justamente por qué la lista de formas tiene las dos—. El día que cambie
otra vez, la red por forma deja de servir y la red por valor es la única que
queda. Y de las dos claves, la que no puede quedar expuesta es la de escritura.

La prueba nueva usa a propósito cuatro claves inventadas que **no tienen la
forma de ninguna clave conocida** (nada de `AIza`, `eyJ` ni `sb_secret_`), para
medir la red por VALOR y no la red por forma.

### El banco

De 507 a **514 pruebas**. Y las cuatro veces se hizo lo mismo antes de dar nada
por bueno: **deshacer el arreglo a propósito y ver fallar la prueba.** Las
tres fallaron donde tenían que fallar.
