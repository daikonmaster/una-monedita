# Hábitos y tareas en Una Monedita

## Contexto

Franco quiere una sección nueva dentro de Una Monedita para **definir hábitos y tareas, tildarlos, y ver cuántos lleva cumplidos en la semana, el mes y el año**, con **puntos y logros** que den ganas de cumplir. El objetivo es la productividad.

Por ahora la sección no se conecta con los ingresos. Se habló de eso y quedó como posible fase 2.

**Decisiones de Franco:**
- **Dónde se guarda:** opción 2. En Notion hay una página por hábito y por mes, y los días cumplidos van adentro. Así no se agota el límite de bloques del plan gratis, que ya bloqueó la creación de gastos una vez.
- **Metas:** cada hábito puede tener una meta de **N veces por período** (por ejemplo, "Gym 3 veces por semana").
- **Celular:** Hábitos ocupa la pestaña de Fijos. **Fijos se abre desde Resumen.**
- **Compu:** Categorías pasa a estar dentro de Ajustes y Hábitos ocupa su lugar en la barra lateral.
- **Construcción:** con subagentes **Sonnet** (`model: "sonnet"`).

**Qué no es:** no es una app aparte, no tiene notificaciones ni recordatorios, no mueve plata y no se conecta con transacciones (fase 2).

## Modelo de datos (Notion, 2 bases nuevas bajo la página padre)

**`Habits`** (definiciones)

| Prop | Tipo | Notas |
|---|---|---|
| Name | title | |
| Kind | select | `Hábito` · `Tarea` |
| Frequency | select | `Diaria` · `Semanal` · `Mensual` · `Anual` · `Una vez` (`Una vez` es solo para tareas) |
| Target | number | Veces por período, default 1 |
| Date | date | Solo para una tarea `Una vez`: el día en que toca |
| Icon | rich_text | Nombre de icono Lucide (registro existente) |
| Status | select | `Activo` · `Archivado`. Borrar = archivar, para que no se pierda el historial ni los puntos |
| Order | number | Orden en la lista |

**`HabitLogs`** (una página por hábito y por mes)

| Prop | Tipo | Notas |
|---|---|---|
| Name | title | Por ejemplo "Gym · 2026-12" |
| Habit | relation → Habits | |
| Month | date | Primer día del mes |
| Days | rich_text | Días cumplidos ordenados, sin repetir: `"1,2,5,7"`. Máximo una tilde por día |
| Count | number | Cantidad de días en `Days`, para que se lea fácil desde Notion |

Volumen estimado: unas 12 páginas por hábito por año.

Si dos dispositivos tildan el mismo mes al mismo tiempo, gana la última escritura. El servidor vuelve a leer la página justo antes de escribir, y se acepta ese riesgo.

## Cómo se crean las bases (patrón nuevo en el repo)

- Agregar a `lib/notion/client.ts` un helper `createDatabase(parentPageId, title, properties, token)` que hace `POST /v1/databases` con `Notion-Version: 2022-06-28`, en el mismo estilo que `updateDatabaseSchema`.
- `lib/notion/habits.ts` → `ensureHabitsDatabases(parentPageId, token)`:
  1. Busca entre los `child_database` de la página padre las bases tituladas `Habits` y `HabitLogs`, con el mismo recorrido de bloques que usa `app/api/setup/route.ts:94-126` (extraerlo a una función compartida).
  2. Crea las que falten. `HabitLogs.Habit` se crea con la relación apuntando al id de `Habits`.
  3. Corre `ensureDatabaseProps` por si les faltan propiedades.
  4. Devuelve `{ habits, habitLogs, created: string[] }`.
- **Cookie** (`lib/auth/session.ts`):
  - `NotionCreds.dbIds` suma `habits?` y `habitLogs?` como opcionales. En zod van `.optional()`; si fueran obligatorios, todas las cookies existentes dejarían de valer y desconectarían a todos.
  - Actualizar también `readLegacyCreds`, `credsFromEnv` (`NOTION_DB_HABITS` y `NOTION_DB_HABIT_LOGS`, opcionales), `GUIDE_EXAMPLE_DB_IDS` (`lib/notion/markdown-blocks.ts`), `DB_ID_LABELS` (`screen-ajustes.tsx`) y los fixtures de `scripts/test-session.ts` y `scripts/test-guide.ts`.
