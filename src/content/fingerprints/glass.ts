// Fingerprints on glass — how a page tracks you, left on your screen.
// -----------------------------------------------------------------------------
// The eye shows *that* somebody is watching and how intensely. It looks the
// same whether a page tracks with cookies or recognises the browser without
// them. This feature makes the two methods visible as two kinds of dirt on the
// screen:
//
//   * Fingerprints. The more the page probes the browser to fingerprint it
//     (the extension's fingerprinting score), the more greasy fingertip prints
//     appear on the glass. The more the page tracks overall (the tracking
//     score), the darker they are. The first print of each technique briefly
//     says, in plain words, what the page just did.
//   * Cookie crumbs. Every other site that set a cookie on this page leaves a
//     crumb along the bottom edge of the window.
//
// A fingerprint button in the bottom-right corner opens a card that explains
// everything at leisure: what fingerprinting is, each technique the page used,
// the cookie sites and the two scores.
//
// Prints can be wiped away by moving the mouse over them, which is also the
// point: the screen gets clean, but the page has recognised the browser anyway.
//
// HONESTY: the number of prints follows the fingerprinting score and their
// darkness the tracking score the panel shows, captions and the card name only
// techniques the page probe actually observed, and there is exactly one crumb
// per third-party cookie domain (capped).
//
// Like the eye, everything lives in a Shadow DOM host. Only the button and the
// card take clicks; the prints are click-through, so the page stays usable.

import type { FingerprintEvidence } from "../../shared/types";
import { crumbSvg, fingerprintSvg } from "./shapes";
import { EXPLANATION, SHORT_NAME, TECHNIQUES, type Technique } from "./techniques";

const ROOT_ID = "tracker-eye-fingerprints";

/** A fingerprinting score of 1 leaves this many prints. */
const MAX_PRINTS = 12;
/** Crumbs beyond this are counted in the legend but not drawn. */
const MAX_CRUMBS = 60;
/** Prints are pressed one after another, not all at once. */
const PRINT_INTERVAL_MS = 650;
const CRUMB_INTERVAL_MS = 120;
const CAPTION_MS = 5000;
/** The legend explains the dirt, then gets out of the way until it changes. */
const LEGEND_MS = 8000;
/** How close (px) the cursor must pass to wipe a print, and how much per move. */
const WIPE_RADIUS = 48;
const WIPE_STEP = 0.12;
/** Print opacity at a tracking score of 0 and of 100 %. */
const INK_LIGHT = 0.16;
const INK_DARK = 0.85;

