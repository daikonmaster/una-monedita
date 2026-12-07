// Lógica pura de Hábitos: días tildados, períodos, rachas, puntos, nivel y logros.
// Sin React ni Notion. Todas las fechas son "YYYY-MM-DD" locales (nunca UTC) y
// las semanas empiezan el lunes. Solo imports relativos (los tests compilan con
// tsc a secas, sin alias "@/").

import { toISO, parseDate, startOfWeek, addDays, startOfMonth, endOfMonth, startOfYear, endOfYear } from "./date-range";

export type HabitKind = "Hábito" | "Tarea";
export type HabitFreq = "Diaria" | "Semanal" | "Mensual" | "Anual" | "Una vez";
export type HabitStatus = "Activo" | "Archivado";

export interface HabitDef {
  id: string;
  name: string;
  kind: HabitKind;
  frequency: HabitFreq;
  target: number;
  date: string | null;
  icon: string | null;
  status: HabitStatus;
  order: number | null;
  createdAt: string; // YYYY-MM-DD
}

export interface HabitLog {
  id: string;
  habitId: string;
  month: string; // YYYY-MM-01
  days: number[];
}

export interface IsoRange {
  start: string;
  end: string; // inclusive
}

export interface PointEvent {
  date: string;
  habitId: string;
  points: number;
  reason: "tick" | "task" | "bonus";
}

export interface HabitStat {
  habitId: string;
  done: number;
  expected: number;
  pct: number; // 0..1, 0 si expected es 0
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progress: number; // 0..1
}

export const LEVEL_SIZE = 250;

export const MAX_TARGET: Record<HabitFreq, number> = {
  Diaria: 1,
  "Una vez": 1,
  Semanal: 7,
  Mensual: 31,
  Anual: 366,
};

const TICK_POINTS = 10;
const TASK_POINTS = 5;
const BONUS_POINTS: Record<string, number> = { Semanal: 20, Mensual: 50, Anual: 200 };

type Recurring = Exclude<HabitFreq, "Una vez">;

// ---- helpers internos de fecha (ISO <-> Date local, sin UTC) ----
const shift = (iso: string, n: number): string => toISO(addDays(parseDate(iso), n));
const pad2 = (n: number) => String(n).padStart(2, "0");
const inRange = (d: string, r: IsoRange) => d >= r.start && d <= r.end;
const countIn = (dates: string[], r: IsoRange) => dates.filter((d) => inRange(d, r)).length;

function freqOf(h: HabitDef): Recurring | null {
  if (h.kind !== "Hábito" || h.frequency === "Una vez") return null;
  return h.frequency;
}

function targetOf(h: HabitDef, f: HabitFreq): number {
  return Math.min(MAX_TARGET[f], Math.max(1, Math.floor(h.target) || 1));
}

// ---- días del mes ----
export function parseDays(s: string | null | undefined): number[] {
  if (!s) return [];
  const out = new Set<number>();
  for (const part of s.split(",")) {
    const t = part.trim();
    if (!/^\d+$/.test(t)) continue;
    const n = Number(t);
    if (n >= 1 && n <= 31) out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}

export function serializeDays(days: number[]): string {
  return [...new Set(days)].sort((a, b) => a - b).join(",");
}

export function toggleDay(days: number[], day: number, done: boolean): number[] {
  const set = new Set(days);
  if (done) set.add(day);
  else set.delete(day);
  return [...set].sort((a, b) => a - b);
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7) + "-01";
}

// Decide qué escribir al tildar/destildar `day` cuando un mismo hábito+mes tiene
// 0, 1 o varias páginas de log (duplicadas por tildes concurrentes). Pura.
// - destildar: se saca el día de TODAS las páginas que lo tengan.
// - tildar: si alguna ya lo tiene, no se escribe nada; si no, se agrega a pages[0].
// - sin páginas: writes vacío (el que llama crea la página si `done`).
// `merged` es la unión de días ya aplicada el cambio.
export function planDayWrite(
  pages: { id: string; days: number[] }[],
  day: number,
  done: boolean,
): { writes: { id: string; days: number[] }[]; merged: number[] } {
  const writes: { id: string; days: number[] }[] = [];
  if (done) {
    if (pages.length > 0 && !pages.some((p) => p.days.includes(day))) {
      writes.push({ id: pages[0].id, days: toggleDay(pages[0].days, day, true) });
    }
  } else {
    for (const p of pages) {
      if (p.days.includes(day)) writes.push({ id: p.id, days: toggleDay(p.days, day, false) });
    }
  }
  const all = new Set<number>(pages.flatMap((p) => p.days));
  if (done) all.add(day);
  else all.delete(day);
  return { writes, merged: [...all].sort((a, b) => a - b) };
}

