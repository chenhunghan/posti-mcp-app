/** Requests to Posti leave from the Worker's `fetch` handler, which is in Finland, and not from the object. */
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterEach, describe, expect, test, vi } from "vitest";
import { MOST_SEARCHES, Posti } from "../../src/posti/client.js";
import { ANSWER_MS, type Answer, NoAnswer } from "../../src/posti/send.js";
import { type Relay, relayed, through } from "../../src/worker/relay.js";
import { COMING, coming, inLocker, LOCKER } from "../emulator/parcels.js";
import { call } from "../support/computer.js";
import { server } from "../support/server.js";
import { memory, until } from "../support/setup.js";

vi.mock("cloudflare:workers", () => ({ waitUntil: () => undefined }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const URL_ = "https://graphql.posti.fi/graphql";
/** As Cloudflare gives it to the object */
function given(send: Relay) {
  const letGo = vi.fn();
  const first = vi.fn();
  const one = (dispose: () => void) => Object.assign((...r: Parameters<Relay>) => send(...r), { [Symbol.dispose]: dispose });
  return { letGo, first, relay: Object.assign(one(first), { dup: () => one(letGo) }) as Relay };
}
const ask = () => relayed(URL_, {}, undefined, () => true);
const answered = (body: string): Answer => ({ status: 200, headers: {}, body });
const asking = (relay: Relay, times = 1) =>
  through(given(relay).relay, async () => {
    const said: string[] = [];
    for (let i = 0; i < times; i++) said.push((await relayed(URL_, {}, String(i), () => true)).body);
    return Response.json(said);
  });

describe("on the built server", () => {
  test.each(["auto", "legacy"] as const)("every request leaves from the handler, also while the answer is streamed (%s)", async (mode) => {
    const at = await server({ lasts: Infinity });
    at.posti.add(LOCKER, inLocker()).add(COMING, coming());
    const client = await at.assistant(undefined, { versionNegotiation: { mode } });
    expect(await call(client, "track", { codes: [LOCKER, COMING] })).toContain("Ready for pickup");
    expect(at.posti.heard.map((h) => h.headers["x-way"])).toEqual(["handler", "handler", "handler"]);
  });

  test.each([
    ["the pass", "auto", 1],
    ["the pass", "legacy", 1],
    ["a parcel", "auto", 2],
    ["a parcel", "legacy", 2],
  ] as const)("an assistant that hangs up doesn't make Posti asked for %s twice (%s)", async (_, mode, nth) => {
    const at = await server({ lasts: Infinity });
    at.posti.add(LOCKER, inLocker());
    const { access_token } = await at.connect();
    let go = () => {};
    const held = new Promise<undefined>((resolve) => (go = () => resolve(undefined)));
    at.posti.instead = () => (at.posti.heard.length === nth ? held : undefined);
    const client = new Client({ name: "test", version: "1" }, { versionNegotiation: { mode } });
    let gone: Promise<void> | undefined;
    const send: typeof fetch = async (url, init) => {
      if (!String(init?.body).includes('"tools/call"')) return fetch(url, init);
      gone = at.hangUp("/mcp", init!, () => at.posti.heard.length === nth);
      return new Promise(() => undefined);
    };
    await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", at.origin), { requestInit: { headers: { Authorization: `Bearer ${access_token}` } }, fetch: send }));
    void client.callTool({ name: "posti_track", arguments: { codes: [LOCKER] } }).catch(() => undefined);
    await until("the question to be sent", () => gone !== undefined);
    await gone;
    const second = call(await at.assistant(access_token), "track", { codes: [LOCKER] });
    go();
    expect(await second).toContain("Ready for pickup");
    expect(at.posti.heard.map((h) => h.headers["x-way"])).toEqual(["handler", "handler"]);
  });

  test("a request that was with a lost handler is sent once more", async () => {
    const at = await server({ lasts: Infinity, waits: 1500 });
    at.posti.add(LOCKER, inLocker());
    at.posti.instead = (h) => (h.host === "graphql.posti.fi" && h.headers["x-way"] ? new Promise(() => undefined) : undefined);
    expect(await call(await at.assistant(), "track", { codes: [LOCKER] })).toContain("Ready for pickup");
    expect(at.posti.heard.map((h) => h.headers["x-way"])).toEqual(["handler", "handler", undefined]);
  });

  test.each([403, 429])("but not after a %i whose page was lost with it", async (status) => {
    const at = await server({ lasts: Infinity, waits: 1500 });
    const client = await at.assistant();
    at.posti.instead = () => ({ status, stops: true });
    for (let i = 0; i < 2; i++) expect(await call(client, "track", { codes: [LOCKER] })).toContain("Posti turned this program's requests away");
    expect(at.posti.heard).toHaveLength(1);
  });

  test("a streamed answer begins before Posti has answered, with its headers", async () => {
    const at = await server({ lasts: Infinity });
    at.posti.add(LOCKER, inLocker());
    const { access_token } = await at.connect();
    let go = () => {};
    const held = new Promise<void>((resolve) => (go = resolve));
    at.posti.instead = async () => void (await held);
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "posti_track", arguments: { codes: [LOCKER] } } });
    const answer = await fetch(`${at.origin}/mcp`, { method: "POST", body, headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2025-11-25" } });
    expect([answer.status, answer.headers.get("Content-Type"), answer.headers.get("X-Accel-Buffering")]).toEqual([200, "text/event-stream", "no"]);
    go();
    expect(await answer.text()).toContain("Ready for pickup");
    expect(at.posti.heard.map((h) => h.headers["x-way"])).toEqual(["handler", "handler"]);
  });

  test("once the handler is gone, the rest is asked from the object, each once", async () => {
    const at = await server({ lasts: 2 });
    at.posti.add(LOCKER, inLocker()).add(COMING, coming());
    const answer = await call(await at.assistant(), "track", { codes: [LOCKER, COMING] });
    expect(answer).toContain("Ready for pickup");
    expect(answer).not.toContain("not known now");
    expect(at.posti.heard.map((h) => h.headers["x-way"])).toEqual(["handler", "handler", undefined]);
    expect(at.posti.asked).toEqual([LOCKER, COMING]);
  });

  test("the version before can still ask while an update is under way", async () => {
    const at = await server();
    const objects = await at.mf.getDurableObjectNamespace("PARCELS");
    const object = objects.get(objects.idFromName("owner"));
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "posti_track", arguments: { codes: [LOCKER] } } });
    at.posti.add(LOCKER, inLocker());
    const answer = await object.fetch(`${at.origin}/mcp`, { method: "POST", body, headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" } });
    expect(await answer.text()).toContain("Ready for pickup");
  });
});

