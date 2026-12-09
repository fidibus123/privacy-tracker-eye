// Plain-language names for the fingerprinting techniques the page probe can
// detect (see content/fingerprint-probe.ts), for people who have never heard
// the word "fingerprinting".

import type { FingerprintEvidence } from "../../shared/types";

export type Technique = keyof FingerprintEvidence;

export const TECHNIQUES: readonly Technique[] = ["canvas", "webgl", "audio", "fonts", "enumeration"];

export const SHORT_NAME: Record<Technique, string> = {
  canvas: "a hidden drawing",
  webgl: "your graphics card",
  audio: "a silent sound",
  fonts: "your installed fonts",
  enumeration: "your screen and browser details",
};
