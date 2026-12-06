// Drawing the receipt.
// -----------------------------------------------------------------------------
// A till receipt rises out of a slot in the bottom-left corner. Each field that
// is filled in prints a new line; below the lines it totals up who was present
// and what they are for, shows what changed when a cookie banner was accepted,
// and ends with what the person can do.
//
// On any tracked site the receipt is always at hand as a small tab, so the
// totals can be looked up at any time. It opens by itself when it prints
// something new (a field, an accepted cookie banner). Folded by hand, it stays
// folded and only the tab nudges.
//
// The paper itself takes clicks (to fold it and to scroll); the rest of the
// host is click-through.

import type { CompanyOnPage, ConsentDiff, Receipt, ReceiptLine } from "./types";
import { CATEGORY_ORDER, CATEGORY_PURPOSE, KIND_NAME, tipsFor } from "./wording";

const ROOT_ID = "tracker-eye-receipt";
/** Organisations named per line before it says "+N". */
const NAMES_PER_LINE = 2;
const NAMES_PER_GROUP = 3;
const NAMES_NEW = 6;

const STYLE = `
  :host { all: initial; }
  .dock {
    position: fixed;
    left: 16px;
    bottom: 12px;
    width: 286px;
    pointer-events: none;
    font: 12px/1.45 ui-monospace, "SF Mono", Menlo, Consolas, "Courier New", monospace;
    color: #1d1d1f;
  }
  .paper {
    position: relative;
    pointer-events: auto;
    margin: 0 9px;
    max-height: min(64vh, 620px);
    overflow-y: auto;
    scrollbar-width: thin;
    padding: 16px 14px 12px;
    background: #fffef7;
    box-shadow: 0 6px 22px rgba(0, 0, 0, 0.22);
    -webkit-mask: conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top / 12px 51% repeat-x,
      linear-gradient(#000 0 0) bottom / 100% 50% no-repeat;
    mask: conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top / 12px 51% repeat-x,
      linear-gradient(#000 0 0) bottom / 100% 50% no-repeat;
    animation: rise 700ms cubic-bezier(.2, .8, .3, 1);
  }
  @keyframes rise { from { transform: translateY(60%); opacity: 0; } to { transform: none; opacity: 1; } }
  .slot {
    position: relative;
    height: 12px;
    border-radius: 6px;
    background: linear-gradient(#3a3f4a, #20242b);
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
  }
  .head { text-align: center; }
  .title { font-weight: 700; font-size: 14px; letter-spacing: 1px; }
  .muted { color: #6b6b6b; }
  .fold {
    position: absolute;
    top: 10px;
    right: 14px;
    border: 0;
    background: none;
    font: inherit;
    font-size: 15px;
    color: #6b6b6b;
    cursor: pointer;
  }
  hr { border: 0; border-top: 1px dashed #9a9a9a; margin: 9px 0; }
  .label { font-weight: 700; letter-spacing: .5px; margin-bottom: 4px; }
  .row { display: flex; gap: 6px; }
  .row .grow { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row .num { text-align: right; min-width: 3.5ch; }
  .sub { color: #6b6b6b; font-size: 11px; padding-left: 1ch; }
  .line { margin-bottom: 4px; }
  .line.fresh { animation: print 600ms steps(6, end); overflow: hidden; }
  @keyframes print { from { max-height: 0; opacity: .2; } to { max-height: 60px; opacity: 1; } }
  .total { font-weight: 700; }
  .group { margin: 3px 0; }
  .alert { background: #1d1d1f; color: #fffef7; padding: 2px 5px; display: inline-block; }
  .grid { display: grid; grid-template-columns: 1fr auto auto; column-gap: 12px; }
  .grid .h { color: #6b6b6b; font-size: 11px; }
  .grid .up { font-weight: 700; }
  ul { margin: 0; padding-left: 2ch; }
  li { margin-bottom: 3px; }
  .foot { text-align: center; font-size: 11px; color: #6b6b6b; }
  .tab {
    pointer-events: auto;
    display: inline-block;
    margin-left: 9px;
    padding: 6px 12px;
    border: 0;
    border-radius: 8px 8px 0 0;
    background: #fffef7;
    box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.18);
    font: inherit;
    font-weight: 700;
    color: inherit;
    white-space: nowrap;
    cursor: pointer;
  }
  .tab.nudge { animation: nudge 700ms ease-in-out 2; }
  @keyframes nudge { 50% { transform: translateY(-6px); } }
`;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text; // textContent => no HTML injection
  return node;
}