describe("the relay", () => {
  test("is each caller's own, also when one waits for its turn", async () => {
    let last: Promise<unknown> = Promise.resolve();
    const inTurn = <T>(run: () => Promise<T>) => (last = last.then(run)) as Promise<T>;
    const by = (name: string) => through(given(async () => answered(name)).relay, () => inTurn(async () => new Response((await ask()).body)));
    expect(await Promise.all((await Promise.all([by("one"), by("two")])).map((r) => r.text()))).toEqual(["one", "two"]);
  });

  test("is kept until a streamed answer has ended, and then given back", async () => {
    const { relay, letGo, first } = given(async () => answered("late"));
    let go = () => {};
    const held = new Promise<void>((resolve) => (go = resolve));
    const answer = await through(relay, async () => {
      const { readable, writable } = new TransformStream();
      void (async () => {
        await held;
        const { body } = await ask();
        const writer = writable.getWriter();
        await writer.write(new TextEncoder().encode(body));
        await writer.close();
      })();
      return new Response(readable, { status: 201, headers: { "X-A": "b" } });
    });
    expect([answer.status, answer.headers.get("X-A")]).toEqual([201, "b"]);
    expect(first).toHaveBeenCalledOnce();
    expect(letGo).not.toHaveBeenCalled();
    go();
    expect(await answer.text()).toBe("late");
    expect(letGo).toHaveBeenCalledOnce();

    expect(first).toHaveBeenCalledOnce();
  });

  test.each<[string, (relay: Relay) => Promise<unknown>]>([
    ["an answer without a body", (relay) => through(relay, async () => new Response(null, { status: 202 }))],
    ["an error", (relay) => expect(through(relay, () => Promise.reject(new Error("no")))).rejects.toThrow("no")],
    ["an answer that breaks off", async (relay) => expect((await through(relay, async () => new Response(new ReadableStream({ pull: (c) => c.error(new Error("no")) })))).text()).rejects.toThrow("no")],
  ])("is given back once after %s", async (_, run) => {
    const { relay, letGo, first } = given(async () => undefined);
    await run(relay);
    expect(first).toHaveBeenCalledOnce();
    expect(letGo).toHaveBeenCalledOnce();
  });

  test.each([false, true])("is given back once when the assistant hangs up, before Cloudflare ends the handler (after its first bytes: %s)", async (begun) => {
    vi.useFakeTimers();
    const { relay, letGo, first } = given(async () => undefined);
    const answer = await through(relay, async () => new Response(new ReadableStream({ start: (c) => c.enqueue(new Uint8Array(3)) })));
    const reader = answer.body!.getReader();
    if (begun) await reader.read();
    await reader.cancel();
    expect(first).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(letGo).toHaveBeenCalledOnce();
  });

  test("is kept after the assistant hung up for the rest of the work, and until what's on its way is there", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", async () => new Response("from the object"));
    let arrive = () => {};
    const { relay, letGo } = given(() => new Promise((resolve) => (arrive = () => resolve(answered("from the handler")))));
    let work: Promise<string[]> | undefined;
    const answer = await through(relay, async () => {
      work = (async () => [(await ask()).body, (await ask()).body, (await ask()).body])();
      return new Response(new ReadableStream({ start: (c) => c.enqueue(new Uint8Array(3)) }));
    });
    await answer.body!.cancel();
    await vi.advanceTimersByTimeAsync(15_000);
    arrive();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(letGo).not.toHaveBeenCalled();
    arrive();
    // The next one has no handler any more
    expect(await work).toEqual(["from the handler", "from the handler", "from the object"]);
    expect(letGo).toHaveBeenCalledOnce();
  });

  test("what's sent once more counts, and the limit holds for it too", async () => {
    const direct = vi.fn(async () => Response.json({ data: { consumerSearchShipments: { hits: [] } } }));
    vi.stubGlobal("fetch", direct);
    const kept = memory();
    kept.put("pass", { id: "id", role: "role" }, 3_600_000);
    const posti = new Posti(kept, relayed);
    const search = (relay: Relay) => through(given(relay).relay, async () => Response.json(await posti.search(LOCKER)));
    const lost = () => search(() => Promise.reject(new Error("The handler is gone")));
    await lost();
    // Two are gone by now
    for (let i = 0; i < MOST_SEARCHES.minute - 3; i++) await search(async () => answered('{"data":{"consumerSearchShipments":{"hits":[]}}}'));
    await expect(lost()).rejects.toThrow("Posti didn't answer.");
    await expect(lost()).rejects.toThrow("codes a minute");
    expect(direct).toHaveBeenCalledOnce();
  });

  test("no answer from Posti is that, and no reason to ask again", async () => {
    const direct = vi.fn();
    vi.stubGlobal("fetch", direct);
    await expect(asking(async () => undefined)).rejects.toBeInstanceOf(NoAnswer);
    expect(direct).not.toHaveBeenCalled();
  });

  test("a handler that's gone isn't asked again, or every request after it would count twice", async () => {
    vi.stubGlobal("fetch", async () => new Response("from the object"));
    const gone = vi.fn(() => Promise.reject(new Error("The handler is gone")));
    await through(given(gone).relay, async () => {
      await ask();
      await ask();
      return new Response();
    });
    expect(gone).toHaveBeenCalledOnce();
  });

  test("a handler that's lost without a word keeps nobody waiting, and isn't asked again", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", async () => new Response("from the object"));
    const lost = vi.fn(() => new Promise<never>(() => undefined));
    const said = through(given(lost).relay, async () => {
      const first = await ask().catch((err: unknown) => err);
      expect(first).toBeInstanceOf(NoAnswer);
      return new Response((await ask()).body);
    });
    await vi.advanceTimersByTimeAsync(2 * ANSWER_MS);
    expect(await (await said).text()).toBe("from the object");
    expect(lost).toHaveBeenCalledOnce();
  });
});
