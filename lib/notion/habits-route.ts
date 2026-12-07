import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_TARGET } from "@/lib/habits";
import type { HabitFreq, HabitKind } from "@/lib/habits";
import { getNotionCredsFromRequest, type NotionCreds } from "@/lib/auth/session";
import { checkMutationLimit } from "@/lib/auth/rate-limit";
import { habitDbs } from "./habits";

// Piezas compartidas por las rutas /api/habits/*.

export const KINDS = ["Hábito", "Tarea"] as const;
export const FREQS = ["Diaria", "Semanal", "Mensual", "Anual", "Una vez"] as const;

// Hábito ∈ {Diaria, Semanal, Mensual, Anual}; Tarea ∈ {Una vez, Diaria}.
export function validCombo(kind: HabitKind, frequency: HabitFreq, target: number): string | null {
  const ok = kind === "Hábito" ? frequency !== "Una vez" : frequency === "Una vez" || frequency === "Diaria";
  if (!ok) return `Un ${kind.toLowerCase()} no puede ser "${frequency}"`;
  if (!Number.isInteger(target) || target < 1 || target > MAX_TARGET[frequency]) {
    return `La meta para "${frequency}" va de 1 a ${MAX_TARGET[frequency]}`;
  }
  if ((frequency === "Diaria" || frequency === "Una vez") && target !== 1) return `La meta para "${frequency}" es 1`;
  return null;
}

// Id de página de Notion: 32 hex, con o sin guiones.
export const isNotionId = (id: string): boolean => /^[0-9a-f]{32}$/i.test(id.replace(/-/g, ""));

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato esperado: YYYY-MM-DD")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "Fecha inválida");

export function notReady() {
  return NextResponse.json({ error: "Hábitos no preparados", code: "habits_not_ready" }, { status: 409 });
}

export type HabitCtx = { creds: NotionCreds } | { error: Response };

// creds → 401, (mutación) límite → 429, bases de Hábitos → 409.
export async function habitContext(request: Request, mutation: boolean): Promise<HabitCtx> {
  const creds = await getNotionCredsFromRequest(request);
  if (!creds) return { error: NextResponse.json({ error: "Notion no configurado" }, { status: 401 }) };
  if (mutation && !checkMutationLimit(request)) {
    return { error: NextResponse.json({ error: "Demasiadas operaciones. Esperá un minuto." }, { status: 429 }) };
  }
  if (!habitDbs(creds)) return { error: notReady() };
  return { creds };
}
