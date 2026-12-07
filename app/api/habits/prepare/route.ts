import { NextResponse } from "next/server";
import { ensureHabitsDatabases, habitDbs } from "@/lib/notion/habits";
import { getDatabaseParentPageId } from "@/lib/notion/client";
import { withNotionErrors } from "@/lib/notion/errors";
import { getNotionCredsFromRequest, notionCookieOptions, NOTION_COOKIE } from "@/lib/auth/session";
import { reissueWithHabitIds } from "@/lib/auth/reissue";
import { checkMutationLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

// Crea (si faltan) las bases Habits y HabitLogs junto a las demás y re-emite la
// cookie con sus ids. Idempotente: el store la llama la primera vez que se abre
// Hábitos con una conexión vieja (sin ids). `backup` es la cookie nueva para la
// copia local (lib/conn-backup.ts), solo si el dispositivo recuerda la conexión.
export async function POST(request: Request) {
  const creds = await getNotionCredsFromRequest(request);
  if (!creds) return NextResponse.json({ error: "Notion no configurado" }, { status: 401 });
  if (!checkMutationLimit(request)) {
    return NextResponse.json({ error: "Demasiadas operaciones. Esperá un minuto." }, { status: 429 });
  }

  return withNotionErrors("habits:prepare", "No se pudieron preparar los hábitos", async () => {
    const parent = await getDatabaseParentPageId(creds.dbIds.transactions, creds.token);
    if (!parent) {
      return NextResponse.json(
        { error: "No encontré la página de Notion donde viven tus bases", code: "parent_not_found" },
        { status: 502 }
      );
    }
    const ids = await ensureHabitsDatabases(parent, creds.token);
    const unchanged = habitDbs(creds)?.habits === ids.habits && habitDbs(creds)?.habitLogs === ids.habitLogs;
    const { cookie, remember } = unchanged ? { cookie: null, remember: true } : await reissueWithHabitIds(request, creds, ids);

    const res = NextResponse.json({
      ok: true,
      created: ids.created,
      ...(cookie && remember ? { backup: cookie } : {}),
      // dev sin cookie: no hay dónde guardarlos, se devuelven para pegarlos en .env.local
      ...(!cookie && !unchanged ? { habits: ids.habits, habitLogs: ids.habitLogs } : {}),
    });
    if (cookie) {
      res.cookies.set(NOTION_COOKIE, cookie, notionCookieOptions(remember, new URL(request.url).protocol === "https:"));
    }
    return res;
  });
}
