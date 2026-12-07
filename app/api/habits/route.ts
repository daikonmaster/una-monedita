import { NextResponse } from "next/server";
import { z } from "zod";
import { getHabits, createHabit } from "@/lib/notion/habits";
import { withNotionErrors } from "@/lib/notion/errors";
import { habitContext, validCombo, isoDate, KINDS, FREQS } from "@/lib/notion/habits-route";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await habitContext(request, false);
  if ("error" in ctx) return ctx.error;
  return withNotionErrors("habits:get", "No se pudieron leer los hábitos", async () => {
    return NextResponse.json({ habits: await getHabits(ctx.creds) });
  });
}

const CreateSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    kind: z.enum(KINDS),
    frequency: z.enum(FREQS),
    target: z.number().int(),
    date: isoDate.nullish(),
    icon: z.string().max(40).nullish(),
  })
  .superRefine((v, ctx) => {
    const problem = validCombo(v.kind, v.frequency, v.target);
    if (problem) ctx.addIssue({ code: "custom", message: problem, path: ["frequency"] });
  });

export async function POST(request: Request) {
  const ctx = await habitContext(request, true);
  if ("error" in ctx) return ctx.error;

  const body = await request.json().catch(() => null);
  if (body === null) return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  return withNotionErrors("habits:create", "No se pudo crear el hábito", async () => {
    const habit = await createHabit(parsed.data, ctx.creds);
    return NextResponse.json(habit, { status: 201 });
  });
}