const FONT = `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

const STYLE = `
  :host { all: initial; }
  .glass { position: fixed; inset: 0; pointer-events: none; overflow: hidden; }
  .print { position: absolute; transition: opacity 120ms linear; }
  .ink { opacity: var(--ink, 0.32); color: var(--ink-color, rgb(128, 118, 104)); transition: opacity 600ms ease, color 600ms ease; }
  .press {
    opacity: 0;
    filter: blur(0.35px);
    animation: press 420ms ease-out forwards;
  }
  @keyframes press {
    0%   { opacity: 0; transform: var(--place) scale(1.35); }
    60%  { opacity: 1; transform: var(--place) scale(0.96); }
    100% { opacity: 1; transform: var(--place) scale(1); }
  }
  .caption {
    position: absolute;
    max-width: 230px;
    padding: 6px 9px;
    border-radius: 8px;
    background: rgba(18, 21, 28, 0.86);
    color: #fff;
    font: 500 12px/1.35 ${FONT};
    box-shadow: 0 3px 10px rgba(0, 0, 0, 0.25);
    opacity: 0;
    transition: opacity 300ms ease;
  }
  .caption b { display: block; font-size: 10px; letter-spacing: .6px; text-transform: uppercase; color: #ffcf8a; }
  .caption.show { opacity: 1; }
  .crumb {
    position: absolute;
    bottom: var(--rest);
    opacity: 0;
    animation: drop 520ms cubic-bezier(.3, 1.4, .5, 1) forwards;
  }
  @keyframes drop {
    0%   { opacity: 0; transform: translateY(-46px) rotate(var(--spin)); }
    100% { opacity: 0.9; transform: translateY(0) rotate(var(--spin)); }
  }
  .legend {
    position: absolute;
    left: 50%;
    bottom: 34px;
    transform: translateX(-50%);
    max-width: min(560px, 60vw);
    padding: 6px 12px;
    border-radius: 999px;
    background: rgba(18, 21, 28, 0.78);
    color: #fff;
    font: 500 12px/1.35 ${FONT};
    text-align: center;
    opacity: 0;
    transition: opacity 400ms ease;
  }
  .legend.show { opacity: 1; }
  .badge {
    position: absolute;
    right: 18px;
    bottom: 18px;
    width: 48px;
    height: 48px;
    border: 0;
    border-radius: 50%;
    background: rgba(18, 21, 28, 0.88);
    color: #f1e4cf;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
    display: grid;
    place-items: center;
    pointer-events: auto;
    cursor: pointer;
  }
  .badge svg { width: 22px; height: 28px; }
  .badge .count {
    position: absolute;
    top: -3px;
    right: -3px;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    border-radius: 9px;
    background: #ffcf8a;
    color: #1d1d1f;
    font: 700 11px/18px ${FONT};
  }
  .card {
    position: absolute;
    right: 18px;
    bottom: 76px;
    width: 300px;
    max-height: min(70vh, 560px);
    overflow-y: auto;
    padding: 14px 16px;
    border-radius: 12px;
    background: rgba(18, 21, 28, 0.94);
    color: #fff;
    font: 400 13px/1.45 ${FONT};
    box-shadow: 0 8px 26px rgba(0, 0, 0, 0.35);
    pointer-events: auto;
  }
  .card h2 { margin: 0 24px 6px 0; font-size: 15px; font-weight: 700; }
  .card p { margin: 0 0 10px; color: #c9d1dc; }
  .card ul { margin: 0 0 10px; padding: 0; list-style: none; }
  .card li { margin-bottom: 8px; }
  .card li b { display: block; color: #ffcf8a; font-size: 11px; letter-spacing: .5px; text-transform: uppercase; }
  .card .row { margin-bottom: 6px; }
  .card .close {
    position: absolute;
    top: 8px;
    right: 10px;
    border: 0;
    background: none;
    color: #c9d1dc;
    font: 400 18px/1 ${FONT};
    cursor: pointer;
  }
`;

interface Print {
  el: HTMLElement;
  /** Position of the print's top-left corner, in viewport percent. */
  x: number;
  y: number;
  /** 1 = as pressed, 0 = wiped away. */
  left: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const pct = (x: number) => `${Math.round(clamp01(x) * 100)} %`;

export class FingerprintGlass {
  private root: HTMLElement | null = null;
  private glass: HTMLElement | null = null;
  private legend: HTMLElement | null = null;
  private badgeCount: HTMLElement | null = null;
  private card: HTMLElement | null = null;

  private prints: Print[] = [];
  /** Prints wiped away; they count as taken and are not pressed again. */
  private wiped = 0;
  private crumbs: HTMLElement[] = [];
  private targetPrints = 0;
  private targetCrumbs = 0;
  private cookieSites = 0;
  private fingerprinting = 0;
  private intensity = 0;
  private printTimer = 0;
  private crumbTimer = 0;
  private legendTimer = 0;
  private legendText = "";
  private wipeExplained = false;

  /** Techniques seen on this page, in the order they were first observed. */
  private readonly seen: Technique[] = [];
  /** Techniques that already got a caption — each is explained once. */
  private readonly explained = new Set<Technique>();

  /** Called for every fingerprint report from the page probe. */
  noteEvidence(evidence: Partial<FingerprintEvidence>): void {
    for (const technique of TECHNIQUES) {
      if ((evidence[technique] ?? 0) > 0 && !this.seen.includes(technique)) this.seen.push(technique);
    }
    if (this.root) this.refreshText();
  }

  /**
   * @param fingerprinting the page's fingerprinting score in [0, 1]
   * @param cookieSites    third-party domains that set a cookie on this page
   * @param intensity      the page's measured tracking score in [0, 1]
   */
  update(fingerprinting: number, cookieSites: number, intensity: number): void {
    this.fingerprinting = clamp01(fingerprinting);
    this.intensity = clamp01(intensity);
    this.targetPrints = Math.round(this.fingerprinting * MAX_PRINTS);
    this.cookieSites = cookieSites;
    this.targetCrumbs = Math.min(MAX_CRUMBS, cookieSites);
    if (this.targetPrints === 0 && this.targetCrumbs === 0 && !this.root) return;

    this.ensureMounted();
    this.applyInk();
    this.trim();
    this.schedule();
    this.refreshText();
  }

  /** Remove everything (feature switched off). */
  destroy(): void {
    window.clearTimeout(this.printTimer);
    window.clearTimeout(this.crumbTimer);
    window.clearTimeout(this.legendTimer);
    this.printTimer = 0;
    this.crumbTimer = 0;
    this.legendTimer = 0;
    window.removeEventListener("mousemove", this.onMouseMove);
    this.root?.remove();
    this.root = null;
    this.glass = null;
    this.legend = null;
    this.badgeCount = null;
    this.card = null;
    this.legendText = "";
    this.prints = [];
    this.wiped = 0;
    this.crumbs = [];
    this.explained.clear();
  }

  // --- mounting ----------------------------------------------------------------
  private ensureMounted(): void {
    if (this.root) return;
    const root = document.createElement("div");
    root.id = ROOT_ID;
    Object.assign(root.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483645", // below the eye and the miners
      pointerEvents: "none",
    });
    const shadow = root.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = STYLE;
    const glass = document.createElement("div");
    glass.className = "glass";

    const legend = document.createElement("div");
    legend.className = "legend";

    const badge = document.createElement("button");
    badge.type = "button";
    badge.className = "badge";
    badge.title = "How does this page track you?";
    badge.setAttribute("aria-label", badge.title);
    const count = document.createElement("span");
    count.className = "count";
    badge.append(fingerprintSvg(), count);
    badge.addEventListener("click", () => this.toggleCard());

    glass.append(legend, badge);
    shadow.append(style, glass);
    (document.documentElement || document.body).appendChild(root);
    window.addEventListener("mousemove", this.onMouseMove, { passive: true });

    this.root = root;
    this.glass = glass;
    this.legend = legend;
    this.badgeCount = count;
  }

  /** The more the page tracks overall, the darker and more opaque the prints. */
  private applyInk(): void {
    if (!this.glass) return;
    const t = this.intensity;
    const tone = (light: number, dark: number) => Math.round(lerp(light, dark, t));
    this.glass.style.setProperty("--ink", lerp(INK_LIGHT, INK_DARK, t).toFixed(2));
    this.glass.style.setProperty("--ink-color", `rgb(${tone(160, 40)}, ${tone(150, 33)}, ${tone(135, 28)})`);
  }

  // --- prints and crumbs ---------------------------------------------------------
  private schedule(): void {
    if (!this.printTimer && this.prints.length + this.wiped < this.targetPrints) {
      this.printTimer = window.setTimeout(() => {
        this.printTimer = 0;
        this.addPrint();
        this.schedule();
      }, this.prints.length === 0 ? 200 : PRINT_INTERVAL_MS);
    }
    if (!this.crumbTimer && this.crumbs.length < this.targetCrumbs) {
      this.crumbTimer = window.setTimeout(() => {
        this.crumbTimer = 0;
        this.addCrumb();
        this.schedule();
      }, CRUMB_INTERVAL_MS);
    }
  }

  /** Drop extras if the page's numbers went down (e.g. a fresh navigation). */
  private trim(): void {
    while (this.prints.length + this.wiped > this.targetPrints && this.prints.length > 0) {
      this.prints.pop()?.el.remove();
    }
    if (this.wiped > this.targetPrints) this.wiped = this.targetPrints;
    while (this.crumbs.length > this.targetCrumbs) this.crumbs.pop()?.remove();
  }

  private addPrint(): void {
    if (!this.glass) return;
    // Outer box: position and wipe state. Middle: darkness. Inner: the press.
    const el = document.createElement("div");
    el.className = "print";
    const ink = document.createElement("div");
    ink.className = "ink";
    const press = document.createElement("div");
    press.className = "press";
    // Spread over the window, but leave the very edges free.
    const x = 4 + Math.random() * 86; // vw
    const y = 8 + Math.random() * 72; // vh
    const angle = Math.round(Math.random() * 80 - 40);
    const scale = (0.7 + Math.random() * 0.35).toFixed(2);
    el.style.left = `${x}vw`;
    el.style.top = `${y}vh`;
    press.style.setProperty("--place", `rotate(${angle}deg) scale(${scale})`);
    press.appendChild(fingerprintSvg());
    ink.appendChild(press);
    el.appendChild(ink);
    this.glass.appendChild(el);
    this.prints.push({ el, x, y, left: 1 });

    const technique = this.seen.find((t) => !this.explained.has(t));
    if (technique) {
      this.explained.add(technique);
      this.caption("Fingerprint taken", EXPLANATION[technique], x, y);
    }
  }

  /** Rubbing over a print wipes it off the glass, a little per movement. */
  private readonly onMouseMove = (event: MouseEvent): void => {
    if (this.prints.length === 0) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    for (const print of this.prints) {
      // The print's box is 72 x 92 px; aim at its middle.
      const cx = (print.x / 100) * vw + 36;
      const cy = (print.y / 100) * vh + 46;
      if (Math.hypot(event.clientX - cx, event.clientY - cy) > WIPE_RADIUS) continue;
      print.left = Math.max(0, print.left - WIPE_STEP);
      print.el.style.opacity = print.left.toFixed(2);
      if (!this.wipeExplained) {
        this.wipeExplained = true;
        this.caption(
          "Wiping does not help",
          "Your screen gets clean, but the page has already recognised your browser.",
          print.x,
          print.y,
        );
      }
    }
    const gone = this.prints.filter((p) => p.left <= 0);
    if (gone.length === 0) return;
    for (const print of gone) print.el.remove();
    this.prints = this.prints.filter((p) => p.left > 0);
    this.wiped += gone.length;
  };

  private caption(heading: string, text: string, xVw: number, yVh: number): void {
    if (!this.glass) return;
    const box = document.createElement("div");
    box.className = "caption";
    const title = document.createElement("b");
    title.textContent = heading;
    box.append(title, document.createTextNode(text));

    // Beside the print, flipped to the other side near the right edge.
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const px = (xVw / 100) * vw;
    const py = (yVh / 100) * vh;
    const beside = px + 80 + 240 > vw ? px - 245 : px + 80;
    box.style.left = `${Math.max(8, Math.min(vw - 248, beside))}px`;
    box.style.top = `${Math.min(vh - 70, Math.max(8, py + 20))}px`;
    this.glass.appendChild(box);

    requestAnimationFrame(() => box.classList.add("show"));
    window.setTimeout(() => {
      box.classList.remove("show");
      window.setTimeout(() => box.remove(), 400);
    }, CAPTION_MS);
  }

  private addCrumb(): void {
    if (!this.glass) return;
    const size = Math.round(9 + Math.random() * 10);
    const el = document.createElement("div");
    el.className = "crumb";
    el.style.left = `${(1 + Math.random() * 97).toFixed(2)}vw`;
    el.style.setProperty("--rest", `${Math.round(3 + Math.random() * 22)}px`);
    el.style.setProperty("--spin", `${Math.round(Math.random() * 360)}deg`);
    el.appendChild(crumbSvg(size));
    this.glass.appendChild(el);
    this.crumbs.push(el);
  }

  // --- legend, button and card ---------------------------------------------------
  private refreshText(): void {
    this.renderLegend();
    if (this.badgeCount) {
      this.badgeCount.textContent = String(this.seen.length + (this.cookieSites > 0 ? 1 : 0));
    }
    if (this.card) this.renderCard(this.card);
  }

  /** One line that says what the dirt means, shown for a while after it changes. */
  private renderLegend(): void {
    const legend = this.legend;
    if (!legend) return;
    const parts: string[] = [];
    if (this.targetPrints > 0) {
      const how = this.seen.map((t) => SHORT_NAME[t]).join(", ");
      parts.push(`🫆 This page fingerprints your browser${how ? `: ${how}` : ""}`);
    }
    if (this.cookieSites > 0) {
      parts.push(`🍪 ${this.cookieSites} other site${this.cookieSites === 1 ? "" : "s"} left cookies`);
    }
    const text = parts.join("  ·  ");
    if (text === this.legendText) return;
    this.legendText = text;
    legend.textContent = text;
    legend.classList.toggle("show", text.length > 0);
    window.clearTimeout(this.legendTimer);
    this.legendTimer = window.setTimeout(() => legend.classList.remove("show"), LEGEND_MS);
  }

  private toggleCard(): void {
    if (this.card) {
      this.card.remove();
      this.card = null;
      return;
    }
    if (!this.glass) return;
    const card = document.createElement("div");
    card.className = "card";
    this.renderCard(card);
    this.glass.appendChild(card);
    this.card = card;
  }

  /** Everything about how this page tracks, to read at leisure. */
  private renderCard(card: HTMLElement): void {
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) => {
      const node = document.createElement(tag);
      if (text !== undefined) node.textContent = text;
      return node;
    };

    const close = el("button", "×");
    close.type = "button";
    close.className = "close";
    close.title = "Close";
    close.addEventListener("click", () => this.toggleCard());

    const parts: HTMLElement[] = [close, el("h2", "How this page tracks you")];
    parts.push(
      el(
        "p",
        "Fingerprinting: the page measures details of your browser. Together they are almost as unique as a " +
          "fingerprint, so the page can recognise you again — even without cookies, and even after you delete them.",
      ),
    );

    if (this.seen.length > 0) {
      const list = el("ul");
      for (const technique of this.seen) {
        const item = el("li");
        item.append(el("b", SHORT_NAME[technique]), document.createTextNode(EXPLANATION[technique]));
        list.appendChild(item);
      }
      parts.push(list);
    } else {
      parts.push(el("p", "No fingerprinting seen on this page so far."));
    }

    if (this.cookieSites > 0) {
      parts.push(
        el(
          "div",
          `🍪 ${this.cookieSites} other site${this.cookieSites === 1 ? "" : "s"} set cookies here — ` +
            "the classic way to recognise you. One crumb each.",
        ),
      );
    }
    const scores = el(
      "p",
      `Darker prints mean more tracking. This page: tracking score ${pct(this.intensity)}, ` +
        `fingerprinting ${pct(this.fingerprinting)}.`,
    );
    scores.style.marginTop = "10px";
    parts.push(scores);
    card.replaceChildren(...parts);
  }
}
