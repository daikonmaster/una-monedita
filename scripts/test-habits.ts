// Tests de la lógica pura de hábitos (lib/habits.ts). Sin dependencias:
//   npx tsc scripts/test-habits.ts --outDir node_modules/.cache/um-tests --module commonjs --moduleResolution node --target es2021 --esModuleInterop --skipLibCheck --strict
//   node node_modules/.cache/um-tests/scripts/test-habits.js

import {
  parseDays, serializeDays, toggleDay, monthKey, doneDates, periodBounds, countInPeriod, isDone, doneOn,
  isVisibleToday, planDayWrite, setLocalDay, applyServerLog, revertToConfirmed, streak, bestStreak, statsFor, pointEvents, pointsIn, levelFor, achievements, LEVEL_SIZE, MAX_TARGET,
  type HabitDef, type HabitLog,
} from "../lib/habits";

let passed = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, detail = "") {
  if (cond) passed++;
  else failures.push(`${name}${detail ? ": " + detail : ""}`);
}

function eq<T>(name: string, actual: T, expected: T) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(name, a === e, `esperaba ${e}, obtuvo ${a}`);
}

const mk = (o: Partial<HabitDef> & { id: string }): HabitDef => ({
  name: o.id, kind: "Hábito", frequency: "Diaria", target: 1, date: null, icon: null,
  status: "Activo", order: null, createdAt: "2026-01-01", ...o,
});
const log = (habitId: string, month: string, days: number[]): HabitLog => ({ id: `${habitId}-${month}`, habitId, month, days });

// ---- días ----
eq("parseDays limpia", parseDays("5,1,1,x,40, 2"), [1, 2, 5]);
eq("parseDays vacío/null", [parseDays(""), parseDays(null), parseDays(undefined)], [[], [], []]);
eq("serializeDays", serializeDays([2, 1]), "1,2");
eq("toggleDay on idempotente", toggleDay([1, 3], 3, true), [1, 3]);
eq("toggleDay on agrega ordenado", toggleDay([1, 3], 2, true), [1, 2, 3]);
eq("toggleDay off", toggleDay([1, 3], 3, false), [1]);
eq("toggleDay off inexistente", toggleDay([1], 9, false), [1]);
eq("monthKey", monthKey("2026-12-07"), "2026-12-01");
eq("LEVEL_SIZE", LEVEL_SIZE, 250);
eq("MAX_TARGET", MAX_TARGET, { Diaria: 1, "Una vez": 1, Semanal: 7, Mensual: 31, Anual: 366 });

// ---- doneDates ----
eq("doneDates ordena y filtra por hábito", doneDates("a", [log("a", "2026-12-01", [3, 1]), log("b", "2026-12-01", [9]), log("a", "2026-11-01", [30])]), ["2026-11-30", "2026-12-01", "2026-12-03"]);

// ---- periodBounds ----
eq("semanal domingo", periodBounds("Semanal", "2026-12-06"), { start: "2026-11-30", end: "2026-12-06" });
eq("semanal lunes", periodBounds("Semanal", "2026-12-07"), { start: "2026-12-07", end: "2026-12-13" });
eq("mensual", periodBounds("Mensual", "2026-12-07"), { start: "2026-12-01", end: "2026-12-31" });
eq("mensual feb", periodBounds("Mensual", "2027-02-10"), { start: "2027-02-01", end: "2027-02-28" });
eq("anual", periodBounds("Anual", "2026-12-07"), { start: "2026-01-01", end: "2026-12-31" });
eq("diaria", periodBounds("Diaria", "2026-12-07"), { start: "2026-12-07", end: "2026-12-07" });

// ---- conteo por período (semana que cruza dos meses) ----
{
  const w = mk({ id: "w", frequency: "Semanal", target: 3 });
  const logs = [log("w", "2026-11-01", [30]), log("w", "2026-12-01", [1, 2])];
  eq("semana cruzando meses cuenta 3", countInPeriod(w, logs, "2026-12-02"), 3);
  check("semana cumplida", isDone(w, logs, "2026-12-02"));
  eq("lunes nuevo vuelve a 0", countInPeriod(w, logs, "2026-12-07"), 0);
  check("lunes nuevo no cumplida", !isDone(w, logs, "2026-12-07"));
  check("doneOn sí", doneOn("w", logs, "2026-11-30"));
  check("doneOn no", !doneOn("w", logs, "2026-12-03"));
}

