// Recognising the moment a cookie banner is accepted.
// -----------------------------------------------------------------------------
// There is no browser event for "the user consented", so this looks at what was
// clicked: a button whose text says accept / agree / consent (in English,
// German, French or Italian) and does not say reject, only necessary, settings
// and the like. composedPath() also sees buttons inside open shadow roots, which
// several consent tools use.
//
// Limitation: banners that live in a cross-origin iframe are not seen, because
// the content script only runs in the top frame.

const ACCEPT = /\b(accept|agree|consent|allow all|akzeptier|zustimm|einverstanden|alle zulassen|accepter|j'accepte|accett|acepto|aceptar)/i;
const REJECT =
  /\b(not|don't|do not|reject|decline|refuse|deny|only|necessary|essential|manage|settings|options|customi[sz]e|preferences|ablehn|nicht|nur|notwendig|erforderlich|einstellung|anpassen|verwalten|optionen|refuser|continuer sans|rifiut|solo)/i;

const MAX_LABEL = 50;

function buttonText(el: Element): string {
  if (el instanceof HTMLInputElement) return el.value || el.getAttribute("aria-label") || "";
  const text = el instanceof HTMLElement ? el.innerText : el.textContent;
  return (text || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
}

function isButton(el: Element): boolean {
  if (el instanceof HTMLButtonElement) return true;
  if (el instanceof HTMLInputElement) return el.type === "button" || el.type === "submit";
  if (el instanceof HTMLAnchorElement) return true;
  return el.getAttribute("role") === "button";
}

/** If this click accepted a cookie banner, the button's text; otherwise null. */
export function consentButtonLabel(event: Event): string | null {
  for (const target of event.composedPath()) {
    if (!(target instanceof Element)) continue;
    if (!isButton(target)) continue;
    const label = buttonText(target);
    if (!label || label.length > MAX_LABEL) return null;
    return ACCEPT.test(label) && !REJECT.test(label) ? label : null;
  }
  return null;
}
