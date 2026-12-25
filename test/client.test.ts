import { describe, expect, test } from "vitest";
import { send } from "../src/local/send.js";
import { MOST_SEARCHES, Posti, USER_AGENT } from "../src/posti/client.js";
import { MOST_BYTES } from "../src/posti/send.js";
import { inLocker, LOCKER } from "./emulator/parcels.js";
import { fakePosti, memory } from "./support/setup.js";

const MINUTE = 60_000;
async function visitor() {
  const clock = { now: Date.parse("2026-12-23T15:05:00Z") };
  const fake = (await fakePosti()).add(LOCKER, inLocker());
  fake.now = () => clock.now;
  const kept = memory(() => clock.now);
  return { clock, fake, kept, posti: new Posti(kept, send), again: () => new Posti(kept, send) };
}

describe("asking Posti", () => {
  test("says who it is, asks for no one's name or address, and claims no other origin", async () => {
    const { fake, posti } = await visitor();
    expect((await posti.search(LOCKER)).hits).toHaveLength(1);
    expect(fake.heard.map((h) => `${h.method} ${h.host}${h.path}`)).toEqual(["POST auth-service.posti.fi/api/v1/anonymous_token", "POST graphql.posti.fi/graphql"]);
    for (const { headers } of fake.heard) {
      expect(headers["user-agent"]).toBe(USER_AGENT);
      expect(USER_AGENT).toMatch(/^posti-mcp-app\/\d+\.\d+\.\d+ \(self-hosted parcel tracker\)$/);
      for (const name of ["origin", "referer", "cookie"]) expect(headers).not.toHaveProperty(name);
    }
    expect(fake.searches[0]!.variables).toEqual({ page: 1, pageSize: 20, type: "PUBLIC_SHIPMENTS", searchTerms: [LOCKER], role: null, locale: "en" });
    expect(fake.searches[0]!.body).not.toMatch(/destination|street\b|userRole/);
  });

  test("a pass is used until shortly before it ends, also by a server that was started again", async () => {
    const { clock, fake, posti, again } = await visitor();
    for (let i = 0; i < 3; i++) await posti.search(LOCKER);
    clock.now += 57 * MINUTE;
    await again().search(LOCKER);
    expect(fake.passCount).toBe(1);
    clock.now += 1.5 * MINUTE;
    await posti.search(LOCKER);
    expect(fake.passCount).toBe(2);
  });

  test("a pass that Posti ended early is replaced once, and no more", async () => {
    const { fake, posti } = await visitor();
    await posti.search(LOCKER);
    fake.endPasses();
    expect((await posti.search(LOCKER)).hits).toHaveLength(1);
    expect(fake.passCount).toBe(2);
    fake.instead = (h) => (h.host === "graphql.posti.fi" ? { status: 401, body: "{}" } : undefined);
    const before = fake.heard.length;
    await expect(posti.search(LOCKER)).rejects.toThrow("turned this program's requests away");
    expect(fake.heard.length - before).toBe(3);
  });

  test.each([
    [403, {}, 60],
    [429, {}, 15],
    [429, { "Retry-After": "7200" }, 120],
    [429, { "Retry-After": "Wed, 23 Dec 2026 15:50:00 GMT" }, 45],
    [429, { "Retry-After": "5" }, 15],
    [403, { "Retry-After": "9999999" }, 1440],
  ])("after a %i with %j, Posti is left alone for %i minutes", async (status, headers, minutes) => {
    const { clock, fake, posti, again } = await visitor();
    fake.instead = () => ({ status, headers });
    await expect(posti.search(LOCKER)).rejects.toThrow("leaves Posti alone until");
    fake.instead = () => undefined;
    clock.now += minutes * MINUTE - 1;
    await expect(again().search(LOCKER)).rejects.toThrow("leaves Posti alone until");
    expect(fake.heard).toHaveLength(1);
    clock.now += 1;
    expect((await posti.search(LOCKER)).hits).toHaveLength(1);
  });

  test("a time to wait for that's on another day is said with the day", async () => {
    const { clock, fake, posti } = await visitor();
    fake.instead = () => ({ status: 429, headers: { "Retry-After": "86400" } });
    await expect(posti.search(LOCKER)).rejects.toThrow("until 17:05 on Thu 24 Dec 2026, Finnish time.");
    clock.now += 7 * 60 * MINUTE;
    await expect(posti.search(LOCKER)).rejects.toThrow("until 17:05, Finnish time.");
  });

  test("nothing is asked again after a problem, and none is taken for an empty answer", async () => {
    const { fake, posti } = await visitor();
    await posti.search(LOCKER);
    for (const [answer, said] of [
      [{ status: 503 }, "has a problem (status 503)"],
      ["hang up", "didn't answer"],
      [{ status: 101 }, /status 101|didn't answer/],
      [{ status: 302, headers: { Location: "https://elsewhere.example/" } }, "status 302"],
      [{ body: "<html>" }, "no JSON"],
      [{ body: "{}" }, "no list of parcels"],
      [{ body: '{"data":{"consumerSearchShipments":null},"errors":[{"message":"no"}]}' }, "no list of parcels"],
      [{ body: `{"data":"${"x".repeat(MOST_BYTES)}"}` }, "didn't answer"],
    ] as const) {
      const before = fake.heard.length;
      fake.instead = () => answer;
      await expect(posti.search(LOCKER)).rejects.toThrow(said);
      expect(fake.heard.length - before).toBe(1);
    }
    fake.instead = (h) => (h.path.endsWith("anonymous_token") ? { body: '{"role_tokens":[]}' } : undefined);
    fake.endPasses();
    await expect(posti.search(LOCKER)).rejects.toThrow("no visitor's pass");
  });

  test("a part that Posti keeps from visitors is named, and the rest is used", async () => {
    const { fake, posti } = await visitor();
    fake.withheld.add("pickupDetails");
    const { hits, refused } = await posti.search(LOCKER);
    expect(refused).toEqual(["pickupDetails"]);
    expect(hits[0]).toMatchObject({ displayId: LOCKER, pickupPoint: { type: "LOCKER", pickupDetails: null } });
  });

  test("a parcel that comes back as an error isn't taken for no parcel", async () => {
    const { fake, posti } = await visitor();
    const found = (hits: unknown, errors?: unknown) => (fake.instead = (h) => (h.host === "graphql.posti.fi" ? { body: JSON.stringify({ data: { consumerSearchShipments: { hits } }, errors }) } : undefined));
    for (const answer of [[[null], [{ message: "no" }]], [[], [{ message: "no" }]], [[null]]]) {
      found(answer[0], answer[1]);
      await expect(posti.search(LOCKER)).rejects.toThrow("There can still be one.");
    }
    found([]);
    expect(await posti.search(LOCKER)).toEqual({ hits: [], refused: [] });
  });

  test("a no whose page breaks off is one all the same", async () => {
    const { fake, posti } = await visitor();
    fake.instead = () => ({ status: 429, headers: { "Content-Length": "100", Connection: "close" }, body: "{" });
    for (let i = 0; i < 2; i++) await expect(posti.search(LOCKER)).rejects.toThrow("Posti turned this program's requests away");
    expect(fake.heard).toHaveLength(1);
  });

  test("no more searches than its own limits allow", async () => {
    const { clock, fake, posti, again } = await visitor();
    for (let i = 0; i < MOST_SEARCHES.minute; i++) await posti.search(LOCKER);
    clock.now += 20_000;
    await expect(again().search(LOCKER)).rejects.toThrow("It can go on in 40 seconds.");
    expect(fake.searches).toHaveLength(MOST_SEARCHES.minute);
    clock.now += 40_000;
    await posti.search(LOCKER);
    let asked = MOST_SEARCHES.minute + 1;
    for (; asked < MOST_SEARCHES.day; asked++) {
      if (asked % MOST_SEARCHES.minute === 0) clock.now += MINUTE;
      await posti.search(LOCKER);
    }
    clock.now += MINUTE;
    await expect(posti.search(LOCKER)).rejects.toThrow("It can go on after 17:05 on Thu 24 Dec 2026, Finnish time.");
    expect(fake.searches).toHaveLength(MOST_SEARCHES.day);
  });

  test("the limit holds for any minute, not only for the one that the first search begins", async () => {
    const { clock, posti } = await visitor();
    await posti.search(LOCKER);
    clock.now += 58_000;
    for (let i = 1; i < MOST_SEARCHES.minute; i++) await posti.search(LOCKER);
    clock.now += 2_000;
    // Only the first is a minute old
    await posti.search(LOCKER);
    await expect(posti.search(LOCKER)).rejects.toThrow("It can go on in 58 seconds.");
  });

  test("a day's searches late in one day count far into the next", async () => {
    const { clock, fake, posti } = await visitor();
    const search = async (times: number) => {
      for (let i = 0; i < times; i++) {
        if (i % MOST_SEARCHES.minute === 0) clock.now += MINUTE;
        await posti.search(LOCKER);
      }
    };
    await search(1);
    clock.now += 23 * 60 * MINUTE;
    await search(MOST_SEARCHES.day - 1);
    clock.now += 60 * MINUTE;
    // The first is a day old by now
    await search(1);
    await expect(posti.search(LOCKER)).rejects.toThrow("It can go on after 16:07 on Fri 25 Dec 2026, Finnish time.");
    expect(fake.searches).toHaveLength(MOST_SEARCHES.day + 1);
  });

  // It noted only how many there were and when their time ends, not when each of them was
  test("searches that 0.2.0 counted still count, as if all but the first were just now", async () => {
    const { clock, fake, kept, posti } = await visitor();
    kept.put("limit searches", { count: 15, until: clock.now + 30_000 }, 30_000);
    kept.put("limit searches today", { count: MOST_SEARCHES.day - 6, until: clock.now + 180 * MINUTE }, 180 * MINUTE);
    for (let i = 15; i < MOST_SEARCHES.minute; i++) await posti.search(LOCKER);
    await expect(posti.search(LOCKER)).rejects.toThrow("It can go on in 30 seconds.");
    clock.now += 30_000;
    await posti.search(LOCKER);
    await expect(posti.search(LOCKER)).rejects.toThrow("It can go on after 20:05, Finnish time.");
    clock.now += 180 * MINUTE;
    await posti.search(LOCKER);
    await expect(posti.search(LOCKER)).rejects.toThrow("It can go on after 17:05 on Thu 24 Dec 2026, Finnish time.");
    expect(fake.searches).toHaveLength(7);
  });
});
