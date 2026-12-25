/** The texts of the answers. What Posti or a sender wrote is in quotes. */
import type { Look, Result, Saved } from "./parcels.js";
import { done, lastTold, LEAVES, state } from "./parcels.js";
import { pageOf } from "./posti/code.js";
import { type Event, type Hours, isDone, isReady, type Parcel, type Pickup } from "./posti/parcel.js";
import * as words from "./posti/words.js";
import { addDays, clock, dayOf, daysBetween, inFinland, sayDay, sayDistance, timeOf, weekday } from "./when.js";

/** Our words for one of Posti's names, or that name itself when it's new to us. `null`: nothing worth saying. */
const say = (known: Record<string, string | null>, name: string): string | null => (Object.hasOwn(known, name) ? known[name]! : `Posti says "${name}"`);
const quote = (text: string): string => `"${text.replaceAll('"', "'")}"`;
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const header = (now: number): string => `It's ${sayDay(inFinland(now))}, ${clock(now)} in Finland.`;

// Opening hours

interface Day {
  text: string;
  open: boolean;
  /** Until when it's open, if it's open at this moment */
  until?: string;
  /** When it closes in the night after */
  night?: string;
}

/** A day's hours, an exception before the usual ones. Undefined when Posti doesn't say. */
export function hoursOn({ hours, exceptions }: Pickup, day: string, at = ""): Day | undefined {
  const valid = (h: Hours) => (!h.from || h.from <= day) && (!h.through || h.through >= day);
  const special = exceptions.filter((h) => (h.from ?? h.through) && valid(h));
  const those = special.length ? special : hours.filter((h) => h.day === weekday(day) && valid(h));
  if (!those.length) return undefined;
  const more = special.length ? " (special hours)" : "";
  if (those.some((h) => h.allDay)) return { text: `24 hours${more}`, open: true, until: "24:00" };
  const spans = those.flatMap((h) => (h.closed || !h.opens || !h.closes ? [] : [[h.opens, h.closes === "00:00" ? "24:00" : h.closes] as const])).sort();
  if (!spans.length) return { text: `closed${more}`, open: false };
  // It can close after midnight
  const ahead = ([opens, closes]: readonly [string, string]) => at < closes || closes <= opens;
  const until = spans.find((s) => s[0] <= at && ahead(s))?.[1];
  const night = spans.find(([opens, closes]) => closes <= opens)?.[1];
  // Whether anything is left of the day
  return { text: `${spans.map((s) => s.join("–")).join(", ")}${more}`, open: spans.some(ahead), ...(until && { until }), ...(night && { night }) };
}

function hoursLine(pickup: Pickup, now: number): string | undefined {
  const [today, at] = [dayOf(inFinland(now)), clock(now)];
  const last = pickup.last && dayOf(pickup.last);
  const [first, next] = [hoursOn(pickup, today, at), hoursOn(pickup, addDays(today, 1))];
  const parts: string[] = [];
  const night = hoursOn(pickup, addDays(today, -1))?.night;
  if (night && at < night) parts.push(`open now until ${night}`);
  if (first) parts.push(`today ${first.text}${first.until ? ", open now" : first.open || first.text.startsWith("closed") ? "" : ", closed for today"}`);
  if (next) parts.push(`tomorrow ${next.text}`);
  // Two closed days in a row: when is it open again?
  if (first && !first.open && next && !next.open) {
    const day = [2, 3, 4, 5, 6, 7].map((n) => addDays(today, n)).find((d) => hoursOn(pickup, d)?.open);
    if (day) parts.push(`next open ${sayDay(day)} ${hoursOn(pickup, day)!.text}`);
  }
  if (last && daysBetween(today, last) > 1 && hoursOn(pickup, last)?.open === false) parts.push(`closed on the last pickup day, ${sayDay(last)}`);
  return parts.length ? `Hours: ${parts.join("; ")}` : undefined;
}

// One parcel

