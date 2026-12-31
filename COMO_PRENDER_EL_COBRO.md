# Cómo prender el cobro

**El cobro está apagado y el sitio funciona hoy igual que siempre.** Nada de
lo que sigue cambia eso hasta el último paso, y ese paso se deshace borrando
una variable.

---

## Lo que ya está hecho (no tenés que tocarlo)

- ✅ **La tabla de suscripciones**, en Supabase. Con RLS prendida, sin
  ninguna política —o sea que nadie la puede escribir desde afuera— y con una
  sola función de escritura, que es la que llama el aviso de Mercado Pago.
- ✅ **Las plantillas de correo**, las dos, en castellano y mandando un
  **código** en vez de un enlace. (Son dos y no una porque quien entra por
  primera vez recibe la otra.)
- ✅ **La dirección del sitio y la de vuelta** cargadas en Supabase, que es lo
  que hace falta para que ande la entrada con Google.
- ✅ **Todo el código**, probado y publicado: cuentas, el muro, la pantalla de
  entrada, Mercado Pago y la verificación de la firma de sus avisos.
- ✅ **El proyecto de Google Cloud** («Igrot Kodesh») creado, con la pantalla
  de consentimiento completa: nombre, tu correo de contacto y acceso para
  cualquiera con cuenta de Google. **(31/12)**
- ✅ **`SUPABASE_KEY_ESCRITURA` puesta en Vercel** y comprobada: el sitio
  escribe con la clave fuerte. **(31/12)**
- ✅ **Cerrada la puerta de servicio del muro de pago.** La función que anota
  los pagos —`anotar_suscripcion`, la que decide quién entra— podía
  ejecutarla cualquiera con la clave pública: alguien podía darse de alta como
  suscripto sin pasar por Mercado Pago. Ya no. **(31/12)**

Te quedan **una casilla y dos pasos**, y sólo porque necesitan tu firma,
tus claves o tu plata.

---

## Paso 1 — Cómo entra la gente

Hay que elegir uno de los dos. **Te recomiendo Google**, y te explico por qué:

| | Google | Código por correo |
|---|---|---|
| Qué hace la gente | un clic | abre el mail, copia 6 números, vuelve y los pega |
| Qué tenés que montar | credenciales de Google, una vez | un servidor de correo, y pelear para siempre con la carpeta de spam |
| Límite hoy | ninguno | **2 correos por hora, y sólo a tu dirección** |

Ese límite no es un error del sitio: es el correo de prueba de Supabase. Sin
arreglarlo, el único que puede entrar sos vos.

### Opción A — Google (recomendada)

**Ya está casi todo hecho.** El proyecto de Google Cloud existe y la pantalla
de consentimiento está completa. Falta esto, que no lo puedo hacer yo porque
es un acuerdo legal a tu nombre:

1. Entrá a **console.cloud.google.com**, arriba elegí el proyecto
   **«Igrot Kodesh»**, y andá a **Google Auth Platform**.
2. Tildá **«Acepto la Política de Datos del Usuario de los Servicios de las
   APIs de Google»** y dale a **Continuar** → **Crear**.
3. Avisame y yo sigo: creo las credenciales con la dirección de vuelta
   correcta y las pego en Supabase. No me las mandes por chat.

Si preferís hacerlo entero vos, es esto:

1. **Clientes** → **Crear cliente** → tipo **Aplicación web**.
2. En **URI de redireccionamiento autorizados** pegá exactamente esto:

   ```
   https://dsolvmsqnigirwgzpkhn.supabase.co/auth/v1/callback
   ```

3. Te va a dar un **ID de cliente** y un **secreto**.
4. Andá a Supabase → **Authentication** → **Sign In / Providers** → **Google**
   → prendelo, pegá los dos valores y guardá.
5. Volvé a Google Auth Platform → **Público** → **Publicar app**. Si no la
   publicás, sólo entran las cuentas que agregues a mano como «de prueba».

Listo. El botón «Entrar con Google» ya está en la pantalla de entrada.

### Opción B — Código por correo

