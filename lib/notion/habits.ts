import { getNotionClient, queryDatabase, ensureDatabaseProps, createDatabase, listChildDatabases } from "./client";
import type { NotionCreds } from "@/lib/auth/session";
import { HabitSchema, HabitLogSchema } from "./schemas";
import { getTitle, getSelect, getNumber, getRichText, getDate, getRelationId } from "./helpers";
import { parseDays, serializeDays, planDayWrite, monthKey, MAX_TARGET } from "@/lib/habits";
import type { HabitDef, HabitLog, HabitKind, HabitFreq, HabitStatus } from "@/lib/habits";
import type { PageObjectResponse } from "@notionhq/client/build/src/api-endpoints";

export const HABITS_DB_TITLE = "Habits";
export const HABIT_LOGS_DB_TITLE = "HabitLogs";

// Propiedades de Habits (además del título Name).
const HABITS_PROPS: Record<string, unknown> = {
  Kind: { select: { options: [{ name: "Hábito", color: "purple" }, { name: "Tarea", color: "blue" }] } },
  Frequency: {
    select: {
      options: [
        { name: "Diaria", color: "green" },
        { name: "Semanal", color: "blue" },
        { name: "Mensual", color: "purple" },
        { name: "Anual", color: "orange" },
        { name: "Una vez", color: "gray" },
      ],
    },
  },
  Target: { number: { format: "number" } },
  Date: { date: {} },
  Icon: { rich_text: {} },
  Status: { select: { options: [{ name: "Activo", color: "green" }, { name: "Archivado", color: "gray" }] } },
  Order: { number: { format: "number" } },
};

// Propiedades de HabitLogs sin la relación (que necesita el id de Habits).
const HABIT_LOGS_PROPS: Record<string, unknown> = {
  Month: { date: {} },
  Days: { rich_text: {} },
  Count: { number: { format: "number" } },
};

// Idempotente: busca las bases hijas de la página por título, crea las que
// falten (Habits primero, después HabitLogs con la relación) y completa las
// propiedades que les falten. Devuelve los ids y los títulos creados.
type EnsureResult = { habits: string; habitLogs: string; created: string[] };

// Una sola ejecución en vuelo por página: dos pestañas en la primera visita no
// crean bases duplicadas dentro de la misma instancia. Entre instancias
// (serverless) la carrera sigue siendo posible.
const inFlight = new Map<string, Promise<EnsureResult>>();

export function ensureHabitsDatabases(parentPageId: string, token: string): Promise<EnsureResult> {
  const running = inFlight.get(parentPageId);
  if (running) return running;
  const p = ensureHabitsDatabasesOnce(parentPageId, token).finally(() => {
    if (inFlight.get(parentPageId) === p) inFlight.delete(parentPageId);
  });
  inFlight.set(parentPageId, p);
  return p;
}

async function ensureHabitsDatabasesOnce(parentPageId: string, token: string): Promise<EnsureResult> {
  const children = await listChildDatabases(parentPageId, token);
  const find = (title: string) => children.find((c) => c.title.trim() === title)?.id;
  const created: string[] = [];

  let habits = find(HABITS_DB_TITLE);
  if (!habits) {
    habits = (await createDatabase(parentPageId, HABITS_DB_TITLE, { Name: { title: {} }, ...HABITS_PROPS }, token)).id;
    created.push(HABITS_DB_TITLE);
  }

  let habitLogs = find(HABIT_LOGS_DB_TITLE);
  if (!habitLogs) {
    habitLogs = (
      await createDatabase(
        parentPageId,
        HABIT_LOGS_DB_TITLE,
        {
          Name: { title: {} },
          Habit: { relation: { database_id: habits, single_property: {} } },
          ...HABIT_LOGS_PROPS,
        },
        token
      )
    ).id;
    created.push(HABIT_LOGS_DB_TITLE);
  }

  await ensureDatabaseProps(habits, HABITS_PROPS, token);
  // Si HabitLogs ya existía sin la relación Habit, se agrega apuntando a la base Habits
  // de esta misma página (si no, setHabitDay fallaría con un 400 opaco).
  await ensureDatabaseProps(
    habitLogs,
    { Habit: { relation: { database_id: habits, single_property: {} } }, ...HABIT_LOGS_PROPS },
    token
  );

  return { habits, habitLogs, created };
}

