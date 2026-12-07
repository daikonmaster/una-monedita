# UnaMonedita

App de finanzas personales conectada a Notion. Registrás gastos e ingresos en menos de 10 segundos desde el celular, ves cuánta plata tenés hoy y analizás el período en desktop. Tus datos viven en TU Notion: la app no tiene base de datos propia.

**Producción:** https://una-monedita-three.vercel.app

> Este README describe cómo está compuesta la app y qué hace. Se actualiza en el mismo commit que cualquier cambio de funcionalidad o estructura (regla 7 de `CLAUDE.md`).

---

## Stack

- **Next.js 16** (App Router, Turbopack), React 19, TypeScript, pnpm
- **Tailwind v4** con tokens CSS propios (`app/globals.css`); casi todo el estilo es inline sobre esos tokens
- **Diseño:** sistema cyber brutalista "Franco Recabarren" (origen en Claude Design; `app/globals.css` es su traducción). Fuentes: JetBrains Mono (toda la UI) y Anton (titulares y cifras grandes). Radio 0, sin sombras ni degradados, grilla de 40px, seleccionado = invertido, mayúsculas por CSS
- **lucide-react**: iconos, registro explícito de ~180 en `lib/icon-registry.ts`
- **@notionhq/client v5** + helpers REST (`lib/notion/client.ts`): Notion como base de datos, solo del lado del servidor
- **jose**: cookie cifrada (JWE) con la conexión a Notion
- **zod v4**: validación de pedidos
- **Vercel**: deploy por CLI

---

## Cómo se entra (sin contraseña)

La app **no tiene usuario ni contraseña**. Conectar tu Notion es el ingreso:

