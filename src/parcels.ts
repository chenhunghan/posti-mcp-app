/** The person's own list, and looking codes up. Posti is asked only while someone is waiting for the answer. */
import type { Kept } from "./kept.js";
import { isObject, type Posti, Unexpected, Withheld } from "./posti/client.js";
import { isDone, type Parcel, readParcel } from "./posti/parcel.js";
import { byNeed } from "./report.js";
import { Tell } from "./tell.js";
import { daysBetween, inFinland } from "./when.js";

/** An answer is used again for this long */
export const FRESH_MS = 5 * 60_000;
export const MOST_SAVED = 20;
/** Days until a parcel leaves the list by itself: after it was delivered, and when nothing is heard of it */
export const LEAVES = { done: 14, silent: 90 };
/** After so many problems in a row of questions, Posti isn't asked about the rest. More than one, so that a single parcel can't keep the others from being seen */
const MOST_PROBLEMS = 2;
/** A code that isn't the parcel's own can find several */
const MOST_FOUND = 3;

/** What Posti said about a code, and when */
export interface Look {
  at: number;
  parcels: Parcel[];
  found: number;
  /** What needs the person was put first before the rest was left out. 0.2.0 didn't do that */
  sorted?: boolean;
  /** Posti left something out, with an error */
  partly?: boolean;
  /** Posti doesn't show it any more: the rest is the last that was known */
  gone?: boolean;
}
interface Seen {
  at: number;
  status?: string;
  event?: string;
  /** The last event of each parcel that was ever shown, by its code. 0.2.0 kept only the last of all */
  events?: [id: string, at: string][];
}
export interface Saved {
  code: string;
  name?: string;
  added: number;
  look?: Look;
  /** What the person was last told */
  seen?: Seen;
}
export interface Result {
  code: string;
  look?: Look;
  /** Why Posti wasn't asked now, or didn't answer. Then `look` is an older one, if there is one */
  problem?: string;
}

export class Parcels {
  /** Codes that aren't saved stay in memory only, and saved ones in the list only, so that a reset deletes them here too */
  private recent = new Map<string, Look>();

  constructor(
    private kept: Kept,
    private posti: Posti,
    /** Waits until nothing else here asks Posti for anything, runs, and lets go */
    private alone: <T>(run: () => Promise<T>) => Promise<T>,
  ) {}

  now = (): number => this.kept.now();

  /** The saved ones. Those whose time is over are deleted. */
  saved(): Saved[] {
    const good = this.current();
    if (good.length < this.all().length) this.change((list) => list);
    return good;
  }
  private all = (): Saved[] => this.kept.get<Saved[]>("parcels") ?? [];
  private current(): Saved[] {
    return this.all().filter(({ look, added }) => {
      // Only an answer can say that there's no news
      if (!look) return true;
      // Without an event, what's known is when Posti last showed it. A delivered one isn't asked about again, so for that it's when it was first seen as delivered
      const last = look.parcels.map((p) => p.events[0]?.at ?? (look.gone ? "" : inFinland(look.at))).sort().at(-1) ?? "";
      const from = last > inFinland(added) ? last : inFinland(added);
      return done(look) ? daysBetween(from, inFinland(this.now())) <= LEAVES.done : daysBetween(from, inFinland(look.at)) <= LEAVES.silent;
    });
  }
  /** Changes the list as it is now, which another assistant may have changed meanwhile. */
  private change(how: (list: Saved[]) => Saved[]): void {
    this.kept.whole(() => this.kept.put("parcels", how(this.current())));
  }
  private update(code: string, how: (one: Saved) => Partial<Saved>): void {
    this.change((list) => list.map((one) => (one.code === code ? { ...one, ...how(one) } : one)));
  }

  /** What's known about a code, and whether that's good enough not to ask. What was heard before it was saved goes into the list, so that it's followed from then on. */
  private known(code: string): { look?: Look; saved: boolean; good: boolean } {
    const recent = this.recent.get(code);
    const older = (one: Saved) => one.code === code && recent !== undefined && (one.look?.at ?? 0) < recent.at;
    if (this.saved().some(older)) this.change((list) => list.map((one) => (older(one) ? { ...one, look: recent } : one)));
    const saved = this.saved().find((s) => s.code === code);
    if (saved) this.recent.delete(code);
    const look = saved ? saved.look : recent;
    return { look, saved: saved !== undefined, good: look !== undefined && (this.now() - look.at < FRESH_MS || (saved !== undefined && done(look))) };
  }
  private unasked(code: string, problem: string): Result {
    const { look, good } = this.known(code);
    return { code, ...(look && { look }), ...(!good && { problem }) };
  }

