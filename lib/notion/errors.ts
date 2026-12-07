import { NextResponse } from "next/server";
import { APIResponseError } from "@notionhq/client";

// Notion rechazó el token (revocado, regenerado o la página dejó de compartirse con
// la integración). Cubre el SDK (APIResponseError) y los helpers REST de client.ts,
// que lanzan un Error con "... error 401: ...".
export function isNotionUnauthorized(err: unknown): boolean {
  if (APIResponseError.isAPIResponseError(err)) return err.code === "unauthorized";
  return err instanceof Error && /^Notion [\w ]*error 401\b/.test(err.message);
}

// `code` de Notion ("restricted_resource", "object_not_found"...). Lo trae el SDK
// (APIResponseError) o los helpers REST de client.ts, que lanzan un Error con
// `status` y `code`. El mensaje de un 403 restricted_resource incluye "free blocks"
// (workspace sin bloques del plan gratis): el cliente lo traduce a "Notion no deja
// crear más…" (failureText en components/app/store.tsx).
export function notionErrorCode(err: unknown): string | undefined {
  if (APIResponseError.isAPIResponseError(err)) return err.code;
  if (err instanceof Error) {
    const code = (err as Error & { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}

// Respuesta 502 uniforme para fallos de Notion en las rutas de la API. Loguea
// el error completo en el servidor (Vercel → Logs, filtrar por `[op]`) y le
// devuelve al cliente `code` + `message` para que el toast diga el motivo real
// en vez de un genérico. Nunca incluye el token: solo el error que devuelve
// Notion, que no lo repite. Si Notion rechazó el token responde 401 (el cliente
// lo trata como "sin conexión" y lleva a /setup).
export function notionErrorResponse(op: string, err: unknown, fallback = "No se pudo guardar en Notion") {
  console.error(`[${op}] failed:`, err);
  if (isNotionUnauthorized(err)) {
    return NextResponse.json({ error: "Notion rechazó el token", code: "notion_token_invalid" }, { status: 401 });
  }
  const code = notionErrorCode(err);
  const message = err instanceof Error ? err.message.slice(0, 300) : undefined;
  return NextResponse.json({ error: fallback, code, message }, { status: 502 });
}

// Corre el cuerpo de un handler y convierte cualquier fallo de Notion en la
// respuesta uniforme de arriba (incluido el 401 de token rechazado).
export async function withNotionErrors(op: string, fallback: string, fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    return notionErrorResponse(op, err, fallback);
  }
}