// ---- Una vez cuenta si alguna vez se hizo ----
{
  const t = mk({ id: "t", kind: "Tarea", frequency: "Una vez", date: "2026-12-01" });
  eq("una vez sin tick", countInPeriod(t, [], "2026-12-07"), 0);
  eq("una vez con tick viejo", countInPeriod(t, [log("t", "2026-12-01", [1])], "2026-12-07"), 1);
}

// ---- visibilidad ----
{
  const arch = mk({ id: "a", status: "Archivado" });
  check("archivado oculto", !isVisibleToday(arch, [], "2026-12-07"));
  check("hábito visible", isVisibleToday(mk({ id: "h", frequency: "Mensual", target: 2 }), [], "2026-12-07"));
  check("tarea diaria visible", isVisibleToday(mk({ id: "d", kind: "Tarea" }), [], "2026-12-07"));
  const t = mk({ id: "t", kind: "Tarea", frequency: "Una vez", date: "2026-12-03" });
  check("una vez vencida y sin hacer visible", isVisibleToday(t, [], "2026-12-07"));
  check("una vez hecha en su fecha ya no", !isVisibleToday(t, [log("t", "2026-12-01", [3])], "2026-12-07"));
  check("una vez hecha hoy visible", isVisibleToday(t, [log("t", "2026-12-01", [7])], "2026-12-07"));
  check("una vez de hoy visible", isVisibleToday(mk({ ...t, date: "2026-12-07" }), [], "2026-12-07"));
  check("una vez de hoy tildada otro día sigue visible", isVisibleToday(mk({ ...t, date: "2026-12-07" }), [log("t", "2026-12-01", [6])], "2026-12-07"));
  check("una vez futura oculta", !isVisibleToday(mk({ ...t, date: "2026-12-09" }), [], "2026-12-07"));
}

// ---- rachas ----
{
  const h = mk({ id: "s" });
  const L = (days: number[]) => [log("s", "2026-12-01", days)];
  eq("racha hoy sin tildar no corta", streak(h, L([4, 5, 6]), "2026-12-07"), 3);
  eq("racha con hoy", streak(h, L([4, 5, 6, 7]), "2026-12-07"), 4);
  eq("racha con hueco", streak(h, L([4, 6, 7]), "2026-12-07"), 2);
  eq("racha rota ayer", streak(h, L([4, 5]), "2026-12-07"), 0);
  eq("racha sin ticks", streak(h, [], "2026-12-07"), 0);
  eq("tarea racha 0", streak(mk({ id: "s", kind: "Tarea" }), L([5, 6, 7]), "2026-12-07"), 0);
  eq("racha cruza meses", streak(h, [log("s", "2026-11-01", [29, 30]), log("s", "2026-12-01", [1, 2])], "2026-12-02"), 4);
  eq("racha cruza año", streak(h, [log("s", "2026-12-01", [30, 31]), log("s", "2027-01-01", [1])], "2027-01-01"), 3);
  eq("bestStreak", bestStreak(h, L([1, 2, 3, 5, 6]), "2026-12-07"), 3);
  const w = mk({ id: "s", frequency: "Semanal", target: 2 });
  // semanas: 16-22 nov (2), 23-29 nov (2), 30 nov-6 dic (1, no cumple); hoy 7 dic
  const wl = [log("s", "2026-11-01", [17, 18, 24, 25]), log("s", "2026-12-01", [1])];
  eq("racha semanal (semana actual sin cumplir no corta)", streak(w, wl, "2026-12-06"), 2);
  eq("racha semanal cortada por la semana anterior", streak(w, wl, "2026-12-07"), 0);
  eq("racha semanal con semana actual cumplida", streak(w, [log("s", "2026-11-01", [17, 18, 24, 25]), log("s", "2026-12-01", [1, 2])], "2026-12-06"), 3);
  eq("bestStreak semanal", bestStreak(w, wl, "2026-12-07"), 2);
}

