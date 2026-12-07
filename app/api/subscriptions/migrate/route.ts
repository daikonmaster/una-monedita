import { NextResponse } from "next/server";
import { ensureSubscriptionsSchema } from "@/lib/notion/subscriptions";
import { ensureTransactionsSchema } from "@/lib/notion/transactions";
import { ensureHabitsDatabases, habitDbs } from "@/lib/notion/habits";
import { getDatabaseParentPageId } from "@/lib/notion/client";
import { getNotionCredsFromRequest, notionCookieOptions, NOTION_COOKIE } from "@/lib/auth/session";
import { reissueWithHabitIds } from "@/lib/auth/reissue";
import { withNotionErrors, notionErrorCode } from "@/lib/notion/errors";

export const dynamic = "force-dynamic";

// Respaldo manual de lo que /api/setup ya hace al conectar: agrega las
// propiedades que falten a la DB Subscriptions y a Transactions (PaymentMethod)
// (idempotente, ver ensureSubscriptionsSchema / ensureTransactionsSchema). También
// crea las bases de Hábitos si faltan (`added` suma sus títulos) y re-emite la
// cookie con sus ids; `backup` es la cookie nueva para la copia local.
export async function POST(request: Request) {
  const creds = await getNotionCredsFromRequest(request);
  if (!creds) return NextResponse.json({ error: "Notion no configurado" }, { status: 401 });

  return withNotionErrors("subscriptions:migrate", "No se pudo preparar Notion", async () => {
    const subs = await ensureSubscriptionsSchema(creds.dbIds.subscriptions, creds.token);
    const tx = await ensureTransactionsSchema(creds.dbIds.transactions, creds.token);
    const added = [...subs, ...tx];

    // Hábitos: mejor esfuerzo, no debe romper el resto del respaldo.
    let cookie: string | null = null;
    let remember = true;
    let habitsError: { code?: string; message?: string } | undefined;
    try {
      const parent = await getDatabaseParentPageId(creds.dbIds.transactions, creds.token);
      if (parent) {
        const ids = await ensureHabitsDatabases(parent, creds.token);
        added.push(...ids.created);
        const have = habitDbs(creds);
        if (have?.habits !== ids.habits || have?.habitLogs !== ids.habitLogs) {
          ({ cookie, remember } = await reissueWithHabitIds(request, creds, ids));
        }
      }
    } catch (err) {
      console.warn("[migrate] habits:", err);
      habitsError = {
        code: notionErrorCode(err),
        message: err instanceof Error ? err.message.slice(0, 300) : undefined,
      };
    }

    const res = NextResponse.json({ ok: true, added, ...(habitsError ? { habitsError } : {}), ...(cookie && remember ? { backup: cookie } : {}) });
    if (cookie) {
      res.cookies.set(NOTION_COOKIE, cookie, notionCookieOptions(remember, new URL(request.url).protocol === "https:"));
    }
    return res;
  });
}
