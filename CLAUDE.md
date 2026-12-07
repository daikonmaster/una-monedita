# Una Monedita — CLAUDE.md

App de finanzas personales de Franco Recabarren. Registra gastos e ingresos en Notion desde el celular en <10s, analiza reportes en desktop.

**URL producción:** https://una-monedita-three.vercel.app  
**Dev local:** `pnpm dev` → http://localhost:3000 (o 3001 si 3000 ocupado)  
**Red local:** http://100.66.44.7:3001

## Stack

- Next.js 16 (App Router), TypeScript, Tailwind v4, pnpm
- Notion como base de datos (workspace "Notion de Franco Recabarren")
- Integración Notion: "UNA MONEDITA"
- jose (cookie cifrada JWE con la conexión a Notion), zod v4
- **lucide-react** (iconos, trazo cuadrado; NO Phosphor)
- Vercel deployment (proyecto `una-monedita`, team `franco-s-projects02`, user `francorecabarren-8052`; projectId `prj_KtMp6hZWEoPSIcVIKI1kiEZuIEsz`)

## Design system: cyber brutalista (sistema "Franco Recabarren", claro/oscuro)

Reemplaza al sistema Monefy (Nunito + Fraunces, verde, radios, sombras). Definido en `app/globals.css` (su cabecera y comentarios son la fuente de verdad) con CSS vars por tema. El sistema de origen vive en Claude Design (artefacto "Franco Recabarren"); `app/globals.css` es su traducción a la app.
- App = SPA client-side: Resumen (donut), Movimientos, Calendario, Hábitos, Fijos, Ajustes y Categorías, navegación interna. Móvil: 5 pestañas (Resumen, Movimientos, Calendario, Hábitos, Ajustes); Fijos se abre desde una tarjeta en Resumen (con ‹ para volver) y Categorías desde Ajustes → "Categorías y presupuestos"; desktop: sidebar con /01 Resumen, /02 Movimientos, /03 Calendario, /04 Fijos, /05 Hábitos, /06 Ajustes (Categorías también dentro de Ajustes) y los botones Agregar gasto/ingreso arriba (atajos `g` / `i`).
- Modales: todos usan `components/app/Sheet.tsx` (`role="dialog"`, foco que entra y vuelve, trap de Tab, Escape) + `SheetHeader` + `ConfirmRow` (confirmación destructiva dentro del sheet). Nunca dos sheets apilados.
- Avisos: `Toast` (ui.tsx) dentro del Shell; `notice = { kind: "error" | "success", text }`; los errores no se cierran solos, los éxitos a los 2.5 s.
- Fuentes (next/font en `app/layout.tsx`): **JetBrains Mono** (`--font-jb` → `--font-mono`, toda la UI, pesos 400/500/700) y **Anton** (`--font-anton` → `--font-display`, clase `.display`, solo titulares y cifras de 22px o más). `.num` y `.amount` son mono 700 tabular; `.num-coin` y `.sheet-title` son Anton.
- Leyes: radio 0 en todo (red `!important` sobre `.app-root *`; único redondo `.dot`; los tokens `--r-*` valen 0), sin sombras ni degradados, hairline 1px `--line` y control 1.5px `--ink`, seleccionado = invertido (`.is-inv`, nunca "fondo suave + texto de color"), mayúsculas por CSS (`text-transform`; nunca reescribir los strings), grilla de 40px visible en `.app-root`. Foco visible global violeta de 3px; `prefers-reduced-motion` respetado. Texto mínimo 11px, objetivos táctiles 44px.
- **Un color = un significado** (tokens en `app/globals.css`): `--ink`/`--paper` (texto y fondo); ingresos = tinta (`--income`); gastos y acento = violeta (`--violet`, `--expense`: enlaces, foco, barras de datos); lima (`--lime`, `.is-lime`) solo para el "Disponible hoy", siempre como fondo con `--on-lime`. Colores de categoría `--cat-*` y los hex de Notion son datos y se conservan: `CatBubble` es cuadrado, color pleno, borde tinta y glifo `--on-cat`. Los nombres viejos (`--bg`, `--surface`, `--text`, `--accent*`, `--income*`, `--expense*`) siguen existiendo y apuntan a la paleta nueva. `.is-lime` e `.is-inv` reasignan los tokens de texto para sus hijos. No usar `#fff` fijo.
- Tema: `Theme = "system" | "light" | "dark"` (default `system`). El tema resuelto vive en `<html data-theme>`; un script en `app/layout.tsx` lo escribe antes del primer paint y el store lo mantiene. Los tokens están en `:root` + `[data-theme]` para que resuelvan fuera de `.app-root`.
- Acento: un solo acento (violeta). El selector de color, `data-accent` y `um.accent` ya no existen; el store borra `um.accent` viejo al cargar.
- Clases del contrato: `.card` / `.card-hero` (única receta de tarjeta, borde 1.5px; `.card-hero` trae marcas + en las esquinas, `.mk` se las da a otro bloque con `position: relative`), `.btn` y variantes (`-primary` tinta, una por pantalla; `-accent` violeta; `-ghost`; `-block`), `.seg` (SegmentedControl, `role="radiogroup"`), `.field` / `.field-wrap` (inputs sin borde propio), `.tag` (`inv`, `v`, `lime`), `.track` + `.fill` (`near` = trama, `over` = tinta), `.eyebrow`, `.label`, `.sec-label` (numeración fija en `Shell.tsx`: /01 Resumen, /02 Movimientos, /03 Calendario, /04 Fijos, /05 Hábitos, /06 Ajustes), `.kicker`, `.bracket`, `.caption`, `.link`, `.hatch`, `.rule`, `.row`, `.statusbar`, `.sr-only`.
- Bordes móvil (`Shell.tsx` + `globals.css`): `.app-root` mide `100dvh` (el viewport visible real, en todos los navegadores), así que el documento no scrollea; el scroll vive en cada `.app-scroll`. Solo en iOS (`@supports (-webkit-touch-callout: none)`) y solo con el shell (`html:has(.app-shell)`, clase solo del root de `Shell.tsx`) se traba el documento (`overflow: hidden`) y se apaga el rebote (`overscroll-behavior: none` en html/body, `contain` en `.app-shell .app-scroll`). En Android no: con cualquiera de los dos en la raíz Chrome apaga el pull-to-refresh, la única forma de recargar la PWA instalada. `/setup` usa `.app-root` pero no `.app-shell`, y sigue scrolleando. **Nunca `100vh`/`100lvh` en el shell:** en el móvil miden la pantalla con las barras del navegador ocultas y toda la app scrollea (pasó con `100lvh` en iOS). Header: `max(10px, safe-area-inset-top - 8px)`. `.mobile-nav`: `max(8px, inset inferior)`; en pestaña de Safari iOS `max(14px, …)` porque la píldora flotante de la URL monta ~13px sobre la página (ahí el inset es 0); en standalone vuelve al inset. `.chin-tint` (tira fija de 2px `--surface` bajo la nav): Safari 26 ignora `theme-color` y tiñe la franja de su barra con el fondo del elemento fijo que toca el borde inferior. Móvil: `touch-action: manipulation`; botones y nav sin selección ni menú de mantener presionado (el resto del texto, como los IDs de Notion en Ajustes, se puede copiar). `store.tsx` copia `--bg` a `meta[name="theme-color"]` al cambiar el tema.
- Iconos: **lucide-react** vía `lib/icon-registry.ts` (registro explícito ~180 nombres, tree-shaken) + `components/app/Icon.tsx`. Trazo cuadrado (`strokeLinecap="square"`, `miter`, grosor máx. 1.75).
- Categorías guardan `Icon` (nombre Lucide PascalCase) + `Color` (hex) en Notion.
- Tienda de Iconos: catálogo en `lib/icon-catalog.ts` (`GROUPS`, `COLORS`, `ALL`).
- Preferencias (theme/dashStyle/currency/focus/period) persisten en localStorage (`um.theme/um.dash/um.currency/um.focus/um.period`). `um.conn` guarda la copia de respaldo de la conexión (ver Auth; la maneja `lib/conn-backup.ts`, no el store). `um.pay` guarda el último medio de pago usado en el modal de gasto (lo lee `modal-new-entry.tsx`, no el store). `um.carry` y `um.accent` ya no existen (el saldo siempre es acumulado y hay un solo acento; el store los borra).

