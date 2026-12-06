// Data receipt — what you paid with, and to whom.
// -----------------------------------------------------------------------------
// The eye and the miners show that something is watched and taken *while* you
// type. Afterwards nothing is left: which of your data went where, what those
// companies are for, and what you could have done differently. The receipt is
// that afterwards. It prints a line for every field you fill in, totals the
// tracker organisations on the site by purpose, and ends with concrete tips.
//
// When you accept a cookie banner, the receipt also prints what that click
// changed: how many companies, cookie sites and tracker requests there were
// just before it, how many there are now, and who is new.
//
// HONESTY: every number comes from what the extension detected on this site.
// "Trackers on page" means tracker scripts were loaded while the field was
// filled in — not that they are known to have read it.
//
// PRIVACY: the receipt holds field kinds, labels and lengths only. It is kept
// in the background's memory for the current site and never stored or sent.

import type { Message } from "../../shared/messages";
import { consentButtonLabel } from "./consent";
import { ReceiptPrinter } from "./printer";

/** At most one refresh this often while tracking signals keep changing. */
const REFRESH_MS = 1500;

export class DataReceipt {
  private enabled = false;
  private readonly printer = new ReceiptPrinter();
  private lastRefresh = 0;
  private timer = 0;

  constructor() {
    window.addEventListener("click", this.onClick, true);
  }

  setEnabled(enabled: boolean): void {
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    if (enabled) this.refreshSoon(0);
    else {
      window.clearTimeout(this.timer);
      this.timer = 0;
      this.printer.destroy();
    }
  }

  /** Tracking signals changed; refresh, but not more often than REFRESH_MS. */
  poke(): void {
    if (!this.enabled) return;
    const wait = Math.max(0, this.lastRefresh + REFRESH_MS - performance.now());
    this.refreshSoon(wait);
  }

  /** A field was just reported; print it right away. */
  afterDisclosure(): void {
    if (this.enabled) this.refreshSoon(300);
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (!this.enabled) return;
    const button = consentButtonLabel(event);
    if (!button) return;
    void browser.runtime
      .sendMessage({ type: "consent-given", button } satisfies Message)
      .catch(() => {});
    this.refreshSoon(400);
  };

  private refreshSoon(delay: number): void {
    if (this.timer) return;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      void this.refresh();
    }, delay);
  }

  private async refresh(): Promise<void> {
    this.lastRefresh = performance.now();
    try {
      const reply = (await browser.runtime.sendMessage({ type: "get-receipt" } satisfies Message)) as
        | Message
        | undefined;
      if (!this.enabled || reply?.type !== "receipt") return;
      this.printer.render(reply.receipt);
    } catch {
      /* background restarting — the next poke retries */
    }
  }
}
