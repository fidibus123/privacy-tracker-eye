// Data model of the data receipt. Plain data, so it can travel between the
// background (which keeps the receipt across the pages of one site) and the
// content script (which prints it).
//
// PRIVACY INVARIANT: a receipt holds field kinds, visible labels and character
// counts — never anything that was typed.

import type { DisclosureKind, TrackerCategory } from "../../shared/types";

export interface CompanyOnPage {
  organization: string;
  category: TrackerCategory;
}

/** One field filled in on this site. */
export interface ReceiptLine {
  kind: DisclosureKind;
  /** Visible label of the field (site text). */
  label: string;
  chars: number;
  /** Tracker organisations present on the page at that moment, heaviest first. */
  organizations: string[];
  t: number;
}

export interface TrackingCounts {
  organizations: number;
  cookieDomains: number;
  trackerRequests: number;
}

/** What changed after the participant accepted a cookie banner. */
export interface ConsentDiff {
  /** Wall-clock time of the click (ms). */
  at: number;
  /** Text of the button that was clicked, e.g. "Accept all". */
  button: string;
  before: TrackingCounts;
  now: TrackingCounts;
  /** Organisations that showed up only after the click. */
  added: CompanyOnPage[];
}

export interface Receipt {
  startedAt: number;
  lines: ReceiptLine[];
  /** Every tracker organisation seen on this site since the receipt started. */
  companies: CompanyOnPage[];
  consent: ConsentDiff | null;
}