## Notion — IDs y caveats críticos

```
NOTION_PARENT_PAGE_ID=36d5c48e-39b6-8096-ada7-ddbef6dbefa8
NOTION_DB_TRANSACTIONS=36d5c48e-39b6-8172-ba4b-c2c59fa3fe6f
NOTION_DB_ACCOUNTS=36d5c48e-39b6-812a-864a-df660a69585e
NOTION_DB_CATEGORIES=36d5c48e-39b6-8193-b122-ce5da3528802
NOTION_DB_SUBSCRIPTIONS=36d5c48e-39b6-81fd-b57c-c1d4033101e1
NOTION_DB_BUDGETS=36d5c48e-39b6-81b5-be41-ed826914438b
NOTION_DB_FX_RATES=36d5c48e-39b6-8195-b489-d81b1bd2b9c8
```

`NOTION_TOKEN` NO va acá en texto plano: vive solo en `.env.local` (desarrollo en
localhost). En Vercel NO se define: cada persona conecta su Notion en `/setup`. Esquema completo de las 8 bases (props, tipos, valores válidos, ejemplos
de payload) documentado para agentes en [docs/NOTION-SCHEMA.md](docs/NOTION-SCHEMA.md)
y espejado como página "📖 Guía del sistema (para agentes)" dentro de la página
principal de Notion (publicada por `scripts/publish-notion-guide.ts`).

**@notionhq/client v5 — cambio crítico:**
- `databases.query` REMOVIDO del SDK
- `dataSources.query` requiere DS IDs inaccesibles via integration token
- **USAR SIEMPRE** `queryDatabase()` de `lib/notion/client.ts` — llama REST `/v1/databases/{id}/query` directo
- `pages.create` y `pages.update` siguen funcionando vía SDK normal
- `pages.update` con `in_trash: true` para borrar
- **Límite de bloques del plan gratis:** si el workspace agota sus bloques, Notion responde `403 restricted_resource` ("This workspace has used all of its free blocks") a todo `pages.create` (gastos, fijos, categorías) pero las lecturas y los `pages.update` siguen andando. En la app se ve como "Notion no deja crear más…". Se arregla en Notion (revisar el uso del plan del workspace, liberar espacio o mejorar el plan), no con código.

## Auth (sin contraseña: conectar Notion es el ingreso)

