import en from "../../i18n/en.json";
import { escapeText } from "../html";
import { section } from "./planner";

/** The operator and the contact email of this copy of the demo; null when the environment does not set them. */
export interface ContactView {
  readonly operatorName: string | null;
  readonly contactEmail: string | null;
}

/** A heading with the paragraphs under it, as the text file holds them. */
interface TextSection {
  readonly heading: string;
  readonly paragraphs: readonly string[];
}

/** The paragraphs of a text, each escaped. */
function paragraphs(items: readonly string[]): string {
  return items.map((text) => `<p>${escapeText(text)}</p>`).join("");
}

/** The sections of a text, each with its heading and its paragraphs. */
function sectionsOf(items: readonly TextSection[]): string {
  return items.map((item) => section(item.heading, paragraphs(item.paragraphs))).join("");
}

/** The page heading, the lead text and the body. */
function pageStart(title: string, intro: string): string {
  return `<h1>${escapeText(title)}</h1><p class="lead">${escapeText(intro)}</p>`;
}

/**
 * The contact block of the terms page: the operator and the email when they are set,
 * or the not-set text when neither is. The values are put in with a function, so that
 * a `$` in them is kept as it is.
 */
function contactBlock(contact: ContactView): string {
  const lines: string[] = [];
  if (contact.operatorName !== null) {
    const value = contact.operatorName;
    lines.push(en.legal.contact.operator.replace("{operatorName}", () => value));
  }
  if (contact.contactEmail !== null) {
    const value = contact.contactEmail;
    lines.push(en.legal.contact.email.replace("{contactEmail}", () => value));
  }
  if (lines.length === 0) {
    lines.push(en.legal.contact.notSet);
  }
  return section(en.legal.contact.heading, paragraphs(lines));
}

/** The terms page: the legal text, and the contact of this copy of the demo. */
export function renderLegalPage(contact: ContactView): string {
  return pageStart(en.legal.title, en.legal.intro) + sectionsOf(en.legal.sections) + contactBlock(contact);
}

/** The overview page: what the demo is, who it is for, and its main features. */
export function renderOverviewPage(): string {
  return pageStart(en.overview.title, en.overview.intro) + sectionsOf(en.overview.sections);
}

/** The manual page: the steps to operate the demo, in order. */
export function renderManualPage(): string {
  const steps = en.manual.steps.map((step) => `<li>${escapeText(step)}</li>`).join("");
  return pageStart(en.manual.title, en.manual.intro) + `<ol>${steps}</ol>`;
}
