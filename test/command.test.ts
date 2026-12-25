import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { coming, COMING, delivered, DONE, inLocker, LOCKER } from "./emulator/parcels.js";
import { call, computer } from "./support/computer.js";
import { onDisk, until } from "./support/setup.js";

const ended = (child: { once(event: "exit", fn: (code: number | null) => void): unknown }) => new Promise<number | null>((done) => child.once("exit", done));

describe("the command", () => {
  test("answers an assistant, and what's saved is there the next time, in a folder that only this person can read", async () => {
    const pc = await computer();
    pc.posti.add(LOCKER, inLocker());
    const first = await pc.assistant();
    expect(await call(first, "save_parcel", { code: LOCKER, name: "shoes" })).toContain('"shoes" (JJFI64300000000000017): Ready for pickup');
    await first.close();
    expect(await call(await pc.assistant(), "my_parcels")).toContain('1. "shoes" (JJFI64300000000000017): Ready for pickup');
    expect(pc.posti.searches).toHaveLength(1);
    if (process.platform !== "win32") {
      expect(statSync(pc.folder).mode & 0o777).toBe(0o700);
      for (const file of readdirSync(pc.folder)) expect(statSync(join(pc.folder, file)).mode & 0o077, file).toBe(0);
    }
  });

  test("two assistants at once: one pass, one list, and each parcel is asked for once", async () => {
    const pc = await computer();
    pc.posti.add(LOCKER, inLocker()).add(COMING, coming()).add(DONE, delivered());
    const [one, two] = await Promise.all([pc.assistant(), pc.assistant()]);
    await Promise.all([call(one, "save_parcel", { code: LOCKER }), call(two, "save_parcel", { code: COMING }), call(one, "save_parcel", { code: DONE }), call(two, "save_parcel", { code: LOCKER, name: "shoes" })]);
    const lists = await Promise.all([call(one, "my_parcels"), call(two, "my_parcels")]);
    for (const list of lists) expect(list).toContain("3 saved parcels");
    expect(pc.posti.passCount).toBe(1);
    expect(pc.posti.asked.sort()).toEqual([LOCKER, COMING, DONE].sort());
  });

  test("ends with its assistant, also while Posti hasn't answered", async () => {
    const pc = await computer();
    let answer = (): void => undefined;
    pc.posti.instead = () => new Promise((done) => (answer = () => done(undefined)));
    const child = pc.start();
    const end = ended(child);
    const say = (message: object) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    say({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
    say({ method: "notifications/initialized" });
    say({ id: 2, method: "tools/call", params: { name: "posti_track", arguments: { codes: [LOCKER] } } });
    await until("Posti to be asked", () => pc.posti.heard.length === 1);
    child.stdin.end();
    expect(await end).toBe(0);
    answer();
  });

  test("codes that aren't saved leave nothing on the disk, and neither does a removed one", async () => {
    const pc = await computer();
    pc.posti.add(LOCKER, inLocker()).add(COMING, coming());
    const client = await pc.assistant();
    await call(client, "track", { codes: [LOCKER] });
    expect(onDisk(pc.folder)).not.toMatch(/JJFI|731946/);
    await call(client, "save_parcel", { code: LOCKER, name: "shoes" });
    expect(onDisk(pc.folder)).toContain(LOCKER);
    await call(client, "remove_parcel", { parcel: "shoes" });
    expect(onDisk(pc.folder)).not.toMatch(/JJFI|731946|shoes/);
  });

  test("reset deletes everything, also a damaged file", async () => {
    const pc = await computer();
    await call(await pc.assistant(), "save_parcel", { code: LOCKER, name: "shoes" });
    expect(await pc.run(["reset"])).toMatchObject({ code: 0, stdout: expect.stringContaining("Everything saved is deleted") });
    expect(onDisk(pc.folder)).not.toMatch(/JJFI|shoes/);
    writeFileSync(join(pc.folder, "data.sqlite"), "x".repeat(8192));
    expect(await pc.run([])).toMatchObject({ code: 1, stderr: expect.stringContaining("is damaged. Delete it with the command reset") });
    expect(await pc.run(["reset"])).toMatchObject({ code: 0 });
    expect(existsSync(join(pc.folder, "data.sqlite"))).toBe(false);
  });

  test("after a reset, an assistant that's open shows nothing of what was deleted, and goes on", async () => {
    const pc = await computer();
    pc.posti.add(LOCKER, inLocker()).add(COMING, coming());
    const open = await pc.assistant();
    await call(open, "save_parcel", { code: LOCKER, name: "shoes" });
    expect(await pc.run(["reset"])).toMatchObject({ code: 0, stdout: expect.stringContaining("Everything saved is deleted") });
    // Also the visitor's pass and what was counted
    expect(onDisk(pc.folder)).not.toMatch(/JJFI|shoes|731946|pass|searches/);
    expect(await call(open, "my_parcels")).toContain("No parcels are saved");
    // Nor from its memory: Posti is asked again
    pc.posti.add(LOCKER);
    expect(await call(open, "track", { codes: [LOCKER] })).toContain("Posti shows nothing for this code now");
    expect(await call(open, "remove_parcel", { parcel: "hat" })).toContain("The list is empty");
    expect(await call(open, "save_parcel", { code: COMING, name: "lamp" })).toMatch(/^Saved\./);
    // And the next one has the same list
    expect(await call(await pc.assistant(), "my_parcels")).toMatch(/ 1 saved parcel,[^]*"lamp"/);
  });

  test("a reset waits for an assistant that's asking Posti, so that nothing is written after it", async () => {
    const pc = await computer();
    const open = await pc.assistant();
    let answer = (): void => undefined;
    pc.posti.instead = () => new Promise((done) => (answer = () => done({ status: 429 })));
    const asked = call(open, "track", { codes: [LOCKER] });
    await until("Posti to be asked", () => pc.posti.heard.length === 1);
    let over = false;
    const reset = pc.run(["reset"]).then((result) => ((over = true), result));
    // Long enough for one that doesn't wait
    await Promise.race([reset, new Promise((done) => setTimeout(done, 1500))]);
    expect(over).toBe(false);
    answer();
    expect(await asked).toContain("leaves Posti alone");
    expect(await reset).toMatchObject({ code: 0 });
    expect(onDisk(pc.folder)).not.toMatch(/paused|pass|searches/);
  });

  test("an unknown word explains what there is, and touches nothing", async () => {
    const pc = await computer();
    expect(await pc.run(["setup"])).toMatchObject({ code: 1, stdout: expect.stringContaining("reset     delete the saved parcels") });
    expect(await pc.run(["--help"])).toMatchObject({ code: 0 });
    expect(existsSync(pc.folder)).toBe(false);
  });
});
