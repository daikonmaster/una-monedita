import { NextResponse } from "next/server";
import { getHabitLogs } from "@/lib/notion/habits";
import { withNotionErrors } from "@/lib/notion/errors";
import { habitContext } from "@/lib/notion/habits-route";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await habitContext(request, false);
  if ("error" in ctx) return ctx.error;
  return withNotionErrors("habits:logs", "No se pudieron leer los tildes", async () => {
    return NextResponse.json({ logs: await getHabitLogs(ctx.creds) });
  });
}