// ---- puntos y nivel ----
{
  const w = mk({ id: "w", frequency: "Semanal", target: 3 });
  const ev = pointEvents([w], [log("w", "2026-12-01", [1, 2, 3])]);
  eq("semanal 3 ticks = 50", pointsIn(ev), 50);
  eq("bonus fechado en el tick que cumple", ev.filter(e => e.reason === "bonus").map(e => e.date), ["2026-12-03"]);
  const t = mk({ id: "t", kind: "Tarea", frequency: "Una vez", date: "2026-12-01" });
  eq("tarea 5", pointsIn(pointEvents([t], [log("t", "2026-12-01", [1])])), 5);
  eq("mensual bonus 50", pointsIn(pointEvents([mk({ id: "m", frequency: "Mensual", target: 2 })], [log("m", "2026-12-01", [1, 2, 3])])), 30 + 50);
  eq("anual bonus 200", pointEvents([mk({ id: "y", frequency: "Anual", target: 2 })], [log("y", "2026-03-01", [1]), log("y", "2026-09-01", [2])]).filter(e => e.reason === "bonus"), [{ date: "2026-09-02", habitId: "y", points: 200, reason: "bonus" }]);
  eq("diaria sin bonus", pointsIn(pointEvents([mk({ id: "d" })], [log("d", "2026-12-01", [1, 2])])), 20);
  const arch = mk({ id: "ar", status: "Archivado" });
  eq("archivado conserva puntos", pointsIn(pointEvents([arch], [log("ar", "2026-12-01", [1, 2])])), 20);
  eq("pointsIn rango", pointsIn(pointEvents([mk({ id: "d" })], [log("d", "2026-12-01", [1, 2, 3])]), { start: "2026-12-02", end: "2026-12-03" }), 20);
  eq("levelFor 260", levelFor(260), { level: 2, into: 10, size: 250 });
  eq("levelFor 0", levelFor(0), { level: 1, into: 0, size: 250 });
}

// ---- stats ----
{
  const w = mk({ id: "w", frequency: "Semanal", target: 3, createdAt: "2026-11-01" });
  const logs = [log("w", "2026-12-01", [1, 2])];
  const s = statsFor({ start: "2026-12-01", end: "2026-12-31" }, [w], logs, "2026-12-07");
  eq("expected semanal", s.perHabit, [{ habitId: "w", done: 2, expected: 6, pct: 2 / 6 }]);
  eq("total", s.total, 2);
  const d = mk({ id: "d", createdAt: "2026-12-05" });
  const s2 = statsFor({ start: "2026-12-01", end: "2026-12-31" }, [d], [], "2026-12-07");
  eq("expected diaria desde alta hasta hoy", s2.perHabit[0].expected, 3);
  const ar = mk({ id: "ar", status: "Archivado" });
  eq("archivado sin ticks excluido", statsFor({ start: "2026-12-01", end: "2026-12-31" }, [ar], [], "2026-12-07").perHabit, []);
  eq("archivado con ticks incluido", statsFor({ start: "2026-12-01", end: "2026-12-31" }, [ar], [log("ar", "2026-12-01", [2])], "2026-12-07").perHabit.length, 1);
  const t = mk({ id: "t", kind: "Tarea", frequency: "Una vez" });
  const s3 = statsFor({ start: "2026-12-01", end: "2026-12-31" }, [t], [log("t", "2026-12-01", [2])], "2026-12-07");
  eq("tareas suman al total pero no a perHabit", [s3.total, s3.perHabit.length], [1, 0]);
  eq("expected 0 => pct 0", statsFor({ start: "2027-01-01", end: "2027-01-31" }, [d], [], "2026-12-07").perHabit, [{ habitId: "d", done: 0, expected: 0, pct: 0 }]);
}

