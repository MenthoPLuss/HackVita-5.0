import { describe, expect, it } from "vitest";
import { getEventSettingsRow } from "@/server/domain/public-config";
import {
  evaluateCheckoutState,
  evaluateLivePaymentReadiness,
  evaluateRegistrationReadiness,
} from "@/server/domain/readiness";
import { getServerEnv } from "@/server/env";
import { confirmEventSettingsForRegistration, setupTestDb } from "./helpers/test-db";

describe("Event Readiness & Incomplete Configuration Gates", () => {
  it("blocks opening registration when required event details are unset", async () => {
    const tdb = await setupTestDb();
    try {
      const settings = await getEventSettingsRow();
      expect(settings).not.toBeNull();
      expect(settings!.registrationOpen).toBe(false);
      expect(settings!.feeAmountPaise).toBeNull();

      const gate = evaluateRegistrationReadiness(settings!);
      expect(gate.ready).toBe(false);
      expect(gate.missing).toContain("Confirmed event dates / schedule");
      expect(gate.missing).toContain("Organizer-approved Privacy Policy");

      const checkout = evaluateCheckoutState(settings!);
      expect(checkout.state).toBe("registration_closed");
    } finally {
      await tdb.close();
    }
  });

  it("allows free registration when registration is open and feeRequired is false", async () => {
    const tdb = await setupTestDb();
    try {
      await confirmEventSettingsForRegistration(tdb.db, { feeRequired: false, feeAmountPaise: null });
      const settings = await getEventSettingsRow();
      expect(evaluateRegistrationReadiness(settings!).ready).toBe(true);
      expect(evaluateCheckoutState(settings!).state).toBe("free");
    } finally {
      await tdb.close();
    }
  });

  it("blocks checkout when feeRequired is true but feeAmountPaise is unset", async () => {
    const tdb = await setupTestDb();
    try {
      await confirmEventSettingsForRegistration(tdb.db, {
        feeRequired: true,
        feeAmountPaise: null,
      });
      const settings = await getEventSettingsRow();
      expect(evaluateRegistrationReadiness(settings!).ready).toBe(false);
      const checkout = evaluateCheckoutState(settings!);
      expect(checkout.state).toBe("fee_unset_blocked");
    } finally {
      await tdb.close();
    }
  });

  it("blocks live payments unless merchant account, INR fee, refund policy, and live Razorpay env are all set", async () => {
    const tdb = await setupTestDb();
    try {
      await confirmEventSettingsForRegistration(tdb.db, {
        feeRequired: true,
        feeAmountPaise: 25000,
        merchantAccountConfirmed: false,
      });
      const settings = await getEventSettingsRow();
      const env = getServerEnv();
      const liveGate = evaluateLivePaymentReadiness(settings!, env);
      expect(liveGate.ready).toBe(false);
      expect(liveGate.missing).toContain("Organizer merchant account confirmation");
      expect(liveGate.missing).toContain("PAYMENT_PROVIDER=razorpay configured");
    } finally {
      await tdb.close();
    }
  });
});