/** What only the person can do, in their words. */
function toDo(p: Parcel): string[] {
  if (isDone(p) || p.status.startsWith("RETURN")) return [];
  const has = (...names: string[]) => names.some((n) => p.sub.includes(n));
  // On its way back: there's nothing left to declare or pay
  if (["DO_NOT_DECLARE", "RETURN_MISSING_CUSTOMS_DATA", "MISSING_PRODUCT_ID", "MISSING_PDDP_PAYMENT", "HOME_DELIVERY_WILL_BE_RETURNED"].includes(p.exception ?? "") || has("DO_NOT_DECLARE", "ITEM_DECLINED", "RETURNED_FROM_CUSTOMS", "RETURNED_MISSING_CUSTOMS_DATA")) return [];
  const things: string[] = [];
  const action = p.action && words.TO_DO[p.action];
  if (has("UNDECLARED") && has("NON_IOSS", "IOSS_NOT_OK") && !has("ABROAD")) things.push(words.TO_DO["CLEAR_CUSTOMS"]!);
  if (has("NON_IOSS") && has("HANDLING_FEE_NOT_PAID") && !has("ABROAD")) things.push(`${words.TO_DO["PAY_HANDLING_FEE"]!}, if Posti asks for one`);
  for (const { type, amount, unsure } of p.unpaid) things.push(`pay ${amount ? `${amount}, ` : ""}${say(words.PAYMENT, type)}${type === "COD" && p.pickup?.payThere ? " (also possible at the pickup point)" : ""}${unsure ? ", unless it's paid already: Posti didn't say" : ""}`);
  const said = (p.action === "PAY_CASH_ON_DELIVERY" && p.unpaid.some((u) => u.type === "COD")) || (p.action === "PAY_SMALL_ACCESSORIES" && p.unpaid.some((u) => u.type === "SMALL_ACCESSORIES"));
  if (action && !said && !things.some((t) => t.startsWith(action))) things.push(action);
  return things;
}

function statusLine(p: Parcel): string {
  const parts = [say(words.STATUS, p.status)!, ...(isDone(p) ? [] : p.sub.flatMap((s) => say(words.SUB_STATUS, s) ?? []))];
  return parts.join(", ");
}

/** When a span is over. Midnight ends the day before */
const lastOf = (from: string, to: string | undefined): string => (!to || (daysBetween(from, to) === 1 && timeOf(to) === "00:00") ? from : to);

/** The day of delivery as Posti gives it: confirmed, estimated or none. Never one of our own. */
function timeLine(p: Parcel, today: string): string | undefined {
  if (isReady(p) || isDone(p) || p.status.startsWith("RETURN")) return undefined;
  if (!p.time) return "Posti didn't give a delivery day";
  const { type, from, to } = p.time;
  const first = `${sayDay(from)} (${sayDistance(today, from)})`;
  const last = lastOf(from, to);
  const day = dayOf(last) === dayOf(from) ? first : `${sayDay(from)} – ${sayDay(last)}`;
  const past = daysBetween(today, last) < 0 ? ". That day has passed, and Posti hasn't given a new one" : "";
  switch (type) {
    case "CONFIRMED":
    case "SELECTED":
      return `Comes ${window(from, to, day)}: ${type === "CONFIRMED" ? "confirmed by Posti" : "the time that was chosen"}${past}`;
    case "ESTIMATED":
      return `Posti's estimate, not confirmed: ${day}${past}`;
    case "DELAYED":
      return `Late. Posti's first estimate was ${day}, and it hasn't given a new one`;
    case "ESTIMATION_OF_DELIVERY_TIME_SELECTION":
      return `A delivery time can be chosen on ${first} at the earliest. No delivery day yet`;
    default:
      return `Posti says "${type}" ${window(from, to, day)}: whether that's certain isn't known`;
  }
}
/** With the times only when they say something */
function window(from: string, to: string | undefined, day: string): string {
  if (dayOf(lastOf(from, to)) !== dayOf(from)) return day;
  const [opens, closes] = [timeOf(from), to && timeOf(to)];
  if (!opens || (opens === "00:00" && (!closes || closes === "00:00" || closes === "23:59"))) return day;
  return `${day} ${closes && closes !== opens ? `${opens}–${closes}` : `at ${opens}`}`;
}

const place = (p: Pickup): string | undefined => {
  const where = [p.name ?? (p.kind && say(words.PLACE, p.kind)), p.address].filter(Boolean).join(", ");
  return where ? capital(where) + (p.detail ? ` (${p.detail})` : "") : p.detail;
};

