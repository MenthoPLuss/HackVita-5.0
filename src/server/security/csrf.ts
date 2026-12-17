import "server-only";
import type { NextRequest } from "next/server";
import { getServerEnv } from "@/server/env";
import { AppError } from "./http";

/**
 * Validates Origin / Referer on state-changing cookie-authenticated requests.
 * Webhook routes must NOT call this because external providers sign payloads with HMAC instead.
 */
export function assertSameOrigin(request: Request | NextRequest): void {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return;
  }

  const allowedOrigins = new Set<string>();
  const { APP_URL, NEXT_PUBLIC_SITE_URL } = getServerEnv();
  try {
    allowedOrigins.add(new URL(APP_URL).origin);
  } catch {
    /* ignore */
  }
  if (NEXT_PUBLIC_SITE_URL) {
    try {
      allowedOrigins.add(new URL(NEXT_PUBLIC_SITE_URL).origin);
    } catch {
      /* ignore */
    }
  }
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || (host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https");
  if (host) {
    allowedOrigins.add(`${proto}://${host}`);
  }

  const origin = request.headers.get("origin");
  if (origin) {
    if (!allowedOrigins.has(origin)) {
      throw new AppError("CSRF_ORIGIN_MISMATCH", "Cross-origin request blocked.", 403);
    }
    return;
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!allowedOrigins.has(refOrigin)) {
        throw new AppError("CSRF_REFERER_MISMATCH", "Cross-origin referer blocked.", 403);
      }
      return;
    } catch (e) {
      if (e instanceof AppError) throw e;
      throw new AppError("CSRF_INVALID_REFERER", "Invalid referer header.", 403);
    }
  }

  // In tests without Origin/Referer headers, allow explicit test mode only.
  if (process.env.NODE_ENV === "test") {
    return;
  }

  throw new AppError("CSRF_MISSING_ORIGIN", "Missing Origin header for mutating request.", 403);
}
