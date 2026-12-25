/**
 * One parcel, out of whatever Posti answered. Nothing here fails: a part that is
 * missing is left out, and one that isn't understood is counted.
 */
import { finnish } from "../when.js";
import { isObject, type Json } from "./client.js";
import * as words from "./words.js";

export interface Hours {
  closed: boolean;
  allDay: boolean;
  /** "07:00" */
  opens?: string;
  closes?: string;
  /** Posti's name for a day of the week; none in an exception */
  day?: string;
  from?: string;
  through?: string;
}
export interface Pickup {
  kind?: string;
  /** Chosen, but the parcel isn't there yet, and it can change */
  planned: boolean;
  name?: string;
  address?: string;
  detail?: string;
  last?: string;
  payThere: boolean;
  code?: string;
  locker?: string;
  shelf?: string;
  identification?: string;
  hours: Hours[];
  exceptions: Hours[];
}
export interface Event {
  at?: string;
  city?: string;
  text: string;
}
/** Times are as in when.ts: "2026-12-23 17:05:00" in Finland, or only a day */
export interface Parcel {
  id?: string;
  /** What Posti or the sender calls it */
  title?: string;
  status: string;
  sub: string[];
  exception?: string;
  redirection?: string;
  method?: string;
  restrictions: string[];
  time?: { type: string; from: string; to?: string };
  pickup?: Pickup;
  /** `unsure`: Posti didn't say whether it's paid */
  unpaid: { type: string; amount?: string; unsure?: boolean }[];
  action?: string;
  /** Newest first */
  events: Event[];
  packages: string[];
  /** How many things in the answer weren't understood */
  odd: number;
}

const FINAL = new Set(["DELIVERED", "RETURN_DELIVERED"]);
/** Nothing will happen to it any more */
export const isDone = (parcel: Parcel): boolean => FINAL.has(parcel.status);
export const isReady = (parcel: Parcel): boolean => parcel.status === "READY_FOR_PICKUP";

/** Leaves out what's undefined, so that what's saved stays small. */
const only = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;

class Reader {
  odd = 0;

  /** Someone else's text, on one line and not too long */
  text(value: unknown, most = 100): string | undefined {
    if (value === null || value === undefined) return undefined;
    if (typeof value !== "string" && typeof value !== "number") return void this.odd++;
    const line = String(value).replace(/[\p{C}\s]+/gu, " ").trim();
    return line.length > most ? `${line.slice(0, most - 1)}…` : line || undefined;
  }
  /** One of Posti's own names. One that isn't known is kept as it is, and counted */
  name(value: unknown, known: Record<string, string | null>): string | undefined {
    const name = this.text(value, 50);
    if (name !== undefined && !Object.hasOwn(known, name)) this.odd++;
    return name;
  }
  time(value: unknown): string | undefined {
    if (value === null || value === undefined) return undefined;
    const time = finnish(value);
    if (time === undefined) this.odd++;
    return time;
  }
  object(value: unknown): Json {
    if (value === null || value === undefined) return {};
    if (isObject(value)) return value;
    this.odd++;
    return {};
  }
  list(value: unknown): unknown[] {
    if (value === null || value === undefined) return [];
    if (Array.isArray(value)) return value.slice(0, 100);
    this.odd++;
    return [];
  }

  hours(value: unknown): Hours[] {
    return this.list(value).flatMap((one) => {
      const h = this.object(one);
      const [opens, closes] = [h["opens"], h["closes"]].map((t) => /^([01]\d|2[0-4]):?([0-5]\d)/.exec(typeof t === "string" ? t : "")?.slice(1, 3).join(":"));
      const hours: Hours = { closed: h["closed"] === true, allDay: h["open24h"] === true, opens, closes, day: this.text(h["dayOfWeek"], 20), from: this.time(h["validFrom"])?.slice(0, 10), through: this.time(h["validThrough"])?.slice(0, 10) };
      if (hours.closed || hours.allDay || (opens && closes)) return [only(hours)];
      this.odd++;
      return [];
    });
  }
}

