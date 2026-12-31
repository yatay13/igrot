// =============================================================================
//  CONDICIONES DEL SERVICIO
//
//  POR QUÉ EXISTE ESTE ARCHIVO.
//
//  Google lo exige para publicar la app de «entrar con Google», igual que la
//  política de privacidad. Pero además hace falta por lo de siempre: si se
//  cobra una suscripción, la gente tiene derecho a saber de antemano qué está
//  pagando, cómo se da de baja y qué pasa si el sitio se cae.
//
//  CÓMO ESTÁ ESCRITO, Y POR QUÉ ASÍ. En castellano llano y lo más corto
//  posible. Un texto legal que nadie lee no protege a nadie: sólo da la
//  impresión de que sí.
//
//  LO QUE NO SE HACE ACÁ: prometer cosas que el sitio no puede cumplir. No se
//  promete que esté siempre disponible, ni que las traducciones automáticas
//  sean exactas, porque no lo son y decir lo contrario sería mentir.
//
//  EL PUNTO DELICADO, anotado a propósito: el texto de las Igrot Kodesh lo
//  publica Kehot. Esto dice lo que es verdad —que el texto es de ellos y que
//  acá se cobra el servicio de búsqueda, no el texto— y no inventa un permiso
//  que no existe.
// =============================================================================

import Link from "next/link";

export const metadata = {
  title: "Condiciones del servicio — Igrot Kodesh",
  description:
    "Qué es este sitio, qué incluye la suscripción, cómo se da de baja y qué no se promete.",
};

export default function Terminos() {
  return (
    <main id="principal" className="envoltorio pagina-legal">
      <h1>Condiciones del servicio</h1>
      <p className="legal-fecha">Última actualización: 31 de diciembre de 2026</p>

      <h2>Qué es esto</h2>
      <p>
        Un buscador sobre las <em>Igrot Kodesh</em>, las cartas del Rebe de
        Lubavitch. Permite buscarlas por texto, por significado, por fecha,
        por tomo y por tema, y pedir una traducción automática.
      </p>

      <h2>Sobre el texto de las cartas</h2>
      <p>
        El texto original de las <em>Igrot Kodesh</em> lo publica{" "}
        <strong>Kehot Publication Society</strong> y les pertenece a ellos.
        Este sitio es una herramienta para buscar dentro de ese material: lo
        que se paga es el servicio de búsqueda y traducción, no el texto.
      </p>

      <h2>La suscripción</h2>
      <ul>
        <li>Se paga por mes, a través de Mercado Pago.</li>
        <li>
          Se da de baja cuando quieras, desde tu cuenta de Mercado Pago. No hay
          que avisar, ni hay plazo mínimo, ni penalidad.
        </li>
        <li>
          Al darte de baja seguís entrando hasta que termine el mes que ya
          pagaste.
        </li>
        <li>
          Si el precio cambia, se avisa antes y el precio nuevo rige recién
          desde el mes siguiente.
        </li>
      </ul>

      <h2>Lo que no se promete</h2>
      <ul>
        <li>
          <strong>Las traducciones las hace una inteligencia artificial y
          pueden tener errores.</strong> El sitio compara cada traducción
          contra los datos que ya tiene de la carta y avisa cuando algo no
          coincide, pero eso no la vuelve exacta. Para citar una carta, andá
          siempre al original en hebreo.
        </li>
        <li>
          El texto en hebreo sale de un escaneo con reconocimiento de
          caracteres y también puede tener errores de lectura.
        </li>
        <li>
          No se promete que el sitio esté disponible todo el tiempo. Es un
          proyecto chico y puede estar caído.
        </li>
      </ul>

      <h2>Qué no hacer</h2>
      <ul>
        <li>No compartas tu cuenta: es para una persona.</li>
        <li>
          No descargues el corpus entero de manera automática ni lo republiques
          como si fuera propio.
        </li>
        <li>
          No intentes entrar por donde no corresponde ni sobrecargar el sitio a
          propósito.
        </li>
      </ul>

      <h2>Si se cierra una cuenta</h2>
      <p>
        Si alguien hace algo de lo de arriba, se le puede cerrar la cuenta y se
        le devuelve la parte del mes que no usó.
      </p>

      <h2>Si esto cambia</h2>
      <p>
        Si las condiciones cambian, se avisa en esta misma página y la fecha de
        arriba lo refleja. Seguir usando el sitio después del cambio quiere
        decir que estás de acuerdo.
      </p>

      <p className="legal-volver">
        <Link href="/">Volver al buscador</Link> ·{" "}
        <Link href="/privacidad">Política de privacidad</Link>
      </p>
    </main>
  );
}
