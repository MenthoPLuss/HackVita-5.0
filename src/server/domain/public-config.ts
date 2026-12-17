import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured, schema } from "@/server/db";
import { editions as staticEditions, type Edition } from "@/content/hackvita";
import {
  formatInrFromPaise,
  getFallbackPublicConfig,
  type PublicEventConfig,
} from "@/lib/public-config";
import type { EventSettingsRow } from "./readiness";

export function mapSettingsToPublicConfig(row: EventSettingsRow): PublicEventConfig {
  const envSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || null;
  const feeDisplay =
    row.feeRequired && row.feeAmountPaise && row.feeAmountPaise > 0
      ? formatInrFromPaise(row.feeAmountPaise, row.feeBasis)
      : !row.feeRequired && row.registrationOpen
        ? "Free"
        : null;

  return {
    eventName: row.eventName,
    statusLabel: row.statusLabel,
    expectedTiming: row.expectedTiming,
    exactDatesDisplay: row.exactDatesDisplay ?? null,
    eventStartAt: row.eventStartAt ? row.eventStartAt.toISOString() : null,
    eventEndAt: row.eventEndAt ? row.eventEndAt.toISOString() : null,
    registrationOpen: row.registrationOpen,
    registrationOpenAt: row.registrationOpenAt ? row.registrationOpenAt.toISOString() : null,
    registrationCloseAt: row.registrationCloseAt ? row.registrationCloseAt.toISOString() : null,
    minTeamSize: row.minTeamSize,
    maxTeamSize: row.maxTeamSize,
    soloAllowed: row.soloAllowed,
    inPersonEnabled: row.inPersonEnabled,
    remoteEnabled: row.remoteEnabled,
    venue: row.venue ?? null,
    reportingTime: row.reportingTime ?? null,
    onCampusArrangements: row.onCampusArrangements ?? null,
    remotePlatform: row.remotePlatform ?? null,
    submissionProcess: row.submissionProcess ?? null,
    remoteJudging: row.remoteJudging ?? null,
    eligibility: row.eligibility ?? null,
    rulebookUrl: row.rulebookUrl ?? null,
    feeRequired: row.feeRequired,
    feeAmountPaise: row.feeAmountPaise ?? null,
    feeCurrency: row.feeCurrency,
    feeBasis: row.feeBasis,
    registrationFeeDisplay: feeDisplay,
    siteUrl: row.siteUrl?.trim() || envSiteUrl,
    privacyPolicyConfigured: Boolean(row.privacyPolicyMarkdown?.trim()),
    termsConfigured: Boolean(row.termsMarkdown?.trim()),
    refundPolicyConfigured: Boolean(row.refundPolicyMarkdown?.trim()),
    contacts: row.contactsJson.length > 0 ? row.contactsJson : getFallbackPublicConfig().contacts,
    socials: row.socialsJson.length > 0 ? row.socialsJson : getFallbackPublicConfig().socials,
  };
}

export async function getEventSettingsRow(): Promise<EventSettingsRow | null> {
  if (!isDatabaseConfigured()) return null;
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(schema.eventSettings)
      .where(eq(schema.eventSettings.id, "hackvita-5-0"))
      .limit(1);
    return row ?? null;
  } catch {
    return null;
  }
}

export async function getPublicEventConfig(): Promise<PublicEventConfig> {
  const row = await getEventSettingsRow();
  if (!row) return getFallbackPublicConfig();
  return mapSettingsToPublicConfig(row);
}

export async function getPublicEditions(): Promise<Edition[]> {
  if (!isDatabaseConfigured()) return staticEditions;
  try {
    const db = getDb();
    const editionRows = await db
      .select()
      .from(schema.editions)
      .orderBy(asc(schema.editions.sortOrder));
    if (editionRows.length === 0) return staticEditions;

    const winnerRows = await db
      .select()
      .from(schema.winnerRecords)
      .orderBy(asc(schema.winnerRecords.sortOrder), asc(schema.winnerRecords.createdAt));

    return editionRows.map((ed) => ({
      id: ed.id,
      version: ed.version,
      year: ed.year,
      status: ed.status === "Coming Soon" ? "Coming Soon" : "Completed",
      description: ed.description,
      detailNote: ed.detailNote ?? null,
      winners: winnerRows
        .filter((w) => w.editionId === ed.id)
        .map((w) => ({
          award: w.award,
          teamName: w.teamName,
          institutions: w.institutionsJson,
          projectName: w.projectName,
          projectSummary: w.projectSummary,
          members: w.membersJson,
          photos: w.photosJson,
          links: w.linksJson,
        })),
    }));
  } catch {
    return staticEditions;
  }
}

export async function getPublicPolicies(): Promise<{
  privacyPolicyMarkdown: string | null;
  termsMarkdown: string | null;
  refundPolicyMarkdown: string | null;
}> {
  const row = await getEventSettingsRow();
  return {
    privacyPolicyMarkdown: row?.privacyPolicyMarkdown ?? null,
    termsMarkdown: row?.termsMarkdown ?? null,
    refundPolicyMarkdown: row?.refundPolicyMarkdown ?? null,
  };
}
