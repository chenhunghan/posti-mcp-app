import { existsSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { USER_AGENT } from "../src/posti/client.js";
import { send } from "../src/local/send.js";
import { probe } from "../src/probe.js";
import { atServicePoint, inLocker, LOCKER, SERVICE } from "./emulator/parcels.js";
import type { Raw } from "./emulator/posti.js";
import { computer } from "./support/computer.js";
import { fakePosti, memory } from "./support/setup.js";

/** Every text in it, except for Posti's own names for kinds of things */
function texts(value: unknown, found: string[] = []): string[] {
  if (typeof value === "string" && !/^[A-Z]{1,}(_[A-Z\d]+)*$/.test(value)) found.push(value);
  else if (typeof value === "object" && value !== null) for (const v of Object.values(value)) texts(v, found);
  return found;
}

const run = async (code: string) => {
  const lines: string[] = [];
  const fine = await probe(code, memory(), send, (line) => lines.push(line));
  return { fine, lines, text: lines.join("\n") };
};

describe("the probe", () => {
  test("shows what's filled and what kind it is, and nothing that Posti said about the parcel", async () => {
    for (const [code, parcel] of [[LOCKER, inLocker()], [SERVICE, atServicePoint()]] as const) {
      const posti = await fakePosti();
      posti.add(code, parcel);
      const { fine, text } = await run(code);
      if (process.env["PROBE"]) console.log(text);
      expect(fine).toBe(true);
      for (const said of [...texts(parcel), code, code.toLowerCase(), "HELSINKI", "VANTAA", "Helsinki", "731946"]) expect(text.toLowerCase()).not.toContain(said.toLowerCase());
      expect(text).toContain("status.main: READY_FOR_PICKUP");
      expect(text).toContain("displayId: text: the code");
      expect(text).toContain("pickupPoint.openingHours[].opens: 99:99 (6×); nothing");
      expect(text).toContain("order of the events: newest first");
      expect(text).toContain('the locale matters: yes (3 of 3 texts differ');
      expect(text).toContain("several codes in one search work: no");
      expect(text).toContain("Requests: 5,");
      expect(posti.heard).toHaveLength(5);
      expect(new Set(posti.heard.map((h) => h.headers["user-agent"]))).toEqual(new Set([USER_AGENT]));
      expect(posti.heard.flatMap((h) => Object.keys(h.headers))).not.toContain("origin");
    }
  });

  test("tells moments apart that could be whole days, and values that it doesn't know", async () => {
    const posti = await fakePosti();
    const parcel = atServicePoint();
    posti.add(SERVICE, { ...parcel, status: { ...(parcel["status"] as Raw), exception: "EATEN_BY_REINDEER", subStatus: ["Maija Esimerkki"] }, delivery: { time: { type: "ESTIMATED", timestamp: "2026-12-22T22:00:00.000Z", timestampLatest: "2026-12-23T00:00:00Z" } } });
    const { text } = await run(SERVICE);
    expect(text).toContain("pickupPoint.lastCollectionDate: 9999-99-99T99:99:99.999Z, the end of a day in Finland");
    expect(text).toContain("delivery.time.timestamp: 9999-99-99T99:99:99.999Z, midnight in Finland");
    expect(text).toContain("delivery.time.timestampLatest: 9999-99-99T99:99:99Z, midnight in UTC");
    expect(text).toContain("status.exception: EATEN_BY_REINDEER (a new name)");
    expect(text).toContain("status.subStatus[]: list of 1; a text that isn't a known name");
  });

  test("names what a visitor doesn't get, and stops when Posti says no", async () => {
    const posti = await fakePosti();
    posti.add(LOCKER, inLocker()).withheld.add("pickupDetails");
    expect((await run(LOCKER)).text).toContain("error of the kind Unauthorized at consumerSearchShipments.hits.pickupPoint.pickupDetails");
    posti.heard = [];
    posti.instead = (h) => (h.host === "graphql.posti.fi" ? { status: 429, headers: { "Retry-After": "60" } } : undefined);
    const refused = await run(LOCKER);
    expect(refused).toMatchObject({ fine: false, text: expect.stringContaining("Posti turned a request away, so this stopped.") });
    expect(refused.text).toContain("status 429, JSON, retry-after 60");
    expect(posti.heard).toHaveLength(2);
  });

  test("as a command: takes the code at a prompt, doesn't show it, and saves nothing", async () => {
    const pc = await computer();
    pc.posti.add(LOCKER, inLocker());
    const { code, stdout, stderr } = await pc.run(["probe"], "jjfi 6430 0000 0000 00017\n");
    expect([code, stderr]).toEqual([0, ""]);
    expect(stdout).toContain("4 letters and 17 digits, the letters first");
    expect(stdout.replace(/\s/g, "").toUpperCase()).not.toContain(LOCKER);
    expect(existsSync(pc.folder)).toBe(false);
    expect(await pc.run(["probe"], "hello\n")).toMatchObject({ code: 1, stderr: expect.stringContaining("isn't a tracking code") });
    expect(pc.posti.asked).toEqual([LOCKER, LOCKER, LOCKER, LOCKER, "JJFI00000000000000000"]);
  });
});
