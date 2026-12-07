import { NextResponse } from "next/server";
import { z } from "zod";
import { getHabits, updateHabit } from "@/lib/notion/habits";
import { withNotionErrors } from "@/lib/notion/errors";
import { habitContext, isNotionId, validCombo, isoDate, KINDS, FREQS } from "@/lib/notion/habits-route";

export const dynamic = "force-dynamic";

const PatchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  kind: z.enum(KINDS).optional(),
  frequency: z.enum(FREQS).optional(),
  target: z.number().int().optional(),
  date: isoDate.nullable().optional(),
  icon: z.string().max(40).nullable().optional(),
  status: z.enum(["Activo", "Archivado"]).optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await habitContext(request, true);
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  if (!isNotionId(id)) return NextResponse.json({ error: "Id inválido" }, { status: 400 });

  const body = await request.json().catch(() => null);
  if (body === null) return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const data = parsed.data;

  return withNotionErrors("habits:update", "No se pudo actualizar el hábito", async () => {
    // Si cambia kind/frequency/target se valida la combinación ya fusionada con lo guardado.
    if (data.kind !== undefined || data.frequency !== undefined || data.target !== undefined) {
      const current = (await getHabits(ctx.creds)).find((h) => h.id === id);
      if (!current) return NextResponse.json({ error: "Hábito no encontrado" }, { status: 404 });
      const problem = validCombo(
        data.kind ?? current.kind,
        data.frequency ?? current.frequency,
        data.target ?? current.target
      );
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }
    return NextResponse.json(await updateHabit(id, data, ctx.creds));
  });
}
