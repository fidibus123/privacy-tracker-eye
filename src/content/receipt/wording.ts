// Everyday words for the receipt: what a field asks for, what a kind of tracker
// is for, and what a person can do about it.

import type { DisclosureKind, TrackerCategory } from "../../shared/types";
import type { Receipt } from "./types";

export const KIND_NAME: Record<DisclosureKind, string> = {
  name: "name",
  email: "e-mail",
  phone: "phone",
  address: "address",
  birthday: "birthday",
  gender: "gender",
  password: "password",
  payment: "payment",
  identifier: "ID number",
  "account-link": "account",
  preferences: "interests",
  other: "text",
};

/** What a tracker of this category is for, completing "N companies …". */
export const CATEGORY_PURPOSE: Record<TrackerCategory, string> = {
  advertising: "build an ad profile of you across websites",
  analytics: "measure what you do on this site",
  social: "link your visit to your social media accounts",
  fingerprinting: "recognise your browser without cookies",
  cryptomining: "use your computer to mine cryptocurrency",
  content: "deliver content and can recognise you doing so",
  essential: "run tag managers and cookie banners",
  unknown: "have no publicly known purpose",
};

/** Most invasive first, so the receipt leads with what matters. */
export const CATEGORY_ORDER: readonly TrackerCategory[] = [
  "advertising",
  "fingerprinting",
  "social",
  "analytics",
  "cryptomining",
  "content",
  "unknown",
  "essential",
];

const KIND_TIP: Partial<Record<DisclosureKind, string>> = {
  email: "Sign up with an e-mail alias, so sites cannot link your accounts through your address.",
  phone: "Leave the phone number empty when it is optional.",
  birthday: "Give your real birthday only where it is really needed.",
  address: "Do not store your address in shops you only use once.",
  "account-link": "Skip “connect your account”: it lets companies merge your profiles.",
  identifier: "Enter ID numbers only on sites you fully trust.",
  payment: "Enter payment details only on sites you fully trust.",
};

/** Up to three concrete things to do, based on what is on this receipt. */
export function tipsFor(receipt: Receipt): string[] {
  const tips: string[] = [];
  const consent = receipt.consent;
  if (consent && consent.added.length > 0) {
    tips.push(
      `Next time click “Reject” or “Only necessary”: that would likely keep these ${consent.added.length} extra companies out.`,
    );
  }
  const kinds = new Set(receipt.lines.map((l) => l.kind));
  for (const [kind, tip] of Object.entries(KIND_TIP)) {
    if (tips.length >= 2) break;
    if (kinds.has(kind as DisclosureKind)) tips.push(tip);
  }
  if (receipt.companies.some((c) => c.category === "advertising")) {
    tips.push("A tracker blocker such as uBlock Origin keeps most of these companies off the page.");
  }
  return tips.slice(0, 3);
}
