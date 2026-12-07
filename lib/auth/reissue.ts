import { createNotionCookie, resolveNotionCreds, type NotionCreds } from "./session";

// Re-emite la cookie de conexión con los ids de las bases de Hábitos (la cookie es
// la única fuente de credenciales y no se puede mutar). Mantiene el mismo `remember`
// que la cookie actual. Devuelve:
//  - cookie: el valor cifrado nuevo, o null si no hay cookie que re-emitir (modo dev:
//    las credenciales vienen del entorno y no se setea nada). Una conexión legacy
//    (cookie de la versión con contraseña) se migra a la cookie nueva con remember=true.
//  - remember: el `remember` de la cookie actual (true si no hay cookie).
// El llamador hace `res.cookies.set(NOTION_COOKIE, cookie, notionCookieOptions(remember, secure))`.
export async function reissueWithHabitIds(
  request: Request,
  creds: NotionCreds,
  ids: { habits: string; habitLogs: string }
): Promise<{ cookie: string | null; remember: boolean }> {
  const current = await resolveNotionCreds(request.headers.get("cookie") ?? "", request.headers.get("host"));
  if (!current || current.via === "dev") return { cookie: null, remember: true };
  const remember = current.remember ?? true;
  const cookie = await createNotionCookie(
    { token: creds.token, dbIds: { ...creds.dbIds, habits: ids.habits, habitLogs: ids.habitLogs } },
    remember
  );
  return { cookie, remember };
}