1. Hacete una cuenta gratis en **Brevo** (brevo.com). Conviene sobre Resend
   porque Brevo te deja usar tu propia dirección como remitente sin tener que
   comprar un dominio.
2. Verificá tu dirección como remitente y pedí los datos de **SMTP**.
3. Supabase → **Authentication** → **Emails** → **SMTP Settings** → **Set up
   SMTP** → pegá los datos y guardá.

---

## Paso 2 — Mercado Pago

1. **mercadopago.com.ar/developers** → **Tus integraciones** → **Crear
   aplicación**. Nombre: «Igrot Kodesh». Para **suscripciones**.
2. **Credenciales de producción** → copiá el **Access Token**.
3. **Webhooks** → **Configurar notificación**:
   - Dirección: `https://igrot.vercel.app/api/suscripcion/aviso`
   - Eventos: marcá los de **Suscripciones**.
   - Guardá, apretá el ojito y copiá la **Firma secreta**.

> **No me pegues ninguna de las dos acá en el chat.** Van derecho a Vercel.

---

## Paso 3 — Vercel, probar, y prender

### 3a. Las variables

**vercel.com** → proyecto **igrot** → **Settings** → **Environment
Variables**. Agregá estas en **Production**:

| Nombre | Qué va adentro |
|---|---|
| `MP_ACCESS_TOKEN` | el Access Token de Mercado Pago |
| `MP_FIRMA_SECRETA` | la firma secreta del webhook |
| `PRECIO_MENSUAL` | cuánto sale por mes, en números (ej. `3500`) |
| `MONEDA` | `ARS` (si no la ponés, ya usa ARS sola) |
| `TITULO_SUSCRIPCION` | lo que ve la gente en Mercado Pago (hasta 60 letras). Si no la ponés, dice «Igrot Kodesh — acceso mensual» |
| `ENTRAN_SIEMPRE` | tu correo, para entrar siempre aunque algo falle |

**Todavía NO agregues `EXIGIR_SUSCRIPCION`.**

Después: **Deployments** → el último → los tres puntitos → **Redeploy**. En
Vercel una variable recién existe después de redesplegar.

> **El precio lo tenés que decidir vos**, así que `PRECIO_MENSUAL` es la única
> de esa lista que no es una clave y aun así no puedo poner yo.

### 3b. Probar con el sitio todavía abierto

1. Entrá a `https://igrot.vercel.app/entrar`.
2. Entrá (con Google, o con el código).
3. Te tiene que decir que te falta la suscripción. Apretá **Suscribirme**.
4. Te tiene que llevar a Mercado Pago con el precio que pusiste. **Pagá** (es
   tu cuenta: la plata va de vos a vos menos la comisión).
5. Volvé y fijate que ya te deje pasar.

Si algo falla acá, **no sigas**: el sitio está abierto y no se rompió nada.
Contame qué pasó.

### 3c. Cerrar

1. Agregá `EXIGIR_SUSCRIPCION` con el valor `si` (en minúscula) → Redeploy.
2. Abrilo en una ventana de incógnito: tiene que mandarte a la pantalla de
   entrada.

### Si querés volver atrás

Borrá `EXIGIR_SUSCRIPCION` y redesplegá. El sitio vuelve a estar abierto al
instante. No hay nada más que deshacer.

---

## Después

**Dejar entrar a alguien gratis:** sumá su correo a `ENTRAN_SIEMPRE`,
separado por comas, y redesplegá.

**Ver quién está suscripto**, en el editor SQL:

```sql
select estado, estado_mp, count(*), max(tocada_el)
  from suscripciones group by 1, 2 order by 3 desc;
```

**Alguien pagó y no lo deja entrar:** Vercel → el proyecto → Logs → buscá
`aviso de Mercado Pago`. Si el aviso nunca llegó, revisá que la dirección del
webhook esté bien escrita.

---

## Lo último, que no es técnico

El texto de las Igrot Kodesh lo publica **Kehot**. Cobrar por el acceso es
distinto a tenerlo abierto, y es el único riesgo serio de todo esto. Si
querés acercarte a ellos a pedir permiso, decime y te ayudo con la carta.