- No hay `APP_PASSWORD` ni login. La única credencial es la cookie **`__Host-um_notion`** (producción) / `um_notion` (desarrollo): JWE `dir`/`A256GCM` con el token de Notion y los 6 IDs de bases (+ `habits` / `habitLogs`, opcionales: una cookie vieja sin ellos sigue valiendo), clave = SHA-256(`"um_notion:v1:" + AUTH_COOKIE_SECRET`), audiencia `um_notion`. `httpOnly`, `SameSite=Lax`, `Secure` + prefijo `__Host-` en producción. "Recordar en este dispositivo" = 400 días; sin recordar, cookie de sesión del navegador y vence a las 24 h. El servidor no guarda nada.
- Cada dispositivo/persona trae su propia cookie y ve solo su Notion: una instalación puede servir a varias personas. `lib/notion/*` exige `creds: NotionCreds` en cada llamada y **nunca** cae a variables de entorno.
- Código: `lib/auth/session.ts` (cookie, `resolveNotionCreds(cookieHeader, host)`, `getNotionCredsFromRequest`, `getConfigStatus`, `secretProblem`, `usingBuildSecret`, `devAuthBypass`), `lib/auth/csrf.ts` (`csrfVerdict`, puro), `lib/auth/rate-limit.ts`.
- Proxy (`proxy.ts` en raíz; Next.js 16 usa `proxy.ts`, NO `middleware.ts`, y se exporta como `proxy`). Orden: (1) `secretProblem()` → 503; (2) **CSRF de `/api/*` antes de todo lo demás**; (3) bypass de desarrollo; (4) públicas por igualdad exacta: `/setup`, `/api/setup` y `/api/setup/restore`; (5) atajos de compatibilidad: `/login` redirige, `/api/auth` DELETE 200 / POST 410 (**TODO 2026-11-15: borrar**); (6) cookie válida → pasa; (7) migración de la cookie vieja `um_session` (reescribe el header Cookie del pedido y setea la nueva); (8) sin credenciales: páginas → `/setup?reason=missing|expired`, API → `401 { error:"Notion no conectado", code:"notion_disconnected" }`.
- CSRF (necesario porque `/api/setup` es público y las cookies son `SameSite=Lax`): a `/api/*` no se llega navegando cross-site; las escrituras exigen `Sec-Fetch-Site: same-origin` y `Origin` = host (https en producción, `Origin: null` bloqueado); POST/PUT/PATCH exigen `Content-Type: application/json` (415). Todo `fetch` de escritura del cliente debe mandar ese header (también `body: "{}"` en POST sin cuerpo).
- `/api/setup` POST: valida el token (`users/me`), busca las 6 bases hijas de la página, crea las de Hábitos si faltan (`ensureHabitsDatabases`, también best-effort y sus ids van en la cookie), prepara Subscriptions (agrega Type/DueDay/LastChargedDate/EndDate si faltan) y Transactions (`PaymentMethod`, `ensureTransactionsSchema`), ambos best-effort: un fallo solo se loguea y no bloquea, límite 10 intentos / 15 min por IP, setea la cookie. DELETE: la borra (idempotente). `/api/me` → `{ connected, via: "cookie"|"legacy"|"dev"|null, remember }`.
- **Respaldo de la conexión en localStorage (`um.conn`):** Safari en iOS borra la cookie al cerrar el navegador aunque dure 400 días, y habría que reconectar Notion cada vez. Con "recordar", `/api/setup` POST devuelve además `backup` (el MISMO JWE de la cookie, nunca el token en claro) y el cliente lo guarda en `localStorage["um.conn"]` (`lib/conn-backup.ts`: `readConnBackup`/`saveConnBackup`/`clearConnBackup`). Si la cookie desaparece, `/setup` (sin `reason`, o `missing`/`expired`) llama `POST /api/setup/restore { value }`, que valida el JWE (descifra y `remember`) y vuelve a setear la cookie; muestra "Reconectando…" mientras tanto. `GET /api/setup/restore` devuelve el valor de la cookie vigente (404 si no hay una recordada) para que un dispositivo ya conectado cree su copia (`AppRoot` y `/setup` lo piden una vez si no hay copia). La copia se borra al desconectar (Ajustes), con `reason=revoked`, ante `401 backup_invalid` y si volvemos a `/setup` <30 s después de conectar sin cookie (marca `um.justConnected` en sessionStorage: evita el bucle de restauraciones cuando el navegador rechaza cookies). Trade-off aceptado: a diferencia de la cookie `httpOnly`, el JS del origen puede leer ese blob (credencial al portador hasta que venza o se rote `AUTH_COOKIE_SECRET`). Límite de 20 intentos / 15 min por IP en el POST.
- **Desarrollo local:** `devAuthBypass(host)` exige `NODE_ENV=development` + `DEV_AUTH_BYPASS=1` + host `localhost`/`127.0.0.1`/`[::1]`; entonces usa las credenciales de `.env.local`. Nunca definir `DEV_AUTH_BYPASS` ni `NOTION_*` en Vercel.
- Cliente: cualquier 401 de la API (`HttpError.expired`) = sin conexión; `apiFetch` (store) avisa una vez y hace `location.replace("/setup?reason=expired")`, o `reason=revoked` si el cuerpo trae `code: "notion_token_invalid"` (Notion rechazó el token). La página del dashboard también redirige a `/setup?reason=revoked` en ese caso. Las rutas envuelven las llamadas a Notion con `withNotionErrors` / `notionErrorResponse` para que un token rechazado siempre sea 401.
- `AUTH_COOKIE_SECRET` es la única variable recomendada (≥ 32 caracteres, distinta del ejemplo; si está definida y no sirve → 503). Si cambia, todos los dispositivos se desconectan. **Respaldo:** si no está definida, `next.config.ts` (`buildSecret()`) genera un secreto aleatorio al compilar en `.next/cache/um-auth-secret` (creación atómica con `linkSync`, porque Next evalúa la config en varios procesos) y lo expone como `UM_BUILD_SECRET`, que Next inlinea en el código del servidor (`process.env.UM_BUILD_SECRET` va literal). `secretProblem()` lo acepta y `usingBuildSecret()` lo detecta (`/setup` muestra un aviso). Así un fork desplegado sin configurar nada funciona; si se pierde la caché del build, la clave cambia y hay que reconectar. Fallos de Notion en la API → `502 {error, code, message}` vía `lib/notion/errors.ts` `notionErrorResponse()` (loguea `[op] failed:`; un `unauthorized` de Notion responde `401 notion_token_invalid`). Las credenciales se `.trim()`-ean.

