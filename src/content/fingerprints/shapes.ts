// SVG drawings for the glass: a greasy fingertip print and a cookie crumb.
// Every print is generated with its own random ridges, so no two look alike.

const SVG_NS = "http://www.w3.org/2000/svg";

let nextId = 0;

function svg(width: number, height: number): SVGSVGElement {
  const el = document.createElementNS(SVG_NS, "svg");
  el.setAttribute("width", String(width));
  el.setAttribute("height", String(height));
  el.setAttribute("viewBox", `0 0 ${width} ${height}`);
  el.setAttribute("aria-hidden", "true");
  return el;
}

function node<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  return el;
}

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/**
 * A fingertip print: nested arches ("loop" pattern) clipped to the oval of a
 * fingertip, with random breaks in the ridges and a faint oily smear behind.
 */
export function fingerprintSvg(): SVGSVGElement {
  const W = 72;
  const H = 92;
  const cx = W / 2 + rand(-2, 2);
  const cy = H * 0.42;
  const id = `te-fp-${nextId++}`;

  const root = svg(W, H);
  const defs = node("defs", {});
  const clip = node("clipPath", { id: `${id}-clip` });
  clip.appendChild(node("ellipse", { cx: W / 2, cy: H / 2, rx: W / 2 - 3, ry: H / 2 - 3 }));
  const smear = node("radialGradient", { id: `${id}-smear` });
  smear.appendChild(node("stop", { offset: "0%", "stop-color": "currentColor", "stop-opacity": 0.22 }));
  smear.appendChild(node("stop", { offset: "100%", "stop-color": "currentColor", "stop-opacity": 0 }));
  defs.append(clip, smear);
  root.appendChild(defs);

  root.appendChild(node("ellipse", { cx: W / 2, cy: H / 2, rx: W / 2, ry: H / 2, fill: `url(#${id}-smear)` }));

  const ridges = node("g", {
    "clip-path": `url(#${id}-clip)`,
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 1.5,
    "stroke-linecap": "round",
  });
  const count = 13;
  for (let i = 0; i < count; i++) {
    const rx = 2.5 + i * 2.7 + rand(-0.4, 0.4);
    const ry = 3 + i * 3.1 + rand(-0.4, 0.4);
    const tail = 8 + i * 3 + rand(0, 6);
    const tilt = rand(-1.5, 1.5);
    const d =
      `M ${cx - rx} ${cy + tail} L ${cx - rx + tilt} ${cy} ` +
      `A ${rx} ${ry} 0 0 1 ${cx + rx + tilt} ${cy} L ${cx + rx} ${cy + tail}`;
    // Real ridges break and fork; a random dash pattern imitates that.
    const dash = `${rand(14, 60).toFixed(1)} ${rand(1.5, 4).toFixed(1)}`;
    ridges.appendChild(node("path", { d, "stroke-dasharray": dash, "stroke-opacity": rand(0.55, 1).toFixed(2) }));
  }
  root.appendChild(ridges);
  return root;
}

/** A small cookie crumb with a few chocolate chips. */
export function crumbSvg(size: number): SVGSVGElement {
  const root = svg(size, size);
  const r = size / 2;
  const body = node("path", { d: crumbOutline(r), fill: "#c98d4c", stroke: "#8a5a2b", "stroke-width": 1 });
  root.appendChild(body);
  const chips = Math.max(2, Math.round(size / 6));
  for (let i = 0; i < chips; i++) {
    const a = rand(0, Math.PI * 2);
    const d = rand(0, r * 0.55);
    root.appendChild(
      node("circle", { cx: r + Math.cos(a) * d, cy: r + Math.sin(a) * d, r: rand(0.9, 1.6), fill: "#4a2d16" }),
    );
  }
  return root;
}

/** An irregular, broken-off outline: a crumb, not a perfect biscuit. */
function crumbOutline(r: number): string {
  const points = 9;
  let d = "";
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const k = rand(0.68, 0.95);
    const x = r + Math.cos(a) * r * k;
    const y = r + Math.sin(a) * r * k;
    d += `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)} `;
  }
  return `${d}Z`;
}
