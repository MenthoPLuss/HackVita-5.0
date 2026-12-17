import "server-only";
import { cookies } from "next/headers";
import { getServerEnv } from "@/server/env";

export const SESSION_COOKIE_NAME = "hv_session";
export const SESSION_TTL_MS = 7 * 24 * 3600_000;

export async function setSessionCookie(token: string, expiresAt: Date) {
  const store = await cookies();
  const { NODE_ENV, APP_URL } = getServerEnv();
  const isHttps = APP_URL.startsWith("https://");
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: NODE_ENV === "production" || isHttps,
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
}

export async function getSessionCookieToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value ?? null;
}
