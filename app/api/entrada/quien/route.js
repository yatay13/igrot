// ¿Quién está del otro lado, y puede pasar?
//
// Es la ÚNICA ruta que renueva la sesión. El pase de Supabase dura una hora;
// el de refresco, meses. Si la renovación estuviera repartida por todas las
// rutas, dos pedidos a la vez podrían canjear el mismo pase de refresco —que
// se usa UNA sola vez— y el segundo tiraría la sesión abajo sin motivo.
// Juntándola acá, las demás rutas sólo miran y contestan 401 si el pase
// venció; la página llama a ésta, que lo renueva, y vuelve a intentar.

import { noEsDeAca, vieneDeOtroSitio } from "../../../lib/guardias.js";
import {
  GALLETITA_REFRESCO,
  GALLETITA_SESION,
  conGalletitas,
  dueñoDelPase,
  galletita,
  galletitasDeLaSesion,
  galletitasVacias,
  renovarSesion,
} from "../../../lib/cuentas.js";
import { estaAlDia, hayQuePagar } from "../../../lib/puerta.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(pedido) {
  if (vieneDeOtroSitio(pedido)) return noEsDeAca();

  // Con el cobro apagado, el sitio está abierto y no hace falta nada.
  if (!hayQuePagar()) {
    return Response.json({ cobroPrendido: false, entro: true, alDia: true });
  }

  const contar = async (usuario, galletitas) => {
    let alDia = false;
    try {
      alDia = await estaAlDia(usuario);
    } catch {
      alDia = false;
    }
    const r = Response.json({
      cobroPrendido: true,
      entro: true,
      email: usuario.email || "",
      alDia,
    });
    return galletitas ? conGalletitas(r, galletitas) : r;
  };

  try {
    const pase = galletita(pedido, GALLETITA_SESION);
    const usuario = pase ? await dueñoDelPase(pase) : null;
    if (usuario) return contar(usuario, null);

    // El pase no sirve. Antes de mandar a nadie a entrar de nuevo, se prueba
    // con el de refresco: es la diferencia entre «no te pido el código nunca
    // más» y «te lo pido todos los días».
    const refresco = galletita(pedido, GALLETITA_REFRESCO);
    if (!refresco) {
      return Response.json({ cobroPrendido: true, entro: false }, { status: 200 });
    }

    const r = await renovarSesion(refresco);
    if (!r.bien || !r.cuerpo?.access_token) {
      // El refresco tampoco sirve: se limpian las dos galletitas para que la
      // próxima vez no se vuelva a intentar con basura.
      return conGalletitas(
        Response.json({ cobroPrendido: true, entro: false }),
        galletitasVacias()
      );
    }

    const nuevo = r.cuerpo.user || {};
    return contar({ id: nuevo.id, email: nuevo.email }, galletitasDeLaSesion(r.cuerpo));
  } catch {
    return Response.json({ error: "no se pudo verificar la sesión" }, { status: 503 });
  }
}