## Estructura de páginas

SPA: única ruta visible `/dashboard` renderiza `<AppRoot>` (server fetch inicial → client). Navegación entre pantallas es interna por store (`screen`), NO por rutas. `app/(app)/page.tsx` redirige a `/dashboard`. `/setup` aparte (pública: conectar Notion; estado, motivo, "Recordar", llavero).

| Pantalla (interna) | Estado |
|------|--------|
| Resumen (donut A/B/C) | ✅ |
| Movimientos (agrupado + edición) | ✅ |
| Calendario (grilla + detalle día) | ✅ |
| Fijos / recurrentes (lista única compacta + ✓ Registrar pago + contador mensual) | ✅ |
| Hábitos (Hoy, Puntos, Estadísticas, Logros; ver sección Hábitos) | ✅ |
| Categorías (CRUD + Tienda Iconos; se abre desde Ajustes) | ✅ |
| Ajustes (moneda, saldo "¿Cuánta plata tenés hoy?", tema, dashStyle, Notion: cambiar/desconectar, mantenimiento) | ✅ |

## API Routes

| Ruta | Método | Función |
|------|--------|---------|
| `/api/setup` | POST/DELETE | Conecta Notion (cookie cifrada; `remember`) / desconecta este dispositivo. Pública, con CSRF y límite de intentos |
| `/api/setup/restore` | POST/GET | POST `{ value }`: restaura la cookie desde la copia `um.conn` de localStorage (401 `backup_invalid` si no sirve; pública, con CSRF y límite de intentos). GET: devuelve `{ value }` de la cookie recordada vigente para crear la copia (404 si no hay) |
| `/api/seed` | POST | Seedea set diseño si vacío; `?reset=1` archiva todo + reseedea (POST + JSON: no se dispara con un link) |
| `/api/transactions` | GET | Lista por año (`?year=YYYY`, paginado) |
| `/api/transactions` | POST | Crea transacción (`paymentMethod` opcional, solo gastos) |
| `/api/transactions/[id]` | PATCH/DELETE | Edita (`paymentMethod: null` lo borra) / borra (`in_trash`) |
| `/api/transactions/history` | GET | `?before=YYYY-MM-DD`: todos los movimientos anteriores (exclusivo), paginado en serie. Alimenta el saldo arrastrado |
| `/api/accounts/opening` | GET/PUT | Saldo inicial = `Accounts.InitialBalance` de la cuenta "Principal" (o la primera no archivada; PUT la crea si no existe) |
| `/api/categories` | GET | Lista (`?kind=Gasto\|Ingreso`) |
| `/api/categories` | POST | Crea categoría (name, kind, icon, color) |
| `/api/categories/[id]` | PATCH/DELETE | Edita / archiva (soft-delete) |
| `/api/subscriptions` | GET/POST | Lista recurrentes (`?status=`) / crea |
| `/api/subscriptions/[id]` | PATCH/DELETE | Edita / borra (`in_trash`) |
| `/api/subscriptions/[id]/pay` | POST | Registrar pago: crea Transaction con la fecha elegida por el usuario (default hoy) y avanza `NextChargeDate` un período; `409` si `expectedNext` no coincide (ya se había registrado) |
| `/api/subscriptions/migrate` | POST | "Preparar Notion": agrega las props que falten a Subscriptions y a Transactions (`PaymentMethod`) y asegura las bases de Hábitos (idempotente). Re-emite la cookie y devuelve `backup` (si recuerda) y `habitsError` (si las bases de Hábitos fallaron; no bloquea) |
| `/api/habits` | GET/POST | Lista `{ habits }` / crea (name, kind, frequency, target, date?, icon?; combinaciones y metas validadas). `409 habits_not_ready` si faltan las bases |
| `/api/habits/[id]` | PATCH | Edita; `status: "Archivado"` archiva |
| `/api/habits/[id]/toggle` | POST | `{ date, done, name }`: tilda/destilda un día (idempotente, `toggleDay`); devuelve el log del mes |
| `/api/habits/logs` | GET | Todos los logs mensuales `{ logs }` |
| `/api/habits/prepare` | POST | Crea Habits/HabitLogs si faltan y re-emite la cookie con sus ids (`{ ok, created, backup? }`); sin cookie (dev) devuelve los ids para `.env.local` |
| `/api/budgets` | GET | Lista presupuestos del mes (`?year=YYYY&month=1-12`) |
| `/api/budgets` | POST | Crea presupuesto (name, limit, currency, month, categoryId?) |
| `/api/budgets/[id]` | PATCH | Edita límite / recurring / alertAt80 |
| `/api/notion/guide` | POST | Publica `docs/NOTION-SCHEMA.md` como subpágina "📖 Guía del sistema" en Notion (creds de la conexión); reemplaza los IDs de ejemplo por los de la conexión (`personalizeGuide` en `lib/notion/markdown-blocks.ts`) |
| `/api/me` | GET | Estado de la conexión `{ connected, via, remember }`; `?full=1` además resuelve los DB IDs + página padre |

