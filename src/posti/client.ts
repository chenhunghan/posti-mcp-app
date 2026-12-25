/**
 * Everything this program asks of Posti: the same two requests that Posti's
 * public tracking page makes for a visitor without an account. One gives a pass
 * that is good for an hour, the other searches for a tracking code. It isn't a
 * documented interface and can change.
 */
import packageJson from "../../package.json" with { type: "json" };
import type { Kept } from "../kept.js";
import { Tell } from "../tell.js";
import { clockAndDay } from "../when.js";
import { type Answer, NoAnswer, type Send } from "./send.js";

export const PASS_URL = "https://auth-service.posti.fi/api/v1/anonymous_token";
export const SEARCH_URL = "https://graphql.posti.fi/graphql";
/** Says who really asks: never a browser's, nor Posti's own app's */
export const USER_AGENT = `${packageJson.name}/${packageJson.version} (self-hosted parcel tracker)`;

const MINUTE = 60_000;
/** A pass is given up this long before it ends */
const MARGIN_MS = 2 * MINUTE;
/** How long Posti is left alone after a no, unless it asks for longer */
const PAUSE_MS = { 403: 60 * MINUTE, 429: 15 * MINUTE } as Record<number, number>;
const LONGEST_PAUSE_MS = 24 * 60 * MINUTE;
/** A person's list fits in a minute */
export const MOST_SEARCHES = { minute: 20, day: 400 };

/** Only what the answers need. Nothing about who gets the parcel or where they live */
export const FIELDS = `displayId displayName
delivery { method restrictions time { type timestamp timestampLatest } }
pickupPoint { type status lastCollectionDate codPayableOnLocation
  pickupDetails { identification pinCode lockerId shelfId }
  address { streetAddress specificLocation postcode city publicName }
  openingHours { closed open24h opens closes dayOfWeek validFrom validThrough }
  exceptions { closed open24h opens closes validFrom validThrough } }
payments { type amount currency paid }
status { main subStatus exception redirectionReason }
callToAction { type }
events { city eventDescription reasonDescription timestamp }
packages { trackingNumber }`;

const search = (fields: string): string => `query SearchShipments($page: Int!, $pageSize: Int!, $type: ConsumerSearchTypeFilter!, $searchTerms: [String!]!, $role: ConsumerUserRoleFilter, $locale: String) {
  consumerSearchShipments(page: $page, pageSize: $pageSize, type: $type, searchTerms: $searchTerms, role: $role, locale: $locale) {
    hits { ${fields} }
  }
}`;

export type Json = Record<string, unknown>;
export const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

export interface Hits {
  hits: Json[];
  /** Names of the fields that came back with an error instead */
  refused: string[];
}

interface Pass {
  id: string;
  role: string;
}

/** Posti's answer wasn't what this program knows. `got` holds only kinds of things, never what they say. */
export class Unexpected extends Tell {
  constructor(
    readonly got: string,
    /** It came for a code. Another one's can be right */
    readonly forCode: boolean,
  ) {
    super(`Posti answered in a way this program doesn't understand (${got}). Its tracking page may have changed. Nothing was guessed. The person can look at Posti's own page.`);
  }
}

/** Posti has something for this code and doesn't show it. That says nothing about other codes. */
export class Withheld extends Tell {
  constructor() {
    super("Posti's answer about this code has an error instead of a parcel. There can still be one. Posti's own page or the OmaPosti app may show it.");
  }
}

export interface Options {
  /** Hears each answer, for the probe */
  heard?: (what: "pass" | "search", answer: Answer) => void;
}

export class Posti {
  constructor(
    private kept: Kept,
    private send: Send,
    private options: Options = {},
  ) {}

  /** Why nothing is asked of Posti now, if so. */
  paused(): string | undefined {
    const until = this.kept.get<number>("paused");
    return until === undefined ? undefined : `Posti turned this program's requests away, so it leaves Posti alone until ${clockAndDay(until, this.kept.now())}, Finnish time. Asking again before that doesn't help. Posti's own page may still work.`;
  }

