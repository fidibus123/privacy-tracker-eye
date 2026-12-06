// The receipt book, kept in the background.
// -----------------------------------------------------------------------------
// A sign-up usually spans several pages, and the per-tab tracking signals are
// reset on every page load. The ledger therefore keeps one receipt per tab for
// as long as the tab stays on the same site, so the receipt on the last step
// still lists what was entered on the first.
//
// Everything is held in memory only and dropped when the tab closes or moves to
// another site.

import { topOrganizations } from "../../shared/intensity";
import type { DisclosureKind, TabSignals } from "../../shared/types";
import type { CompanyOnPage, Receipt, TrackingCounts } from "./types";

interface Book {
  pageDomain: string;
  receipt: Receipt;
  /** Signals at the moment a cookie banner was accepted. */
  consentBaseline: { counts: TrackingCounts; organizations: Set<string> } | null;
}

function countsOf(signals: TabSignals): TrackingCounts {
  return {
    organizations: Object.keys(signals.organizations).length,
    cookieDomains: Object.keys(signals.thirdPartyCookieDomains).length,
    trackerRequests: signals.trackerRequestCount,
  };
}

export class ReceiptLedger {
  private readonly books = new Map<number, Book>();

  /** A new page was loaded in a tab: keep the book only if the site is the same. */
  onNavigate(tabId: number, pageDomain: string): void {
    if (this.books.get(tabId)?.pageDomain !== pageDomain) this.books.delete(tabId);
  }

  remove(tabId: number): void {
    this.books.delete(tabId);
  }

  recordDisclosure(
    tabId: number,
    signals: TabSignals,
    kind: DisclosureKind,
    label: string,
    chars: number,
  ): void {
    const book = this.bookFor(tabId, signals);
    const organizations = topOrganizations(signals, 50);
    const lines = book.receipt.lines;
    // Revising an entry updates its line instead of printing a second one.
    const existing = lines.find((l) => l.kind === kind && l.label === label);
    if (existing) {
      existing.chars = chars;
      existing.organizations = organizations;
      existing.t = Date.now();
    } else {
      lines.push({ kind, label, chars, organizations, t: Date.now() });
    }
    this.absorb(book, signals);
  }

  /** The participant clicked "accept" on a cookie banner. */
  recordConsent(tabId: number, signals: TabSignals, button: string): void {
    const book = this.bookFor(tabId, signals);
    // The first acceptance is the honest baseline; a second click on the same
    // site does not reset it.
    if (book.consentBaseline) return;
    const counts = countsOf(signals);
    book.consentBaseline = { counts, organizations: new Set(Object.keys(signals.organizations)) };
    book.receipt.consent = { at: Date.now(), button, before: counts, now: counts, added: [] };
  }

  /** The receipt as it stands, with the consent comparison brought up to date. */
  snapshot(tabId: number, signals: TabSignals | undefined): Receipt | null {
    // On a tracked site there is always a receipt, even before anything was typed.
    const tracked = signals !== undefined && Object.keys(signals.organizations).length > 0;
    const book = tracked ? this.bookFor(tabId, signals) : this.books.get(tabId);
    if (!book) return null;
    if (signals && signals.pageDomain === book.pageDomain) {
      this.absorb(book, signals);
      const baseline = book.consentBaseline;
      const consent = book.receipt.consent;
      if (baseline && consent) {
        const now = countsOf(signals);
        // After a reload the counters start from zero again; never report less
        // than was already there before the click.
        consent.now = {
          organizations: Math.max(now.organizations, consent.now.organizations),
          cookieDomains: Math.max(now.cookieDomains, consent.now.cookieDomains),
          trackerRequests: Math.max(now.trackerRequests, consent.now.trackerRequests),
        };
        for (const [organization, category] of Object.entries(signals.organizations)) {
          const known = baseline.organizations.has(organization);
          const listed = consent.added.some((c) => c.organization === organization);
          if (!known && !listed) consent.added.push({ organization, category });
        }
      }
    }
    return book.receipt;
  }

  private bookFor(tabId: number, signals: TabSignals): Book {
    let book = this.books.get(tabId);
    if (!book || book.pageDomain !== signals.pageDomain) {
      book = {
        pageDomain: signals.pageDomain,
        receipt: { startedAt: Date.now(), lines: [], companies: [], consent: null },
        consentBaseline: null,
      };
      this.books.set(tabId, book);
    }
    return book;
  }

  /** Remember every organisation seen on this site so far. */
  private absorb(book: Book, signals: TabSignals): void {
    const companies = book.receipt.companies;
    for (const [organization, category] of Object.entries(signals.organizations)) {
      const known = companies.find((c) => c.organization === organization);
      if (known) known.category = category;
      else companies.push({ organization, category } satisfies CompanyOnPage);
    }
  }
}