## Hábitos

Pantalla `/05 Hábitos` (`screen-habitos.tsx`, editor `modal-habito.tsx`). Lógica pura en `lib/habits.ts` (tests: `scripts/test-habits.ts`); Notion en `lib/notion/habits.ts`. Esquema → [docs/NOTION-SCHEMA.md](docs/NOTION-SCHEMA.md#habits).

- **Modelo:** DB `Habits` (Name, Kind `Hábito|Tarea`, Frequency, Target, Date, Icon, Status `Activo|Archivado`, Order) y `HabitLogs` = una página por hábito y mes (`Habit`, `Month` = `YYYY-MM-01`, `Days` = `"1,2,5,7"` ordenado/único, `Count`). Duplicados tolerados (se unen los días). Fechas siempre locales `YYYY-MM-DD` (`lib/date-range.ts`), nunca UTC.
- **Frecuencias:** Hábito ∈ Diaria/Semanal/Mensual/Anual; Tarea ∈ Una vez/Diaria. Meta: Diaria y Una vez = 1; Semanal 1–7; Mensual 1–31; Anual 1–366. El período se reinicia solo: semanas desde el **lunes**, mes calendario, año calendario (`countInPeriod` cruza meses). Una tarea "Una vez" vencida y sin hacer sigue en Hoy hasta tildarla.
- **Puntos:** tilde de hábito +10, tarea hecha +5; bonus al llegar a la meta del período: Semanal +20, Mensual +50, Anual +200 (Diaria 0). **Nivel = `floor(puntos / 250) + 1`**. Todo se calcula al leer (no se guarda).
- **Logros** (`achievements`): Primer paso, Racha de 7/30/100, Semana perfecta, Mes perfecto, 100 y 500 tildes, 10 y 50 tareas, Meta anual.
- **Archivar, no borrar:** `Status = Archivado` saca el hábito de Hoy y de los chequeos de "semana/mes perfecto", pero sus puntos y logros se conservan.
- **Carga perezosa:** el store pide hábitos y logs recién al abrir la pantalla. Si la cookie no trae ids de las bases o la API responde `409 habits_not_ready`, llama `POST /api/habits/prepare` (crea las bases, re-emite la cookie, guarda `backup` en `um.conn`) y reintenta una vez. Conexiones viejas siguen válidas.
- **Tildes optimistas:** se marcan al instante y se envían a `/api/habits/[id]/toggle` serializados por hábito+mes (la cola evita que dos tildes rápidos se pisen en Notion); si uno falla, el último fallo revierte los días tocados al último estado confirmado por el servidor (`setLocalDay` / `applyServerLog` / `revertToConfirmed`). El toggle del servidor es idempotente.
- Diseño: violeta para barras de datos, nunca lima; seleccionado = invertido (`.is-inv`); tap targets ≥ 44px.

## Gastos/ingresos fijos (recurrentes)

- DB Notion: `Subscriptions` (reusada, no es una hoja nueva). Frecuencias:
  Diaria/Semanal/Mensual/Bimestral/Trimestral/Semestral/Anual/Personalizada.
  Esquema completo → [docs/NOTION-SCHEMA.md](docs/NOTION-SCHEMA.md#subscriptions-gastosingresos-recurrentes--fijos-en-la-app).
- `DueDay` (1–31): día objetivo del mes; si no existe en el mes (31 en
  febrero) se clampea al último día — nunca salta de mes. Lógica en
  `lib/recurrence.ts` (`addInterval` / `subtractInterval`).
- **Sin registro automático ni cron.** Un fijo es una plantilla: solo se
  convierte en Transaction cuando el usuario toca el ✓ "Registrar pago" de su
  fila (el día que paga o le debitan). Ese botón abre el mismo modal calculadora
  de "Agregar gasto" (`components/app/modal-new-entry.tsx`) precargado con
  monto/categoría/nota del fijo; la fecha propuesta es **hoy** y se puede
  cambiar. Al confirmar se crea la Transaction con esa fecha, enlazada por
  `Subscription` (constancia del día de cada pago: se ve en "Pagos registrados"
  del editor) y `LastChargedDate` se actualiza; `NextChargeDate` avanza
  exactamente un período desde el vencimiento cubierto (`lib/recurrence.ts`
  `addInterval`); si hay varios períodos atrasados, cada uno se registra por
  separado. Lógica compartida en `lib/notion/payments.ts` `chargeSubscription()`.
- Pantalla Fijos: una sola lista (activos por vencimiento, pausados al final,
  cancelados ocultos). El estado de cada fila es **del mes en curso**
  (`monthStatus` en `lib/recurrence.ts`, con `today` del store): "Vence 26 oct",
  "Pendiente · vence hoy", "Pendiente · venció 26 sep", "Pagado 28 sep"
  (ingresos: "Cobrado"), "Próximo 15 mar" (no le toca este mes: anual, etc.) y
  "Pausado". El ✓ Registrar pago se destaca cuando hay algo para registrar.
  Encabezado: estimado mensual + contador **"N/M pagados"** = `monthCounter`
  (solo activos a los que les toca este mes). **Vuelve a 0 al cambiar de mes**
  porque se calcula contra el mes calendario, no contra "alguna vez se pagó".
  Limitación aceptada: Diaria/Semanal/Personalizada corta quedan "Vence" casi
  todo el mes (Notion guarda un solo próximo vencimiento).
- Editor de fijo (`modal-recurrente.tsx`): Tipo, Nombre, Monto, Categoría,
  Frecuencia, Día del mes (o cada N días si Personalizada). Un fijo nuevo arranca
  hoy y su primer vencimiento se deriva del día del mes.
- `AutoCreate`, `AlertDaysBefore` y `Notes` siguen en Notion por compatibilidad
  pero la app ya no los lee/edita (`AlertDaysBefore` se escribe con su default 3
  al crear; `AutoCreate` ya no se escribe).
- Props de la feature en la DB Subscriptions: `/api/setup` las agrega solo al
  conectar Notion (`ensureSubscriptionsSchema` en `lib/notion/subscriptions.ts`:
  `Type`/`DueDay`/`LastChargedDate`/`EndDate`, solo si faltan; idempotente). Para
  conexiones viejas queda Ajustes → Mantenimiento → **Preparar Notion** (llama
  `POST /api/subscriptions/migrate`, misma función, y además agrega
  `PaymentMethod` a Transactions con `ensureTransactionsSchema`).
- La guía para agentes (Hermes) se publica/actualiza desde Ajustes →
  Mantenimiento → **Publicar guía para agentes** (`POST /api/notion/guide`,
  usa las creds de la conexión de este dispositivo; no requiere `NOTION_TOKEN`).
  Fuente: [docs/NOTION-SCHEMA.md](docs/NOTION-SCHEMA.md).

## Resumen por rango de fechas

- Un único modelo de rango (`lib/date-range.ts`, puro) alimenta el Resumen:
  `Período` = Día/Semana/Mes/Año/Personalizado. `store.tsx` deriva `range`
  (`{start,end}`) del `anchor` + período elegido; `Personalizado` usa
  `customRange` (elegido a mano o vía atajos en `modal-range.tsx`).
- `PeriodPills` (pastillas) + `RangeNav` (`‹ etiqueta ›`, tocar abre el
  selector) en `ui.tsx`. `navRange(delta)` mueve el rango completo (para
  Personalizado, por el propio largo del rango). `month`/`year`/`navMonth` se
  mantienen aparte para el Calendario (comparten el mismo `anchor`).
- `visibleTx`/`totals` ya filtran por `range` en vez de mes fijo — cubre
  rangos que cruzan de año (`yearsIn(range)` dispara el fetch de cada año que
  falte). `prevRange`/`prevTotals` = mismo largo, tramo anterior — alimentan
  la comparativa (`ComparativeStats`). El gráfico de tendencia (`TrendBars`) se
  eliminó. `bucketsFor(range, unit)` se usa en el desglose de "Tu saldo".
- **Tira del período** (`PeriodSummary` en `balance.tsx`): Ingresos | Gastos |
  Balance del rango visible; Ingresos y Gastos son además el selector de foco del
  donut (radiogroup). Móvil: debajo del selector de período; desktop: columna
  derecha del hero.

## Saldo ("dinero en mi poder")

- Glosario (usar tal cual en la UI): **Disponible hoy** = saldo inicial + ingresos − gastos de todo lo fechado hasta hoy; es el número grande y **no depende del rango** que se mira (no cambia al navegar meses). **Balance diario/semanal/mensual/anual/del período** = ingresos − gastos del rango. **Saldo al inicio** = saldo inicial + todo lo anterior al rango (reemplaza a "Saldo anterior"). **Saldo hoy / Saldo al 30 sep / Saldo previsto** = saldo al inicio + balance del período contado hasta el corte (solo en la hoja "Tu saldo"). Nunca usar "Saldo" y "Balance" para el mismo número.
- Lógica pura en `lib/balance.ts` (`availableFor`, `initialForAvailable`, `netBetween`, `openingBalance`, `closingCutoff`, `carryFor`, `balanceSeries`) + `balanceLabel`/`bucketsFor(range, unit)` en `lib/date-range.ts`. Tests: `scripts/test-balance.ts` (compilar con `tsc` + node; ver README, sección Tests).
- **Siempre acumulado** (se eliminó la preferencia `carryOver`/`um.carry`). El store pide UNA vez `/api/transactions/history?before=<initialYear>-01-01` y carga los años desde `initialYear` hasta hoy; `available` (`loading | error | ready`) nunca muestra una suma parcial. `today` (store) se renueva al volver a la app y a medianoche.
- **Saldo inicial:** `Accounts.InitialBalance` vía `/api/accounts/opening`. Ya NO se edita a mano: Ajustes → Saldo → "¿Cuánta plata tenés hoy? (efectivo + banco)" llama `setAvailableToday(monto)`, que guarda `initialForAvailable(allTx, monto, hoy)` = monto − neto de todo lo fechado hasta hoy (**puede ser negativo**). Se bloquea mientras haya movimientos sin confirmar (`tmp-`) o el saldo esté calculándose.
- Cache por año: `loadedYears` (no `txByYear[y]`: `upsertTx` puede crear un año con solo un movimiento optimista). Al llegar un año se conservan los optimistas `tmp-`. `rangePending` evita el "Sin movimientos" falso mientras carga un año. Las transferencias no cuentan en totales ni saldo. La app no convierte monedas (la hoja "Tu saldo" avisa si se mezclan).
- UI en `components/app/balance.tsx`: `PeriodSummary`, `Monedero` (barra inferior móvil, siempre "Disponible hoy"; ojito para ocultar el monto, guardado en localStorage `um:hide-available`), `BalanceCard` (hero desktop), `BalanceSheet` ("Tu saldo": Disponible hoy + link "¿No coincide? Ajustalo" + cuenta del período + desglose por día/semana/mes, sin gráfico). Firma visual: `Coin.tsx` (la monedita; con brote si el balance del mes hasta hoy es positivo) solo junto al Disponible. Calendario: balance mensual, balance del día y saldo al cierre (`balanceBefore`).
- Los movimientos sin `Date` no entran en ningún total (los filtros de fecha de Notion los excluyen).

## Presupuestos por categoría

- DB Notion: `Budgets` (`lib/notion/budgets.ts` — `getBudgetsByMonth`,
  `createBudget`, `updateBudget`, todas con `creds: NotionCreds` obligatorio como las
  demás). Son **mensuales**: un presupuesto por categoría y mes (`Month` =
  primer día del mes).
- Se editan desde Categorías (campo "Presupuesto mensual" al editar una
  categoría de Gasto) → `store.setBudget(categoryId, limit)` hace upsert
  (PATCH si ya existe uno para el mes del `anchor`, POST si no).
- En el Resumen, `LegendList` (y las tarjetas del estilo C) solo cruzan gasto
  real vs límite cuando el rango visible es un mes completo
  (`isFullMonthRange`, en `lib/date-range.ts`); en Día/Semana/Año/rangos
  parciales vuelve a mostrar el % relativo normal.
- Estado y color: `lib/budget.ts` `budgetState(spent, limit, alertAt80)` →
  `{ ratio, level }`. `ok` por debajo del 80%; `near` del 80% al límite inclusive
  (solo si `AlertAt80`); `over` al superar el límite. Ya no hay verde/ámbar/rojo:
  `ok` = barra violeta (`--violet`) con el límite en `--text`; `near` = barra
  violeta con trama (`.track .fill.near`) y el límite en violeta; `over` = barra
  de tinta llena (`.fill.over`) y el límite como chip invertido (`--ink` sobre
  `--paper`). **Solo el valor del límite se marca**; el gasto queda neutro
  (`--text`) y el "de" / "/" en `--text-2`. Componentes en `ui.tsx`:
  `BudgetAmount` ("€ 6 de € 30", `short` para las tarjetas), `BudgetBar` y los
  mapas `BUDGET_TEXT` / `BUDGET_FILL`. No colorear a mano: usar siempre estos.
- Movimientos (`screen-movimientos.tsx`): con el mismo criterio de mes completo
  (y filtro de tipo distinto de Ingresos), cada categoría de gasto con
  presupuesto muestra siempre su `BudgetBlock` (abierta o cerrada), incluidas las
  que no tuvieron gastos en el mes (tarjeta "Sin movimientos", sin desplegar). Con
  una sola categoría filtrada (lista plana) el bloque va en una tarjeta arriba.

## Medio de pago

- Propiedad select `PaymentMethod` en Transactions (Efectivo / Bizum / Débito /
  Crédito, `PAYMENT_METHODS` en `lib/notion/schemas.ts`), **opcional y solo en
  gastos**. `UITx.pay` en el cliente. El modal de gasto (`modal-new-entry.tsx`)
  la elige con `SegmentedControl` y preselecciona la última usada (`um.pay`).
- `lib/notion/transactions.ts` asegura la propiedad antes de escribirla
  (`ensurePaymentProp`, una vez por base y por instancia del servidor): las
  conexiones existentes no vuelven a pasar por `/api/setup` y escribir un select
  en una propiedad que no existe falla. `pageToTransaction` tolera bases sin la
  propiedad y opciones desconocidas (→ `null`).

## Categorías (set actual)

**Gasto:** Comida·Utensils, Supermercado·ShoppingCart, Transporte·Car, Casa·House, Servicios·Plug, Ropa·Shirt, Ocio·Gamepad2, Salud·HeartPulse, Café·Coffee, Mascotas·PawPrint, Educación·GraduationCap, Regalos·Gift  
**Ingreso:** Salario·Wallet, Changas·Briefcase, Ahorros·PiggyBank  
(cada una con color hex — ver `app/api/seed/route.ts`)

## Componentes clave (`components/app/`)

- `AppRoot.tsx` — StoreProvider + Shell, recibe initial data del server
- `store.tsx`: context store wired a API (CRUD tx/categorías/fijos/presupuestos, rango de fechas, cache por año, `available`/`today`/`setAvailableToday`, theme/dashStyle). Todo `fetch` pasa por `apiFetch`: un 401 = Notion desconectado → aviso + `location.replace("/setup?reason=expired|revoked")`. Los errores de mutación llegan al toast con el motivo real del servidor (`HttpError` / `failureText`)
- `Shell.tsx` — layout responsive (Sidebar desktop / BottomNav móvil), nav (`NAV` con la numeración /01 a /06; en móvil Hábitos es pestaña y Fijos sale de una tarjeta en Resumen), `PageHead`, `statusbar` en el sidebar
- `Icon.tsx` — `Icon` (Lucide vía registry, trazo cuadrado) + `CatBubble` (cuadrado, color pleno, borde tinta, glifo `--on-cat`)
- `Donut.tsx`: donut SVG segmentado; expone `DonutInner` (ancho del hueco) para que `CenterBalance` ajuste la cifra
- `ui.tsx`: SegmentedControl (único estilo de selección; PeriodPills, Segmented), MonthNav (Calendario) / RangeNav (Resumen), CenterBalance (total del foco que se ajusta al hueco del anillo, sin saldo), ActionButton, Toast, StateView
- `Sheet.tsx` (Sheet, SheetHeader, ConfirmRow), `Coin.tsx`, `balance.tsx` (PeriodSummary, Monedero, BalanceCard, BalanceSheet)
- `screen-{dashboard,movimientos,calendario,categorias,recurrentes,habitos,ajustes}.tsx`
- `modal-new-entry.tsx` (calc), `modal-icon-store.tsx` (Tienda), `modal-recurrente.tsx` (fijos), `modal-habito.tsx` (hábitos/tareas), `modal-range.tsx` (selector de rango del Resumen)
- `lib/icon-registry.ts`, `lib/icon-catalog.ts`, `lib/format.ts`
- `lib/date-range.ts` — motor puro de rangos de fechas (Día/Semana/Mes/Año/Personalizado) para el Resumen
- `lib/notion/client.ts` — `queryDatabase()` helper REST
- `lib/notion/markdown-blocks.ts` — markdown → bloques Notion + publish helpers, usado por `scripts/publish-notion-guide.ts` y `/api/notion/guide`
- `lib/recurrence.ts`: motor de recurrencia de gastos/ingresos fijos (fechas, estado y contador mensual)
- `app/setup/`: `page.tsx` (servidor: estado + motivo) y `setup-form.tsx` (cliente: formulario, "Recordar", llavero)
- `lib/notion/budgets.ts` — CRUD de presupuestos mensuales por categoría
- `lib/habits.ts` — motor puro de hábitos (períodos, rachas, puntos, nivel, logros, estado optimista); solo imports relativos
- `lib/notion/habits.ts` — bases Habits/HabitLogs (`ensureHabitsDatabases`, CRUD, `setHabitDay`)
- `lib/auth/reissue.ts` — re-emite la cookie de conexión con los ids de las bases de Hábitos (prepare/migrate)

## Vercel deployment — caveats

### CUENTA DE DESPLIEGUE — regla dura

Esta app se despliega **SOLO** en la cuenta Vercel del dueño:

- **Panel:** https://vercel.com/franco-s-projects02
- **Team:** `franco-s-projects02` (`orgId: team_toBMZPWU7E3BymiNs85vb7l4`)
- **Proyecto:** `una-monedita` (`projectId: prj_KtMp6hZWEoPSIcVIKI1kiEZuIEsz`)
- **Usuario:** `francorecabarren-8052`

**Nunca** desplegar en otra cuenta, team o scope, ni siquiera si hay otra sesión
de Vercel activa de otro proyecto en esta máquina. Antes de cualquier deploy,
verificar el scope activo con `npx vercel whoami` y confirmar que
`.vercel/project.json` tiene el `orgId` y `projectId` de arriba. Si no coinciden,
**parar y preguntar** — no relinkear ni crear un proyecto nuevo por tu cuenta.

Mismo criterio para GitHub: el repo es `fdrecabarren/una-monedita`. En esta
máquina hay varias cuentas en `gh` y la activa suele ser otra
(`adamantiumagency-bit`), lo que hace fallar el push con 403. Cambiar con
`gh auth switch --user fdrecabarren`.

### Otros caveats

- Alias real de producción: **una-monedita-three.vercel.app** (NO `una-monedita.vercel.app` — ese es un proyecto viejo/duplicado en otra cuenta, ignorar).
- Para set/re-set env en Vercel: `echo 'valor' | npx vercel env add NAME production`. Usar `echo` (con newline). `printf '%s'` sin newline deja la var vacía.
- `vercel env pull` siempre devuelve `""` para vars custom (son Sensitive) — no sirve para verificar valores. Verificar via runtime/logs de Vercel.
- Env vars solo aplican a deploys **nuevos**. Tras cambiar vars, siempre hacer `npx vercel --prod --yes`.
- En Vercel solo debe existir `AUTH_COOKIE_SECRET` (idéntico en Production y Preview: si cambia, se pierden todas las conexiones). **No** definir `APP_PASSWORD`, `NOTION_*` ni `DEV_AUTH_BYPASS`.
- `una-monedita.vercel.app` apunta a build antiguo (sin GET `/api/transactions`, codebase vieja). No lo tocar.

## Reglas de desarrollo

1. **Avisar ANTES de instalar paquetes nuevos o cambios estructurales grandes**
2. Nunca commitear `.env.local`
3. Moneda: ARS (multi-moneda fuera de alcance)
4. Para añadir una transacción desde código: POST `/api/transactions`
5. El dashboard revalida con `router.refresh()` tras guardar — es server component
6. `lib/notion/transactions.ts` exporta `getTransactions`, `createTransaction`, `updateTransaction`, `deleteTransaction` (todas con `creds` obligatorio)
7. **Cada cambio de funcionalidad o estructura actualiza `README.md` (composición de la app y funcionalidades) en el mismo commit.**
8. Toda escritura del cliente a `/api/*` manda `Content-Type: application/json` (el proxy responde 415 si no). No exponer escrituras por GET.
9. **Forks:** cada cambio de `main` llega a los forks (Sync fork o `.github/workflows/sync-upstream.yml`). Una propiedad o base nueva de Notion se crea sola al conectar (patrón `ensureSubscriptionsSchema` en `/api/setup`) y se agrega a la plantilla; nada de variables de entorno obligatorias nuevas ni URLs/IDs/datos personales fijos en el código. Cambiar archivos de `.github/workflows/` obliga a los forks a sincronizar a mano (avisarlo en el PR).