export function readParcel(hit: Json): Parcel {
  const read = new Reader();
  const status = read.object(hit["status"]);
  const delivery = read.object(hit["delivery"]);
  const time = read.object(delivery["time"]);
  const from = read.time(time["timestamp"]);
  const events = read
    .list(hit["events"])
    .map((one) => {
      const e = read.object(one);
      const said = [read.text(e["eventDescription"], 200), read.text(e["reasonDescription"], 200)].filter((t) => t !== undefined);
      return only<Event>({ at: read.time(e["timestamp"]), city: read.text(e["city"], 60), text: said.join(" ") });
    })
    .filter((e) => e.text)
    // Events at the same time stay in Posti's order
    .sort((a, b) => ((a.at ?? "") < (b.at ?? "") ? 1 : (a.at ?? "") > (b.at ?? "") ? -1 : 0));
  const parcel: Parcel = {
    id: read.text(hit["displayId"], 40),
    title: read.text(hit["displayName"], 60),
    status: read.name(status["main"], words.STATUS) ?? "UNKNOWN",
    sub: read.list(status["subStatus"]).flatMap((s) => read.name(s, words.SUB_STATUS) ?? []),
    exception: read.name(status["exception"], words.EXCEPTION),
    redirection: read.name(status["redirectionReason"], words.REDIRECTION),
    method: read.name(delivery["method"], words.METHOD),
    restrictions: read.list(delivery["restrictions"]).flatMap((r) => read.name(r, words.RESTRICTION) ?? []),
    time: from === undefined ? undefined : only({ type: read.name(time["type"], words.TIME_TYPE) ?? "UNKNOWN", from, to: read.time(time["timestampLatest"]) }),
    pickup: isObject(hit["pickupPoint"]) ? readPickup(hit["pickupPoint"], read) : undefined,
    unpaid: read.list(hit["payments"]).flatMap((one) => {
      const p = read.object(one);
      if (p["paid"] === true) return [];
      const amount = p["amount"] === null || p["amount"] === "" ? NaN : Number(p["amount"]);
      return [only({ type: read.name(p["type"], words.PAYMENT) ?? "UNKNOWN", amount: Number.isFinite(amount) ? `${amount.toFixed(2)} ${read.text(p["currency"], 5) ?? ""}`.trim() : undefined, unsure: p["paid"] === false ? undefined : true })];
    }),
    action: read.name(read.object(hit["callToAction"])["type"], words.TO_DO),
    events,
    packages: read.list(hit["packages"]).flatMap((one) => read.text(read.object(one)["trackingNumber"], 40) ?? []),
    odd: 0,
  };
  return only({ ...parcel, odd: read.odd });
}

function readPickup(p: Json, read: Reader): Pickup {
  const details = read.object(p["pickupDetails"]);
  const address = read.object(p["address"]);
  const town = [read.text(address["postcode"], 10), read.text(address["city"], 60)].filter(Boolean).join(" ");
  return only({
    kind: read.name(p["type"], words.PLACE),
    planned: read.name(p["status"], words.PLACE_STATUS) === "PLANNED",
    name: read.text(address["publicName"]),
    address: [read.text(address["streetAddress"]), town].filter(Boolean).join(", ") || undefined,
    detail: read.text(address["specificLocation"]),
    last: read.time(p["lastCollectionDate"]),
    payThere: p["codPayableOnLocation"] === true,
    code: read.text(details["pinCode"], 20),
    // Posti's page shows only what's before the slash
    locker: read.text(details["lockerId"], 20)?.split("/")[0] || undefined,
    shelf: read.text(details["shelfId"], 20),
    identification: read.name(details["identification"], words.IDENTIFICATION),
    hours: read.hours(p["openingHours"]),
    exceptions: read.hours(p["exceptions"]),
  });
}