// ---- tildes ----
export function doneDates(habitId: string, logs: HabitLog[]): string[] {
  const out = new Set<string>();
  for (const l of logs) {
    if (l.habitId !== habitId) continue;
    const prefix = l.month.slice(0, 8);
    const [y, m] = l.month.split("-").map(Number);
    const dim = new Date(y, m, 0).getDate();
    for (const d of l.days) if (d >= 1 && d <= dim) out.add(prefix + pad2(d));
  }
  return [...out].sort();
}

export function doneOn(habitId: string, logs: HabitLog[], date: string): boolean {
  return doneDates(habitId, logs).includes(date);
}

// ---- períodos ----
export function periodBounds(freq: Recurring, today: string): IsoRange {
  const d = parseDate(today);
  switch (freq) {
    case "Diaria":
      return { start: today, end: today };
    case "Semanal": {
      const s = startOfWeek(d);
      return { start: toISO(s), end: toISO(addDays(s, 6)) };
    }
    case "Mensual":
      return { start: toISO(startOfMonth(d)), end: toISO(endOfMonth(d)) };
    case "Anual":
      return { start: toISO(startOfYear(d)), end: toISO(endOfYear(d)) };
  }
}

export function countInPeriod(h: HabitDef, logs: HabitLog[], today: string): number {
  const dates = doneDates(h.id, logs);
  if (h.frequency === "Una vez") return dates.length > 0 ? 1 : 0;
  return countIn(dates, periodBounds(h.frequency, today));
}

export function isDone(h: HabitDef, logs: HabitLog[], today: string): boolean {
  return countInPeriod(h, logs, today) >= targetOf(h, h.frequency);
}

export function isVisibleToday(h: HabitDef, logs: HabitLog[], today: string): boolean {
  if (h.status === "Archivado") return false;
  if (h.kind === "Hábito") return true;
  if (h.frequency !== "Una vez") return true;
  if (h.date === today) return true;
  const dates = doneDates(h.id, logs);
  if (dates.includes(today)) return true;
  if (dates.length > 0) return false;
  return h.date === null || h.date <= today;
}

