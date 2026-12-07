"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "./store";
import { Icon } from "./Icon";
import { SegmentedControl, StateView } from "./ui";
import { HabitEditor, defaultHabitIcon } from "./modal-habito";
import {
  MAX_TARGET, achievements, doneDates, isVisibleToday, levelFor, periodBounds, pointEvents, pointsIn, statsFor, streak,
  type HabitDef, type HabitKind,
} from "@/lib/habits";
import { parseDate, rangeFor, rangeLabel, shiftRange, toISO } from "@/lib/date-range";

type EditTarget = HabitDef | { kind: HabitKind };
type StatPeriod = "Semana" | "Mes" | "Año";

const STAT_OPTIONS: { value: StatPeriod; label: string }[] = [
  { value: "Semana", label: "Semana" },
  { value: "Mes", label: "Mes" },
  { value: "Año", label: "Año" },
];

const PERIOD_TEXT: Record<string, string> = { Diaria: "hoy", Semanal: "esta semana", Mensual: "este mes", Anual: "este año" };

interface HabitRowData {
  h: HabitDef;
  done: boolean; // tildado hoy
  count: number;
  target: number;
  met: boolean; // meta del período cumplida
  streak: number;
}

const byOrder = (a: HabitDef, b: HabitDef) =>
  (a.order ?? Infinity) - (b.order ?? Infinity) || a.name.localeCompare(b.name, "es");

function HabitRow({ row, today, onEdit, onToggle }: { row: HabitRowData; today: string; onEdit: () => void; onToggle: () => void }) {
  const { h, done, count, target, streak: n } = row;
  const isTask = h.kind === "Tarea";
  const progress = isTask ? null : `${count}/${target} ${PERIOD_TEXT[h.frequency]}`;
  void today;
  return (
    <div className="row" style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px 4px 16px", opacity: row.met && !done ? 0.7 : 1 }}>
      <button
        type="button"
        onClick={onEdit}
        style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0, minHeight: 44, border: "none", background: "transparent", cursor: "pointer", fontFamily: "inherit", textAlign: "left", padding: 0, color: "var(--text)" }}
      >
        <Icon name={h.icon ?? defaultHabitIcon(h.kind)} size={22} stroke={1.75} color="var(--text)" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 500, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h.name}</div>
          <div className="caption" style={{ marginTop: 2, display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <span className="tag">{h.frequency}</span>
            {progress && <span style={{ whiteSpace: "nowrap" }}>{progress}</span>}
          </div>
        </div>
        {n > 0 && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontFamily: "var(--font-mono)", fontWeight: 700, fontSize: 13, flex: "0 0 auto" }} aria-label={`Racha de ${n}`}>
            <Icon name="Flame" size={16} stroke={1.75} color="var(--text)" />
            {n}
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={onToggle}
        className="icon-btn"
        aria-pressed={done}
        aria-label={`${done ? "Desmarcar" : "Marcar"} ${h.name}`}
        style={{ border: "1.5px solid var(--ink)", background: done ? "var(--ink)" : "transparent", flex: "0 0 auto" }}
      >
        {done && <Icon name="Check" size={18} stroke={1.75} color="var(--paper)" />}
      </button>
    </div>
  );
}

