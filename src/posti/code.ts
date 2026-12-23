/** Tracking codes as people paste them: with spaces, in lower case, or inside a link. */

/** Letters and digits, and at least a few digits: anything else would search Posti for something that isn't a code */
const CODE = /^(?=(?:[A-Z]*\d){6})[A-Z\d]{8,35}$/;

/** The code in what was given, or undefined when there's none or more than one. */
export function tidy(given: string): string | undefined {
  const whole = given.normalize("NFKC").toUpperCase().replace(/[\s\p{Cf}\p{Pd}]/gu, "");
  if (CODE.test(whole)) return whole;
  const parts = new Set(decoded(given).normalize("NFKC").toUpperCase().split(/[^A-Z\d]+/).filter((part) => CODE.test(part)));
  const [first, ...more] = [...parts].filter((part) => /^[A-Z]/.test(part));
  if (first) return more.length ? undefined : first;
  // Digits alone could be the end of a code with a space in it, but not in a link
  return parts.size === 1 && given.includes("://") ? [...parts][0] : undefined;
}

function decoded(link: string): string {
  try {
    return decodeURIComponent(link);
  } catch {
    return link;
  }
}

/** Posti's own page for a code, for whatever only the person can do there. */
export const pageOf = (code: string): string => `https://www.posti.fi/fi/seuranta#/lahetys/${code}`;
