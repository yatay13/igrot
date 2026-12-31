# Cómo prender el cobro, paso a paso

El código ya está subido y **el cobro está apagado**: el sitio funciona hoy
igual que siempre. Nada de lo que sigue cambia nada hasta el último paso.

Son cinco pasos. Los primeros cuatro no cierran el sitio; el quinto sí.

---

## Antes de empezar: dos cosas que conviene saber

**1. El correo de Supabase manda 2 mensajes por hora, y sólo a tu propia
dirección.** Es el servidor de prueba que viene incluido. Para vos alcanza
para probar, pero **ninguna otra persona va a recibir el código** hasta que
pongas un servidor de correo propio (paso 2b). Si prendés el cobro antes de
eso, el único que va a poder entrar sos vos.

**2. Lo que te va a cobrar Mercado Pago.** La comisión la fijan ellos y
cambia; miralo en tu panel antes de poner el precio, porque sale de lo que
cobres.

---

## Paso 1 — La tabla en Supabase

1. Entrá a Supabase → el proyecto **Igres kodesh** → **SQL Editor**.
2. Abrí el archivo `sql/cuentas_y_suscripciones.sql` del repositorio y pegá
   todo el contenido.
3. Apretá **Run** y, si te pregunta, elegí **«Run and enable RLS»**.
4. Abajo te va a mostrar tres números. **Los tres tienen que dar 1, 0 y 1**:
   la tabla tiene RLS, no tiene ninguna política (o sea: nadie puede
   escribirla desde afuera) y la función es `security definer`.

---

## Paso 2 — Las cuentas en Supabase

### 2a. Que llegue un código y no un enlace

1. Supabase → **Authentication** → **Emails** (o «Email Templates»).
2. Abrí la plantilla **Magic Link** y agregale esta línea al texto:

   ```html
   <p>Tu código es: {{ .Token }}</p>
   ```

3. Hacé **lo mismo** con la plantilla **Confirm signup**. Las dos, no una:
   quien entra por primera vez recibe la segunda, y si esa no tiene el código
   no va a poder entrar nunca.
4. Guardá las dos.

### 2b. El servidor de correo propio (esto es lo que te falta para que entren otros)

1. Hacete una cuenta gratis en **Resend** (resend.com) o **Brevo**.
2. Supabase → **Project Settings** → **Authentication** → **SMTP Settings** →
   prendé **Enable Custom SMTP** y poné los datos que te dé Resend.
3. Guardá. Con esto el límite pasa de 2 a 30 mensajes por hora y le llegan a
   cualquiera.

> Si no hacés este paso, sólo vas a poder entrar vos. No es un error del
> sitio: es el límite del correo de prueba de Supabase.

---

## Paso 3 — Mercado Pago

1. Entrá a **mercadopago.com.ar/developers** con tu cuenta.
2. **Tus integraciones** → **Crear aplicación**. Ponele un nombre
   («Igrot Kodesh»), elegí que es para **suscripciones** / pagos online.
3. Adentro de la aplicación vas a necesitar dos cosas:
   - **Credenciales de producción** → copiá el **Access Token**.
   - **Webhooks** → **Configurar notificación**:
     - Dirección: `https://igrot.vercel.app/api/suscripcion/aviso`
     - Eventos: marcá **Suscripciones** (los que dicen
       `subscription_preapproval` y `subscription_authorized_payment`).
     - Guardá, y después apretá el ojito para ver la **Firma secreta** y
       copiala.

> **Importante:** no me pegues ninguna de las dos en el chat. Van derecho a
> Vercel, en el paso siguiente.

---

## Paso 4 — Las variables en Vercel

Entrá a **vercel.com** → proyecto **igrot** → **Settings** → **Environment
Variables**. Agregá estas, una por una, en **Production**:

| Nombre | Qué va adentro |
|---|---|
| `MP_ACCESS_TOKEN` | El Access Token de producción de Mercado Pago |
| `MP_FIRMA_SECRETA` | La firma secreta del webhook |
| `PRECIO_MENSUAL` | Cuánto sale por mes, en números (ej. `3500`) |
| `MONEDA` | `ARS` |
| `TITULO_SUSCRIPCION` | Lo que va a ver la gente en Mercado Pago (hasta 60 letras) |
| `ENTRAN_SIEMPRE` | Tu correo, para poder entrar siempre aunque algo falle |

**Todavía NO agregues `EXIGIR_SUSCRIPCION`.**

Después de agregarlas: **Deployments** → el último → los tres puntitos →
**Redeploy**. En Vercel una variable recién existe después de redesplegar.

---

## Paso 5 — Probar, y recién después cerrar

### Primero probá con el sitio abierto

1. Entrá a `https://igrot.vercel.app/entrar`.
2. Poné tu correo → **Mandame el código** → fijate que te llegue.
3. Poné el código → tiene que decirte que te falta la suscripción.
4. Apretá **Suscribirme** → te tiene que mandar a Mercado Pago con el precio
   que pusiste.
5. **Pagá de verdad** (es tu propia cuenta: la plata va de vos a vos menos la
   comisión). Volvé al sitio y fijate que ya te deje pasar.

Si algo de esto falla, **no sigas**: el sitio está abierto y no se rompió
nada. Contame qué pasó y lo arreglamos.

### Recién ahí, cerrar

1. Vercel → Environment Variables → agregá `EXIGIR_SUSCRIPCION` con el valor
   `si` (así, en minúscula).
2. Redeploy.
3. Abrí el sitio en una **ventana de incógnito**: tiene que mandarte a la
   pantalla de entrada.

### Si algo sale mal y querés volver atrás

Borrá `EXIGIR_SUSCRIPCION` en Vercel y redesplegá. El sitio vuelve a estar
abierto al instante. No hay nada más que deshacer.

---

## Cosas que vas a querer saber después

**Dejar entrar a alguien gratis.** Agregá su correo a `ENTRAN_SIEMPRE` en
Vercel, separado por comas, y redesplegá.

**Ver quién está suscripto.** En el SQL Editor:

```sql
select estado, estado_mp, count(*), max(tocada_el)
  from suscripciones group by 1, 2 order by 3 desc;
```

**Alguien pagó y no lo deja entrar.** Mirá en Vercel → el proyecto → Logs, y
buscá `aviso de Mercado Pago`. Si el aviso nunca llegó, revisá en Mercado
Pago que la dirección del webhook esté bien escrita.

**Un último recordatorio.** El texto de las Igrot Kodesh lo publica Kehot.
Cobrar por el acceso es distinto a tenerlo abierto, y es el único riesgo
serio de todo esto. Si en algún momento querés acercarte a Kehot para pedir
permiso, te ayudo a escribir la carta.
