// One graffiti tag: an organisation's name, sprayed in its colour.
// -----------------------------------------------------------------------------
// Drawn as an inline SVG so it needs no web font and no external asset: a soft
// overspray halo, the letters with a dark outline and rough edges, a thin
// highlight, and optionally paint running down from the letters.

const SVG_NS = "http://www.w3.org/2000/svg";

/** Hand-style, blocky and rounded lettering; each organisation keeps one. */
const FONTS = [
  `"Marker Felt", "Chalkboard SE", "Segoe Print", "Comic Sans MS", cursive`,
  `Impact, "Arial Black", "Helvetica Neue", sans-serif`,
  `"Arial Rounded MT Bold", "Arial Black", "Segoe UI Black", sans-serif`,
];

export interface TagDrawing {
  svg: SVGSVGElement;
  width: number;
  height: number;
}

/** Stable small number from a name, so a company always sprays the same way. */
export function seedOf(name: string): number {
  let h = 7;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h;
}

/** Small seeded random generator (mulberry32): same name, same tag. */
function randomFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let filterCount = 0;

function node<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  return el;
}

/**
 * @param name     the organisation's name, as the tracker list spells it
 * @param colour   its paint colour
 * @param size     font size in px
 * @param drips    paint runs down from the letters (it left a cookie)
 */
export function tagSvg(name: string, colour: string, size: number, drips: boolean): TagDrawing {
  const seed = seedOf(name);
  const random = randomFrom(seed);
  const text = name.length > 16 ? `${name.slice(0, 15)}…` : name;
  const pad = size * 0.25;
  const textWidth = Math.max(size * 1.1, text.length * size * 0.58);
  const width = Math.round(textWidth + pad * 2);
  const baseline = size * 1.05;
  const dripRoom = drips ? size * 0.95 : 0;
  const height = Math.round(baseline + size * 0.35 + dripRoom);

  const svg = node("svg", { width, height, viewBox: `0 0 ${width} ${height}` });
  svg.setAttribute("aria-hidden", "true");
  svg.style.overflow = "visible";

  const id = `tracker-eye-rough-${++filterCount}`;
  const defs = node("defs", {});
  const filter = node("filter", { id, x: "-10%", y: "-20%", width: "120%", height: "140%" });
  filter.append(
    node("feTurbulence", {
      type: "fractalNoise",
      baseFrequency: 0.06,
      numOctaves: 2,
      seed: Math.floor(random() * 97),
      result: "noise",
    }),
    node("feDisplacementMap", {
      in: "SourceGraphic",
      in2: "noise",
      scale: (size * 0.09).toFixed(1),
      xChannelSelector: "R",
      yChannelSelector: "G",
    }),
  );
  defs.appendChild(filter);
  svg.appendChild(defs);

  const font = FONTS[seed % FONTS.length];
  const letters = (attrs: Record<string, string | number>) => {
    const t = node("text", {
      x: pad,
      y: baseline,
      textLength: textWidth.toFixed(1),
      lengthAdjust: "spacingAndGlyphs",
      "font-size": size,
      "font-weight": 900,
      ...attrs,
    });
    t.style.fontFamily = font;
    t.textContent = text;
    return t;
  };

  // Overspray: a blurred, wider copy behind the letters.
  const halo = letters({ fill: colour, stroke: colour, "stroke-width": size * 0.16, opacity: 0.22 });
  halo.style.filter = `blur(${(size * 0.09).toFixed(1)}px)`;
  svg.appendChild(halo);

  // A dark drop shadow gives the letters the depth of a painted piece.
  const depth = letters({
    fill: "#161616",
    stroke: "#161616",
    "stroke-width": (size * 0.12).toFixed(1),
    "stroke-linejoin": "round",
    opacity: 0.85,
    transform: `translate(${(size * 0.05).toFixed(1)} ${(size * 0.06).toFixed(1)})`,
  });
  svg.appendChild(depth);

  // Paint running down, drawn before the letters so they cover the tops.
  if (drips) {
    const count = 2 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const x = pad + (0.08 + random() * 0.84) * textWidth;
      const w = Math.max(2.5, size * (0.06 + random() * 0.05));
      const len = size * (0.35 + random() * 0.55);
      const drip = node("g", { class: "drip" });
      drip.style.transformOrigin = `${x}px ${baseline - size * 0.2}px`;
      drip.style.animationDelay = `${700 + i * 260}ms`;
      drip.append(
        node("rect", { x: x - w / 2, y: baseline - size * 0.2, width: w, height: len, rx: w / 2, fill: colour }),
        node("circle", { cx: x, cy: baseline - size * 0.2 + len, r: w * 0.75, fill: colour }),
      );
      svg.appendChild(drip);
    }
  }

  const body = letters({
    fill: colour,
    stroke: "#161616",
    "stroke-width": (size * 0.1).toFixed(1),
    "stroke-linejoin": "round",
    "paint-order": "stroke",
    filter: `url(#${id})`,
  });
  svg.appendChild(body);

  // A thin light edge, as if the paint caught the light.
  const shine = letters({ fill: "none", stroke: "rgba(255,255,255,0.55)", "stroke-width": Math.max(0.8, size * 0.025) });
  shine.setAttribute("transform", `translate(${(-size * 0.03).toFixed(1)} ${(-size * 0.03).toFixed(1)})`);
  svg.appendChild(shine);

  return { svg, width, height };
}

/** A spray can, for the button that explains the wall. */
export function sprayCanSvg(): SVGSVGElement {
  const svg = node("svg", { width: 22, height: 30, viewBox: "0 0 22 30" });
  svg.setAttribute("aria-hidden", "true");
  svg.append(
    node("rect", { x: 4, y: 9, width: 14, height: 20, rx: 3, fill: "currentColor" }),
    node("rect", { x: 6, y: 5, width: 10, height: 5, rx: 1.5, fill: "currentColor", opacity: 0.75 }),
    node("rect", { x: 9, y: 2, width: 4, height: 4, rx: 1, fill: "currentColor" }),
    node("rect", { x: 4, y: 15, width: 14, height: 5, fill: "#ff5a3c" }),
    node("circle", { cx: 17, cy: 3, r: 1, fill: "currentColor", opacity: 0.6 }),
    node("circle", { cx: 20, cy: 2, r: 0.9, fill: "currentColor", opacity: 0.45 }),
    node("circle", { cx: 19, cy: 5, r: 0.8, fill: "currentColor", opacity: 0.35 }),
  );
  return svg;
}
