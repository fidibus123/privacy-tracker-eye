// Fingerprints on glass — how a page tracks you, left on your screen.
// -----------------------------------------------------------------------------
// The eye shows *that* somebody is watching and how intensely. It looks the
// same whether a page tracks with cookies or recognises the browser without
// them. This feature makes the two methods visible as two kinds of dirt on the
// screen:
//
//   * Fingerprints. The more the page probes the browser to fingerprint it
//     (the extension's fingerprinting score), the more greasy fingertip prints
//     appear on the glass. The first print of each technique briefly says, in
//     plain words, what the page just did.
//   * Cookie crumbs. Every other site that set a cookie on this page leaves a
//     crumb along the bottom edge of the window.
//
// Prints can be wiped away by moving the mouse over them, which is also the
// point: the screen gets clean, but the page has recognised the browser anyway.
//
// HONESTY: the number of prints follows the fingerprinting score the panel
// shows, the captions name only techniques the page probe actually observed,
// and there is exactly one crumb per third-party cookie domain (capped).
//
// Like the eye, everything lives in a click-through Shadow DOM host, so the
// page stays fully usable and cannot restyle the prints.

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

const STYLE = `
  :host { all: initial; }
  .glass { position: fixed; inset: 0; pointer-events: none; overflow: hidden; }
  .print { position: absolute; color: rgb(128, 118, 104); transition: opacity 120ms linear; }
  .press {
    opacity: 0;
    filter: blur(0.35px);
    animation: press 420ms ease-out forwards;
  }
  @keyframes press {
    0%   { opacity: 0;    transform: var(--place) scale(1.35); }
    60%  { opacity: 0.45; transform: var(--place) scale(0.96); }
    100% { opacity: 0.32; transform: var(--place) scale(1); }
  }
  .caption {
    position: absolute;
    max-width: 230px;
    padding: 6px 9px;
    border-radius: 8px;
    background: rgba(18, 21, 28, 0.86);
    color: #fff;
    font: 500 12px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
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
    max-width: min(560px, 70vw);
    padding: 6px 12px;
    border-radius: 999px;
    background: rgba(18, 21, 28, 0.78);
    color: #fff;
    font: 500 12px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    text-align: center;
    opacity: 0;
    transition: opacity 400ms ease;
  }
  .legend.show { opacity: 1; }
`;

interface Print {
  el: HTMLElement;
  /** Position of the print's centre, in viewport percent. */
  x: number;
  y: number;
  /** 1 = as pressed, 0 = wiped away. */
  left: number;
}

export class FingerprintGlass {
  private root: HTMLElement | null = null;
  private glass: HTMLElement | null = null;
  private legend: HTMLElement | null = null;

  private prints: Print[] = [];
  /** Prints wiped away; they count as taken and are not pressed again. */
  private wiped = 0;
  private crumbs: HTMLElement[] = [];
  private targetPrints = 0;
  private targetCrumbs = 0;
  private cookieSites = 0;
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
    if (this.root) this.renderLegend();
  }

  /**
   * @param fingerprinting the page's fingerprinting score in [0, 1]
   * @param cookieSites    third-party domains that set a cookie on this page
   */
  update(fingerprinting: number, cookieSites: number): void {
    this.targetPrints = Math.round(Math.max(0, Math.min(1, fingerprinting)) * MAX_PRINTS);
    this.cookieSites = cookieSites;
    this.targetCrumbs = Math.min(MAX_CRUMBS, cookieSites);
    if (this.targetPrints === 0 && this.targetCrumbs === 0 && !this.root) return;

    this.ensureMounted();
    this.trim();
    this.schedule();
    this.renderLegend();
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
    glass.appendChild(legend);
    shadow.append(style, glass);
    (document.documentElement || document.body).appendChild(root);
    window.addEventListener("mousemove", this.onMouseMove, { passive: true });

    this.root = root;
    this.glass = glass;
    this.legend = legend;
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
    // The outer box carries position and wipe state, the inner one the press.
    const el = document.createElement("div");
    el.className = "print";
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
    el.appendChild(press);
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
    const left = px + 80 + 240 > vw ? Math.max(8, px - 245) : px + 80;
    box.style.left = `${left}px`;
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

  // --- legend --------------------------------------------------------------------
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
}
