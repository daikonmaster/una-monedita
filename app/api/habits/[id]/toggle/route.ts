import { NextResponse } from "next/server";
import { z } from "zod";
import { setHabitDay } from "@/lib/notion/habits";
import { withNotionErrors } from "@/lib/notion/errors";
import { habitContext, isNotionId, isoDate } from "@/lib/notion/habits-route";

export const dynamic = "force-dynamic";

const ToggleSchema = z.object({
  date: isoDate,
  done: z.boolean(),
  name: z.string().trim().min(1).max(80),
});

// Idempotente: tildar un día ya tildado (o destildar uno libre) no cambia nada.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await habitContext(request, true);
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  if (!isNotionId(id)) return NextResponse.json({ error: "Id inválido" }, { status: 400 });

  const body = await request.json().catch(() => null);
  if (body === null) return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  const parsed = ToggleSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  return withNotionErrors("habits:toggle", "No se pudo guardar el tilde", async () => {
    const log = await setHabitDay({ id, name: parsed.data.name }, parsed.data.date, parsed.data.done, ctx.creds);
    return NextResponse.json(log);
  });
}