/** Any part can be missing: which ones Posti gives to a visitor isn't known for certain. */
function pickupLines(p: Parcel, now: number): string[] {
  const { pickup } = p;
  const where = pickup && place(pickup);
  if (!isReady(p)) return !where || isDone(p) || p.status.startsWith("RETURN") ? [] : [`${pickup.planned ? "Planned pickup point" : "Pickup point"}: ${where}`];
  const today = dayOf(inFinland(now));
  const lines: string[] = [];
  if (pickup?.last) lines.push(`Pick it up by ${sayDay(pickup.last)} (${sayDistance(today, pickup.last)})${daysBetween(today, pickup.last) < 0 ? ". That day has passed, so ask Posti whether it's still there" : ""}`);
  if (where) lines.push(`Where: ${where}`);
  const hours = pickup && hoursLine(pickup, now);
  if (hours) lines.push(hours);
  const inside = pickup && [pickup.locker && `${pickup.kind === "LOCKER_OUTDOOR" ? "keypad" : "locker"} ${pickup.locker}`, pickup.shelf && `shelf ${pickup.shelf}`, pickup.code && `code ${pickup.code} (private)`].filter(Boolean).join(", ");
  const how = [inside && `${inside}.`, pickup?.identification && say(words.IDENTIFICATION, pickup.identification)].filter(Boolean);
  if (how.length) lines.push(`Getting it: ${how.join(" ")}`);
  const missing = [!where && "pickup place", !pickup?.last && "last pickup day", !pickup?.code && "pickup code"].filter(Boolean);
  if (missing.length) lines.push(`Posti didn't give the ${missing.join(", ").replace(/, (?=[^,]*$)/, " or ")} here. The recipient can look in Posti's message about it or in the OmaPosti app`);
  return lines;
}

const eventLine = ({ at, city, text }: Event): string => `${[at && `${sayDay(at)}${timeOf(at) ? ` ${timeOf(at)}` : ""}`, city].filter(Boolean).join(", ")}${at || city ? ": " : ""}${quote(text)}`;

interface How {
  now: number;
  /** Shows all events instead of the latest */
  history?: boolean;
  /** Events since then are new to the person */
  seen?: Saved["seen"];
}

function parcelLines(p: Parcel, code: string, { now, history, seen }: How): string[] {
  const today = dayOf(inFinland(now));
  const lines: (string | undefined)[] = [];
  const things = toDo(p);
  if (things.length) lines.push(`To do: ${things.join("; ")}. Only the person can: ${pageOf(code)}`);
  const exception = !isDone(p) && p.exception && [say(words.EXCEPTION, p.exception), p.redirection && say(words.REDIRECTION, p.redirection)].filter(Boolean).join(" ");
  if (exception) lines.push(exception);
  lines.push(...pickupLines(p, now));
  lines.push(timeLine(p, today));
  const method = p.method && !p.pickup && !isDone(p) && say(words.METHOD, p.method);
  if (method) lines.push(`Goes ${method}`);
  if (!isDone(p)) lines.push(...p.restrictions.map((r) => say(words.RESTRICTION, r)!));
  if (p.title) lines.push(`Posti's name for it: ${quote(p.title)}`);
  if (p.id && p.id !== code) lines.push(`Posti's own code for it: ${p.id}`);
  if (p.packages.length > 1) lines.push(`${p.packages.length} packages`);
  const news = seen ? p.events.filter((e) => (e.at ?? "") > lastTold(seen, p)) : [];
  if (history) lines.push(p.events.length ? `Events, newest first:${p.events.slice(0, MOST_EVENTS).map((e) => `\n  ${eventLine(e)}`).join("")}${p.events.length > MOST_EVENTS ? `\n  and ${p.events.length - MOST_EVENTS} older ones` : ""}` : "Posti shows no events");
  else if (news.length > 1) lines.push(`New: ${news.slice(0, 3).map(eventLine).join("; ")}${news.length > 3 ? `; and ${news.length - 3} more` : ""}`);
  else if (p.events[0]) lines.push(`${news.length ? "New" : "Latest"}: ${eventLine(p.events[0])}`);
  if (p.odd) lines.push(`${p.odd} ${p.odd === 1 ? "thing" : "things"} in Posti's answer ${p.odd === 1 ? "wasn't" : "weren't"} understood. Posti's page shows it: ${pageOf(code)}`);
  return lines.filter((l) => l !== undefined);
}
const MOST_EVENTS = 15;

// Answers

/** The reasons that Posti's own page gives, and another carrier */
const NOT_FOUND = "Posti shows nothing for this code now. That doesn't mean there's no parcel. Often it isn't registered or handed over to Posti yet, so try again later. Or the code has a typing error, another carrier has the parcel (the shop's message says which), or it was sent more than 2.5 months ago.";

function asOf({ at }: Look, now: number): string | undefined {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return undefined;
  const when = inFinland(at);
  return `As of ${dayOf(when) === dayOf(inFinland(now)) ? "" : `${sayDay(when)} `}${clock(at)}${minutes < 60 ? `, ${minutes} min ago` : ""}`;
}

/** A long list shows this much in full. After that, each parcel gets one line, so that none is missing */
export const LIST_CHARACTERS = 8000;

