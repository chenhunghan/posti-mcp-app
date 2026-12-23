/** Tracking codes as people paste them: with spaces, in lower case, or inside a link. */

/** Posti's own form and the international post's, the two that are known for certain. They're found within a sentence too */
const KNOWN = /(?<![A-Z\d])(?:JJFI(?:[ -]?\d){17}(?![ -]?\d)|[A-Z]{2}(?:[ -]?\d){9}[ -]?[A-Z]{2}(?![A-Z\d]))/g;
/** Any other: letters and digits, and at least a few digits. Anything else would search Posti for something that isn't a code */
const CODE = /^(?=(?:[A-Z]*\d){6})[A-Z\d]{8,35}$/;
const joined = (text: string): string => text.replace(/[ -]/g, "");
const only = (found: Iterable<string>): string | undefined => {
  const [first, ...more] = new Set(found);
  return more.length ? undefined : first;
};

/** The code in what was given, or undefined when there's none or more than one. */
export function tidy(given: string): string | undefined {
  const text = decoded(given).normalize("NFKC").toUpperCase().replace(/\p{Cf}/gu, "").replace(/\p{Pd}/gu, "-").replace(/\s+/g, " ").trim();
  const known = text.match(KNOWN);
  if (known) return only(known.map(joined));
  // A shop's link can have other numbers behind its question mark
  if (text.includes("://")) return only(codesIn(text.split(/[?#]/)[0]!)) ?? only(codesIn(text));
  // Written in groups: only the first may be letters alone, or it's a sentence
  if (/^[A-Z\d]+(?:[ -][A-Z\d]*\d[A-Z\d]*)*$/.test(text) && CODE.test(joined(text))) return joined(text);
  // Digits alone could be the end of a code with a space in it
  return only(codesIn(text).filter((code) => /^[A-Z]/.test(code)));
}

const codesIn = (text: string): string[] => text.split(/[^A-Z\d]+/).filter((part) => CODE.test(part));

function decoded(link: string): string {
  try {
    return decodeURIComponent(link);
  } catch {
    return link;
  }
}

/** Posti's own page for a code, for whatever only the person can do there. Seen in December 2026, in English only */
export const pageOf = (code: string): string => `https://www.posti.fi/en/tracking/${code}`;
