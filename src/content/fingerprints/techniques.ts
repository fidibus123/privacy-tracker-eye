// Plain-language names for the fingerprinting techniques the page probe can
// detect (see content/fingerprint-probe.ts). Written for people who have never
// heard the word "fingerprinting".

import type { FingerprintEvidence } from "../../shared/types";

export type Technique = keyof FingerprintEvidence;

export const TECHNIQUES: readonly Technique[] = ["canvas", "webgl", "audio", "fonts", "enumeration"];

/** Short label, used in the legend. */
export const SHORT_NAME: Record<Technique, string> = {
  canvas: "hidden drawing",
  webgl: "graphics card",
  audio: "silent sound",
  fonts: "installed fonts",
  enumeration: "device details",
};

/** One sentence shown next to a fresh fingerprint. */
export const EXPLANATION: Record<Technique, string> = {
  canvas: "Drew a hidden picture to tell your computer apart from others",
  webgl: "Asked which graphics card your computer has",
  audio: "Played a silent sound to measure your device",
  fonts: "Checked which fonts are installed on your computer",
  enumeration: "Read your screen size, language and browser details",
};
