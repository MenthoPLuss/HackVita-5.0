import {
  contact as staticContact,
  editions as staticEditions,
  event as staticEvent,
  seo as staticSeo,
  type Contact,
  type Edition,
  type Faq,
} from "@/content/hackvita";

export interface PublicSocialLink {
  id: string;
  label: string;
  href: string | null;
}

export interface PublicEventConfig {
  eventName: string;
  statusLabel: string;
  expectedTiming: string;
  exactDatesDisplay: string | null;
  eventStartAt: string | null;
  eventEndAt: string | null;
  registrationOpen: boolean;
  registrationOpenAt: string | null;
  registrationCloseAt: string | null;
  minTeamSize: number;
  maxTeamSize: number;
  soloAllowed: boolean;
  inPersonEnabled: boolean;
  remoteEnabled: boolean;
  venue: string | null;
  reportingTime: string | null;
  onCampusArrangements: string | null;
  remotePlatform: string | null;
  submissionProcess: string | null;
  remoteJudging: string | null;
  eligibility: string | null;
  rulebookUrl: string | null;
  feeRequired: boolean;
  feeAmountPaise: number | null;
  feeCurrency: string;
  feeBasis: "per_team" | "per_participant";
  registrationFeeDisplay: string | null;
  siteUrl: string | null;
  privacyPolicyConfigured: boolean;
  termsConfigured: boolean;
  refundPolicyConfigured: boolean;
  contacts: Contact[];
  socials: PublicSocialLink[];
}

export function formatInrFromPaise(amountPaise: number, feeBasis: "per_team" | "per_participant" = "per_team"): string {
  const rupees = amountPaise / 100;
  const formatted = Number.isInteger(rupees) ? `₹${rupees.toLocaleString("en-IN")}` : `₹${rupees.toFixed(2)}`;
  return feeBasis === "per_participant" ? `${formatted} per participant` : `${formatted} per team`;
}

export function getFallbackPublicConfig(): PublicEventConfig {
  const envSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || staticSeo.siteUrl || null;
  return {
    eventName: staticEvent.name,
    statusLabel: staticEvent.status,
    expectedTiming: staticEvent.timing,
    exactDatesDisplay: staticEvent.exactDates,
    eventStartAt: null,
    eventEndAt: null,
    registrationOpen: false,
    registrationOpenAt: null,
    registrationCloseAt: null,
    minTeamSize: staticEvent.teamSize.min,
    maxTeamSize: staticEvent.teamSize.max,
    soloAllowed: staticEvent.soloAllowed,
    inPersonEnabled: true,
    remoteEnabled: true,
    venue: staticEvent.venue,
    reportingTime: staticEvent.reportingTime,
    onCampusArrangements: staticEvent.onCampusArrangements,
    remotePlatform: staticEvent.remotePlatform,
    submissionProcess: staticEvent.submissionProcess,
    remoteJudging: staticEvent.remoteJudging,
    eligibility: staticEvent.eligibility,
    rulebookUrl: staticEvent.rulebookUrl,
    feeRequired: false,
    feeAmountPaise: null,
    feeCurrency: "INR",
    feeBasis: "per_team",
    registrationFeeDisplay: staticEvent.registrationFee,
    siteUrl: envSiteUrl,
    privacyPolicyConfigured: false,
    termsConfigured: false,
    refundPolicyConfigured: false,
    contacts: staticContact.people,
    socials: staticContact.socials,
  };
}