- **`/api/setup` POST:** las dos bases nuevas no entran en `DB_TITLE_MAP`, porque faltar no debe dar 400. Después de encontrar las 6 bases, llama a `ensureHabitsDatabases(pageId)` en modo best-effort y guarda los ids en la cookie.
- **Conexiones existentes:** `POST /api/habits/prepare`:
  1. Toma la página padre con `getDatabaseParentPageId(creds.dbIds.transactions)`.
  2. Llama a `ensureHabitsDatabases`.
  3. Vuelve a emitir la cookie con los ids nuevos, respetando `remember`.
  4. Si hay `remember`, devuelve también `backup` para que el cliente actualice `um.conn` con `saveConnBackup`.

  El cliente lo llama solo la primera vez que abre Hábitos sin ids. También lo llama el botón **Preparar Notion** de Ajustes → Mantenimiento, que agrega lo creado a `added`.
- Las rutas de hábitos devuelven `409 { code: "habits_not_ready" }` si la cookie no trae los ids. El cliente responde llamando a prepare y reintenta una vez.
- Error `403 restricted_resource` (sin bloques libres): mostrar el mensaje existente de "Notion no deja crear más…".

## API (patrón de `app/api/budgets/*` + `withNotionErrors`, CSRF y `checkMutationLimit`)

| Ruta | Método | Qué hace |
|---|---|---|
| `/api/habits` | GET | `{ habits }`, activos y archivados |
| `/api/habits` | POST | Crea (zod: name, kind, frequency, target, date?, icon?) |
| `/api/habits/[id]` | PATCH | Edita; `status: "Archivado"` archiva |
| `/api/habits/logs` | GET | `{ logs: [{ id, habitId, month, days:number[] }] }`, todos, paginado. Hacen falta todos para los puntos y logros históricos |
| `/api/habits/[id]/toggle` | POST | `{ date, done }`: busca o crea el log del mes, agrega o saca el día, actualiza `Count` y devuelve el log |
| `/api/habits/prepare` | POST | Busca o crea las bases y vuelve a emitir la cookie |

## Lógica pura: `lib/habits.ts` (con tests en `scripts/test-habits.ts`)

- `parseDays` / `serializeDays`.
- `periodBounds(freq, todayISO)`: día, semana con **lunes** como inicio (igual que `lib/date-range.ts`), mes o año. Reusar `startOfWeek`, `rangeFor` y `toISO` de `lib/date-range.ts`.
- `countInPeriod(habit, logs, today)`, `isDone` (`count >= target`), `progress` (`count/target`).
- `isDueToday(habit, today)`: una tarea `Una vez` aparece solo en su `Date`, y también si está atrasada y sin cumplir. Los hábitos aparecen siempre que no tengan la meta del período completa (cuando la cumplen quedan abajo, tildados).
- `streak(habit, logs, today)`: cantidad de períodos seguidos con la meta cumplida. El período en curso, si todavía no se cumplió, no corta la racha.
- `statsFor(range, habits, logs)`: tildes y % de cumplimiento por hábito en Semana, Mes o Año. Reusar `bucketsFor` para el desglose.
- **Puntos** (mi propuesta, se puede ajustar):
  - Cada tilde de hábito vale 10 y cada tarea cumplida vale 5.
  - Completar la meta del período suma un bonus: Diaria +0, Semanal +20, Mensual +50, Anual +200.
  - **Nivel** = `floor(puntos / 250) + 1`, con una barra que muestra cuánto falta para el siguiente.
- **Logros** (calculados a partir de los logs, no se guardan):
  - Primer paso (primera tilde).
  - Rachas de 7, 30 y 100.
  - Semana perfecta (todos los diarios, los 7 días).
  - Mes perfecto.
  - 100 y 500 tildes.
  - 10 y 50 tareas cumplidas.
  - Primer hábito anual cumplido.

## UI

- **Navegación** (`components/app/Shell.tsx`):
  - `Screen` suma `"habitos"`.
  - Compu: Resumen /01, Movimientos /02, Calendario /03, Fijos /04, **Hábitos /05**, Ajustes /06. Categorías sale de la barra lateral y se abre desde Ajustes también en la compu, con su encabezado como subpantalla de /06.
  - Celular: Resumen, Movimientos, Calendario, **Hábitos**, Ajustes. Fijos se abre desde una tarjeta en Resumen y tiene un chevron para volver a Resumen, con el mismo patrón que Categorías → Ajustes (`activeTab`, botón de volver).
  - Actualizar la numeración fija en CLAUDE.md.
- **Store** (`components/app/store.tsx`):
  - `habits`, `habitLogs` y `habitsState` (`loading | ready | error | not_ready`) se cargan de forma lazy al abrir Hábitos, con el patrón de budgets (`:766`), para no sumar una consulta a Notion en la primera carga.
  - Mutaciones: `addHabit`, `updateHabit`, `archiveHabit` y `toggleHabit(id, date)`. `toggleHabit` es **optimista**: cambia el log local al instante y revierte con `notifyFailure` si falla, con el patrón de `confirmSubscription` `:1277`.
  - `today` del store maneja el reinicio a medianoche.
