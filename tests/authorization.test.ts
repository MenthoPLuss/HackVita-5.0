import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  confirmMfa,
  createSessionForUser,
  requireAuth,
  requireOrganizer,
  setupMfa,
  signUp,
} from "@/server/auth/service";
import { generateTotpCode } from "@/server/security/totp";
import { assertSameOrigin } from "@/server/security/csrf";
import { schema } from "@/server/db";
import { setupTestDb } from "./helpers/test-db";

describe("Server-Side Authorization, RBAC, MFA & CSRF", () => {
  it("blocks unauthenticated requests and rejects participant access to organizer routes", async () => {
    const tdb = await setupTestDb();
    try {
      await expect(requireAuth(null)).rejects.toThrow(/Authentication required/i);

      const { user } = await signUp({
        email: "participant@example.org",
        name: "Participant",
        password: "Password!1234",
      });
      const session = await createSessionForUser(user.id, undefined, { setCookie: false });

      await expect(requireOrganizer(session.rawToken)).rejects.toThrow(/Organizer permissions/i);
    } finally {
      await tdb.close();
    }
  });

  it("enforces organizer TOTP MFA verification once enrolled", async () => {
    const tdb = await setupTestDb();
    try {
      const { user } = await signUp({
        email: "org@example.org",
        name: "Organizer",
        password: "OrganizerPassword!123",
      });
      await tdb.db
        .update(schema.users)
        .set({ role: "organizer" })
        .where(eq(schema.users.id, user.id));

      const session = await createSessionForUser(user.id, undefined, { setCookie: false });
      const mfa = await setupMfa(user.id);
      const validCode = generateTotpCode(mfa.secret);
      await confirmMfa(user.id, session.sessionId, validCode);

      // New sign-in session without MFA verified yet should be rejected by requireOrganizer
      const freshSession = await createSessionForUser(user.id, undefined, { setCookie: false });
      await expect(requireOrganizer(freshSession.rawToken)).rejects.toThrow(/Multi-factor/i);
    } finally {
      await tdb.close();
    }
  });

  it("blocks cross-origin mutating requests via CSRF Origin check", () => {
    const badReq = new Request("http://localhost:3000/api/teams", {
      method: "POST",
      headers: {
        origin: "https://evil-attacker.example",
        host: "localhost:3000",
      },
    });
    expect(() => assertSameOrigin(badReq)).toThrow(/Cross-origin request blocked/i);

    const goodReq = new Request("http://localhost:3000/api/teams", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        host: "localhost:3000",
      },
    });
    expect(() => assertSameOrigin(goodReq)).not.toThrow();
  });
});