export function buildFaqs(config: PublicEventConfig, editions: Edition[] = staticEditions): Faq[] {
  const dateAnswer = config.exactDatesDisplay
    ? `${config.exactDatesDisplay} (${config.expectedTiming}).`
    : `${config.expectedTiming}. Exact dates are to be announced.`;

  const venueParts = ["Jorhat Engineering College"];
  if (config.venue) venueParts.push(`Venue: ${config.venue}`);
  else venueParts.push("Exact venue details will be announced.");
  if (config.reportingTime) venueParts.push(`Reporting time: ${config.reportingTime}.`);
  if (config.onCampusArrangements) venueParts.push(`On-campus arrangements: ${config.onCampusArrangements}.`);

  let registrationAnswer: string;
  if (config.registrationOpen) {
    const deadlineText = config.registrationCloseAt
      ? ` Registration closes on ${new Date(config.registrationCloseAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}.`
      : "";
    const feeText = config.feeRequired
      ? config.registrationFeeDisplay
        ? ` Registration fee: ${config.registrationFeeDisplay}.`
        : " Registration fee details are being finalized."
      : " Participation is free of charge.";
    registrationAnswer = `Yes, registrations are open through the HackVita 5.0 participant portal.${deadlineText}${feeText}`;
  } else if (config.registrationOpenAt) {
    registrationAnswer = `Registrations are currently closed and are scheduled to open on ${new Date(config.registrationOpenAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}.`;
  } else {
    registrationAnswer = "Registration details have not yet been announced.";
  }

  const teamAnswer = config.soloAllowed
    ? `Yes. Solo participation is allowed, with teams ranging from ${config.minTeamSize} to ${config.maxTeamSize} members.`
    : `Teams must have between ${config.minTeamSize} and ${config.maxTeamSize} members.`;

  const hasWinners = editions.some((e) => e.winners.length > 0);
  const winnersAnswer = hasWinners
    ? "Compiled winner records are available in the Winners archive section above."
    : "Previous-winner records are being compiled; names and project details have not yet been supplied.";

  return [
    {
      q: "What is HackVita 5.0?",
      a: `The fifth edition of HackVita, a ${staticEvent.durationHours}-hour hackathon conducted during ${staticEvent.festival}, the technical fest of ${staticEvent.host}.`,
    },
    {
      q: "When is it happening?",
      a: dateAnswer,
    },
    {
      q: "Can I participate remotely?",
      a: config.remoteEnabled
        ? config.remotePlatform
          ? `Yes. Both in-person and remote participation are available (online platform: ${config.remotePlatform}).`
          : "Yes. Both in-person and remote participation are available."
        : "Remote participation is not enabled for this edition.",
    },
    {
      q: "Can I participate alone?",
      a: teamAnswer,
    },
    {
      q: "How long is the hackathon?",
      a: `${staticEvent.durationHours} hours.`,
    },
    {
      q: "Where is the in-person event?",
      a: venueParts.join(" "),
    },
    {
      q: "Are registrations open?",
      a: registrationAnswer,
    },
    {
      q: "How many previous editions were held?",
      a: "Four: 1.0 in 2023, 2.0 in 2024, 3.0 in 2025 and 4.0 in 2026.",
    },
    {
      q: "What is HackVita's overall reach?",
      a: "Across previous editions, the organizer reports 150+ teams and participation and engagement from 25+ states across India.",
    },
    {
      q: "Who won previous editions?",
      a: winnersAnswer,
    },
  ];
}

export function buildEventJsonLd(config: PublicEventConfig): Record<string, unknown> | null {
  if (!config.siteUrl || !config.eventStartAt || !config.eventEndAt) {
    return null;
  }
  const hasLocation = Boolean(config.venue || config.remotePlatform);
  if (!hasLocation) return null;

  const locations: Record<string, unknown>[] = [];
  if (config.inPersonEnabled && config.venue) {
    locations.push({
      "@type": "Place",
      name: `${config.venue}, Jorhat Engineering College`,
      address: {
        "@type": "PostalAddress",
        addressLocality: "Jorhat",
        addressRegion: "Assam",
        addressCountry: "IN",
      },
    });
  }
  if (config.remoteEnabled && config.remotePlatform) {
    locations.push({
      "@type": "VirtualLocation",
      name: config.remotePlatform,
      url: config.siteUrl,
    });
  }

  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: config.eventName,
    description: staticSeo.description,
    startDate: config.eventStartAt,
    endDate: config.eventEndAt,
    eventAttendanceMode:
      config.inPersonEnabled && config.remoteEnabled
        ? "https://schema.org/MixedEventAttendanceMode"
        : config.remoteEnabled
          ? "https://schema.org/OnlineEventAttendanceMode"
          : "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    location: locations.length === 1 ? locations[0] : locations,
    organizer: {
      "@type": "Organization",
      name: "HackVita · Technovus · Jorhat Engineering College",
      url: config.siteUrl,
    },
  };
}
