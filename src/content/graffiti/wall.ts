// Graffiti — who tracks this page, sprayed onto it.
// -----------------------------------------------------------------------------
// The eye shows *that* the page is watched and how intensely, but one eye looks
// the same for one tracker company as for thirty. Here every tracker
// organisation on the page sprays its name onto the page, uninvited, like a
// graffiti tag on a wall:
//
//   * each organisation's tag pops up in its colour, stays a few seconds and
//     fades away again, so the page stays readable;
//   * the more requests it makes, the bigger its tag, and a busy organisation
//     comes back to spray again (up to three times);
//   * if one of its domains set a cookie, the paint drips: a cookie stays after
//     you leave, like paint that has run;
//   * if it runs a session-replay service, its tag carries a red "REC" mark.
//
// A spray can in the bottom-right corner opens a sidebar: first *how* the page
// tracks you (cookies, fingerprinting, recording), then every company on the
// page as a tag, sized by its requests, and what it is there for.
//
// HONESTY: every tag is an organisation the request observer really matched on
// this page; sizes follow its real request count, drips a real Set-Cookie, REC
// a known session-replay domain; fingerprinting is listed only with techniques
// the page probe actually observed.
//
// The wall lives in a Shadow DOM host. Only the spray can and the sidebar take
// clicks; the tags are click-through, so the page stays fully usable.

import type { FingerprintEvidence, Tagger } from "../../shared/types";
import { shirtFor } from "../miners/shirts";
import { CATEGORY_PURPOSE } from "../receipt/wording";
import { sprayCanSvg, tagSvg } from "./tag";
import { SHORT_NAME, TECHNIQUES, type Technique } from "./techniques";

const ROOT_ID = "tracker-eye-graffiti";
/** Below the eye and the miners, so tags never hide them … */
const Z_WALL = "2147483645";
/** … but an open sidebar is read on purpose and goes on top (last in the DOM wins a tie). */
const Z_SIDEBAR = "2147483647";

/** Tags sprayed on one page at most, so a page with 60 trackers stays calm. */
const MAX_TAGS = 30;
/** One organisation sprays at most this often. */
const MAX_PER_ORG = 3;
/** Tags pop up one after another … */
const SPRAY_INTERVAL_MS = 650;
/** … stay this long … */
const TAG_VISIBLE_MS = 4000;
/** … and fade out over this long. */
const TAG_FADE_MS = 900;
const HINT_MS = 7000;
/** Tag size on the page and in the sidebar, in px. */
const WALL_SIZE = { min: 20, max: 60 };
const SIDE_SIZE = { min: 15, max: 46 };
/** Room for a tag in the sidebar, in px. */
const SIDE_TAG_WIDTH = 270;
/** Form controls the tags try not to cover. */
const CONTROLS = 'input:not([type="hidden"]), textarea, select, button, [contenteditable=""], [contenteditable="true"]';

