import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { signUp, verifyEmailToken } from "@/server/auth/service";
import { createTeam, inviteTeamMember, respondToInvitation } from "@/server/teams/service";
import { createDraftRegistration, submitRegistration } from "@/server/registrations/service";
import { schema } from "@/server/db";
import { confirmEventSettingsForRegistration, setupTestDb } from "./helpers/test-db";

async function createVerifiedUser(email: string, name: string) {
  const res = await signUp({ email, name, password: "StrongPassword!123" });
  await verifyEmailToken(res.verificationTokenForTest!);
  return res.user;
}

describe("Teams, Registration Lifecycle, Limits & Duplicate Prevention", () => {
  it("supports solo participation and free-registration confirmation when fee is unset", async () => {
    const tdb = await setupTestDb();
    try {
      await confirmEventSettingsForRegistration(tdb.db, { feeRequired: false });
      const soloUser = await createVerifiedUser("solo@example.org", "Solo Builder");
      const team = await createTeam({ userId: soloUser.id, name: "Solo Craft", isSolo: true });
      const draft = await createDraftRegistration({
        teamId: team.id,
        userId: soloUser.id,
        participationMode: "remote",
      });
      expect(draft.status).toBe("draft");

      const submitted = await submitRegistration({
        registrationId: draft.id,
        userId: soloUser.id,
        acceptTerms: true,
        acceptPrivacy: true,
      });
      expect(submitted.status).toBe("confirmed");
      expect(submitted.feeSnapshotPaise).toBe(0);
    } finally {
      await tdb.close();
    }
  });

  it("enforces max team size (4) and blocks adding a 5th member", async () => {
    const tdb = await setupTestDb();
    try {
      await confirmEventSettingsForRegistration(tdb.db, { feeRequired: false });
      const leader = await createVerifiedUser("u1@example.org", "User 1");
      const u2 = await createVerifiedUser("u2@example.org", "User 2");
      const u3 = await createVerifiedUser("u3@example.org", "User 3");
      const u4 = await createVerifiedUser("u4@example.org", "User 4");
      await createVerifiedUser("u5@example.org", "User 5");

      const team = await createTeam({ userId: leader.id, name: "Squad Four", isSolo: false });
      for (const member of [u2, u3, u4]) {
        const inv = await inviteTeamMember({
          teamId: team.id,
          actorUserId: leader.id,
          invitedEmail: member.email,
        });
        await respondToInvitation({
          tokenOrId: inv.tokenForTest!,
          responderUserId: member.id,
          decision: "accept",
        });
      }

      await expect(
        inviteTeamMember({
          teamId: team.id,
          actorUserId: leader.id,
          invitedEmail: "u5@example.org",
        }),
      ).rejects.toThrow(/cannot exceed 4/i);
    } finally {
      await tdb.close();
    }
  });

  it("prevents duplicate active registration for a participant across two teams", async () => {
    const tdb = await setupTestDb();
    try {
      await confirmEventSettingsForRegistration(tdb.db, { feeRequired: false });
      const alice = await createVerifiedUser("alice@example.org", "Alice");
      const bob = await createVerifiedUser("bob@example.org", "Bob");

      const teamA = await createTeam({ userId: alice.id, name: "Team Alpha", isSolo: true });
      const regA = await createDraftRegistration({
        teamId: teamA.id,
        userId: alice.id,
        participationMode: "in_person",
      });
      await submitRegistration({
        registrationId: regA.id,
        userId: alice.id,
        acceptTerms: true,
        acceptPrivacy: true,
      });

      const teamB = await createTeam({ userId: bob.id, name: "Team Beta", isSolo: false });
      const inv = await inviteTeamMember({
        teamId: teamB.id,
        actorUserId: bob.id,
        invitedEmail: alice.email,
      });
      await respondToInvitation({
        tokenOrId: inv.tokenForTest!,
        responderUserId: alice.id,
        decision: "accept",
      });

      const regB = await createDraftRegistration({
        teamId: teamB.id,
        userId: bob.id,
        participationMode: "remote",
      });

      await expect(
        submitRegistration({
          registrationId: regB.id,
          userId: bob.id,
          acceptTerms: true,
          acceptPrivacy: true,
        }),
      ).rejects.toThrow(/already belong to another active registration/i);
    } finally {
      await tdb.close();
    }
  });

  it("routes overflow registrations to waitlisted when capacity is reached and waitlistEnabled=true", async () => {
    const tdb = await setupTestDb();
    try {
      await confirmEventSettingsForRegistration(tdb.db, {
        feeRequired: false,
        maxRegistrations: 1,
        waitlistEnabled: true,
      });
      const u1 = await createVerifiedUser("cap1@example.org", "Cap One");
      const u2 = await createVerifiedUser("cap2@example.org", "Cap Two");

      const t1 = await createTeam({ userId: u1.id, name: "First", isSolo: true });
      const d1 = await createDraftRegistration({ teamId: t1.id, userId: u1.id, participationMode: "remote" });
      const r1 = await submitRegistration({ registrationId: d1.id, userId: u1.id, acceptTerms: true, acceptPrivacy: true });
      expect(r1.status).toBe("confirmed");

      const t2 = await createTeam({ userId: u2.id, name: "Second", isSolo: true });
      const d2 = await createDraftRegistration({ teamId: t2.id, userId: u2.id, participationMode: "remote" });
      const r2 = await submitRegistration({ registrationId: d2.id, userId: u2.id, acceptTerms: true, acceptPrivacy: true });
      expect(r2.status).toBe("waitlisted");
    } finally {
      await tdb.close();
    }
  });

  it("refuses registration submission when event registrationOpen is false", async () => {
    const tdb = await setupTestDb();
    try {
      await tdb.db
        .update(schema.eventSettings)
        .set({ registrationOpen: false })
        .where(eq(schema.eventSettings.id, "hackvita-5-0"));

      const u = await createVerifiedUser("closed@example.org", "Closed Test");
      const t = await createTeam({ userId: u.id, name: "Early Team", isSolo: true });
      const d = await createDraftRegistration({ teamId: t.id, userId: u.id, participationMode: "in_person" });

      await expect(
        submitRegistration({
          registrationId: d.id,
          userId: u.id,
          acceptTerms: true,
          acceptPrivacy: true,
        }),
      ).rejects.toThrow(/not open|closed/i);
    } finally {
      await tdb.close();
    }
  });
});