/** Why some of an answer isn't from just now: each reason once, for all codes. One that isn't known at all says it itself */
export const older = (results: Result[]): string[] => [...new Set(results.flatMap((r) => (r.problem && r.look ? [`Some of this is older: ${r.problem}`] : [])))];

/** One code's part of an answer: a line with what it is, and what matters about it. */
export function block({ code, look, problem }: Result, saved: Pick<Saved, "name" | "seen"> | undefined, how: How): string {
  const title = saved?.name ? `${quote(saved.name)} (${code})` : code;
  if (!look) return `${title}: not known now. ${problem ?? ""}`.trim();
  const old = problem || !done(look) ? asOf(look, how.now) : undefined;
  const notes = [look.gone && "Posti doesn't show it any more. This is the last that was known", look.partly && "Posti left out a part of it with an error, so this may not be all", old].filter((l) => typeof l === "string");
  const list = (lines: string[]) => lines.map((l) => `\n- ${l}`).join("");
  if (!look.parcels.length) return `${title}: ${NOT_FOUND}${list(notes)}`;
  const seen = saved?.seen;
  const start = `${title}: ${seen && (seen.status !== state(look).status || look.parcels.some((p) => (p.events[0]?.at ?? "") > lastTold(seen, p))) ? "NEW. " : ""}`;
  if (look.parcels.length === 1) return `${start}${statusLine(look.parcels[0]!)}${list([...parcelLines(look.parcels[0]!, code, { ...how, seen }), ...notes])}`;
  return `${start}Posti finds ${look.found} parcels with it${look.found > look.parcels.length ? `, here are ${look.parcels.length}` : ""}.${list(notes)}${look.parcels.map((p, i) => `\n(${i + 1}) ${statusLine(p)}${list(parcelLines(p, code, { ...how, seen }))}`).join("")}`;
}

/** What needs the person first, then what's coming, then what's done. */
function need(p: Parcel): [number, string] {
  if (isReady(p)) return [0, p.pickup?.last ?? "9"];
  if (toDo(p).length) return [1, ""];
  if (isDone(p)) return [5, ""];
  if (p.exception && p.exception !== "NON_TRACKABLE_SHIPMENT") return [2, ""];
  return ["WAITING", "ORDER_RECEIVED", "RETURN_WAITING", "UNKNOWN"].includes(p.status) ? [4, ""] : [3, p.time?.from ?? "9"];
}
const byRank = (a: [number, string], b: [number, string]): number => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
/** Of two that are equal, the one with the latest event first */
export const byNeed = (a: Parcel, b: Parcel): number => byRank(need(a), need(b)) || byRank([0, b.events[0]?.at ?? ""], [0, a.events[0]?.at ?? ""]);
/** For the list: as its most urgent parcel */
export const rank = ({ look }: Result): [number, string] => look?.parcels.map(need).sort(byRank)[0] ?? [4, "9"];

/** The list, and which of them it shows in full */
export function myParcels(results: Result[], saved: Saved[], now: number): { text: string; shown: Result[] } {
  const of = (code: string) => saved.find((s) => s.code === code);
  const sorted = results.map((r) => ({ r, at: rank(r) })).sort((a, b) => byRank(a.at, b.at));
  const waiting = sorted.filter(({ at }) => at[0] < 2).length;
  // Without an answer, a parcel or a status that's understood
  const unknown = sorted.filter(({ r: { look }, at }) => at[0] >= 2 && (!look?.parcels.length || look.parcels.some((p) => p.status === "UNKNOWN" || !Object.hasOwn(words.STATUS, p.status)))).length;
  let left = LIST_CHARACTERS;
  let short = false;
  const shown: Result[] = [];
  const parts = sorted.map(({ r }, i) => {
    const whole = block(r, of(r.code), { now });
    short ||= (left -= whole.length) < 0;
    if (!short) shown.push(r);
    return short ? `${i + 1}. ${whole.split("\n")[0]!.replace(NOT_FOUND, "Posti shows nothing for this code now")}` : `\n${i + 1}. ${whole}`;
  });
  const lines = [
    `${header(now)} ${results.length} saved ${results.length === 1 ? "parcel" : "parcels"}, ${waiting || "none"} ${unknown ? "known to need" : waiting === 1 ? "needs" : "need"} the person to do something${waiting ? ", first in this list" : ""}${unknown ? `, ${unknown} not known now` : ""}.`,
    ...older(results),
    ...parts,
  ];
  if (short) lines.push("\nThe last ones are in short. posti_track shows them in full.");
  if (sorted.some(({ r }) => done(r.look))) lines.push(`\nDelivered ones leave this list after ${LEAVES.done} days.`);
  return { text: lines.join("\n"), shown };
}
