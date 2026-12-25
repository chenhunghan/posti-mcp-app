/** Days and times in Finland, summer time included, written so that no one can mistake the day for the month. */
const PARTS = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki", dateStyle: "short", timeStyle: "medium" });
const DAY_MS = 86_400_000;

/** A moment as "2026-12-23 17:05:00" in Finland: these sort and compare as text. */
export const inFinland = (at: number): string => PARTS.format(at);
export const clock = (at: number): string => inFinland(at).slice(11, 16);

/** Posti's time as "2026-12-23 17:05:00" in Finland, or only the day when it gives no time. One without a zone is taken as Finland's own. */
export function finnish(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(:\d{2})?(?:[.,]\d+)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/.exec(value.trim());
  if (!m?.[1] || Number.isNaN(Date.parse(m[1])) || addDays(m[1], 0) !== m[1]) return undefined;
  if (!m[2]) return m[1];
  if (!m[4]) return `${m[1]} ${m[2]}${m[3] ?? ":00"}`;
  const at = Date.parse(`${m[1]}T${m[2]}${m[3] ?? ":00"}${m[4].replace(/^([+-]\d{2})(\d{2})$/, "$1:$2")}`);
  return Number.isNaN(at) ? undefined : inFinland(at);
}

export const dayOf = (time: string): string => time.slice(0, 10);
/** "17:05", or undefined when it's only a day */
export const timeOf = (time: string): string | undefined => time.slice(11, 16) || undefined;
export const addDays = (day: string, n: number): string => new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(dayOf(to)) - Date.parse(dayOf(from))) / DAY_MS);

const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** As Posti names them */
export const weekday = (day: string): string => WEEKDAYS[new Date(day).getUTCDay()] ?? "";

/** "Tue 29 Dec 2026" */
export function sayDay(time: string): string {
  const name = weekday(dayOf(time));
  return `${name.slice(0, 1)}${name.slice(1, 3).toLowerCase()} ${Number(time.slice(8, 10))} ${MONTHS[Number(time.slice(5, 7)) - 1]} ${time.slice(0, 4)}`;
}
/** "17:05", with the day when that isn't today */
export const clockAndDay = (at: number, now: number): string => `${clock(at)}${dayOf(inFinland(at)) === dayOf(inFinland(now)) ? "" : ` on ${sayDay(inFinland(at))}`}`;
/** How far a day is from today */
export function sayDistance(today: string, day: string): string {
  const n = daysBetween(today, day);
  if (n === 0) return "today";
  if (Math.abs(n) === 1) return n > 0 ? "tomorrow" : "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