// ---- logros ----
{
  const byId = (a: ReturnType<typeof achievements>, id: string) => a.find(x => x.id === id)!;
  const h = mk({ id: "h", createdAt: "2026-11-01" });
  const none = achievements([h], [], "2026-12-07");
  eq("ids en orden", none.map(a => a.id), ["first", "streak7", "streak30", "streak100", "perfectWeek", "perfectMonth", "ticks100", "ticks500", "tasks10", "tasks50", "annual"]);
  eq("títulos", [byId(none, "first").title, byId(none, "perfectWeek").title, byId(none, "annual").title], ["Primer paso", "Semana perfecta", "Meta anual"]);
  check("first bloqueado", !byId(none, "first").unlocked);
  const one = achievements([h], [log("h", "2026-12-01", [1])], "2026-12-07");
  check("first desbloqueado", byId(one, "first").unlocked);
  eq("first progreso", byId(one, "first").progress, 1);
  eq("streak7 progreso parcial", byId(achievements([h], [log("h", "2026-12-01", [1, 2, 3])], "2026-12-03"), "streak7").progress, 3 / 7);
  // semana perfecta
  const pw = [h].map(x => ({ ...x, createdAt: "2026-11-20" }));
  const logs = [log("h", "2026-11-01", [30]), log("h", "2026-12-01", [1, 2, 3, 4, 5, 6])];
  check("semana perfecta", byId(achievements(pw, logs, "2026-12-07"), "perfectWeek").unlocked);
  check("semana perfecta no si falta un día", !byId(achievements(pw, [log("h", "2026-12-01", [1, 2, 3, 4, 5, 6])], "2026-12-07"), "perfectWeek").unlocked);
  check("semana perfecta no si hábito creado después del lunes", !byId(achievements([{ ...h, createdAt: "2026-12-01" }], logs, "2026-12-07"), "perfectWeek").unlocked);
  check("semana perfecta ignora archivados", !byId(achievements([{ ...pw[0], status: "Archivado" }], logs, "2026-12-07"), "perfectWeek").unlocked);
  check("semana perfecta con hoy domingo", byId(achievements(pw, [log("h", "2026-11-01", [30]), log("h", "2026-12-01", [1, 2, 3, 4, 5, 6])], "2026-12-06"), "perfectWeek").unlocked);
  // mes perfecto
  const all = Array.from({ length: 30 }, (_, i) => i + 1);
  check("mes perfecto", byId(achievements([{ ...h, createdAt: "2026-11-01" }], [log("h", "2026-11-01", all)], "2026-12-07"), "perfectMonth").unlocked);
  check("mes perfecto no si falta", !byId(achievements([{ ...h, createdAt: "2026-11-01" }], [log("h", "2026-11-01", all.slice(1))], "2026-12-07"), "perfectMonth").unlocked);
  // archivado conserva logros de tildes
  const ar = { ...h, status: "Archivado" as const };
  check("archivado conserva first", byId(achievements([ar], [log("h", "2026-12-01", [1])], "2026-12-07"), "first").unlocked);
  // tareas y anual
  const t = mk({ id: "t", kind: "Tarea", frequency: "Diaria" });
  check("tasks10", byId(achievements([t], [log("t", "2026-12-01", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])], "2026-12-10"), "tasks10").unlocked);
  const an = mk({ id: "an", frequency: "Anual", target: 2 });
  check("annual", byId(achievements([an], [log("an", "2026-03-01", [1]), log("an", "2026-09-01", [2])], "2026-12-07"), "annual").unlocked);
  eq("annual progreso", byId(achievements([an], [log("an", "2026-03-01", [1])], "2026-12-07"), "annual").progress, 0.5);
  check("ticks100", byId(achievements([h], Array.from({ length: 4 }, (_, i) => log("h", `2026-0${i + 1}-01`, Array.from({ length: 25 }, (_, j) => j + 1))), "2026-12-07"), "ticks100").unlocked);
}