const FONT = `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

const STYLE = `
  :host { all: initial; }
  .wall { position: fixed; inset: 0; pointer-events: none; overflow: hidden; }
  .tags { position: absolute; inset: 0; mix-blend-mode: multiply; transition: opacity 300ms ease; }
  .tags.quiet { opacity: 0.3; }
  .tag { position: absolute; opacity: 0.9; transition: opacity ${TAG_FADE_MS}ms ease; }
  .tag.gone { opacity: 0; }
  .tag .paint { animation: spray 650ms linear both; }
  .rec {
    position: absolute;
    top: -4px;
    right: -6px;
    padding: 1px 5px;
    border-radius: 4px;
    background: #d6232a;
    color: #fff;
    font: 800 10px/14px ${FONT};
    letter-spacing: .5px;
  }
  .rec::before { content: "● "; }
  @keyframes spray {
    from { clip-path: inset(0 100% 0 0); }
    to   { clip-path: inset(0 0 0 0); }
  }
  .drip { animation: run 1400ms ease-in both; }
  @keyframes run {
    from { transform: scaleY(0); }
    to   { transform: scaleY(1); }
  }
  @media (prefers-reduced-motion: reduce) {
    .tag .paint, .drip { animation: none; }
  }
  .can {
    position: absolute;
    right: 18px;
    bottom: 18px;
    width: 48px;
    height: 48px;
    border: 0;
    border-radius: 50%;
    background: rgba(18, 21, 28, 0.9);
    color: #e9edf2;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
    display: grid;
    place-items: center;
    pointer-events: auto;
    cursor: pointer;
  }
  .can[hidden] { display: none; }
  .can .count {
    position: absolute;
    top: -3px;
    right: -3px;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    border-radius: 9px;
    background: #ff5a3c;
    color: #fff;
    font: 700 11px/18px ${FONT};
    text-align: center;
  }
  .hint {
    position: absolute;
    right: 76px;
    bottom: 24px;
    max-width: 240px;
    padding: 7px 10px;
    border-radius: 8px;
    background: rgba(18, 21, 28, 0.9);
    color: #fff;
    font: 500 12px/1.35 ${FONT};
    opacity: 0;
    transition: opacity 400ms ease;
  }
  .hint.show { opacity: 1; }
  .side {
    position: absolute;
    top: 16px;
    right: 18px;
    bottom: 78px;
    width: 316px;
    overflow-y: auto;
    padding: 16px 18px 8px;
    border-radius: 12px;
    background: #f3f1ec;
    color: #1d1d1f;
    font: 400 13px/1.4 ${FONT};
    box-shadow: 0 8px 26px rgba(0, 0, 0, 0.3);
    pointer-events: auto;
  }
  .side h2 { margin: 0 24px 4px 0; font-size: 16px; font-weight: 800; }
  .side .lead { margin: 0 0 4px; color: #4a4f57; }
  .side .key { margin: 0 0 12px; color: #6b7079; font-size: 12px; }
  .side h3 { margin: 14px 0 4px; font-size: 11px; font-weight: 800; letter-spacing: .6px; text-transform: uppercase; color: #6b7079; }
  .side .methods li { display: grid; grid-template-columns: 22px 1fr; gap: 0 6px; padding: 7px 0; }
  .side .methods .icon { font-size: 15px; line-height: 20px; }
  .side .methods b { display: block; }
  .side .methods span { color: #4a4f57; font-size: 12px; }
  .side .inline-rec { position: static; display: inline-block; margin-left: 6px; vertical-align: 2px; }
  .side ul { margin: 0; padding: 0; list-style: none; }
  .side li { padding: 8px 0 10px; border-top: 1px solid rgba(0, 0, 0, 0.08); }
  .side li svg { display: block; max-width: 100%; height: auto; }
  .side .bar { height: 6px; margin: 4px 0 3px; border-radius: 3px; background: rgba(0, 0, 0, 0.08); }
  .side .bar span { display: block; height: 100%; border-radius: 3px; }
  .side .what { display: block; margin-top: 2px; color: #4a4f57; font-size: 12px; }
  .side .facts { display: block; color: #6b7079; font-size: 12px; }
  .side .close {
    position: absolute;
    top: 10px;
    right: 12px;
    border: 0;
    background: none;
    color: #6b7079;
    font: 400 20px/1 ${FONT};
    cursor: pointer;
  }
`;

interface Sprayed {
  /** How often the organisation has sprayed on this page. */
  times: number;
  /** Whether it sprayed dripping paint (a cookie). */
  cookies: boolean;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Shown {
  el: HTMLElement;
  box: Box;
  org: string;
}

/** Grows with the request count, slowly: 1 request is small, 100 is large. */
function sizeFor(requests: number, range: { min: number; max: number }): number {
  const grow = (range.max - range.min) / Math.log2(129);
  return Math.round(Math.min(range.max, range.min + grow * Math.log2(1 + requests)));
}

/** How often an organisation sprays: once, again from 8 requests, a third time from 24. */
function timesFor(requests: number): number {
  return Math.min(MAX_PER_ORG, 1 + (requests >= 8 ? 1 : 0) + (requests >= 24 ? 1 : 0));
}

function overlap(a: Box, b: Box): number {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

export class GraffitiWall {
  private root: HTMLElement | null = null;
  private wall: HTMLElement | null = null;
  private tags: HTMLElement | null = null;
  private can: HTMLButtonElement | null = null;
  private count: HTMLElement | null = null;
  private hint: HTMLElement | null = null;
  private side: HTMLElement | null = null;
  private sideKey = "";

  private taggers: Tagger[] = [];
  /** The page's fingerprinting score in [0, 1] and the techniques seen. */
  private fingerprinting = 0;
  private readonly techniques: Technique[] = [];
  private readonly sprayed = new Map<string, Sprayed>();
  private shown: Shown[] = [];
  private total = 0;
  private sprayTimer = 0;
  private hintTimer = 0;
  private hinted = false;

  /** Called for every fingerprint report from the page probe. */
  noteEvidence(evidence: Partial<FingerprintEvidence>): void {
    for (const technique of TECHNIQUES) {
      if ((evidence[technique] ?? 0) > 0 && !this.techniques.includes(technique)) this.techniques.push(technique);
    }
  }

  /**
   * @param taggers        the organisations on the page, busiest first
   * @param fingerprinting the page's fingerprinting score in [0, 1]
   */
  update(taggers: Tagger[], fingerprinting: number): void {
    this.taggers = taggers;
    this.fingerprinting = fingerprinting;
    if (taggers.length === 0 && !this.root) return;
    this.ensureMounted();

    // Organisations that left (a new page) are forgotten; a new cookie makes an
    // organisation come back and spray again, now dripping.
    for (const [org, done] of this.sprayed) {
      const now = taggers.find((t) => t.organization === org);
      if (!now) {
        this.sprayed.delete(org);
        for (const s of this.shown.filter((s) => s.org === org)) this.fade(s);
      } else if (now.cookies && !done.cookies) {
        this.sprayed.set(org, { times: 0, cookies: true });
      }
    }
    if (taggers.length === 0) this.total = 0;

    this.schedule();
    this.refreshText();
  }

  /** Remove everything (feature switched off). */
  destroy(): void {
    window.clearTimeout(this.sprayTimer);
    window.clearTimeout(this.hintTimer);
    document.removeEventListener("focusin", this.onFocus, true);
    document.removeEventListener("focusout", this.onFocus, true);
    this.sprayTimer = 0;
    this.hintTimer = 0;
    this.root?.remove();
    this.root = null;
    this.wall = null;
    this.tags = null;
    this.can = null;
    this.count = null;
    this.hint = null;
    this.side = null;
    this.sideKey = "";
    this.sprayed.clear();
    this.shown = [];
    this.total = 0;
    this.hinted = false;
  }

  // --- mounting ----------------------------------------------------------------
  private ensureMounted(): void {
    if (this.root) return;
    const root = document.createElement("div");
    root.id = ROOT_ID;
    Object.assign(root.style, {
      position: "fixed",
      inset: "0",
      zIndex: Z_WALL,
      pointerEvents: "none",
    });
    const shadow = root.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = STYLE;

    const wall = document.createElement("div");
    wall.className = "wall";
    const tags = document.createElement("div");
    tags.className = "tags";

    const can = document.createElement("button");
    can.type = "button";
    can.className = "can";
    can.title = "Who sprayed this page?";
    can.setAttribute("aria-label", can.title);
    const count = document.createElement("span");
    count.className = "count";
    can.append(sprayCanSvg(), count);
    can.addEventListener("click", () => this.toggleSide());

    const hint = document.createElement("div");
    hint.className = "hint";
    hint.textContent = "Tracker companies are tagging this page. Click the spray can to see all of them.";

    wall.append(tags, hint, can);
    shadow.append(style, wall);
    (document.documentElement || document.body).appendChild(root);
    document.addEventListener("focusin", this.onFocus, true);
    document.addEventListener("focusout", this.onFocus, true);

    this.root = root;
    this.wall = wall;
    this.tags = tags;
    this.can = can;
    this.count = count;
    this.hint = hint;
  }

  /** While a field has focus, the tags step back so you can see what you type. */
  private readonly onFocus = (): void => {
    // focusout fires before the next focusin; read the state once it settles.
    window.setTimeout(() => {
      const active = document.activeElement;
      const typing =
        active instanceof HTMLElement && active.matches(CONTROLS) && !(active instanceof HTMLButtonElement);
      this.tags?.classList.toggle("quiet", typing);
    }, 0);
  };

  // --- spraying ----------------------------------------------------------------
  /** The busiest organisation that still has a tag to spray. */
  private nextTagger(): Tagger | undefined {
    if (this.total >= MAX_TAGS) return undefined;
    // Everyone sprays once before anyone sprays again.
    for (let round = 1; round <= MAX_PER_ORG; round++) {
      const next = this.taggers.find(
        (t) => timesFor(t.requests) >= round && (this.sprayed.get(t.organization)?.times ?? 0) < round,
      );
      if (next) return next;
    }
    return undefined;
  }

  private schedule(): void {
    if (this.sprayTimer || !this.nextTagger()) return;
    this.sprayTimer = window.setTimeout(() => {
      this.sprayTimer = 0;
      const next = this.nextTagger();
      if (next) this.spray(next);
      this.schedule();
    }, this.total === 0 ? 150 : SPRAY_INTERVAL_MS);
  }

  private spray(tagger: Tagger): void {
    if (!this.tags) return;
    const colour = shirtFor(tagger.organization).body;
    const drawing = tagSvg(tagger.organization, colour, sizeFor(tagger.requests, WALL_SIZE), tagger.cookies);
    const box = this.place(drawing.width, drawing.height);

    const el = document.createElement("div");
    el.className = "tag";
    el.style.left = `${box.left}px`;
    el.style.top = `${box.top}px`;
    el.style.transform = `rotate(${Math.round(Math.random() * 22 - 13)}deg)`;
    const paint = document.createElement("div");
    paint.className = "paint";
    paint.appendChild(drawing.svg);
    el.appendChild(paint);
    if (tagger.records) {
      const rec = document.createElement("span");
      rec.className = "rec";
      rec.textContent = "REC";
      el.appendChild(rec);
    }
    this.tags.appendChild(el);

    const done = this.sprayed.get(tagger.organization);
    this.sprayed.set(tagger.organization, { times: (done?.times ?? 0) + 1, cookies: tagger.cookies });
    this.total++;
    const shown = { el, box, org: tagger.organization };
    this.shown.push(shown);
    window.setTimeout(() => this.fade(shown), TAG_VISIBLE_MS);

    if (!this.hinted) this.showHint();
  }

  /** The tag fades from the wall and frees its spot. */
  private fade(shown: Shown): void {
    if (!this.shown.includes(shown)) return;
    this.shown = this.shown.filter((s) => s !== shown);
    shown.el.classList.add("gone");
    window.setTimeout(() => shown.el.remove(), TAG_FADE_MS);
  }

  /** A free spot on the wall: the best of a few random tries. */
  private place(width: number, height: number): Box {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Covering a form control is worse than covering another tag.
    const controls: Box[] = [];
    for (const el of document.querySelectorAll(CONTROLS)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh) {
        controls.push({ left: r.left, top: r.top, width: r.width, height: r.height });
      }
    }
    let best: Box | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < 24; i++) {
      const box = {
        left: 8 + Math.random() * Math.max(0, vw - width - 16),
        // Keep the bottom strip free for the spray can and the receipt tab.
        top: 8 + Math.random() * Math.max(0, vh - height - 90),
        width,
        height,
      };
      const score =
        this.shown.reduce((sum, other) => sum + overlap(box, other.box), 0) +
        controls.reduce((sum, other) => sum + 4 * overlap(box, other), 0);
      if (score < bestScore) {
        best = box;
        bestScore = score;
        if (score === 0) break;
      }
    }
    return best ?? { left: 8, top: 8, width, height };
  }

  private showHint(): void {
    const hint = this.hint;
    if (!hint) return;
    this.hinted = true;
    requestAnimationFrame(() => hint.classList.add("show"));
    this.hintTimer = window.setTimeout(() => hint.classList.remove("show"), HINT_MS);
  }

  // --- spray can and sidebar -----------------------------------------------------
  private refreshText(): void {
    if (this.can && this.count) {
      this.can.hidden = this.taggers.length === 0;
      this.count.textContent = String(this.taggers.length);
    }
    if (this.side) this.renderSide(this.side);
  }

  private toggleSide(): void {
    if (this.side) {
      this.side.remove();
      this.side = null;
      this.sideKey = "";
      if (this.root) this.root.style.zIndex = Z_WALL;
      return;
    }
    if (!this.wall || !this.root) return;
    this.root.style.zIndex = Z_SIDEBAR;
    this.root.parentNode?.appendChild(this.root);
    this.hint?.classList.remove("show");
    const side = document.createElement("aside");
    side.className = "side";
    this.side = side;
    this.renderSide(side);
    this.wall.appendChild(side);
  }

  /** The three ways of recognising you, each only if this page uses it. */
  private renderMethods(
    el: <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string) => HTMLElementTagNameMap[K],
  ): HTMLElement {
    const list = el("ul", undefined, "methods");
    const add = (icon: string, title: string, text: string) => {
      const item = el("li");
      const body = el("div");
      body.append(el("b", title), el("span", text));
      item.append(el("div", icon, "icon"), body);
      list.appendChild(item);
    };
    const names = (ts: Tagger[]) => {
      const shown = ts.slice(0, 3).map((t) => t.organization);
      return ts.length > 3 ? `${shown.join(", ")} +${ts.length - 3}` : shown.join(", ");
    };

    const cookies = this.taggers.filter((t) => t.cookies);
    if (cookies.length > 0) {
      add(
        "🍪",
        `Cookies · ${cookies.length} compan${cookies.length === 1 ? "y" : "ies"}`,
        `${names(cookies)} saved a cookie that recognises you when you come back. Shown as dripping paint.`,
      );
    }
    if (this.techniques.length > 0) {
      const what = this.techniques.map((t) => SHORT_NAME[t]).join(", ");
      add(
        "🫆",
        `Fingerprinting · ${Math.round(this.fingerprinting * 100)} %`,
        `The page measured ${what}. Together that recognises your browser even without cookies.`,
      );
    }
    const recorders = this.taggers.filter((t) => t.records);
    if (recorders.length > 0) {
      const rec = el("span", "REC", "rec inline-rec");
      add(
        "⏺",
        `Recording · ${recorders.length} compan${recorders.length === 1 ? "y" : "ies"}`,
        `${names(recorders)} can record your mouse, clicks and what you type, and replay your visit.`,
      );
      list.lastElementChild?.querySelector("b")?.appendChild(rec);
    }
    if (list.childElementCount === 0) {
      add("·", "Only counting requests", "No cookies, fingerprinting or recording seen on this page so far.");
    }
    return list;
  }

  /** Every company on the page as a tag, busiest (biggest) first. */
  private renderSide(side: HTMLElement): void {
    // Redraw only when something changed, so the drips do not replay.
    const key = JSON.stringify([this.taggers, this.techniques, Math.round(this.fingerprinting * 100)]);
    if (key === this.sideKey) return;
    this.sideKey = key;
    const scroll = side.scrollTop;

    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string) => {
      const node = document.createElement(tag);
      if (text !== undefined) node.textContent = text;
      if (cls) node.className = cls;
      return node;
    };

    const close = el("button", "×", "close");
    close.type = "button";
    close.title = "Close";
    close.addEventListener("click", () => this.toggleSide());

    const n = this.taggers.length;
    const parts: HTMLElement[] = [
      close,
      el("h2", "Who sprayed this page"),
      el("p", `${n} tracker compan${n === 1 ? "y is" : "ies are"} on this page.`, "lead"),
      el("h3", "How they track you"),
      this.renderMethods(el),
      el("h3", "Who is here"),
      el("p", "Bigger name and longer bar = more requests.", "key"),
    ];

    // Sizes are relative to the busiest company, so the difference is obvious.
    const busiest = Math.max(1, ...this.taggers.map((t) => t.requests));
    const list = el("ul");
    for (const t of this.taggers) {
      const item = el("li");
      const share = t.requests / busiest;
      const colour = shirtFor(t.organization).body;
      // As big as its share says, but never wider than the sidebar.
      const fit = Math.floor(SIDE_TAG_WIDTH / (Math.min(16, t.organization.length) * 0.58 + 0.5));
      const size = Math.min(Math.round(SIDE_SIZE.min + (SIDE_SIZE.max - SIDE_SIZE.min) * Math.sqrt(share)), fit);
      const drawing = tagSvg(t.organization, colour, size, t.cookies);
      drawing.svg.removeAttribute("aria-hidden");
      drawing.svg.setAttribute("role", "img");
      drawing.svg.setAttribute("aria-label", t.organization);
      const facts =
        `${t.requests} request${t.requests === 1 ? "" : "s"}` +
        (t.cookies ? " · 🍪 left a cookie" : "") +
        (t.records ? " · can record your visit" : "");
      const bar = el("div", undefined, "bar");
      const fill = el("span");
      fill.style.width = `${Math.max(3, Math.round(share * 100))}%`;
      fill.style.background = colour;
      bar.appendChild(fill);
      item.append(
        drawing.svg,
        bar,
        el("span", facts, "facts"),
        el("span", `${t.category}: ${CATEGORY_PURPOSE[t.category]}`, "what"),
      );
      list.appendChild(item);
    }
    parts.push(list);
    side.replaceChildren(...parts);
    side.scrollTop = scroll;
  }
}