1. Duplicás la plantilla de Notion a tu cuenta (6 bases de datos; las 2 de Hábitos la app las crea sola).
2. Creás una integración en [notion.so/my-integrations](https://www.notion.so/my-integrations) y la compartís con tu página (menú ⋯ → Conexiones).
3. Abrís la app: sin conexión te lleva a **`/setup`**. Pegás el **token** de la integración y la **URL** de tu página, y tocás **Conectar**. La app encuentra las 6 bases sola.

Qué pasa después:

- La conexión queda en **una cookie cifrada de ese dispositivo** (`__Host-um_notion` en producción, `um_notion` en desarrollo). El servidor no guarda nada.
- **Recordar en este dispositivo** (marcado por defecto): la cookie dura 400 días. Sin recordar, se borra al cerrar el navegador (y vence a las 24 h). En la app instalada siempre recuerda.
- **Respaldo para Safari (iPhone):** Safari borra las cookies al cerrar el navegador, así que con "Recordar" la app guarda además una copia del mismo valor cifrado en el almacenamiento local del navegador (`um.conn`) y, si la cookie desaparece, la restaura sola al abrir `/setup` (verás "Reconectando…"). Nunca se guarda tu token de Notion en claro. Se borra al desconectar o cuando el token deja de servir. Los dispositivos ya conectados crean su copia solos la próxima vez que abren la app.
- El gestor de contraseñas (llavero de iCloud, Chrome) ofrece guardar el token y la URL para completarlos en otro dispositivo.
- **iPhone:** la app instalada en la pantalla de inicio tiene sus propias cookies, separadas de Safari. Conectala una vez dentro de la app instalada.
- **Ajustes → Notion:** muestra el estado, **Cambiar de cuenta de Notion** (vuelve a `/setup`) y **Desconectar Notion** (borra la cookie de este dispositivo y te lleva a `/setup`). Tus datos quedan en Notion.
- Si el token deja de servir (lo regeneraste, o quitaste la integración de la página), la app te lleva a `/setup` con el aviso correspondiente.

Los dispositivos que estaban conectados con la versión anterior (con contraseña) se migran solos a la cookie nueva.

## Compartir la app

Cada persona usa **su propia cuenta de Notion**: no hay datos compartidos entre usuarios.

- **Recomendado:** cada persona hace su propio deploy desde un fork (ver "Tu propia copia" abajo y `DEPLOY.md`). Así el servidor es suyo.
- Una misma instalación puede servir a varias personas: cada navegador trae su cookie y ve solo su Notion. Pero el servidor usa tu token para leer tu Notion, así que conectá solo en una instalación tuya o de alguien de confianza.
- Si se pierde un dispositivo: en notion.so/my-integrations regenerá el token de la integración y volvé a conectar. Desconectar solo borra la cookie de ese dispositivo; el token sigue siendo válido en Notion hasta que lo regeneres.

---

## Tu propia copia (fork + Vercel)

Cualquiera puede tener su propia UnaMonedita gratis, con sus datos en su Notion. No hace falta saber programar ni configurar variables.

### 1. Instalar

1. **GitHub:** entrá a [github.com/fdrecabarren/una-monedita](https://github.com/fdrecabarren/una-monedita) con tu cuenta y tocá **Fork** → **Create fork**.
2. **Vercel:** creá tu cuenta en [vercel.com](https://vercel.com) entrando con GitHub (plan Hobby, gratis). **Add New → Project** → importá tu fork `tu-usuario/una-monedita` → **Deploy**. No cargues ninguna variable.
3. **Notion:** abrí la [plantilla](https://app.notion.com/p/UNA-MONEDITA-3795c48e39b6803da9abf7ab40919b39) (con tu sesión de Notion iniciada) y tocá **Duplicar**. Creá una integración en [notion.so/my-integrations](https://www.notion.so/my-integrations) y conectala a tu página copiada (menú ⋯ → Conexiones).
4. **App:** abrí la dirección que te dio Vercel (`algo.vercel.app`). Te lleva a `/setup`: pegá el token y la URL de tu página y tocá **Conectar**.

El paso a paso con más detalle (y qué hacer si algo falla) está en [`DEPLOY.md`](DEPLOY.md).

> El botón **Deploy with Vercel** (en `DEPLOY.md`) también instala, pero crea una copia independiente que **no recibe actualizaciones**. Si querés las mejoras futuras, usá fork.

### 2. Recibir actualizaciones

Cuando el repositorio original cambia, tu fork **no se actualiza solo**: GitHub muestra en tu fork el aviso "This branch is X commits behind". Vercel, en cambio, sí despliega solo cada vez que tu fork cambia. Hay dos formas de traer los cambios:

- **A mano (siempre funciona):** en tu fork, **Sync fork** → **Update branch**. En un par de minutos Vercel publica la versión nueva.
- **Automático (recomendado):** el repo trae el workflow [`.github/workflows/sync-upstream.yml`](.github/workflows/sync-upstream.yml), que sincroniza tu fork una vez por día. GitHub lo deja apagado en los forks, así que hay que activarlo **una sola vez**:
  1. En tu fork, pestaña **Actions** → **I understand my workflows, go ahead and enable them**.
  2. Elegí el workflow **Sincronizar con el original** → **Enable workflow** (si aparece) → **Run workflow** para probarlo.
  3. Listo: desde ahí tu fork se pone al día solo cada día, y Vercel despliega solo.

Cuándo el automático no alcanza (se resuelve con **Sync fork** a mano):

- Si el original cambió archivos de `.github/workflows/` (GitHub no deja que Actions los copie).
- Si editaste tu fork y tus cambios chocan con los del original. Si solo usás la app, no edites el fork.
- Si tu fork pasa 60 días sin cambios, GitHub pausa los workflows programados: volvé a activarlo en **Actions**.

En Vercel no hay que hacer nada: cada actualización de tu fork se despliega sola. Tus datos no se tocan nunca, porque viven en tu Notion.

### 3. Recomendaciones

- **`AUTH_COOKIE_SECRET` (opcional, recomendado):** sin ella la app funciona, pero algún deploy puede pedirte conectar Notion otra vez. Para evitarlo: Vercel → tu proyecto → **Settings → Environment Variables** → `AUTH_COOKIE_SECRET` = un texto al azar de 32+ caracteres (`openssl rand -base64 32`), en Production y Preview → **Redeploy**. No la cambies después.
- **No cargues** `NOTION_TOKEN`, `NOTION_DB_*` ni `DEV_AUTH_BYPASS` en Vercel: son solo para desarrollo local.
- **Dominio propio:** Vercel → **Settings → Domains**. No hay que cambiar código; la primera vez por el dominio nuevo hay que conectar Notion otra vez.
- **Tu token de Notion es tu llave:** no lo compartas. Si lo perdés o se filtró, regeneralo en notion.so/my-integrations y volvé a conectar.
- **Plan gratis de Notion:** si el workspace se queda sin bloques, Notion no deja crear movimientos nuevos (la app lo avisa). Se arregla en Notion, no en la app.

### Para quien mantiene el repo original

Cada cambio llega a todos los forks, así que:

- **Si agregás una propiedad o base a Notion**, la app tiene que crearla sola al conectar (como `ensureSubscriptionsSchema` en `/api/setup`) y además hay que agregarla a la plantilla. Si no, las copias ya instaladas se rompen.
- **No agregues variables de entorno obligatorias:** un fork las desconoce y el deploy fallaría. Si hace falta una, que tenga un valor por defecto que funcione.
- **No pongas URLs, IDs ni datos personales fijos en el código:** todo sale de la conexión de cada persona.
- Mantené la plantilla de Notion publicada con **Permitir duplicar como plantilla** activado.

### Para agentes (IA)

- **Trabajar en el código:** leé primero [`CLAUDE.md`](CLAUDE.md) (reglas, arquitectura, caveats de Notion y Vercel). Este README describe qué hace la app.
- **Operar los datos de un usuario por la API de Notion:** usá [`docs/NOTION-SCHEMA.md`](docs/NOTION-SCHEMA.md) (bases, propiedades, valores válidos y recetas). Desde la app, Ajustes → Mantenimiento → **Publicar guía para agentes** la copia en el Notion del usuario con los IDs de **sus** bases.
- Los IDs de bases que aparecen en `CLAUDE.md` y `docs/NOTION-SCHEMA.md` son los de la instalación original: en un fork, los de cada persona salen de su conexión (`/api/me?full=1`).
- No deployar en otra cuenta de Vercel que no sea la del dueño del fork, y no commitear `.env.local`.

---

## Pantallas y funcionalidades

SPA con navegación interna (sin cambio de ruta). Móvil: barra inferior con 5 pestañas (Resumen, Movimientos, Calendario, Hábitos, Ajustes); **Fijos** se abre desde una tarjeta en Resumen (con el contador del mes) y vuelve con ‹. Desktop (>760px): sidebar con 6 pantallas (Resumen, Movimientos, Calendario, Fijos, Hábitos, Ajustes) y los botones **Agregar gasto / ingreso** (atajos `g` / `i`). **Categorías** cuelga de Ajustes en móvil y en desktop.

| Pantalla | Qué hace |
|----------|----------|
| **Resumen** | **Disponible hoy**, tira Ingresos / Gastos / Balance del período, donut por categoría, leyenda con presupuestos, comparativa y promedio |
| **Movimientos** | Lista agrupada por categoría, edición y borrado, filtro por tipo y categorías, y presupuestos con barra de avance (en meses completos) |
| **Calendario** | Grilla mensual con totales por día, detalle del día, balance del mes y saldo al cierre |
| **Fijos** | Gastos e ingresos recurrentes, con ✓ para registrar cada pago y contador mensual |
| **Categorías** | CRUD, tienda de iconos y colores, presupuesto mensual por categoría de gasto |
| **Hábitos** | Hábitos y tareas con tilde diario, puntos y nivel, estadísticas por semana/mes/año y logros |
| **Ajustes** | Moneda, saldo, tema, estilo del resumen, Notion y mantenimiento |

**Guía en la app:** `/guia.html` (`public/guia.html`, página estática) explica cómo funciona todo; se abre desde Ajustes → "Cómo funciona la app".

### Resumen

- **Disponible hoy** (barra inferior en el móvil, tarjeta en desktop): toda tu plata, acumulada. Es el saldo inicial más todo lo registrado hasta hoy. **No depende del período que estés mirando** ni cambia al pasar de mes: tenés 1000, gastás 100 → 900, cobrás 400 → 1300, cambia el mes → sigue 1300. Tocarlo abre **Tu saldo** (cuenta del período y desglose por día / semana / mes).
- **Tira del período:** Ingresos, Gastos y Balance (ingresos − gastos) del día, semana, mes, año o rango personalizado. Ingresos y Gastos son también el selector de lo que muestra el donut.
- **Donut:** gastos o ingresos por categoría. La cifra del centro se ajusta al hueco del anillo (montos de 4+ cifras no se montan sobre el aro). Tres estilos de lista en el móvil: Anillo, Leyenda, Grilla.
- **Presupuestos:** si el rango es un mes completo, cada categoría de gasto con presupuesto muestra gasto vs límite ("€ 6 de € 30"). Solo el límite se marca, para distinguirlo del gasto: barra violeta mientras vas bien, barra con trama y límite en violeta desde el 80% (si el presupuesto tiene el aviso al 80%), y barra de tinta llena con el límite invertido al superarlo.
- Navegación `‹ ›` por período; tocar la etiqueta abre el selector de rango.

### Movimientos

- Agrupados por categoría (con una sola categoría filtrada, lista plana por fecha). Tocar un movimiento lo edita.
- **Calculadora del monto** con tecla "=" (también "=" y Enter del teclado resuelven la cuenta), decimales con coma en cualquier operando y resta con "−".
- **Presupuestos:** con el rango en un mes completo (y sin filtrar solo ingresos), cada categoría de gasto con presupuesto muestra siempre, abierta o cerrada, su avance: "Presupuesto € 6 de € 30" con barra y los mismos estados que el Resumen. Las categorías con presupuesto pero sin gastos en el mes también aparecen ("Sin movimientos", en cero). En otros rangos (semana, año, personalizado) no se muestran.
- **Cómo se pagó:** al cargar un gasto se elige Efectivo, Bizum, Débito o Crédito (opcional; solo gastos, no ingresos). Viene preseleccionado el último que usaste en ese dispositivo, y la lista lo muestra junto a la fecha ("12 oct · Bizum"). Se guarda en la propiedad `PaymentMethod` de Transactions, que la app crea sola en tu Notion.

### Fijos

Lista de gastos e ingresos fijos (alquiler, suscripciones, sueldo). Cada fila dice, **para el mes en curso**: "Vence 26 oct", "Pendiente · vence hoy", "Pendiente · venció 26 sep" o "Pagado 28 sep". El **✓** abre el mismo modal de "Agregar gasto", precargado, y al confirmar crea el movimiento y avanza el próximo vencimiento. El contador **N/M pagados** se calcula contra el mes calendario: al cambiar de mes vuelve a 0 solo (los fijos que no le tocan al mes, como un anual, no cuentan).

### Hábitos

- **Hoy:** dos listas, "Hábitos" y "Tareas de hoy". Cada fila muestra el icono, la frecuencia, el progreso del período ("2/3 esta semana"), la racha y un tilde de 44 px; las que ya cumplieron su meta bajan al final. El tilde es instantáneo (optimista) y se guarda en Notion (`HabitLogs`, una página por hábito y mes); tocar el nombre abre el editor. **+ Nuevo** crea uno.
- **Puntos:** hábito tildado +10, tarea hecha +5, y bonus al cumplir la meta del período (semanal +20, mensual +50, anual +200). Cada 250 puntos subís un nivel; la tarjeta muestra el total, el avance al siguiente y lo sumado esta semana. Archivar un hábito conserva su historial y sus puntos.
- **Estadísticas:** selector Semana / Mes / Año con ‹ › (propios de esta pantalla, no tocan el período del Resumen), total de tildes y, por hábito, hechos/esperados con barra.
- **Logros:** grilla de insignias; las logradas van invertidas y las pendientes en trama con su avance.
- **Editor:** Tipo (Hábito / Tarea), nombre, icono, frecuencia (Hábito: Diaria, Semanal, Mensual, Anual; Tarea: Una vez, Diaria), "Veces por semana/mes/año" (1–7 / 1–31 / 1–366) y fecha para las tareas de una vez. Archivar pide confirmación.

### Ajustes

- **Moneda** para nuevos movimientos (€ / $ / US$).
- **Saldo: "¿Cuánta plata tenés hoy? (efectivo + banco)".** Escribís lo que tenés y la app calcula el saldo inicial para que el Disponible de hoy sea exactamente eso. Desde ahí cada gasto resta y cada ingreso suma.
- **Tema:** automático, claro u oscuro. Un solo acento: los ingresos van en tinta, los gastos y el acento en violeta, el lima marca solo el Disponible hoy, y las categorías conservan su color.
- **Estilo del resumen** en el móvil.
- **Notion:** estado, cambiar de cuenta, desconectar.
- **Mantenimiento:** *Preparar Notion* (agrega las propiedades que falten: las de Subscriptions y `PaymentMethod` en Transactions; esto ya se hace solo al conectar en `/setup`, así que el botón queda como respaldo para conexiones viejas) y *Publicar guía para agentes* (publica `docs/NOTION-SCHEMA.md` en tu Notion, con los IDs de tus bases en lugar de los de ejemplo).

---

## Cómo se calcula el saldo

Glosario (se usa tal cual en la UI):

| Término | Qué es |
|---------|--------|
| **Disponible hoy** | Saldo inicial + ingresos − gastos de todo lo fechado hasta hoy. Es el número grande de la app |
| **Balance diario / semanal / mensual / anual / del período** | Ingresos − gastos del rango que estás mirando |
| **Saldo al inicio** | Saldo inicial + todo lo anterior al comienzo del rango |
| **Saldo hoy / Saldo al 30 sep / Saldo previsto** | Saldo al inicio + balance del período, contado hasta hoy (rango que contiene hoy), hasta el fin del rango (ya pasó) o hasta su fin (futuro). Solo en la hoja Tu saldo |

Reglas:

- El **saldo inicial** vive en `Accounts.InitialBalance` (cuenta "Principal") y se calcula desde "¿Cuánta plata tenés hoy?". **Puede ser negativo** (si ya registraste más movimientos de los que explica tu plata actual).
- Los movimientos con fecha futura no cuentan hasta que llega el día (se avisa cuántos hay).
- Las transferencias no son ingreso ni gasto: se ignoran.
- La app no convierte monedas: el saldo suma todo sin conversión (la hoja Tu saldo avisa si se mezclan).
- Los movimientos sin fecha no entran en ningún total.

---

## Seguridad

- **Una sola credencial:** la cookie cifrada (JWE `dir`/`A256GCM`, clave derivada de `AUTH_COOKIE_SECRET` o, si falta, de una generada al compilar) con el token y los IDs de las bases. `httpOnly`, `SameSite=Lax`, `Secure` y prefijo `__Host-` en producción.
- **Sin cookie válida solo se ve `/setup`:** páginas redirigen a `/setup`, la API responde `401 { code: "notion_disconnected" }`.
- **CSRF:** como `/setup` es público, el proxy corta antes de cualquier ruta (`lib/auth/csrf.ts`): a `/api/*` no se llega navegando desde otro sitio, las escrituras exigen mismo origen (`Origin` / `Sec-Fetch-Site`) y el cuerpo debe ser `application/json` (un formulario ajeno no puede enviarlo). Evita que otro sitio conecte tu navegador al Notion de un atacante.
- **Límite de intentos** en `/api/setup` (10 cada 15 minutos por IP) y en `/api/setup/restore` (20).
- **Respaldo de la conexión (`um.conn`):** copia del mismo JWE de la cookie en localStorage, para que Safari iOS no pida reconectar al cerrarse. Es cifrado con el secreto del servidor (nunca el token en claro), pero a diferencia de la cookie `httpOnly` lo puede leer el JS de la página: trade-off aceptado. Se borra al desconectar, con token rechazado o si el servidor la declara inválida.
- **Sin respaldo de servidor:** `lib/notion/*` exige las credenciales de cada pedido; nunca cae a variables de entorno. Las `NOTION_*` y `DEV_AUTH_BYPASS` son solo para desarrollo en `localhost` (el bypass exige `NODE_ENV=development`, `DEV_AUTH_BYPASS=1` y un host local, así que no sirve desde la red local ni con DNS rebinding). **Nunca** definirlas en Vercel.
- **Rotar `AUTH_COOKIE_SECRET`** desconecta a todos los dispositivos. Sin esa variable, `next.config.ts` genera una clave al azar al compilar (`.next/cache/um-auth-secret`, inlineada como `UM_BUILD_SECRET` en el código del servidor): la app funciona sin configurar nada, pero si se rehace el build sin esa caché la clave cambia y hay que reconectar. `/setup` lo avisa.
- **`POST /api/seed?reset=1`** archiva todas las categorías: es POST con JSON y mismo origen, no un link.

---

## Bases de datos Notion

| Base | Qué usa la app |
|------|----------------|
| Transactions | Gastos e ingresos (monto, moneda, fecha, categoría, nota, medio de pago en gastos, fijo que lo originó) |
| Accounts | Solo `InitialBalance` de la cuenta "Principal" (o la primera no archivada) |
| Categories | Nombre, tipo (Gasto/Ingreso), icono Lucide y color hex |
| Subscriptions | Los gastos e ingresos fijos (frecuencia, día del mes, próximo vencimiento, último pago, estado) |
| Budgets | Presupuesto mensual por categoría (límite, aviso al 80%) |
| FX Rates | Está en la plantilla pero la app no la usa |

Esquema completo en [`docs/NOTION-SCHEMA.md`](docs/NOTION-SCHEMA.md) (también se publica dentro de Notion desde Ajustes → Mantenimiento).

> **@notionhq/client v5:** `databases.query` se eliminó. Usar siempre `queryDatabase()` de `lib/notion/client.ts` (REST directo). Con el plan gratis de Notion, si el workspace agota sus bloques, crear páginas devuelve `403 restricted_resource` (la app lo avisa); se arregla en Notion.

---

## API

Todas las rutas (salvo `/api/setup` y `/api/setup/restore`) requieren la cookie de conexión. Los fallos de Notion responden `502 { error, code, message }`; un token rechazado, `401 { code: "notion_token_invalid" }`.

| Ruta | Método | Función |
|------|--------|---------|
| `/api/setup` | POST | Conecta Notion (`notionToken`, `pageUrl`, `remember`): valida el token, encuentra las 6 bases, agrega las propiedades que falten a Subscriptions y Transactions (`PaymentMethod`; si falla, no bloquea), crea las bases de Hábitos si faltan (también best-effort) y guarda la cookie. Pública, con límite de intentos |
| `/api/setup` | DELETE | Desconecta este dispositivo (borra la cookie). Idempotente |
| `/api/setup/restore` | POST / GET | POST `{ value }`: restaura la cookie desde la copia `um.conn` de localStorage (`401 backup_invalid` si no sirve). GET: devuelve `{ value }` de la cookie recordada para crear esa copia (`404` si no hay). Pública, con CSRF y límite de intentos |
| `/api/me` | GET | Estado de la conexión `{ connected, via, remember }`; `?full=1` suma los IDs y la página padre |
| `/api/transactions` | GET / POST | Lista por año (`?year=`) / crea (`paymentMethod` opcional, solo gastos) |
| `/api/transactions/[id]` | PATCH / DELETE | Edita (`paymentMethod: null` lo borra) / borra |
| `/api/transactions/history` | GET | `?before=YYYY-MM-DD`: todo lo anterior (alimenta el saldo) |
| `/api/accounts/opening` | GET / PUT | Saldo inicial (`Accounts.InitialBalance`) |
| `/api/categories`, `/api/categories/[id]` | GET, POST / PATCH, DELETE | CRUD (DELETE archiva) |
| `/api/subscriptions`, `/api/subscriptions/[id]` | GET, POST / PATCH, DELETE | CRUD de fijos |
| `/api/subscriptions/[id]/pay` | POST | Registra el pago: crea el movimiento y avanza `NextChargeDate`; `409` si ya estaba registrado |
| `/api/subscriptions/migrate` | POST | Agrega a Subscriptions las propiedades que falten y crea las bases de Hábitos si no existen (re-emite la cookie; devuelve `backup` si cambió) |
| `/api/budgets`, `/api/budgets/[id]` | GET, POST / PATCH | Presupuestos mensuales |
| `/api/habits` | GET / POST | Lista `{ habits }` / crea (`name`, `kind`, `frequency`, `target`, `date?`, `icon?`; combinaciones y metas validadas) |
| `/api/habits/[id]` | PATCH | Edita; `status: "Archivado"` lo archiva |
| `/api/habits/[id]/toggle` | POST | `{ date, done, name }`: tilda o destilda un día (idempotente) |
| `/api/habits/logs` | GET | Todos los tildes mensuales `{ logs }` |
| `/api/habits/prepare` | POST | Crea las bases Habits y HabitLogs si faltan y re-emite la cookie con sus ids (`{ ok, created, backup? }`) |
| `/api/notion/guide` | POST | Publica la guía de agentes en tu Notion |
| `/api/seed` | POST | Siembra las categorías de diseño si no hay ninguna; `?reset=1` archiva todo y resiembra |

**Hábitos (backend):** las bases `Habits` y `HabitLogs` se crean solas, junto a las demás, al conectar (`/api/setup`), al usar "Preparar Notion" o la primera vez que se abre Hábitos con una conexión vieja (`/api/habits/prepare`); no hay que tocar la plantilla. Sus ids viajan en la cookie (opcionales: una cookie anterior sigue valiendo). Mientras no existan, las rutas de hábitos responden `409 { code: "habits_not_ready" }`. En desarrollo con `DEV_AUTH_BYPASS` los ids salen de `NOTION_DB_HABITS` / `NOTION_DB_HABIT_LOGS` (opcionales). Si el workspace no tiene bloques libres, Notion no deja crearlas (`restricted_resource`) y la app lo avisa.

Sembrar categorías desde la consola del navegador, con la app abierta y conectada:

```js
await fetch("/api/seed", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).then((r) => r.json());
```

---

## Setup local

```bash
pnpm install
cp .env.example .env.local
```

En `.env.local` se recomienda:

```env
AUTH_COOKIE_SECRET=   # mínimo 32 caracteres: openssl rand -base64 32
```

Es opcional: `pnpm dev` funciona sin `.env.local`, pero sin la variable la clave se genera sola y la conexión se pierde si borrás la carpeta `.next`. Después `pnpm dev` y abrí http://localhost:3000: te lleva a `/setup` para conectar tu Notion, igual que en producción.

Opcional, **solo en tu máquina**: para saltar `/setup` con tus credenciales (solo funciona abriendo por `localhost`), agregá `DEV_AUTH_BYPASS=1`, `NOTION_TOKEN` y los `NOTION_DB_*` (ver `.env.example`). Esas credenciales leen tus datos reales.

Para probar desde el celular en la misma red, conectá por `/setup` (el bypass no aplica fuera de localhost): `pnpm dev --hostname 0.0.0.0`.

---

## Tests

Funciones puras sin dependencias de pruebas: se compilan con `tsc` a `node_modules/.cache/um-tests` y se corren con `node`.

```bash
npx tsc scripts/test-recurrence.ts scripts/test-balance.ts scripts/test-date-range.ts scripts/test-session.ts scripts/test-csrf.ts scripts/test-guide.ts scripts/test-habits.ts --outDir node_modules/.cache/um-tests --module commonjs --moduleResolution node --target es2021 --esModuleInterop --skipLibCheck --strict
node node_modules/.cache/um-tests/scripts/test-recurrence.js
node node_modules/.cache/um-tests/scripts/test-balance.js
node node_modules/.cache/um-tests/scripts/test-date-range.js
node node_modules/.cache/um-tests/scripts/test-session.js
node node_modules/.cache/um-tests/scripts/test-csrf.js
node node_modules/.cache/um-tests/scripts/test-guide.js
node node_modules/.cache/um-tests/scripts/test-habits.js
```

Además: `pnpm type-check`, `pnpm lint` y `pnpm build`.

---

## Deploy

Ver [`DEPLOY.md`](DEPLOY.md) para instalar tu propia copia. Para desplegar un fork sin configurar nada:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffdrecabarren%2Funa-monedita&project-name=una-monedita&repository-name=una-monedita)

Para el deploy de este proyecto:

```bash
npx vercel --prod --yes
```

Solo en el team `franco-s-projects02`, proyecto `una-monedita` (ver las reglas de cuenta en `CLAUDE.md`). La única variable recomendada es `AUTH_COOKIE_SECRET` (sin ella la app funciona, pero cada nuevo deploy puede pedir reconectar los dispositivos).

---

## Estructura del proyecto

```
app/
  (app)/dashboard/      # SPA principal (server: carga inicial con la cookie → client)
  setup/                # Conectar Notion: page.tsx (servidor) + setup-form.tsx (cliente)
  api/                  # setup, me, transactions, accounts, categories, subscriptions,
                        # budgets, notion/guide, seed
  globals.css           # Design system: tokens CSS, temas claro/oscuro, clases del sistema
  layout.tsx            # Fuentes (JetBrains Mono, Anton), metadata, script de tema antes del primer paint
  manifest.ts           # PWA manifest

components/app/
  AppRoot.tsx           # StoreProvider + Shell
  store.tsx             # Estado global: movimientos por año, Disponible, rango, fijos,
                        # presupuestos, preferencias; apiFetch (401 → /setup)
  Shell.tsx             # Layout responsivo (sidebar / barra inferior)
  screen-dashboard.tsx  # Resumen   screen-movimientos.tsx   screen-calendario.tsx
  screen-recurrentes.tsx  # Fijos   screen-categorias.tsx    screen-ajustes.tsx
  balance.tsx           # PeriodSummary, Monedero, BalanceCard, hoja "Tu saldo"
  ui.tsx                # SegmentedControl, RangeNav, CenterBalance, BudgetAmount/BudgetBar, Toast, StateView
  Donut.tsx  Coin.tsx  Icon.tsx  Sheet.tsx  useElementSize.ts
  screen-habitos.tsx    # Hábitos: Hoy, Puntos, Estadísticas, Logros
  modal-*.tsx           # nuevo movimiento, tienda de iconos, fijo, hábito, rango, filtros

lib/
  auth/                 # session.ts (cookie cifrada), csrf.ts, rate-limit.ts
  notion/               # client.ts + una librería por base + schemas, errores, payments
  balance.ts            # Disponible hoy y saldo del período (funciones puras)
  budget.ts             # Estado de un presupuesto (ok / cerca / superado)
  recurrence.ts         # Fechas de fijos, estado y contador mensual
  date-range.ts         # Motor de rangos (día/semana/mes/año/personalizado)
  format.ts             # Moneda, fechas, ajuste de fuente
  icon-registry.ts  icon-catalog.ts  tx-filter.ts  utils.ts

proxy.ts                # Acceso: secreto, CSRF, rutas públicas, cookie, migración
.github/workflows/      # sync-upstream.yml: los forks se sincronizan solos con el original
scripts/                # test-*.ts (puros), publish-notion-guide.ts, gen-icons.mjs
docs/NOTION-SCHEMA.md   # Esquema de las 8 bases para agentes
```

---

## Categorías por defecto (seed)

**Gastos:** Comida, Supermercado, Transporte, Casa, Servicios, Ropa, Ocio, Salud, Café, Mascotas, Educación, Regalos, Deporte, Farmacia, Viajes, Combustible, Suscripciones, Restaurant

**Ingresos:** Salario, Changas, Ahorros, Freelance, Inversiones, Venta