function names(list: readonly string[], max: number): string {
  if (list.length === 0) return "";
  const shown = list.slice(0, max).join(", ");
  return list.length > max ? `${shown} +${list.length - max}` : shown;
}

function lineKey(line: ReceiptLine): string {
  return `${line.kind}:${line.label}`;
}

export class ReceiptPrinter {
  private root: HTMLElement | null = null;
  private paper: HTMLElement | null = null;
  private tab: HTMLButtonElement | null = null;
  /** Starts as a tab; opens when something is printed. */
  private folded = true;
  /** Folded by hand: then it stays folded until the tab is clicked. */
  private userFolded = false;
  private seenLines = 0;
  private seenConsent = false;
  private printed = new Set<string>();
  private lastJson = "";

  render(receipt: Receipt | null): void {
    const empty =
      !receipt || (receipt.lines.length === 0 && !receipt.consent && receipt.companies.length === 0);
    if (!receipt || empty) {
      this.destroy();
      return;
    }
    // Only reprint when something changed, so scrolling and animations stay put.
    const json = JSON.stringify(receipt);
    if (json === this.lastJson && this.root) return;
    this.lastJson = json;

    this.ensureMounted();
    const { paper, tab } = this;
    if (!paper || !tab) return;

    const fresh = receipt.lines.length > this.seenLines || (receipt.consent !== null && !this.seenConsent);
    this.seenLines = receipt.lines.length;
    this.seenConsent = receipt.consent !== null;
    if (fresh && this.userFolded) {
      tab.classList.remove("nudge");
      void tab.offsetWidth; // restart the animation
      tab.classList.add("nudge");
    } else if (fresh) {
      this.folded = false;
    }

    const companies = receipt.companies.length;
    const items = receipt.lines.length;
    tab.textContent =
      `🧾 ${companies} compan${companies === 1 ? "y" : "ies"}` +
      (items > 0 ? ` · ${items} item${items === 1 ? "" : "s"}` : "") +
      (receipt.consent ? " · 🍪 accepted" : "");
    this.applyFold();

    const scroll = paper.scrollTop;
    const content: HTMLElement[] = [...this.header(receipt)];
    if (receipt.lines.length > 0) content.push(el("hr"), this.items(receipt.lines));
    if (receipt.companies.length > 0) content.push(el("hr"), this.companies(receipt));
    if (receipt.consent) content.push(el("hr"), this.consent(receipt.consent));
    const tips = tipsFor(receipt);
    if (tips.length > 0) content.push(el("hr"), this.tips(tips));
    content.push(el("hr"), this.footer());
    paper.replaceChildren(...content);
    paper.scrollTop = scroll;
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
    this.paper = null;
    this.tab = null;
    this.lastJson = "";
    this.seenLines = 0;
    this.seenConsent = false;
    this.folded = true;
    this.userFolded = false;
    this.printed.clear();
  }

  private applyFold(): void {
    if (this.tab) this.tab.style.display = this.folded ? "" : "none";
    if (this.paper) this.paper.style.display = this.folded ? "none" : "";
  }

  private foldByHand(): void {
    this.userFolded = true;
    this.folded = true;
    this.applyFold();
  }

  private openByHand(): void {
    this.userFolded = false;
    this.folded = false;
    this.applyFold();
  }

  private ensureMounted(): void {
    if (this.root) return;
    const root = document.createElement("div");
    root.id = ROOT_ID;
    Object.assign(root.style, {
      position: "fixed",
      left: "0",
      bottom: "0",
      zIndex: "2147483646", // just below the eye
      pointerEvents: "none",
    });
    const shadow = root.attachShadow({ mode: "open" });
    const style = el("style");
    style.textContent = STYLE;

    const dock = el("div", "dock");
    const tab = el("button", "tab");
    tab.type = "button";
    tab.addEventListener("click", () => this.openByHand());
    const paper = el("div", "paper");
    dock.append(tab, paper, el("div", "slot"));
    shadow.append(style, dock);
    (document.documentElement || document.body).appendChild(root);

    this.root = root;
    this.paper = paper;
    this.tab = tab;
  }