{
  // planDayWrite
  const dup = [{ id: "a", days: [1, 5] }, { id: "b", days: [5, 7] }];
  const u = planDayWrite(dup, 5, false);
  eq("untick en duplicados: saca de ambas", u.writes, [{ id: "a", days: [1] }, { id: "b", days: [7] }]);
  eq("untick en duplicados: merged", u.merged, [1, 7]);
  const u2 = planDayWrite(dup, 7, false);
  eq("untick día solo en la 2da página", u2.writes, [{ id: "b", days: [5] }]);
  eq("untick día solo en la 2da: merged", u2.merged, [1, 5]);
  const t1 = planDayWrite(dup, 7, true);
  eq("tick ya presente: sin escrituras", t1.writes, []);
  eq("tick ya presente: merged unido", t1.merged, [1, 5, 7]);
  const t2 = planDayWrite(dup, 3, true);
  eq("tick nuevo: va a la primera", t2.writes, [{ id: "a", days: [1, 3, 5] }]);
  eq("tick nuevo: merged", t2.merged, [1, 3, 5, 7]);
  const t3 = planDayWrite([], 4, true);
  eq("tick sin páginas: sin escrituras (crear)", t3.writes, []);
  eq("tick sin páginas: merged", t3.merged, [4]);
  eq("untick sin páginas", planDayWrite([], 4, false), { writes: [], merged: [] });
  eq("untick ausente: sin escrituras", planDayWrite(dup, 9, false).writes, []);

  // estado optimista: setLocalDay / applyServerLog
  const m = "2026-12-01";
  const l1 = setLocalDay([], "h", m, 5, true, "tmp-a");
  eq("setLocalDay crea log temporal", l1, [{ id: "tmp-a", habitId: "h", month: m, days: [5] }]);
  const l2 = setLocalDay(l1, "h", m, 6, true, "tmp-b");
  eq("setLocalDay agrega día al log existente", l2[0].days, [5, 6]);
  eq("revertir solo un día conserva el otro", setLocalDay(l2, "h", m, 5, false, "x")[0].days, [6]);
  eq("temporal vacío se quita", setLocalDay(l1, "h", m, 5, false, "x"), []);
  eq("destildar sin log no crea nada", setLocalDay([], "h", m, 5, false, "x"), []);
  const srv = { id: "real", habitId: "h", month: m, days: [5] };
  eq("respuesta no-última no pisa lo local", applyServerLog(l2, "h", m, srv, false), l2);
  eq("respuesta última reemplaza", applyServerLog(l2, "h", m, srv, true), [srv]);
  eq("id vacío quita el log", applyServerLog(l1, "h", m, { id: "", habitId: "h", month: m, days: [] }, true), []);
  eq("applyServerLog respeta otros meses", applyServerLog([{ id: "o", habitId: "h", month: "2026-11-01", days: [1] }], "h", m, srv, true).length, 2);

  // fallos: solo el último revierte, todos los días tocados a lo confirmado
  const daysOf = (ls: HabitLog[]) => ls.find((l) => l.habitId === "h")?.days ?? [];
  // mismo día: tap1 tilda, tap2 destilda, ambos fallan (servidor sin tilde)
  const sameDay = setLocalDay(setLocalDay([], "h", m, 5, true, "tmp-1"), "h", m, 5, false, "tmp-2");
  eq("doble fallo mismo día queda destildado", daysOf(revertToConfirmed(sameDay, "h", m, new Map([[5, false]]), "t")), []);
  // días distintos, ambos fallan, servidor []
  const twoDays = setLocalDay(setLocalDay([], "h", m, 5, true, "tmp-1"), "h", m, 6, true, "tmp-2");
  eq("dos días fallidos vuelven a vacío", daysOf(revertToConfirmed(twoDays, "h", m, new Map([[5, false], [6, false]]), "t")), []);
  // mixto: A confirmado por el servidor, B falla al final
  eq("mixto: A queda tildado, B destildado", daysOf(revertToConfirmed(twoDays, "h", m, new Map([[5, true], [6, false]]), "t")), [5]);

  // statsFor: createdAt UTC un día después del primer tilde
  const late = mk({ id: "late", createdAt: "2026-12-08" });
  const sl = statsFor({ start: "2026-12-01", end: "2026-12-31" }, [late], [log("late", "2026-12-01", [7])], "2026-12-08");
  eq("statsFor cuenta el día del primer tilde anterior a createdAt", sl.perHabit, [{ habitId: "late", done: 1, expected: 2, pct: 0.5 }]);
}

if (failures.length) {
  console.error(`✗ ${failures.length} fallaron (${passed} OK):`);
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log(`✓ ${passed} checks OK`);
