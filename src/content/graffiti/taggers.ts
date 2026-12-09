// Who is on the page, and with which methods — the data behind the graffiti.
// -----------------------------------------------------------------------------
// Runs in the background (like the receipt ledger), where the per-tab signals
// live, and is sent to the page with every intensity update.

import type { TabSignals, Tagger } from "../../shared/types";

/**
 * Session-replay services: their script can record mouse movements, clicks and
 * what is typed into a page, and play the visit back later. Keyed by eTLD+1, as
 * the tracker list is.
 */
const REPLAY_DOMAINS: ReadonlySet<string> = new Set([
  "clarity.ms", // Microsoft Clarity
  "hotjar.com",
  "hotjar.io",
  "fullstory.com",
  "mouseflow.com",
  "inspectlet.com",
  "luckyorange.com",
  "crazyegg.com",
  "smartlook.com",
  "logrocket.com",
  "logrocket.io",
  "contentsquare.net",
  "quantummetric.com",
]);

/** Every organisation on the page with its requests and methods, busiest first. */
export function taggersOf(signals: TabSignals): Tagger[] {
  const cookies = new Set<string>();
  const records = new Set<string>();
  for (const hit of Object.values(signals.trackerDomains)) {
    if (signals.thirdPartyCookieDomains[hit.domain]) cookies.add(hit.organization);
    if (REPLAY_DOMAINS.has(hit.domain)) records.add(hit.organization);
  }
  return Object.entries(signals.organizations)
    .map(([organization, category]) => ({
      organization,
      category,
      requests: signals.organizationRequests[organization] ?? 0,
      cookies: cookies.has(organization),
      records: records.has(organization),
    }))
    .sort((a, b) => b.requests - a.requests || a.organization.localeCompare(b.organization));
}
