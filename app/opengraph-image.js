import { ImageResponse } from "next/og";

/* ===========================================================================
   LA IMAGEN QUE SE VE CUANDO ALGUIEN COMPARTE EL LINK
   ---------------------------------------------------------------------------
   Antes no había ninguna. El sitio tenía título y descripción para redes, pero
   no tenía imagen, así que al pegar el link en WhatsApp, en Facebook o en un
   grupo aparecía un rectángulo vacío con el texto al costado. Para un proyecto
   que se difunde justamente pasándose el link por WhatsApp, esa tarjeta vacía
   es la primera impresión que se lleva la gente.

   Next encuentra este archivo solo: cualquier archivo llamado
   "opengraph-image" dentro de "app/" se convierte en la imagen de vista previa
   de la página, sin que haya que nombrarlo en ningún lado. También sirve para
   Twitter/X, porque Next genera las dos etiquetas a la vez.

   Está hecho como código y no como un PNG a propósito: un archivo de texto se
   sube por la web de GitHub igual que cualquier otro, y un archivo binario no.
   Next lo convierte en imagen al compilar, así que el visitante recibe un PNG
   común y corriente.

   Las medidas (1200 x 630) son las que piden WhatsApp, Facebook, Twitter y
   LinkedIn. No son negociables: si no se respetan, cada uno recorta por donde
   se le ocurre.
   =========================================================================== */

export const alt = "Igrot Kodesh — buscador de las cartas del Rebe de Lubavitch";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// El mismo dibujo de 770 que usa la hoja de estilo, para que la tarjeta y el
// sitio se vean como la misma cosa.
const DIBUJO_DE_770 = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0MDAgMzAwIiBmaWxsPSJub25lIgogICAgIHN0cm9rZT0iIzJhMjExOCIgc3Ryb2tlLXdpZHRoPSIyLjIiIHN0cm9rZS1saW5lY2FwPSJzcXVhcmUiIHN0cm9rZS1saW5lam9pbj0ibWl0ZXIiPgogIDwhLS0gNzcwIEVhc3Rlcm4gUGFya3dheSwgZGUgZnJlbnRlLiBEaWJ1am8gZGUgbMOtbmVhIGhlY2hvIGEgbWFubyBhY8OhOiBubyBlcwogICAgICAgZWwgY2FsY28gZGUgbmluZ3VuYSBmb3RvZ3JhZsOtYS4gLS0+CiAgPCEtLSBjdWVycG8gcHJpbmNpcGFsLCBjb24gZWwgaGFzdGlhbCBlbXBpbmFkbyAtLT4KICA8cGF0aCBkPSJNNzAgMjkwIFYxNDggTDE0MCA5NiBMMjEwIDE0OCBWMjkwIFoiLz4KICA8IS0tIGxhIGNoaW1lbmVhLCBhcG95YWRhIGVuIGVsIGZhbGTDs24geSBubyBlbiBlbCBhaXJlIC0tPgogIDxwYXRoIGQ9Ik0xNzggMTI1IFY4NiBoMTcgdjU5Ii8+CiAgPCEtLSBhbGEgZGVyZWNoYSwgbcOhcyBiYWphIC0tPgogIDxwYXRoIGQ9Ik0yMTAgMjkwIFYxNzYgTDI2OCAxMzQgTDMyNiAxNzYgVjI5MCBaIi8+CiAgPCEtLSBsYSBsw61uZWEgZGVsIHN1ZWxvIC0tPgogIDxwYXRoIGQ9Ik00MCAyOTAgSDM2MCIgc3Ryb2tlLXdpZHRoPSIyLjgiLz4KICA8IS0tIGxhcyB0cmVzIHZlbnRhbmFzIGFsdGFzLCBxdWUgc29uIGxvIHF1ZSBoYWNlIHJlY29ub2NpYmxlIGVsIGZyZW50ZSAtLT4KICA8cGF0aCBkPSJNOTIgMjkwIFYxOTggYTE0IDE0IDAgMCAxIDI4IDAgVjI5MCIvPgogIDxwYXRoIGQ9Ik0xMjYgMjkwIFYxOTggYTE0IDE0IDAgMCAxIDI4IDAgVjI5MCIvPgogIDxwYXRoIGQ9Ik0xNjAgMjkwIFYxOTggYTE0IDE0IDAgMCAxIDI4IDAgVjI5MCIvPgogIDxwYXRoIGQ9Ik0xMDYgMjA4IFYyOTAgTTE0MCAyMDggVjI5MCBNMTc0IDIwOCBWMjkwIiBzdHJva2Utd2lkdGg9IjEuMiIvPgogIDxwYXRoIGQ9Ik05MiAyNDIgSDEyMCBNMTI2IDI0MiBIMTU0IE0xNjAgMjQyIEgxODgiIHN0cm9rZS13aWR0aD0iMS4yIi8+CiAgPCEtLSBsYSBidWhhcmRpbGxhIC0tPgogIDxwYXRoIGQ9Ik0xMjAgMTUwIEwxNDAgMTMyIEwxNjAgMTUwIFYxNjggSDEyMCBaIi8+CiAgPHBhdGggZD0iTTEzMyAxNjggVjE1MiBhNyA3IDAgMCAxIDE0IDAgVjE2OCIgc3Ryb2tlLXdpZHRoPSIxLjIiLz4KICA8IS0tIGxhIGVudHJhZGEsIGVuIGVsIG1lZGlvIGRlbCBhbGEgeSBoYXN0YSBlbCBzdWVsbyAtLT4KICA8cGF0aCBkPSJNMjUwIDI5MCBWMjM2IGExOCAxOCAwIDAgMSAzNiAwIFYyOTAiLz4KICA8cGF0aCBkPSJNMjY4IDIyMiBWMjkwIiBzdHJva2Utd2lkdGg9IjEuMiIvPgogIDxwYXRoIGQ9Ik0yNDQgMjM2IEgyOTIiIHN0cm9rZS13aWR0aD0iMS4yIi8+CiAgPCEtLSB5IGxhcyB2ZW50YW5hcyBhIGxvcyBjb3N0YWRvcyBkZSBsYSBlbnRyYWRhLCBtw6FzIGNvcnRhcyAtLT4KICA8cGF0aCBkPSJNMjI0IDI5MCBWMjEyIGgyMCB2NzgiLz4KICA8cGF0aCBkPSJNMjkyIDI5MCBWMjEyIGgyMCB2NzgiLz4KICA8cGF0aCBkPSJNMjM0IDIxMiBWMjkwIE0zMDIgMjEyIFYyOTAiIHN0cm9rZS13aWR0aD0iMS4yIi8+CiAgPHBhdGggZD0iTTIyNCAyNTAgSDI0NCBNMjkyIDI1MCBIMzEyIiBzdHJva2Utd2lkdGg9IjEuMiIvPgo8L3N2Zz4K";