// ---- rachas ----
// Cuenta de tildes por inicio de período (una sola pasada: O(n)).
function bucketCounts(dates: string[], f: Recurring): Map<string, number> {
  const m = new Map<string, number>();
  for (const d of dates) {
    const k = periodBounds(f, d).start;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

export function streak(h: HabitDef, logs: HabitLog[], today: string): number {
  const f = freqOf(h);
  if (!f) return 0;
  const dates = doneDates(h.id, logs);
  if (dates.length === 0) return 0;
  const tgt = targetOf(h, f);
  const counts = bucketCounts(dates, f);
  let b = periodBounds(f, today);
  let n = (counts.get(b.start) ?? 0) >= tgt ? 1 : 0; // el período actual suma solo si ya se cumplió
  for (;;) {
    b = periodBounds(f, shift(b.start, -1));
    if (b.end < dates[0]) break;
    if ((counts.get(b.start) ?? 0) >= tgt) n++;
    else break;
  }
  return n;
}

export function bestStreak(h: HabitDef, logs: HabitLog[], today: string): number {
  const f = freqOf(h);
  if (!f) return 0;
  const dates = doneDates(h.id, logs);
  if (dates.length === 0) return 0;
  const tgt = targetOf(h, f);
  const counts = bucketCounts(dates, f);
  const current = periodBounds(f, today);
  let b = periodBounds(f, dates[0]);
  let run = 0;
  let best = 0;
  while (b.start <= current.start) {
    if ((counts.get(b.start) ?? 0) >= tgt) {
      run++;
      if (run > best) best = run;
    } else if (b.start !== current.start) {
      run = 0; // el período actual sin cumplir ni suma ni corta
    }
    b = periodBounds(f, shift(b.end, 1));
  }
  return best;
}

// ---- estadísticas ----
export function statsFor(
  range: IsoRange,
  habits: HabitDef[],
  logs: HabitLog[],
  today: string,
): { total: number; perHabit: HabitStat[] } {
  let total = 0;
  const perHabit: HabitStat[] = [];
  for (const h of habits) {
    const done = countIn(doneDates(h.id, logs), range);
    total += done;
    const f = freqOf(h);
    if (!f) continue;
    if (h.status === "Archivado" && done === 0) continue;
    // createdAt viene en UTC: un hábito creado de noche puede figurar un día
    // después de su primer tilde, así que el inicio efectivo es el menor de ambos.
    const ticks = doneDates(h.id, logs);
    const first = ticks.reduce((m, d) => (d < m ? d : m), h.createdAt);
    const start = first < h.createdAt ? first : h.createdAt;
    const lo = range.start > start ? range.start : start;
    const hi = range.end < today ? range.end : today;
    let periods = 0;
    if (lo <= hi) {
      let b = periodBounds(f, lo);
      while (b.start <= hi) {
        periods++;
        b = periodBounds(f, shift(b.end, 1));
      }
    }
    const expected = targetOf(h, f) * periods;
    perHabit.push({ habitId: h.id, done, expected, pct: expected > 0 ? Math.min(1, done / expected) : 0 });
  }
  return { total, perHabit };
}

// ---- puntos y nivel ----
export function pointEvents(habits: HabitDef[], logs: HabitLog[]): PointEvent[] {
  const out: PointEvent[] = [];
  for (const h of habits) {
    const dates = doneDates(h.id, logs);
    const f = freqOf(h);
    const counts = new Map<string, number>();
    for (const date of dates) {
      out.push({ date, habitId: h.id, points: h.kind === "Hábito" ? TICK_POINTS : TASK_POINTS, reason: h.kind === "Hábito" ? "tick" : "task" });
      if (!f || !BONUS_POINTS[f]) continue;
      const key = periodBounds(f, date).start;
      const c = (counts.get(key) ?? 0) + 1;
      counts.set(key, c);
      if (c === targetOf(h, f)) out.push({ date, habitId: h.id, points: BONUS_POINTS[f], reason: "bonus" });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function pointsIn(events: PointEvent[], range?: IsoRange): number {
  let sum = 0;
  for (const e of events) if (!range || inRange(e.date, range)) sum += e.points;
  return sum;
}

export function levelFor(points: number): { level: number; into: number; size: number } {
  const p = Math.max(0, Math.floor(points));
  return { level: Math.floor(p / LEVEL_SIZE) + 1, into: p % LEVEL_SIZE, size: LEVEL_SIZE };
}

// ---- logros ----
export function achievements(habits: HabitDef[], logs: HabitLog[], today: string): Achievement[] {
  const ticksOf = new Map<string, string[]>();
  for (const h of habits) ticksOf.set(h.id, doneDates(h.id, logs));
  const sets = new Map<string, Set<string>>();
  for (const [id, ds] of ticksOf) sets.set(id, new Set(ds));

  let habitTicks = 0;
  let taskTicks = 0;
  let best = 0;
  for (const h of habits) {
    const n = ticksOf.get(h.id)!.length;
    if (h.kind === "Hábito") habitTicks += n;
    else taskTicks += n;
    best = Math.max(best, bestStreak(h, logs, today));
  }

  // Meta anual: mejor avance (hecho/objetivo) de un hábito Anual en algún año.
  let annualBest = 0;
  for (const h of habits) {
    if (h.kind !== "Hábito" || h.frequency !== "Anual") continue;
    const byYear = new Map<string, number>();
    for (const d of ticksOf.get(h.id)!) byYear.set(d.slice(0, 4), (byYear.get(d.slice(0, 4)) ?? 0) + 1);
    const tgt = targetOf(h, "Anual");
    for (const c of byYear.values()) annualBest = Math.max(annualBest, Math.min(1, c / tgt));
  }

  // Semana / mes perfectos: todos los hábitos diarios activos (alta anterior al
  // inicio del tramo, al menos uno) tildados todos los días del tramo.
  const daily = habits.filter((h) => h.kind === "Hábito" && h.frequency === "Diaria" && h.status === "Activo");
  const allTicked = (h: HabitDef, start: string, days: number) => {
    const s = sets.get(h.id)!;
    for (let i = 0; i < days; i++) if (!s.has(shift(start, i))) return false;
    return true;
  };
  let perfectWeek = false;
  let perfectMonth = false;
  let weekProgress = 0;
  let monthProgress = 0;
  if (daily.length) {
    const minCreated = daily.reduce((m, h) => (h.createdAt < m ? h.createdAt : m), daily[0].createdAt);
    for (let mon = toISO(startOfWeek(parseDate(minCreated))); mon <= today; mon = shift(mon, 7)) {
      const sun = shift(mon, 6);
      const elig = daily.filter((h) => h.createdAt <= mon);
      if (!elig.length) continue;
      if (sun <= today) {
        if (elig.every((h) => allTicked(h, mon, 7))) perfectWeek = true;
      } else {
        weekProgress = Math.min(...elig.map((h) => countIn(ticksOf.get(h.id)!, { start: mon, end: sun }) / 7));
      }
    }
    for (let first = toISO(startOfMonth(parseDate(minCreated))); first <= today; ) {
      const last = toISO(endOfMonth(parseDate(first)));
      const dim = parseDate(last).getDate();
      const elig = daily.filter((h) => h.createdAt <= first);
      if (elig.length) {
        if (last <= today) {
          if (elig.every((h) => allTicked(h, first, dim))) perfectMonth = true;
        } else {
          monthProgress = Math.min(...elig.map((h) => countIn(ticksOf.get(h.id)!, { start: first, end: last }) / dim));
        }
      }
      first = shift(last, 1);
    }
  }

  const prog = (cur: number, goal: number) => Math.max(0, Math.min(1, cur / goal));
  const mk = (id: string, title: string, description: string, progress: number): Achievement => ({
    id, title, description, unlocked: progress >= 1, progress,
  });

  return [
    mk("first", "Primer paso", "Tildá tu primer hábito o tarea", prog(habitTicks + taskTicks, 1)),
    mk("streak7", "Racha de 7", "Cumplí un hábito 7 períodos seguidos", prog(best, 7)),
    mk("streak30", "Racha de 30", "Cumplí un hábito 30 períodos seguidos", prog(best, 30)),
    mk("streak100", "Racha de 100", "Cumplí un hábito 100 períodos seguidos", prog(best, 100)),
    mk("perfectWeek", "Semana perfecta", "Tildá todos tus hábitos diarios los 7 días de una semana", perfectWeek ? 1 : weekProgress),
    mk("perfectMonth", "Mes perfecto", "Tildá todos tus hábitos diarios todos los días de un mes", perfectMonth ? 1 : monthProgress),
    mk("ticks100", "100 tildes", "Sumá 100 tildes de hábitos", prog(habitTicks, 100)),
    mk("ticks500", "500 tildes", "Sumá 500 tildes de hábitos", prog(habitTicks, 500)),
    mk("tasks10", "10 tareas", "Completá 10 tareas", prog(taskTicks, 10)),
    mk("tasks50", "50 tareas", "Completá 50 tareas", prog(taskTicks, 50)),
    mk("annual", "Meta anual", "Cumplí la meta de un hábito anual", annualBest),
  ];
}

// ---- estado optimista del store (puras, para poder testearlas) ----

// Pone `day` en `done` en el log del hábito+mes; si no hay log crea uno con `tempId`.
// Un log temporal ("tmp-") que queda sin días se quita.
export function setLocalDay(logs: HabitLog[], habitId: string, month: string, day: number, done: boolean, tempId: string): HabitLog[] {
  const cur = logs.find((l) => l.habitId === habitId && l.month === month);
  if (!cur) return done ? [...logs, { id: tempId, habitId, month, days: [day] }] : logs;
  const days = toggleDay(cur.days, day, done);
  if (days.length === 0 && cur.id.startsWith("tmp-")) return logs.filter((l) => l !== cur);
  return logs.map((l) => (l === cur ? { ...l, days } : l));
}

// Respuesta del servidor para hábito+mes. Solo se aplica si no quedan tildes
// pendientes del mismo hábito+mes (`isLast`); si no, manda el estado local.
// id "" = el servidor no tiene nada guardado: no queda un log vacío.
export function applyServerLog(logs: HabitLog[], habitId: string, month: string, server: HabitLog, isLast: boolean): HabitLog[] {
  if (!isLast) return logs;
  const rest = logs.filter((l) => !(l.habitId === habitId && l.month === month));
  return server.id ? [...rest, server] : rest;
}

// Falló el último tilde pendiente de un hábito+mes: cada día tocado vuelve a lo
// confirmado por el servidor (los que se confirmaron antes ya traen su resultado).
export function revertToConfirmed(logs: HabitLog[], habitId: string, month: string, confirmed: Map<number, boolean>, tempId: string): HabitLog[] {
  let out = logs;
  for (const [d, c] of confirmed) out = setLocalDay(out, habitId, month, d, c, tempId);
  return out;
}