function HabitList({ title, rows, today, onEdit, onToggle }: { title: string; rows: HabitRowData[]; today: string; onEdit: (h: HabitDef) => void; onToggle: (h: HabitDef) => void }) {
  if (rows.length === 0) return null;
  return (
    <div style={{ marginTop: 12 }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>{title}</div>
      <div className="card" style={{ padding: 0 }}>
        {rows.map((r) => (
          <HabitRow key={r.h.id} row={r} today={today} onEdit={() => onEdit(r.h)} onToggle={() => onToggle(r.h)} />
        ))}
      </div>
    </div>
  );
}

function Stats({ today }: { today: string }) {
  const { habits, habitLogs } = useStore();
  const [period, setPeriod] = useState<StatPeriod>("Semana");
  const [anchor, setAnchor] = useState(() => parseDate(today));
  const range = useMemo(() => rangeFor(period, anchor), [period, anchor]);
  const stats = useMemo(
    () => statsFor({ start: toISO(range.start), end: toISO(range.end) }, habits, habitLogs, today),
    [range, habits, habitLogs, today]
  );
  const names = useMemo(() => new Map(habits.map((h) => [h.id, h.name])), [habits]);
  const label = rangeLabel(range, period);

  return (
    <section aria-label="Estadísticas" style={{ marginTop: 24 }}>
      <div className="sec-label" style={{ marginBottom: 12 }}>Estadísticas</div>
      <SegmentedControl<StatPeriod>
        label="Período de estadísticas"
        options={STAT_OPTIONS}
        value={period}
        onChange={(p) => {
          setPeriod(p);
          setAnchor(parseDate(today));
        }}
        stretch
      />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
        <button type="button" className="icon-btn" aria-label="Período anterior" onClick={() => setAnchor(shiftRange(range, period, -1).start)}>
          <Icon name="ChevronLeft" size={20} stroke={1.75} color="var(--text)" />
        </button>
        <div style={{ fontFamily: "var(--font-mono)", fontWeight: 700, fontSize: 13, letterSpacing: "0.08em", textTransform: "uppercase", textAlign: "center" }}>{label}</div>
        <button type="button" className="icon-btn" aria-label="Período siguiente" onClick={() => setAnchor(shiftRange(range, period, 1).start)}>
          <Icon name="ChevronRight" size={20} stroke={1.75} color="var(--text)" />
        </button>
      </div>
      <div className="card" style={{ marginTop: 8 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span className="display" style={{ fontSize: 28 }}>{stats.total}</span>
          <span className="caption">{stats.total === 1 ? "tilde" : "tildes"}</span>
        </div>
        {stats.perHabit.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
            {stats.perHabit.map((s) => (
              <div key={s.habitId}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13, fontWeight: 500 }}>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{names.get(s.habitId)}</span>
                  <span className="amount" style={{ flex: "0 0 auto" }}>{s.done}/{s.expected}</span>
                </div>
                <div className="track" style={{ marginTop: 4 }} aria-hidden="true">
                  <div className="fill" style={{ width: `${Math.round(s.pct * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function HabitosScreen() {
  const { habits, habitLogs, habitsState, loadHabits, toggleHabit, today } = useStore();
  const [editing, setEditing] = useState<EditTarget | null>(null);

  // Tras un error nada reintenta solo: al reabrir la pantalla se vuelve a intentar.
  const retried = useRef(false);
  useEffect(() => {
    if (retried.current) return;
    retried.current = true;
    if (habitsState === "error") void loadHabits();
  }, [habitsState, loadHabits]);

  // Los archivados cuentan para puntos, logros y estadísticas (se pasan enteros a
  // lib/habits) pero no se listan. Todo se calcula una vez por cambio de datos.
  const { habitRows, taskRows } = useMemo(() => {
    const rows: HabitRowData[] = [];
    for (const h of habits.filter((x) => x.status === "Activo").sort(byOrder)) {
      if (!isVisibleToday(h, habitLogs, today)) continue;
      const dates = doneDates(h.id, habitLogs);
      const target = Math.min(MAX_TARGET[h.frequency], Math.max(1, Math.floor(h.target) || 1));
      let count: number;
      if (h.frequency === "Una vez") count = dates.length > 0 ? 1 : 0;
      else {
        const b = periodBounds(h.frequency, today);
        count = dates.filter((d) => d >= b.start && d <= b.end).length;
      }
      rows.push({ h, done: dates.includes(today), count, target, met: count >= target, streak: streak(h, habitLogs, today) });
    }
    // las que ya cumplieron su meta del período bajan al final (orden estable)
    const sorted = [...rows.filter((r) => !r.met), ...rows.filter((r) => r.met)];
    return { habitRows: sorted.filter((r) => r.h.kind === "Hábito"), taskRows: sorted.filter((r) => r.h.kind === "Tarea") };
  }, [habits, habitLogs, today]);

  const events = useMemo(() => pointEvents(habits, habitLogs), [habits, habitLogs]);
  const total = useMemo(() => pointsIn(events), [events]);
  const week = useMemo(() => pointsIn(events, periodBounds("Semanal", today)), [events, today]);
  const lvl = levelFor(total);
  const trophies = useMemo(() => achievements(habits, habitLogs, today), [habits, habitLogs, today]);

  if (habitsState === "error") return <StateView kind="error" onRetry={() => void loadHabits()} />;
  if (habitsState !== "ready") return <StateView kind="loading" />;

  if (habits.length === 0) {
    return (
      <>
        <StateView
          kind="empty"
          title="Todavía no tenés hábitos"
          message="Armá tu primer hábito o tarea y tildalo cada día para sumar puntos."
          action={{ label: "Crear el primero", onClick: () => setEditing({ kind: "Hábito" }) }}
        />
        {editing && <HabitEditor initial={editing} onClose={() => setEditing(null)} />}
      </>
    );
  }

  return (
    <div>
      <section aria-label="Hoy">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div className="sec-label">Hoy</div>
          <button type="button" className="btn btn-primary" style={{ minHeight: 44 }} onClick={() => setEditing({ kind: "Hábito" })}>
            + Nuevo
          </button>
        </div>
        <HabitList title="Hábitos" rows={habitRows} today={today} onEdit={setEditing} onToggle={(h) => toggleHabit(h.id, today)} />
        <HabitList title="Tareas de hoy" rows={taskRows} today={today} onEdit={setEditing} onToggle={(h) => toggleHabit(h.id, today)} />
      </section>

      <section aria-label="Puntos" style={{ marginTop: 24 }}>
        <div className="sec-label" style={{ marginBottom: 12 }}>Puntos</div>
        <div className="card-hero">
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 16 }}>
            <span className="display" style={{ fontSize: 44, lineHeight: 1 }}>{total}</span>
            <span className="tag inv">Nivel {lvl.level}</span>
          </div>
          <div className="track" style={{ marginTop: 16 }} role="progressbar" aria-label={`Nivel ${lvl.level}`} aria-valuemin={0} aria-valuemax={lvl.size} aria-valuenow={lvl.into}>
            <div className="fill" style={{ width: `${(lvl.into / lvl.size) * 100}%` }} />
          </div>
          <div className="caption" style={{ marginTop: 8 }}>Faltan {lvl.size - lvl.into} para el nivel {lvl.level + 1}</div>
          <div className="caption" style={{ marginTop: 4 }}>Esta semana: +{week}</div>
        </div>
      </section>

      <Stats today={today} />

      <section aria-label="Logros" style={{ marginTop: 24 }}>
        <div className="sec-label" style={{ marginBottom: 12 }}>Logros</div>
        <div className="habit-grid">
          {trophies.map((a) =>
            a.unlocked ? (
              <div key={a.id} className="is-inv" style={{ border: "1.5px solid var(--ink)", padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                <Icon name="Trophy" size={24} stroke={1.75} color="var(--paper)" />
                <div style={{ fontWeight: 700, fontSize: 14 }}>{a.title}</div>
                <div className="caption">{a.description}</div>
              </div>
            ) : (
              <div key={a.id} className="card" style={{ padding: 0, display: "flex", flexDirection: "column" }}>
                <div className="hatch" style={{ height: 40, display: "grid", placeItems: "center", borderBottom: "1.5px solid var(--ink)" }}>
                  <div style={{ width: 28, height: 28, display: "grid", placeItems: "center", background: "var(--surface)", border: "1.5px solid var(--ink)" }}>
                    <Icon name="Award" size={18} stroke={1.75} color="var(--text)" />
                  </div>
                </div>
                <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{a.title}</div>
                  <div className="caption">{a.description}</div>
                  <div className="track" style={{ height: 6 }} aria-hidden="true">
                    <div className="fill" style={{ width: `${Math.round(a.progress * 100)}%` }} />
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      </section>

      {editing && <HabitEditor initial={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