export function habitDbs(creds: NotionCreds): { habits: string; habitLogs: string } | null {
  const { habits, habitLogs } = creds.dbIds;
  return habits && habitLogs ? { habits, habitLogs } : null;
}

function requireDbs(creds: NotionCreds): { habits: string; habitLogs: string } {
  const dbs = habitDbs(creds);
  if (!dbs) throw new Error("Las bases de Hábitos todavía no están conectadas");
  return dbs;
}

function isPage(p: Record<string, unknown>): p is Record<string, unknown> & PageObjectResponse {
  return p.object === "page" && "properties" in p;
}

const KIND_VALUES: readonly string[] = ["Hábito", "Tarea"];
const FREQ_VALUES: readonly string[] = ["Diaria", "Semanal", "Mensual", "Anual", "Una vez"];

// Tolerante a valores editados a mano en Notion: un select desconocido o un Target
// fuera de rango no debe tumbar todo el listado, se corrige y se avisa.
function pageToHabit(page: PageObjectResponse): HabitDef {
  const p = page.properties;
  const rawKind = getSelect(p["Kind"]);
  const rawFreq = getSelect(p["Frequency"]);
  const rawStatus = getSelect(p["Status"]);
  const rawTarget = getNumber(p["Target"]);

  const kind: HabitKind = rawKind && KIND_VALUES.includes(rawKind) ? (rawKind as HabitKind) : "Hábito";
  const defaultFreq: HabitFreq = kind === "Tarea" ? "Una vez" : "Diaria";
  const frequency: HabitFreq = rawFreq && FREQ_VALUES.includes(rawFreq) ? (rawFreq as HabitFreq) : defaultFreq;
  const status: HabitStatus = rawStatus === "Archivado" ? "Archivado" : "Activo";
  const target = Math.min(MAX_TARGET[frequency], Math.max(1, Math.floor(rawTarget ?? 1) || 1));

  const fixed =
    (rawKind != null && rawKind !== kind) ||
    (rawFreq != null && rawFreq !== frequency) ||
    (rawStatus != null && rawStatus !== status) ||
    (rawTarget != null && rawTarget !== target);
  if (fixed) console.warn(`habits: valores inválidos en la página ${page.id}; se usaron valores por defecto`);

  return HabitSchema.parse({
    id: page.id,
    name: getTitle(p["Name"]),
    kind,
    frequency,
    target,
    date: getDate(p["Date"]),
    icon: getRichText(p["Icon"]),
    status,
    order: getNumber(p["Order"]),
    createdAt: page.created_time.slice(0, 10),
  });
}

function pageToLog(page: PageObjectResponse): HabitLog {
  const p = page.properties;
  return HabitLogSchema.parse({
    id: page.id,
    habitId: getRelationId(p["Habit"]) ?? "",
    month: getDate(p["Month"]) ?? "",
    days: parseDays(getRichText(p["Days"])),
  });
}

async function queryAll(
  databaseId: string,
  options: { filter?: object; sorts?: object[] },
  token: string
): Promise<PageObjectResponse[]> {
  const pages: PageObjectResponse[] = [];
  let cursor: string | undefined;
  do {
    const res = await queryDatabase(databaseId, { ...options, page_size: 100, start_cursor: cursor }, token);
    for (const r of res.results) if (isPage(r)) pages.push(r);
    cursor = res.has_more && res.next_cursor ? res.next_cursor : undefined;
  } while (cursor);
  return pages;
}

export async function getHabits(creds: NotionCreds): Promise<HabitDef[]> {
  const { habits } = requireDbs(creds);
  const pages = await queryAll(habits, { sorts: [{ property: "Order", direction: "ascending" }] }, creds.token);
  return pages.map(pageToHabit);
}