  /** What Posti says about each code, in the same order. */
  async look(codes: string[]): Promise<Result[]> {
    const ask = async () => {
      const results: Result[] = [];
      let problem = "";
      let problems = 0;
      for (const code of codes) {
        const { look: known, saved, good } = this.known(code);
        if (good || problems >= MOST_PROBLEMS) {
          results.push(this.unasked(code, problem));
          continue;
        }
        try {
          results.push({ code, look: await this.ask(code, saved ? known : undefined) });
          problems = 0;
        } catch (err) {
          if (!(err instanceof Tell)) throw err;
          problem = err.message;
          problems = err instanceof Withheld || (err instanceof Unexpected && err.forCode) ? 0 : problems + 1;
          results.push(this.unasked(code, problem));
        }
      }
      return results;
    };
    try {
      return await this.alone(ask);
    } catch (err) {
      // It didn't get its turn
      if (!(err instanceof Tell)) throw err;
      return codes.map((code) => this.unasked(code, err.message));
    }
  }

  private async ask(code: string, before: Look | undefined): Promise<Look> {
    const { hits, refused } = await this.posti.search(code);
    const exact = hits.filter((h) => h["displayId"] === code || (Array.isArray(h["packages"]) && h["packages"].some((p) => isObject(p) && p["trackingNumber"] === code)));
    const right = exact.length ? exact : hits;
    const at = this.now();
    const look: Look = right.length || !before?.parcels.length ? { at, parcels: right.map(readParcel).sort(byNeed).slice(0, MOST_FOUND), found: right.length, ...(right.length > MOST_FOUND && { sorted: true }), ...(refused.length && { partly: true }) } : { ...before, at, gone: true };
    for (const [old, { at: then }] of this.recent) if (at - then > FRESH_MS) this.recent.delete(old);
    if (this.saved().some((s) => s.code === code)) this.update(code, () => ({ look }));
    else this.recent.set(code, look);
    return look;
  }

  /** Saves a code, or gives a saved one another name. True when it's new. */
  save(code: string, name?: string): boolean {
    let isNew = false;
    this.change((list) => {
      if (list.some((s) => s.code === code)) return list.map((s) => (s.code === code ? { ...s, ...(name && { name }), added: this.now() } : s));
      if (list.length >= MOST_SAVED) throw new Tell(`The list is full: ${MOST_SAVED} parcels. Nothing was saved. Remove one with posti_remove_parcel first. posti_track looks a code up without saving it.`);
      isNew = true;
      return [...list, { code, ...(name && { name }), added: this.now() }];
    });
    return isNew;
  }
  /** Notes what the person was shown, so that the next answer can say what's new. */
  told(results: Result[]): void {
    this.change((list) =>
      list.map((s) => {
        const shown = results.find((r) => r.code === s.code);
        return shown ? { ...s, seen: { at: this.now(), ...state(shown.look), events: toldNow(s.seen, shown.look) } } : s;
      }),
    );
  }
  remove(code: string): void {
    this.change((list) => list.filter((s) => s.code !== code));
  }
}

/** The status of each parcel, and the last event of any */
export const state = (look: Look | undefined): { status?: string; event?: string } => ({
  status: look?.parcels.map((p) => p.status).sort().join() || undefined,
  event: look?.parcels.flatMap((p) => p.events[0]?.at ?? []).sort().at(-1),
});

const idOf = (p: Parcel): string => p.id ?? p.packages[0] ?? "";
/** Also those that were shown before and aren't now. The latest counts: Posti can leave an event out for a while, and several can have no code */
function toldNow(before: Seen | undefined, look: Look | undefined): Seen["events"] {
  const now = (look?.parcels ?? []).map((p): [string, string] => [idOf(p), p.events[0]?.at ?? ""]);
  return [...new Map([...(before?.events ?? []), ...now].sort(([, a], [, b]) => (a < b ? -1 : a > b ? 1 : 0)))];
}
/** The last event of a parcel that the person was told: none when it's shown for the first time */
export const lastTold = (seen: Seen, p: Parcel): string => (seen.events ? seen.events.find(([id]) => id === idOf(p))?.[1] : seen.event) ?? "";

/** All that a code finds is delivered. Of more than are kept only sorted ones tell that: delivered ones come last */
export const done = (look: Look | undefined): boolean => Boolean(look?.parcels.length) && look!.parcels.every(isDone) && (look!.sorted || look!.found <= MOST_FOUND);