export default function ImagenParaRedes() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          backgroundColor: "#faf8f4",
          color: "#2a2118",
          padding: "0 90px",
          position: "relative",
        }}
      >
        {/* El dibujo, arriba a la derecha y apagado, igual que en la portada. */}
        <img
          src={DIBUJO_DE_770}
          width={620}
          height={465}
          style={{
            position: "absolute",
            top: -40,
            right: -70,
            opacity: 0.17,
          }}
        />

        {/* La rayita de arriba: el sitio tiene una igual. */}
        <div
          style={{
            width: 96,
            height: 6,
            backgroundColor: "#8c6b3f",
            marginBottom: 40,
          }}
        />

        <div style={{ fontSize: 86, fontWeight: 700, letterSpacing: -2 }}>
          Igrot Kodesh
        </div>

        <div
          style={{
            fontSize: 38,
            marginTop: 18,
            lineHeight: 1.35,
            maxWidth: 740,
            color: "#5a4b38",
          }}
        >
          Buscá entre las cartas del Rebe de Lubavitch por el sentido de lo que
          preguntás, no por las palabras exactas.
        </div>

        <div
          style={{
            fontSize: 28,
            marginTop: 46,
            color: "#8c6b3f",
            letterSpacing: 1,
          }}
        >
          13.613 cartas · buscador con memoria vectorial
        </div>
      </div>
    ),
    size,
  );
}
