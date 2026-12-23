/**
 * Finds out what nobody knows yet: what Posti tells a visitor about a real
 * parcel. A person runs it once with a code of their own. It prints which
 * fields are filled and what kind of thing is in them, never what they say:
 * only yes and no, Posti's own names for kinds of things, and how a date is
 * written. It saves nothing.
 */
import { isObject, type Json, type Options, Posti, SEARCH_URL, Unexpected } from "./posti/client.js";
import type { Kept } from "./kept.js";
import type { Send } from "./posti/send.js";
import { KNOWN_NAMES } from "./posti/words.js";
import { Tell } from "./tell.js";
import { finnish, timeOf } from "./when.js";

/** All that Posti's own page asks about a parcel */
const EVERYTHING = `shipmentId shipmentType userRole displayId displayName references { type reference }
delivery { method restrictions signatureRequired result information { arrivalAnnouncement } time { type timestamp timestampLatest } destination { name street postcode city } }
pickupPoint { type lastCollectionDate codPayableOnLocation status pupCode pickupDetails { identification pickupMethod pinCode lockerId shelfId itemId }
  address { streetAddress specificLocation postcode city publicName }
  openingHours { closed open24h opens closes dayOfWeek validFrom validThrough } exceptions { closed open24h opens closes validFrom validThrough } }
dropOffPoint { type pupCode address { streetAddress specificLocation postcode city publicName }
  openingHours { closed open24h opens closes dayOfWeek validFrom validThrough } exceptions { closed open24h opens closes validFrom validThrough }
  sendingDetails { method pinCode lockerId errandCode reservationExpiration { earliest latest } } }
payments { type amount currency paid }
status { account activeServices { type } main subStatus exception redirectionReason }
callToAction { type url actionTarget } additionalActions { type url actionTarget }
measurements { size weight { unit value } height { unit value } width { unit value } length { unit value } volume { unit value } packageQuantity { unit value } loadingMeters { unit value } freightWeight { unit value } }
events { city eventDescription reasonDescription timestamp }
packages { trackingNumber events { city eventDescription reasonDescription timestamp } }`;

/** Fields that hold one of Posti's own names for a kind of thing */
const NAMES = new Set("shipmentType userRole type method restrictions result arrivalAnnouncement status identification pickupMethod dayOfWeek currency account main subStatus exception redirectionReason actionTarget size unit".split(" "));
/** Fields that hold a day or a time */
const TIMES = new Set("timestamp timestampLatest lastCollectionDate opens closes validFrom validThrough earliest latest".split(" "));
const CODES = new Set(["shipmentId", "displayId", "trackingNumber"]);

/** What a value is, never what it says. */
function kind(field: string, value: unknown, code: string): string {
  if (typeof value === "boolean") return `yes/no: ${value ? "yes" : "no"}`;
  if (typeof value === "number") return `number ${Number.isInteger(value) ? "without" : "with"} decimals`;
  if (typeof value !== "string") return typeof value;
  if (!value.trim()) return "empty text";
  if (field === "unit" && KNOWN_NAMES.has(value.toUpperCase())) return value;
  if (NAMES.has(field)) return KNOWN_NAMES.has(value) ? value : /^[A-Z]{3,}(_[A-Z]{2,})+$/.test(value) ? `${value} (a new name)` : "a text that isn't a known name";
  if (TIMES.has(field)) return timeKind(value);
  if (CODES.has(field)) return value === code ? "text: the code" : value.replace(/\s/g, "").toUpperCase() === code ? "text: the code, written in another way" : "text: another code";
  if (field === "url") return URL.canParse(value) ? `address at ${/(^|\.)(posti|tulli)\.fi$/.exec(new URL(value).hostname) ? new URL(value).hostname : "another site"}${value.toUpperCase().includes(code) ? ", with the code in it" : ""}` : "text that isn't a whole address";
  if (field === "value" || field === "amount") return /^\d+$/.test(value) ? "text: a whole number" : /^\d+\.\d+$/.test(value) ? "text: a number with a point" : "text";
  return "text";
}

/** How it's written, and for a moment whether it's midnight in Finland, which would mean a whole day */
function timeKind(value: string): string {
  const shape = /^[\dTZ:.,+\- ]+$/.test(value) ? value.replace(/\d/g, "9") : "a text that isn't a time";
  const time = timeOf(finnish(value) ?? "");
  const special = time === "00:00" ? ", midnight in Finland" : time === "23:59" ? ", the end of a day in Finland" : /T00:00(:00(\.0+)?)?(Z|\+00:00)$/.test(value) ? ", midnight in UTC" : "";
  return `${shape}${special}`;
}

/** Each field once, with the kinds of values it had, however many parcels, events or days there are. */
export function shapeOf(value: unknown, code: string): string[] {
  const found = new Map<string, Map<string, number>>();
  const note = (path: string, what: string) => {
    const kinds = found.get(path) ?? new Map<string, number>();
    found.set(path, kinds.set(what, (kinds.get(what) ?? 0) + 1));
  };
  const walk = (at: unknown, path: string, field: string): void => {
    if (at === null || at === undefined) note(path, "nothing");
    else if (Array.isArray(at)) {
      note(`${path}[]`, `list of ${at.length}`);
      for (const one of at) walk(one, `${path}[]`, field);
    } else if (isObject(at)) {
      for (const [key, v] of Object.entries(at)) if (key !== "__typename") walk(v, path ? `${path}.${/^\w{1,40}$/.test(key) ? key : "?"}` : key, key);
    } else note(path, kind(field, at, code));
  };
  walk(value, "", "");
  return [...found].map(([path, kinds]) => `  ${path}: ${[...kinds].map(([what, n]) => (n > 1 ? `${what} (${n}×)` : what)).join("; ")}`);
}