export async function createHabit(
  data: {
    name: string;
    kind: HabitKind;
    frequency: HabitFreq;
    target: number;
    date?: string | null;
    icon?: string | null;
    order?: number | null;
  },
  creds: NotionCreds
): Promise<HabitDef> {
  const { habits } = requireDbs(creds);
  const notion = getNotionClient(creds.token);
  const page = await notion.pages.create({
    parent: { database_id: habits },
    properties: {
      Name: { title: [{ text: { content: data.name } }] },
      Kind: { select: { name: data.kind } },
      Frequency: { select: { name: data.frequency } },
      Target: { number: data.target },
      Status: { select: { name: "Activo" } },
      ...(data.date ? { Date: { date: { start: data.date } } } : {}),
      ...(data.icon ? { Icon: { rich_text: [{ text: { content: data.icon } }] } } : {}),
      ...(data.order != null ? { Order: { number: data.order } } : {}),
    },
  });
  return pageToHabit(page as PageObjectResponse);
}

export async function updateHabit(
  id: string,
  data: Partial<{
    name: string;
    kind: HabitKind;
    frequency: HabitFreq;
    target: number;
    date: string | null;
    icon: string | null;
    status: HabitStatus;
    order: number | null;
  }>,
  creds: NotionCreds
): Promise<HabitDef> {
  const notion = getNotionClient(creds.token);
  const page = await notion.pages.update({
    page_id: id,
    properties: {
      ...(data.name ? { Name: { title: [{ text: { content: data.name } }] } } : {}),
      ...(data.kind ? { Kind: { select: { name: data.kind } } } : {}),
      ...(data.frequency ? { Frequency: { select: { name: data.frequency } } } : {}),
      ...(data.target != null ? { Target: { number: data.target } } : {}),
      ...(data.date !== undefined ? { Date: data.date ? { date: { start: data.date } } : { date: null } } : {}),
      ...(data.icon !== undefined
        ? { Icon: { rich_text: data.icon ? [{ text: { content: data.icon } }] : [] } }
        : {}),
      ...(data.status ? { Status: { select: { name: data.status } } } : {}),
      ...(data.order !== undefined ? { Order: { number: data.order } } : {}),
    },
  });
  return pageToHabit(page as PageObjectResponse);
}

export async function getHabitLogs(creds: NotionCreds): Promise<HabitLog[]> {
  const { habitLogs } = requireDbs(creds);
  const pages = await queryAll(habitLogs, {}, creds.token);
  return pages.map(pageToLog);
}

// Tilda/destilda un día. Idempotente: repetir la misma acción no cambia nada.
// Si no hay log del mes y se destilda, no crea nada y devuelve un log vacío (id "").
export async function setHabitDay(
  habit: { id: string; name: string },
  date: string,
  done: boolean,
  creds: NotionCreds
): Promise<HabitLog> {
  const { habitLogs } = requireDbs(creds);
  const month = monthKey(date);
  const day = Number(date.slice(8, 10));
  const notion = getNotionClient(creds.token);

  const found = await queryAll(
    habitLogs,
    {
      filter: {
        and: [
          { property: "Habit", relation: { contains: habit.id } },
          { property: "Month", date: { equals: month } },
        ],
      },
    },
    creds.token
  );

  if (found.length === 0) {
    if (!done) return { id: "", habitId: habit.id, month, days: [] };
    const days = [day];
    const page = await notion.pages.create({
      parent: { database_id: habitLogs },
      properties: {
        Name: { title: [{ text: { content: `${habit.name} · ${month.slice(0, 7)}` } }] },
        Habit: { relation: [{ id: habit.id }] },
        Month: { date: { start: month } },
        Days: { rich_text: [{ text: { content: serializeDays(days) } }] },
        Count: { number: days.length },
      },
    });
    return pageToLog(page as PageObjectResponse);
  }

  // Puede haber páginas duplicadas del mismo mes (tildes concurrentes): se
  // opera sobre todas y se devuelve la vista unida (id = la primera).
  const pages = found.map(pageToLog);
  const plan = planDayWrite(pages, day, done);
  for (const w of plan.writes) {
    await notion.pages.update({
      page_id: w.id,
      properties: {
        Days: { rich_text: w.days.length ? [{ text: { content: serializeDays(w.days) } }] : [] },
        Count: { number: w.days.length },
      },
    });
  }
  return { id: pages[0].id, habitId: habit.id, month, days: plan.merged };
}