  // --- sections ------------------------------------------------------------------
  private header(receipt: Receipt): HTMLElement[] {
    const fold = el("button", "fold", "–");
    fold.type = "button";
    fold.title = "Fold the receipt away";
    fold.addEventListener("click", () => this.foldByHand());

    const head = el("div", "head");
    const started = new Date(receipt.startedAt);
    const site = location.hostname.replace(/^www\./, "") || "this page";
    head.append(
      el("div", "title", "DATA RECEIPT"),
      el("div", undefined, site),
      el("div", "muted", `${started.toLocaleDateString()}  ${started.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`),
    );
    return [fold, head];
  }

  private items(lines: readonly ReceiptLine[]): HTMLElement {
    const box = el("div");
    box.append(el("div", "label", "PAID WITH YOUR DATA"));
    for (const line of lines) {
      const key = lineKey(line);
      const item = el("div", this.printed.has(key) ? "line" : "line fresh");
      this.printed.add(key);

      const row = el("div", "row");
      row.append(
        el("span", "grow", line.label || KIND_NAME[line.kind]),
        el("span", "muted", KIND_NAME[line.kind]),
        el("span", "num", `${line.chars}ch`),
      );
      const who = line.organizations.length
        ? `trackers on page: ${names(line.organizations, NAMES_PER_LINE)}`
        : "no known trackers on page";
      item.append(row, el("div", "sub", who));
      box.appendChild(item);
    }
    const total = el("div", "row total");
    total.append(el("span", "grow", "ITEMS"), el("span", "num", String(lines.length)));
    box.appendChild(total);
    return box;
  }

  private companies(receipt: Receipt): HTMLElement {
    const box = el("div");
    const total = el("div", "row total");
    total.append(el("span", "grow", "COMPANIES ON THIS SITE"), el("span", "num", String(receipt.companies.length)));
    box.appendChild(total);

    for (const category of CATEGORY_ORDER) {
      const members = receipt.companies.filter((c: CompanyOnPage) => c.category === category);
      if (members.length === 0) continue;
      const group = el("div", "group");
      group.append(
        el("div", undefined, `${members.length} × ${category}: ${CATEGORY_PURPOSE[category]}`),
        el("div", "sub", names(members.map((m) => m.organization), NAMES_PER_GROUP)),
      );
      box.appendChild(group);
    }
    return box;
  }

  private consent(diff: ConsentDiff): HTMLElement {
    const box = el("div");
    const when = new Date(diff.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    box.append(el("div", "alert", `YOU CLICKED “${diff.button.toUpperCase()}”`), el("div", "muted", `at ${when}`));

    const grid = el("div", "grid");
    grid.append(el("span", "h", ""), el("span", "h", "before"), el("span", "h", "now"));
    const rows: [string, number, number][] = [
      ["companies", diff.before.organizations, diff.now.organizations],
      ["cookie sites", diff.before.cookieDomains, diff.now.cookieDomains],
      ["tracker requests", diff.before.trackerRequests, diff.now.trackerRequests],
    ];
    for (const [name, before, now] of rows) {
      grid.append(el("span", undefined, name), el("span", "num", String(before)), el("span", now > before ? "num up" : "num", String(now)));
    }
    box.appendChild(grid);

    if (diff.added.length > 0) {
      box.appendChild(
        el("div", "sub", `+${diff.added.length} new: ${names(diff.added.map((a) => a.organization), NAMES_NEW)}`),
      );
    } else {
      box.appendChild(el("div", "sub", "watching for new trackers…"));
    }
    return box;
  }

  private tips(tips: readonly string[]): HTMLElement {
    const box = el("div");
    box.appendChild(el("div", "label", "WHAT YOU CAN DO"));
    const list = el("ul");
    for (const tip of tips) list.appendChild(el("li", undefined, tip));
    box.appendChild(list);
    return box;
  }

  private footer(): HTMLElement {
    const foot = el("div", "foot");
    foot.append(
      el("div", undefined, "Your text was never read or stored."),
      el("div", undefined, "Only field names and lengths."),
    );
    return foot;
  }
}
