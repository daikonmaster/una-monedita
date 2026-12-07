"use client";

import { useState, type ReactNode } from "react";
import { useStore, failureText, type NewHabitInput } from "./store";
import { Icon } from "./Icon";
import { Sheet, SheetHeader, ConfirmRow } from "./Sheet";
import { SegmentedControl } from "./ui";
import { MAX_TARGET, type HabitDef, type HabitFreq, type HabitKind } from "@/lib/habits";

const KIND_OPTIONS: { value: HabitKind; label: string }[] = [
  { value: "Hábito", label: "Hábito" },
  { value: "Tarea", label: "Tarea" },
];

const FREQS_BY_KIND: Record<HabitKind, HabitFreq[]> = {
  Hábito: ["Diaria", "Semanal", "Mensual", "Anual"],
  Tarea: ["Una vez", "Diaria"],
};

const PER_LABEL: Partial<Record<HabitFreq, string>> = { Semanal: "semana", Mensual: "mes", Anual: "año" };

const ICON_PRESETS = [
  "Target", "SquareCheck", "Dumbbell", "BookOpen", "Brain", "HeartPulse",
  "Apple", "Bike", "Moon", "Pencil", "Music", "Leaf",
];

export function defaultHabitIcon(kind: HabitKind): string {
  return kind === "Tarea" ? "SquareCheck" : "Target";
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="eyebrow">{label}</div>
      {children}
    </div>
  );
}

export function HabitEditor({ initial, onClose }: { initial: HabitDef | { kind: HabitKind }; onClose: () => void }) {
  const { addHabit, updateHabit, archiveHabit, today } = useStore();
  const existing = "id" in initial ? initial : null;
  const isNew = !existing;

  const [kind, setKind] = useState<HabitKind>(initial.kind);
  const [name, setName] = useState(existing?.name ?? "");
  const [icon, setIcon] = useState<string>(existing?.icon ?? defaultHabitIcon(initial.kind));
  const [frequency, setFrequency] = useState<HabitFreq>(existing?.frequency ?? FREQS_BY_KIND[initial.kind][0]);
  const [target, setTarget] = useState(existing ? String(existing.target) : "1");
  const [date, setDate] = useState(existing?.date ?? today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const icons = ICON_PRESETS.includes(icon) ? ICON_PRESETS : [icon, ...ICON_PRESETS];
  const hasTarget = frequency === "Semanal" || frequency === "Mensual" || frequency === "Anual";
  const max = MAX_TARGET[frequency];

  function changeKind(k: HabitKind) {
    setKind(k);
    if (!FREQS_BY_KIND[k].includes(frequency)) setFrequency(FREQS_BY_KIND[k][0]);
    // el icono por defecto sigue al tipo mientras no se haya elegido otro
    if (icon === defaultHabitIcon(kind)) setIcon(defaultHabitIcon(k));
  }

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      onClose();
    } catch (err) {
      console.error(err);
      setError(failureText(err, "No se pudo guardar"));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const n = hasTarget ? Math.min(max, Math.max(1, Math.floor(Number(target)) || 1)) : 1;
    const payload: NewHabitInput = {
      name: name.trim() || "Sin nombre",
      kind,
      frequency,
      target: n,
      date: kind === "Tarea" && frequency === "Una vez" ? date || today : null,
      icon,
    };
    await run(() => (existing ? updateHabit(existing.id, payload) : addHabit(payload)));
  }

  async function archive() {
    if (!existing) return;
    await run(() => archiveHabit(existing.id));
  }

  const title = isNew ? "Nuevo hábito" : "Editar hábito";

  return (
    <Sheet label={title} onClose={onClose} maxWidth={480} style={{ maxHeight: "94dvh", overflow: "hidden", display: "flex", flexDirection: "column" }}>
      <SheetHeader title={title} onClose={onClose} />
      <div
        className="app-scroll"
        style={{
          padding: "8px 16px calc(16px + env(safe-area-inset-bottom))",
          display: "flex",
          flexDirection: "column",
          gap: 16,
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overflowX: "hidden",
          overscrollBehavior: "contain",
        }}
      >
        <Field label="Tipo">
          <SegmentedControl<HabitKind> label="Tipo" options={KIND_OPTIONS} value={kind} onChange={changeKind} stretch />
        </Field>

        <Field label="Nombre">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Leer, Gimnasio, Mandar presupuesto…" className="field" />
        </Field>

        <Field label="Icono">
          <div role="radiogroup" aria-label="Icono" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {icons.map((n) => {
              const on = n === icon;
              return (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={n}
                  onClick={() => setIcon(n)}
                  className={"icon-btn" + (on ? " is-inv" : "")}
                  style={{ border: "1.5px solid var(--ink)" }}
                >
                  <Icon name={n} size={20} stroke={1.75} color={on ? "var(--paper)" : "var(--text)"} />
                </button>
              );
            })}
          </div>
        </Field>

        <Field label="Frecuencia">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {FREQS_BY_KIND[kind].map((f) => {
              const on = f === frequency;
              return (
                <button
                  key={f}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFrequency(f)}
                  className={on ? "is-inv" : undefined}
                  style={{
                    minHeight: 44,
                    padding: "0 12px",
                    border: "1.5px solid var(--ink)",
                    background: on ? undefined : "var(--surface)",
                    color: on ? undefined : "var(--text)",
                    fontWeight: on ? 700 : 500,
                    fontSize: 12,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  {f}
                </button>
              );
            })}
          </div>
        </Field>

        {hasTarget && (
          <Field label={`Veces por ${PER_LABEL[frequency]}`}>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={max}
              step={1}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              onBlur={() => setTarget(String(Math.min(max, Math.max(1, Math.floor(Number(target)) || 1))))}
              className="field"
            />
            <div className="caption">Entre 1 y {max}.</div>
          </Field>
        )}

        {kind === "Tarea" && frequency === "Una vez" && (
          <Field label="Fecha">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="field" />
          </Field>
        )}

        {error && (
          <div role="alert" style={{ fontSize: 13, fontWeight: 700, color: "var(--expense)", lineHeight: 1.4 }}>
            {error}
          </div>
        )}

        {confirmArchive && existing ? (
          <ConfirmRow
            question={`¿Archivar ${existing.name}?`}
            detail="Se oculta pero conserva su historial y puntos."
            confirmLabel="Archivar"
            busy={busy}
            onCancel={() => setConfirmArchive(false)}
            onConfirm={archive}
          />
        ) : (
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            {existing && (
              <button
                type="button"
                onClick={() => setConfirmArchive(true)}
                disabled={busy}
                className="icon-btn"
                style={{ width: 48, height: 48, border: "1.5px solid var(--ink)", flex: "0 0 auto" }}
                aria-label="Archivar"
                title="Archivar"
              >
                <Icon name="Archive" size={20} stroke={1.75} color="var(--text)" />
              </button>
            )}
            <button onClick={save} disabled={busy} className="btn btn-primary" style={{ flex: 1, minHeight: 48 }}>
              Guardar
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
