import { describe, expect, test } from "vitest";
import { hoursOn } from "../src/report.js";
import { readParcel } from "../src/posti/parcel.js";
import { tidy } from "../src/posti/code.js";
import { finnish, inFinland, sayDay, sayDistance } from "../src/when.js";
import { inLocker, LOCKER } from "./emulator/parcels.js";
import type { Raw } from "./emulator/posti.js";

describe("a tracking code", () => {
  test.each([
    [LOCKER, LOCKER],
    [" jjfi 6430 0000 0000 0001 7\n", LOCKER],
    ["JJFI-64300000000000017", LOCKER],
    ["JJFI\u00a064300000\u200b000000017", LOCKER],
    ["JJFI64300000000000017.", LOCKER],
    ["Tracking: JJFI64300000000000017, thanks", LOCKER],
    [`https://www.posti.fi/en/tracking/${LOCKER}`, LOCKER],
    [`https://www.posti.fi/en/tracking/${LOCKER}?utm_source=shop123456789&lang=fi#top`, LOCKER],
    [`https://shop.example/go?to=https%3A%2F%2Fwww.posti.fi%2Fen%2Ftracking%2F${LOCKER}`, LOCKER],
    ["rr123456785cn", "RR123456785CN"],
    ["https://shop.example/t/1234567890123", "1234567890123"],
    ["https://shop.example/t/1234567890123?order=987654321", "1234567890123"],
    ["your code JJFI 6430 0000 0000 0001 7 is ready", LOCKER],
    ["Tracking RR 123 456 785 CN", "RR123456785CN"],
    ["MH 1234 5678", "MH12345678"],
  ])("%j is read as %s", (given, code) => expect(tidy(given)).toBe(code));

  // The end of a code with a space in it isn't a code, and nor is a word or a phone number in a sentence
  test.each(["", "hello", "shoes from the shop", "JJFI", "my order 12345678", "call 0401234567 now", `${LOCKER} RR123456785CN`, "https://www.posti.fi/en/tracking", "x".repeat(400)])("%j isn't one", (given) => expect(tidy(given)).toBeUndefined());
});

describe("times in Finland", () => {
  test.each([
    ["2026-12-23T12:02:11.000Z", "2026-12-23 14:02:11"],
    ["2026-07-01T21:30:00Z", "2026-07-02 00:30:00"],
    // The hours before and after the clocks change, in both directions
    ["2026-03-29T00:59:00Z", "2026-03-29 02:59:00"],
    ["2026-03-29T01:00:00Z", "2026-03-29 04:00:00"],
    ["2026-10-25T00:59:00Z", "2026-10-25 03:59:00"],
    ["2026-10-25T01:00:00Z", "2026-10-25 03:00:00"],
    ["2026-12-29T00:00:00+0200", "2026-12-29 00:00:00"],
    ["2026-12-31T22:00:00.000Z", "2027-01-01 00:00:00"],
    // Without a zone it's Finland's own, and a day stays a day
    ["2026-12-29T23:59", "2026-12-29 23:59:00"],
    ["2026-12-29", "2026-12-29"],
  ])("%s is %s", (given, time) => expect(finnish(given)).toBe(time));
  test.each([undefined, null, 5, "", "soon", "2026-13-01", "2026-02-30", "29.12.2026"])("%j isn't a time", (given) => expect(finnish(given)).toBeUndefined());

  test("days are said so that they can't be misread", () => {
    expect(sayDay("2027-01-02")).toBe("Sat 2 Jan 2027");
    expect(["2026-12-23", "2026-12-24", "2026-12-22", "2027-01-02", "2026-12-20"].map((d) => sayDistance("2026-12-23", d))).toEqual(["today", "tomorrow", "yesterday", "in 10 days", "3 days ago"]);
    expect(sayDistance(inFinland(Date.parse("2026-12-23T22:30:00Z")), "2026-12-24")).toBe("today");
  });
});

describe("opening hours", () => {
  const pickup = (more: Raw = {}) => readParcel({ ...inLocker(), pickupPoint: { ...(inLocker()["pickupPoint"] as Raw), ...more } }).pickup!;
  const day = (dayOfWeek: string, opens: string | null, closes: string | null, more: Raw = {}): Raw => ({ dayOfWeek, opens, closes, closed: opens === null, open24h: false, validFrom: null, validThrough: null, ...more });

  test("an exception goes before the usual hours, only on its own days", () => {
    const p = pickup();
    expect(hoursOn(p, "2026-12-23", "17:05")).toEqual({ text: "07:00–22:00", open: true, until: "22:00" });
    expect(hoursOn(p, "2026-12-23", "22:00")).toEqual({ text: "07:00–22:00", open: false });
    expect(hoursOn(p, "2026-12-24")?.text).toBe("09:00–13:00 (special hours)");
    expect(["2026-12-25", "2026-12-26"].map((d) => hoursOn(p, d)?.text)).toEqual(["closed (special hours)", "closed (special hours)"]);
    expect(hoursOn(p, "2026-12-27")?.text).toBe("closed");
    expect(hoursOn(p, "2026-12-28")?.text).toBe("07:00–22:00");
  });

  test("a break at noon, open all night, midnight, other ways to write a time, and hours that begin later", () => {
    const p = pickup({ exceptions: [], openingHours: [day("WEDNESDAY", "13:00:00", "0000"), day("WEDNESDAY", "0900", "12:00:00"), day("THURSDAY", null, null, { closed: false, open24h: true }), day("FRIDAY", "08:00", "16:00", { validFrom: "2027-01-01" })] });
    expect(hoursOn(p, "2026-12-23", "12:30")).toEqual({ text: "09:00–12:00, 13:00–24:00", open: true });
    expect(hoursOn(p, "2026-12-23", "23:59")?.until).toBe("24:00");
    expect(hoursOn(p, "2026-12-24")?.text).toBe("24 hours");
    // Not given isn't closed
    expect(hoursOn(p, "2026-12-25")).toBeUndefined();
    expect(hoursOn(p, "2027-01-01")?.text).toBe("08:00–16:00");
  });

  test("a place that closes after midnight is open until the day ends", () => {
    const p = pickup({ exceptions: [], openingHours: [day("WEDNESDAY", "10:00", "14:00"), day("WEDNESDAY", "17:00", "02:00")] });
    expect(["09:59", "10:00", "14:00", "17:00", "23:59"].map((at) => hoursOn(p, "2026-12-23", at))).toEqual([undefined, "14:00", undefined, "02:00", "02:00"].map((until) => ({ text: "10:00–14:00, 17:00–02:00", open: true, night: "02:00", ...(until && { until }) })));
  });
});