- **`components/app/screen-habitos.tsx`:**
  1. **Hoy:** dos listas, Hábitos y Tareas de hoy. Cada fila tiene icono, nombre, tag con la frecuencia, progreso "2/3 esta semana", racha (icono `Flame` + número) y un botón tilde de 44px con `aria-pressed`, invertido cuando está cumplido (basado en `screen-recurrentes.tsx:86-94`). Botón "+ Nuevo".
  2. **Puntos:** `.card-hero` con puntos totales en Anton, nivel con `.track/.fill` hasta el siguiente nivel y puntos de esta semana.
  3. **Estadísticas:** `SegmentedControl` local (Semana/Mes/Año) y navegación ‹ etiqueta › con estado propio, sin tocar el `period` del Resumen. Muestra el total de tildes del período y, por hábito, "X/Y" con barra `.track`.
  4. **Logros:** grilla. Los desbloqueados van invertidos (`.is-inv`) y los bloqueados con `.hatch` y un texto de qué falta.
  5. Estados con `StateView`: cargando, vacío con un botón para crear el primer hábito, y error.
- **`components/app/modal-habito.tsx`:** copia de `modal-recurrente.tsx`. Campos: Tipo (Hábito/Tarea), Nombre, Icono (selector chico o `modal-icon-store` si se puede reusar sin apilar sheets), Frecuencia, Veces por período (solo hábitos) y Fecha (solo tareas `Una vez`). Footer con archivar (`ConfirmRow`) y guardar.
- Iconos nuevos en `lib/icon-registry.ts`: `Trophy`, `Target`, `ListChecks`, `SquareCheck`, `Award`.
- Respetar el sistema brutalista (CLAUDE.md): radio 0, seleccionado = invertido, violeta para barras de datos y nunca lima, mayúsculas solo por CSS, objetivos táctiles de 44px.

## Docs

- `docs/NOTION-SCHEMA.md`: secciones `### Habits` y `### HabitLogs` (plantilla: Budgets), filas en la tabla de bases, "las 6 bases" pasa a 8 y una receta "tildar un hábito".
- `CLAUDE.md`: sección "Hábitos", tabla de API, numeración de pantallas y navegación móvil.
- `README.md`: agregar `scripts/test-habits.ts` a los comandos de tests.

## Ejecución

- **Rama:** `feat/habitos` desde el HEAD actual (`fix/safari-conexion`, que tiene el respaldo de conexión que tocamos en `session.ts`).
- El árbol tiene **170 archivos modificados solo por fin de línea (CRLF)**, sin cambios de contenido. No se commitean: cada commit agrega solo los archivos de la feature.
- **superpowers:subagent-driven-development** con implementadores **Sonnet** (`model: "sonnet"`). Las tareas van en orden porque cada una depende de la anterior:
  1. `lib/habits.ts` + `scripts/test-habits.ts` (TDD).
  2. Capa Notion: `createDatabase`, `lib/notion/habits.ts`, schemas zod y cookie con ids opcionales + tests de sesión.
  3. Rutas API + prepare + cambios en `/api/setup` y en el botón Preparar Notion.
  4. Store + navegación (Shell, Resumen → Fijos, Ajustes → Categorías en la compu).
  5. `screen-habitos.tsx` + `modal-habito.tsx` + iconos.
  6. Docs (NOTION-SCHEMA, CLAUDE.md, README).
- Revisión de cada tarea antes de pasar a la siguiente.
- Guardar en memoria la preferencia "construir con Sonnet" al salir del modo plan.

## Verificación

- Tests puros: el comando `npx tsc … scripts/test-habits.ts …` del README y `node node_modules/.cache/um-tests/scripts/test-habits.js`, más `test-session.js` (una cookie vieja sin ids de hábitos sigue valiendo) y `test-guide.js`.
- `pnpm type-check`, `pnpm lint` y `pnpm build`.
- `pnpm dev` (con `DEV_AUTH_BYPASS=1` en `.env.local`) y navegador integrado en localhost:
  1. Abrir Hábitos → se crean `Habits` y `HabitLogs` en el Notion de desarrollo.
  2. Crear un hábito diario, uno semanal con meta 3 y una tarea `Una vez` para hoy.
  3. Tildar y destildar → se refleja al instante y en Notion aparece una sola página por hábito y mes con `Days` correcto.
  4. Recargar → el estado persiste.
  5. Revisar puntos, nivel y logro "Primer paso".
  6. Revisar Estadísticas en Semana, Mes y Año.
- Vista móvil (`resize_window` mobile): pestañas Resumen / Movimientos / Calendario / Hábitos / Ajustes, Fijos desde Resumen con volver, y Categorías desde Ajustes. En escritorio, la barra lateral con Hábitos /05 y sin Categorías.
- Probar con tema claro y oscuro, y que no haya errores en la consola.
