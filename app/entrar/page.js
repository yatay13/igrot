"use client";

/* ===========================================================================
   LA PANTALLA DE ENTRADA
   ---------------------------------------------------------------------------
   Tres momentos, uno detrás del otro, y nunca los tres a la vez:

     1. el correo       → se pide el código
     2. el código       → se entra
     3. la suscripción  → si no está al día, se va a pagar

   POR QUÉ DE A UNO Y NO TODO JUNTO: una pantalla con el correo, el código y
   el botón de pagar al mismo tiempo obliga a entender el sistema entero
   antes de hacer el primer paso. De a uno, en cada momento hay una sola cosa
   que hacer y se entiende sin leer nada.

   NO SE GUARDA NADA EN `localStorage`. Las llaves de la sesión viven en
   galletitas que el javascript no puede leer y las pone el servidor. Acá no
   hay ni un pase.
   =========================================================================== */

import { useCallback, useEffect, useRef, useState } from "react";

const COMO_ES_UN_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Adónde mandar a la persona cuando ya puede pasar.
 *
 *  Sólo se acepta un camino que empiece con UNA barra. Sin ese control,
 *  `?volver_a=https://otro-sitio` convertiría a esta pantalla en un trampolín
 *  para mandar gente a cualquier lado con la credibilidad de este dominio,
 *  que es como se arman la mitad de los engaños por correo.
 */
function adondeVolver() {
  if (typeof window === "undefined") return "/";
  const pedido = new URLSearchParams(window.location.search).get("volver_a") || "";
  return /^\/(?!\/)/.test(pedido) ? pedido : "/";
}

/** El «?volver_a=…» para colgarle al enlace de Google, si hay adónde volver. */
function colaDelVolver() {
  const a = adondeVolver();
  return a && a !== "/" ? `?volver_a=${encodeURIComponent(a)}` : "";
}