/** Every text and number that Posti gave, except for the names that may be printed: a last check that none of them gets out. */
function secrets(value: unknown, field = "", found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const one of value) secrets(one, field, found);
  else if (isObject(value)) for (const [key, v] of Object.entries(value)) secrets(v, key, found);
  else if ((typeof value === "string" || typeof value === "number") && !NAMES.has(field) && String(value).trim().length > 3) found.add(String(value).trim().toLowerCase());
  return found;
}

const eventsOf = (hits: Json[]): Json[] => hits.flatMap((h) => (Array.isArray(h["events"]) ? h["events"].filter(isObject) : []));
const yes = (is: boolean): string => (is ? "yes" : "no");

/** True when it learned what it could. */
export async function probe(code: string, kept: Kept, send: Send, say: (line: string) => void): Promise<boolean> {
  const hidden = new Set([code.toLowerCase()]);
  const print = (line: string): void => {
    const low = line.toLowerCase();
    say([...hidden].some((text) => low.includes(text)) ? `${line.slice(0, line.indexOf(":") + 1) || "  "} (left out: it would show something of yours)` : line);
  };
  let requests = 0;
  const heard: Options["heard"] = (what, { status, headers, body }) => {
    requests++;
    const limits = Object.entries(headers).filter(([name, value]) => /limit|retry|quota/.test(name) && /^[\d;=, w]{1,40}$/.test(value));
    print(`\n[${what === "pass" ? "a visitor's pass" : "search"}] status ${status}, ${/json/i.test(headers["content-type"] ?? "") ? "JSON" : "not JSON"}${limits.map(([name, value]) => `, ${name} ${value}`).join("")}`);
    try {
      const answer = JSON.parse(body) as unknown;
      if (what === "search") for (const text of secrets(isObject(answer) ? answer["data"] : undefined)) hidden.add(text);
      const errors = isObject(answer) && Array.isArray(answer["errors"]) ? answer["errors"].filter(isObject) : [];
      for (const e of errors) print(`  error of the kind ${/^[A-Za-z:_ ]{1,60}$/.test(String(e["errorType"])) ? String(e["errorType"]) : "?"} at ${Array.isArray(e["path"]) ? e["path"].filter((p) => typeof p === "string" && /^\w{1,40}$/.test(p)).join(".") : "no field"}`);
    } catch {
      // Said by whoever needed it
    }
  };
  const posti = new Posti(kept, send, { heard });
  let fine = true;
  const step = async (what: string, terms: string[], options: Parameters<Posti["search"]>[1]): Promise<Json[] | undefined> => {
    if (posti.paused()) return undefined;
    try {
      const { hits, refused } = await posti.search(terms, options);
      print(`=> ${what}: ${hits.length} found${refused.length ? `, without ${refused.join(", ")}` : ""}`);
      return hits;
    } catch (err) {
      fine = false;
      print(`=> ${what}: ${err instanceof Unexpected ? `not understood: ${err.got}` : posti.paused() ? "Posti turned it away" : err instanceof Tell ? "no answer, or a problem at Posti" : "a fault in this program"}`);
      return undefined;
    }
  };

  print("This asks Posti five things or so, and changes nothing.");
  print("It prints which fields are filled and what kind of thing is in them.");
  print("Not your code, names, addresses, pickup codes or what the events say.");
  print(`Your code has ${code.replace(/\d/g, "").length} letters and ${code.replace(/\D/g, "").length} digits${/^[A-Z]+\d+$/.test(code) ? ", the letters first" : ""}.`);

  const all = await step("all fields, in English", [code], { fields: EVERYTHING, locale: "en" });
  for (const [i, hit] of (all ?? []).entries()) {
    if (all!.length > 1) print(` Parcel ${i + 1}:`);
    for (const line of shapeOf(hit, code)) print(line);
  }
  if (all?.length) {
    const events = eventsOf(all);
    const times = events.map((e) => Date.parse(String(e["timestamp"])));
    const [up, down] = [times.every((t, i) => !i || t >= times[i - 1]!), times.every((t, i) => !i || t <= times[i - 1]!)];
    print(`=> order of the events: ${times.length < 2 ? "too few to tell" : up ? "oldest first" : down ? "newest first" : "mixed"}`);
    print(`=> events that have their city in the text too: ${events.filter((e) => typeof e["city"] === "string" && e["city"] && String(e["eventDescription"]).toLowerCase().includes(e["city"].toLowerCase())).length} of ${events.length}`);

    for (const locale of ["fi", "sv"]) {
      const other = eventsOf((await step(`the events with locale "${locale}"`, [code], { fields: "events { city eventDescription reasonDescription timestamp }", locale })) ?? []);
      const differ = other.filter((e, i) => e["eventDescription"] !== events[i]?.["eventDescription"]).length;
      if (other.length) print(`=> the locale matters: ${yes(differ > 0)} (${differ} of ${other.length} texts differ from the English ones)`);
    }
    const madeUp = "JJFI00000000000000000";
    const two = await step("the real code and a made-up one in one search", [code, madeUp], undefined);
    if (two) print(`=> several codes in one search work: ${two.some((h) => h["displayId"] === all[0]?.["displayId"]) ? "yes, the real one was found" : "no"}. This search used only the fields that the server needs.`);
  } else if (all) print("Posti knows no parcel with this code. Try one that is on its way or came in the last two months.");

  if (posti.paused()) print("\nPosti turned a request away, so this stopped.");
  print(`\nRequests: ${requests}, to ${new URL(SEARCH_URL).hostname} and for a pass. You can show all of the text above to someone who helps.`);
  return fine && Boolean(all?.length);
}