  /**
   * The parcels that a code finds. Posti's page says to search for one code at a
   * time, so this does. The caller makes sure that there's only one search at a
   * time, so a pass is never renewed twice at once.
   */
  async search(code: string, { fields = FIELDS, locale = "en" }: { fields?: string; locale?: string } = {}): Promise<Hits> {
    const paused = this.paused();
    if (paused) throw new Tell(paused);
    const allowed = this.kept.allow({ what: "searches", most: MOST_SEARCHES.minute, ms: MINUTE }, { what: "searches today", most: MOST_SEARCHES.day, ms: 1440 * MINUTE });
    if (!allowed.ok) throw new Tell(`This program asks Posti about ${MOST_SEARCHES.minute} codes a minute and ${MOST_SEARCHES.day} a day at most. It can go on ${allowed.waitMs > 90_000 ? `after ${clockAndDay(this.kept.now() + allowed.waitMs, this.kept.now())}, Finnish time` : `in ${Math.ceil(allowed.waitMs / 1000)} seconds`}.`);

    const body = JSON.stringify({ operationName: "SearchShipments", query: search(fields), variables: { page: 1, pageSize: 20, type: "PUBLIC_SHIPMENTS", searchTerms: [code], role: null, locale } });
    const ask = async () => {
      const pass = this.kept.get<Pass>("pass") ?? (await this.newPass());
      return this.ask("search", SEARCH_URL, { "Content-Type": "application/json", authorization: pass.role, "x-posti-token": `Bearer ${pass.id}` }, body);
    };
    let answer = await ask();
    // The pass ended early. A second one is asked for once, never more
    if (answer.status === 401) {
      this.kept.remove("pass");
      answer = await ask();
      if (answer.status === 401) this.refuse(403, answer);
    }
    return hitsOf(json(answer, "the search", true));
  }

  private async newPass(): Promise<Pass> {
    const found = json(await this.ask("pass", PASS_URL, {}), "a visitor's pass", false);
    const roles = isObject(found) && Array.isArray(found["role_tokens"]) ? found["role_tokens"].filter(isObject) : [];
    const role = (roles.find((r) => r["type"] === "anonymous") ?? roles[0])?.["token"];
    const id = isObject(found) ? found["id_token"] : undefined;
    if (typeof role !== "string" || typeof id !== "string") throw new Unexpected("no visitor's pass", false);
    const pass = { id, role };
    this.kept.put("pass", pass, Math.max(0, Math.min(endOf(id), endOf(role)) - MARGIN_MS - this.kept.now()));
    return pass;
  }

  private async ask(what: "pass" | "search", url: string, headers: Record<string, string>, body?: string): Promise<Answer> {
    let answer: Answer;
    try {
      answer = await this.send(url, { ...headers, Accept: "application/json", "User-Agent": USER_AGENT }, body);
    } catch (err) {
      if (err instanceof NoAnswer) throw new Tell("Posti didn't answer. Check the internet connection, and try again in a few minutes.");
      throw err;
    }
    this.options.heard?.(what, answer);
    if (answer.status === 403 || answer.status === 429) this.refuse(answer.status, answer);
    return answer;
  }

  private refuse(status: number, { headers }: Answer): never {
    const now = this.kept.now();
    const after = headers["retry-after"];
    const asked = !after ? 0 : /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - now || 0;
    const ms = Math.min(Math.max(asked, PAUSE_MS[status] ?? 0), LONGEST_PAUSE_MS);
    this.kept.put("paused", now + ms, ms);
    throw new Tell(this.paused());
  }
}

function json({ status, body }: Answer, what: string, forCode: boolean): unknown {
  if (status >= 500) throw new Tell(`Posti's tracking has a problem (status ${status}). Try again later.`);
  if (status !== 200 && status !== 201) throw new Unexpected(`status ${status} for ${what}`, forCode);
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new Unexpected(`no JSON for ${what}`, forCode);
  }
}

/** A part that Posti refuses comes back empty, with an error that names it. Neither no list nor an empty one with an error is "nothing found". */
function hitsOf(answer: unknown): Hits {
  const found = isObject(answer) && isObject(answer["data"]) ? answer["data"]["consumerSearchShipments"] : undefined;
  if (!isObject(found) || !Array.isArray(found["hits"])) throw new Unexpected("no list of parcels", true);
  const errors = isObject(answer) && Array.isArray(answer["errors"]) ? answer["errors"].filter(isObject) : [];
  const hits = found["hits"].filter(isObject);
  if (!hits.length && (errors.length || found["hits"].length)) throw new Withheld();
  const names = errors.map((e) => (Array.isArray(e["path"]) ? e["path"].filter((p) => typeof p === "string" && /^[A-Za-z]{2,40}$/.test(p)).at(-1) : undefined) ?? "something");
  return { hits, refused: [...new Set(names as string[])] };
}

/** When a pass ends, as it says itself; 0 when it doesn't say */
export function endOf(token: string): number {
  try {
    const { exp } = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { exp?: unknown };
    return typeof exp === "number" ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}