export default function Entrar() {
  const [momento, setMomento] = useState("mirando"); // mirando | correo | codigo | pagar
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [esperando, setEsperando] = useState(false);
  const [aviso, setAviso] = useState("");
  const cajaCodigo = useRef(null);

  const mirarSiYaPuede = useCallback(async () => {
    try {
      const r = await fetch("/api/entrada/quien", { cache: "no-store" });
      const d = await r.json();
      if (!d.cobroPrendido || (d.entro && d.alDia)) {
        window.location.replace(adondeVolver());
        return;
      }
      if (d.entro) {
        setEmail(d.email || "");
        setMomento("pagar");
        return;
      }
      setMomento("correo");
    } catch {
      setMomento("correo");
    }
  }, []);

  useEffect(() => {
    // Quien vuelve de pagar trae `?volviste=1`. Mercado Pago lo devuelve
    // apenas termina, y el aviso del cobro puede tardar unos segundos más en
    // llegar, así que conviene decirlo en vez de mostrarle «no estás al día»
    // a alguien que acaba de pagar.
    if (new URLSearchParams(window.location.search).get("volviste")) {
      setAviso(
        "Gracias. El pago puede tardar hasta un minuto en confirmarse: si todavía no te deja entrar, esperá un momento y volvé a probar."
      );
    }
    mirarSiYaPuede();
  }, [mirarSiYaPuede]);

  async function pedirElCodigo(e) {
    e.preventDefault();
    const limpio = email.trim().toLowerCase();
    if (!COMO_ES_UN_CORREO.test(limpio)) {
      setError("Revisá la dirección de correo.");
      return;
    }
    setError("");
    setEsperando(true);
    try {
      const r = await fetch("/api/entrada/codigo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: limpio }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "no se pudo");
      setEmail(limpio);
      setMomento("codigo");
      setAviso("");
      // Que el cursor caiga solo en la caja del código: quien viene de
      // copiarlo del correo ya tiene bastante con eso.
      setTimeout(() => cajaCodigo.current?.focus(), 50);
    } catch (err) {
      setError(err.message || "No se pudo mandar el código.");
    } finally {
      setEsperando(false);
    }
  }

  async function entrarConElCodigo(e) {
    e.preventDefault();
    setError("");
    setEsperando(true);
    try {
      const r = await fetch("/api/entrada/verificar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, codigo: codigo.trim() }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "el código no es correcto");
      if (d.alDia) window.location.replace(adondeVolver());
      else setMomento("pagar");
    } catch (err) {
      setError(err.message || "El código no es correcto.");
    } finally {
      setEsperando(false);
    }
  }

  async function irAPagar() {
    setError("");
    setEsperando(true);
    try {
      const r = await fetch("/api/suscripcion", { method: "POST" });
      const d = await r.json();
      if (!r.ok || !d.adonde) throw new Error(d.error || "no se pudo abrir el pago");
      window.location.href = d.adonde;
    } catch (err) {
      setError(err.message || "No se pudo abrir el pago.");
      setEsperando(false);
    }
  }

  async function salir() {
    await fetch("/api/entrada/salir", { method: "POST" }).catch(() => {});
    setMomento("correo");
    setCodigo("");
    setError("");
    setAviso("");
  }

  return (
    <div className="envoltorio">
      <header className="cabecera">
        <h1 className="titulo-heb" lang="he" dir="rtl">
          אגרות קודש
        </h1>
        <p className="titulo-lat">Buscador de las cartas del Rebe de Lubavitch</p>
      </header>

      <main id="principal" className="entrada-caja">
        {/* La región viva: quien usa lector de pantalla tiene que enterarse
            de que el código salió, o de que el código estaba mal, sin que la
            página se recargue. */}
        <p className="solo-lectores" role="status" aria-live="polite">
          {error || aviso}
        </p>

        {momento === "mirando" && <p className="entrada-nota">Un momento…</p>}

        {momento === "correo" && (
          <form onSubmit={pedirElCodigo} className="entrada-form">
            <h2>Entrar</h2>

            {/* GOOGLE PRIMERO, Y NO ES CASUAL. Es un clic contra «abrí el
                mail, copiá seis números, volvé y pegalos». El del correo
                queda abajo para quien no tenga cuenta de Google o no quiera
                usarla. Es un enlace y no un botón porque lo que hace es irse
                de la página, y así anda aunque el javascript no haya
                cargado. */}
            <a className="con-google" href={`/api/entrada/google${colaDelVolver()}`}>
              <span aria-hidden="true" className="con-google-g">
                G
              </span>
              Entrar con Google
            </a>

            <p className="entrada-o">o con tu correo</p>

            <p className="entrada-nota">
              Te mandamos un código de seis dígitos. No hace falta contraseña.
            </p>
            <label htmlFor="correo">Correo</label>
            <input
              id="correo"
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(ev) => setEmail(ev.target.value)}
              placeholder="vos@ejemplo.com"
              required
            />
            <button type="submit" className="principal" disabled={esperando}>
              {esperando ? "Mandando…" : "Mandame el código"}
            </button>
          </form>
        )}

        {momento === "codigo" && (
          <form onSubmit={entrarConElCodigo} className="entrada-form">
            <h2>Revisá tu correo</h2>
            <p className="entrada-nota">
              Mandamos un código de seis dígitos a <b>{email}</b>. Si no aparece, fijate
              en el correo no deseado.
            </p>
            <label htmlFor="codigo">Código</label>
            <input
              ref={cajaCodigo}
              id="codigo"
              type="text"
              // `one-time-code` es lo que hace que el teléfono ofrezca el
              // código apenas llega, sin tener que ir a buscarlo.
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={codigo}
              onChange={(ev) => setCodigo(ev.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              required
            />
            <button type="submit" className="principal" disabled={esperando}>
              {esperando ? "Entrando…" : "Entrar"}
            </button>
            <button type="button" className="entrada-secundario" onClick={() => setMomento("correo")}>
              Usar otro correo
            </button>
          </form>
        )}

        {momento === "pagar" && (
          <div className="entrada-form">
            <h2>Te falta la suscripción</h2>
            <p className="entrada-nota">
              Entraste como <b>{email}</b>, pero esta cuenta no tiene una suscripción al
              día. Se paga por mes con Mercado Pago y se puede dar de baja cuando quieras,
              desde tu propia cuenta de Mercado Pago.
            </p>
            <button type="button" className="principal" onClick={irAPagar} disabled={esperando}>
              {esperando ? "Abriendo…" : "Suscribirme"}
            </button>
            <button type="button" className="entrada-secundario" onClick={mirarSiYaPuede}>
              Ya pagué, volvé a fijarte
            </button>
            <button type="button" className="entrada-secundario" onClick={salir}>
              Salir
            </button>
          </div>
        )}

        {error && <p className="entrada-error">{error}</p>}
        {aviso && !error && <p className="entrada-aviso">{aviso}</p>}
      </main>
    </div>
  );
}
