// =============================================================================
//  POLÍTICA DE PRIVACIDAD
//
//  POR QUÉ EXISTE ESTE ARCHIVO.
//
//  Por dos motivos, y el segundo es el que importa.
//
//  El trámite: Google no deja publicar una app de «entrar con Google» sin un
//  enlace a una política de privacidad pública. Mientras no esté, sólo pueden
//  entrar las cuentas que uno agregue a mano como «de prueba».
//
//  El de fondo: desde que el sitio guarda correos y cobra, hay datos de otras
//  personas acá adentro. Decir qué se guarda y qué no es lo mínimo.
//
//  LA REGLA PARA MANTENER ESTA PÁGINA: no se escribe nada acá que no sea
//  verdad en el código. Cada afirmación de abajo se puede ir a verificar:
//  las galletitas están en app/lib/cuentas.js, la tabla de suscripciones en
//  sql/cuentas_y_suscripciones.sql, y que no haya ningún rastreador se
//  comprueba buscando «analytics» en app/ y no encontrando nada.
//
//  Si algún día se agrega algo que toque datos de la gente, se cambia ESTA
//  PÁGINA EN EL MISMO CAMBIO. Una política que quedó vieja es peor que
//  ninguna, porque afirma cosas que ya no son ciertas.
// =============================================================================

import Link from "next/link";

export const metadata = {
  title: "Política de privacidad — Igrot Kodesh",
  description:
    "Qué datos guarda el buscador de Igrot Kodesh, para qué, y qué no guarda.",
};

export default function Privacidad() {
  return (
    <main id="principal" className="envoltorio pagina-legal">
      <h1>Política de privacidad</h1>
      <p className="legal-fecha">Última actualización: 31 de diciembre de 2026</p>

      <p>
        Este es el buscador de las <em>Igrot Kodesh</em>. Esta página cuenta,
        en castellano y sin vueltas, qué datos tuyos pasan por acá.
      </p>

      <h2>Lo más corto</h2>
      <p>
        Si sólo leés buscando cartas, <strong>no se guarda nada tuyo</strong>.
        No hay ningún rastreador, ni de Google, ni de redes sociales, ni
        propio. No se mide quién entra ni qué busca.
      </p>

      <h2>Si abrís una cuenta</h2>
      <p>Se guarda tu dirección de correo, y nada más que eso.</p>
      <ul>
        <li>
          Las cuentas las maneja <strong>Supabase</strong>, que guarda tu
          correo y la fecha en que entraste.
        </li>
        <li>
          <strong>No hay contraseñas.</strong> Se entra con un código de seis
          dígitos que llega por correo, o con tu cuenta de Google. Si entrás
          con Google, Google nos dice tu correo y tu nombre; nada más, y no se
          toca ningún otro dato de tu cuenta de Google.
        </li>
        <li>
          Para mantenerte adentro se usan dos galletitas (<em>cookies</em>),
          llamadas <code>igrot_s</code> e <code>igrot_r</code>. Son del tipo
          que el navegador no deja leer a ningún javascript, duran como mucho
          treinta días, y sirven sólo para saber que sos vos. No siguen tus
          pasos por ningún otro sitio.
        </li>
      </ul>

      <h2>Si te suscribís</h2>
      <ul>
        <li>
          El cobro lo hace <strong>Mercado Pago</strong>. Los datos de tu
          tarjeta <strong>nunca pasan por este sitio</strong>: se cargan en
          Mercado Pago y acá no se ven, ni se guardan, ni se podrían guardar.
        </li>
        <li>
          Lo único que queda de tu suscripción acá es: si está al día o no, la
          fecha hasta la que está paga, y el número que le puso Mercado Pago.
          Ningún dato de pago.
        </li>
      </ul>

      <h2>Qué pasa con lo que buscás</h2>
      <p>
        Las búsquedas y las traducciones se resuelven con{" "}
        <strong>Google Gemini</strong>, así que el texto de tu búsqueda y el de
        la carta viajan hasta ahí para que los procese. No va acompañado de
        quién sos: Gemini recibe el texto, no tu correo ni tu cuenta.
      </p>
      <p>
        Las traducciones de las cartas quedan guardadas junto a la carta, para
        no volver a pedirlas. Son de la carta, no tuyas: la próxima persona que
        abra esa carta ve la misma traducción.
      </p>

      <h2>Quién más ve algo</h2>
      <p>
        El sitio corre en <strong>Vercel</strong> y la base está en{" "}
        <strong>Supabase</strong>. Como cualquier servidor, guardan registros
        técnicos de las visitas durante un tiempo corto. No se le vende, alquila
        ni pasa ningún dato a nadie más, y no hay publicidad.
      </p>

      <h2>Borrar tu cuenta</h2>
      <p>
        Escribinos y se borra, con todo lo que tenga asociado. No hay que dar
        explicaciones ni esperar nada.
      </p>

      <h2>Menores</h2>
      <p>
        El sitio no está pensado para chicos y no se les pide ni se les guarda
        ningún dato a propósito.
      </p>

      <h2>Si esto cambia</h2>
      <p>
        Si algún día el sitio empieza a guardar algo más, se cambia esta página
        junto con el cambio, no después. La fecha de arriba dice cuándo fue la
        última vez.
      </p>

      <p className="legal-volver">
        <Link href="/">Volver al buscador</Link> ·{" "}
        <Link href="/terminos">Condiciones del servicio</Link>
      </p>
    </main>
  );
}
