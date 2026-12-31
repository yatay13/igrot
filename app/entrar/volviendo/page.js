"use client";

/* ===========================================================================
   LA VUELTA DE GOOGLE
   ---------------------------------------------------------------------------
   Esta pantalla dura un segundo y medio. Google manda a la persona acá con el
   pase colgado del fragmento de la dirección (lo que va después del #), que
   es la única parte de una dirección que NO viaja al servidor. Por eso hace
   falta una página: el servidor no puede leerlo, el navegador sí.

   Lo que hace: lo lee, se lo manda a /api/entrada/sesion —que le pregunta a
   Supabase de quién es antes de creerle— y limpia el fragmento de la barra
   para que el pase no quede escrito ahí, ni en el historial, ni en la captura
   de pantalla que alguien saque.
   =========================================================================== */

import { useEffect, useState } from "react";

function caminoDeAca(valor) {
  // Sólo un camino de este mismo sitio. Sin esto, ?volver_a=https://otro-sitio
  // convertiría esta pantalla en un trampolín con la credibilidad del dominio.
  return /^\/(?!\/)/.test(valor || "") ? valor : "/";
}

export default function Volviendo() {
  const [falla, setFalla] = useState("");

  useEffect(() => {
    const trozos = new URLSearchParams(String(window.location.hash || "").replace(/^#/, ""));
    const seguir = caminoDeAca(new URLSearchParams(window.location.search).get("volver_a"));

    // Google o Supabase pueden devolver un error en vez de un pase: que la
    // persona haya apretado «cancelar», o que el proveedor no esté
    // habilitado todavía.
    const problema = trozos.get("error_description") || trozos.get("error");
    if (problema) {
      setFalla(problema.slice(0, 200));
      return;
    }

    const pase = trozos.get("access_token");
    if (!pase) {
      setFalla("Google no devolvió ninguna sesión.");
      return;
    }

    // Se borra el fragmento ANTES de cualquier otra cosa.
    window.history.replaceState(null, "", window.location.pathname);

    fetch("/api/entrada/sesion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pase,
        refresco: trozos.get("refresh_token") || "",
        dura: Number(trozos.get("expires_in")) || 3600,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        // Si está al día va adonde iba; si no, a la pantalla de entrada, que
        // sabe mostrarle el botón de suscribirse.
        window.location.replace(d.alDia ? seguir : "/entrar");
      })
      .catch((e) => setFalla(e.message || "No se pudo guardar la sesión."));
  }, []);

  return (
    <div className="envoltorio">
      <main className="entrada-caja">
        <div className="entrada-form">
          <h2>{falla ? "No se pudo entrar" : "Entrando…"}</h2>
          <p className="entrada-nota" role="status" aria-live="polite">
            {falla || "Un segundo."}
          </p>
          {falla && (
            <a className="principal" href="/entrar" style={{ textAlign: "center" }}>
              Volver a la pantalla de entrada
            </a>
          )}
        </div>
      </main>
    </div>
  );
}
