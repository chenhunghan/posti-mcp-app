/** What assistants meet: OAuth, the tools, and the same answers as from a person's own computer. */
import { describe, expect, test } from "vitest";
import { MOST_BYTES } from "../../src/posti/send.js";
import { atServicePoint, coming, COMING, CUSTOMS, delivered, DONE, inCustoms, inLocker, LOCKER, SERVICE } from "../emulator/parcels.js";
import type { FakePosti } from "../emulator/posti.js";
import { call, computer } from "../support/computer.js";
import { field, PIN, server } from "../support/server.js";
import { onDisk, until } from "../support/setup.js";

const mcp = (origin: string, headers: Record<string, string> = {}) =>
  fetch(`${origin}/mcp`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...headers }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }) });

describe("connecting", () => {
  test("nobody gets in without a token, and everyone hears where to get one", async () => {
    const at = await server();
    const res = await mcp(at.origin, { "X-Connected": "made-up" });
    expect(res.status).toBe(401);
    expect(res.headers.get("WWW-Authenticate")).toContain("resource_metadata");
    const metadata = (await (await fetch(`${at.origin}/.well-known/oauth-authorization-server`)).json()) as { registration_endpoint: string };
    expect(metadata.registration_endpoint).toBe(`${at.origin}/register`);
    expect((await at.get("/nothing")).status).toBe(404);
    expect(await (await at.get("/muse.md")).text()).toContain(`${at.origin}/mcp`);
  });

  test("another browser can't allow what this one was asked, and a second press connects nothing more", async () => {
    const at = await server();
    const app = await at.asking();
    const id = field(await (await at.get(app.page)).text(), "id");
    const cookies = new Map(at.cookies);
    at.cookies.clear();
    expect((await at.send("/authorize", { id, pin: PIN })).status).toBe(400);
    const answers = await Promise.all([1, 2].map(async () => (await at.get("/authorize", { method: "POST", body: new URLSearchParams({ id, pin: PIN }), headers: { Cookie: [...cookies].map((c) => c.join("=")).join("; ") } })).status));
    expect(answers.sort()).toEqual([200, 409]);
    await at.open();
    expect([...(await (await at.get("/settings?show=assistants")).text()).matchAll(/class="pick"/g)]).toHaveLength(1);
  });

  test("a disconnected assistant is out at once, also with tokens it still has", async () => {
    const at = await server();
    const app = await at.connect();
    expect((await mcp(at.origin, { Authorization: `Bearer ${app.access_token}` })).status).toBe(200);
    await at.open();
    const id = /app=([^"]+)"/.exec(await (await at.get("/settings?show=assistants")).text())![1]!;
    await at.send("/settings", { action: "disconnect", app: id });
    expect((await mcp(at.origin, { Authorization: `Bearer ${app.access_token}` })).status).toBe(401);
    expect((await app.renew(app.refresh_token)).ok).toBe(false);
  });

  test("a renewal that brings a disconnected assistant back in the OAuth library's storage doesn't let it in", async () => {
    const at = await server();
    const [gone, other] = [await at.connect(), await at.connect()];
    // Only what the object remembers, as if the library's own deletion had been overwritten
    const namespace = await at.mf.getDurableObjectNamespace("PARCELS");
    const object = namespace.get(namespace.idFromName("owner")) as unknown as { disconnect(grant: string): Promise<void> };
    await object.disconnect(gone.access_token.split(":")[1]!);
    const status = async (app: typeof gone) => [(await mcp(at.origin, { Authorization: `Bearer ${app.access_token}`, "X-Connected": "another" })).status, (await app.renew(app.refresh_token)).status];
    expect([await status(gone), await status(other)]).toEqual([[401, 400], [200, 200]]);
  });

  test("behind the sign-in, the object gets every Mcp- header, but no token and no cookie", async () => {
    const at = await server({ tells: true });
    const { access_token } = await at.connect();
    const res = await mcp(at.origin, { Authorization: `Bearer ${access_token}`, Cookie: "a=b", "X-Connected": "made-up", "X-Other": "1", "Last-Event-ID": "1", "MCP-Protocol-Version": "2025-11-25", "Mcp-Method": "tools/list", "Mcp-Not-Yet-Known": "1" });
    expect(res.status).toBe(200);
    const got = JSON.parse(res.headers.get("X-Got")!) as Record<string, string>;
    for (const name of ["authorization", "cookie"]) expect(got).not.toHaveProperty(name);
    expect(got).toEqual({ accept: "application/json, text/event-stream", "content-type": "application/json", "content-length": expect.any(String), "last-event-id": "1", "mcp-protocol-version": "2025-11-25", "mcp-method": "tools/list", "mcp-not-yet-known": "1", "x-connected": access_token.split(":")[1] });
  });

  test("few apps can register, and errors lead only to addresses that are known", async () => {
    const at = await server();
    for (let i = 0; i < 5; i++) await at.register();
    await expect(at.register()).rejects.toThrow("429");
    const odd = await at.get("/authorize?client_id=none&redirect_uri=https://evil.example/&response_type=code");
    expect([odd.status, odd.headers.get("Location")]).toEqual([400, null]);
  });

  test("plain HTTP is moved to HTTPS, except on the developer's own computer", async () => {
    const at = await server();
    const res = await at.mf.dispatchFetch("http://posti.example.workers.dev/settings?a=1", { redirect: "manual" });
    expect([res.status, res.headers.get("Location")]).toEqual([308, "https://posti.example.workers.dev/settings?a=1"]);
    expect((await at.mf.dispatchFetch("https://a_b.example/")).status).toBe(404);
  });
});

/** Every tool with what matters about its arguments. Some codes find nothing, and some aren't codes. */
const QUESTIONS: [name: string, args?: Record<string, unknown>][] = [
  ["my_parcels"],
  ["track", { codes: [LOCKER] }],
  ["track", { codes: [SERVICE, "rr 123 456 785 cn", "my shoes", "JJFI99999999999999999"], history: true }],
  ["track", { codes: ["my shoes"] }],
  ["track", { codes: [] }],
  ["save_parcel", { code: `https://www.posti.fi/en/tracking/${LOCKER}`, name: "shoes" }],
  ["save_parcel", { code: DONE }],
  ["save_parcel", { code: COMING, name: "lamp" }],
  ["save_parcel", { code: COMING, name: "lamp\nshade" }],
  ["save_parcel", { code: "hello" }],
  ["save_parcel", { code: COMING, name: "x".repeat(61) }],
  ["my_parcels"],
  ["remove_parcel", { parcel: "hat" }],
  ["remove_parcel", { parcel: "lamp shade" }],
  ["my_parcels"],
];
const fill = (posti: FakePosti) => posti.add(LOCKER, inLocker()).add(SERVICE, atServicePoint()).add(COMING, coming()).add(DONE, delivered()).add(CUSTOMS, inCustoms());

describe("the same as on a person's own computer", () => {
  test("all tools, with the same answers and the same requests", async () => {
    const [here, there] = [await computer(), await server()];
    for (const posti of [here.posti, there.posti]) fill(posti);
    const [mine, theirs] = [await here.assistant(), await there.assistant()];
    expect(theirs.getInstructions()).toBe(mine.getInstructions());
    expect((await theirs.listTools()).tools).toEqual((await mine.listTools()).tools);
    expect(new Set(QUESTIONS.map(([name]) => `posti_${name}`))).toEqual(new Set((await mine.listTools()).tools.map((t) => t.name)));
    for (const [name, args] of QUESTIONS) {
      const ask = async (client: typeof mine) => {
        const { content, isError } = (await client.callTool({ name: `posti_${name}`, arguments: args ?? {} })) as { content: { text: string }[]; isError?: boolean };
        // This moment isn't the same for both, and on a slow computer an answer can be a minute old already
        return { name, args, isError: isError === true, text: content.map((c) => c.text.replace(/, \d\d:\d\d in Finland/, "").replace(/\n- As of [^\n]+/g, "")) };
      };
      const [a, b] = await Promise.all([ask(mine), ask(theirs)]);
      expect(b).toEqual(a);
    }
    const heard = (posti: FakePosti) => posti.heard.map((h) => `${h.method} ${h.host}${h.path} ${h.headers["user-agent"]} ${h.headers["accept"]} ${h.headers["content-type"]} ${h.body}`);
    expect(heard(there.posti)).toEqual(heard(here.posti));
    // Cloudflare would add its own headers; none that this program sends claims to be a page of Posti's
    for (const h of there.posti.heard) for (const name of ["origin", "referer", "cookie"]) expect(h.headers).not.toHaveProperty(name);
  });

  test("with the newest protocol, and with the one that most assistants still speak", async () => {
    const [here, there] = [await computer(), await server()];
    for (const posti of [here.posti, there.posti]) fill(posti);
    for (const [mode, version] of [["auto", "2026-07-28"], ["legacy", "2025-11-25"]] as const) {
      for (const client of [await here.assistant({ versionNegotiation: { mode } }), await there.assistant(undefined, { versionNegotiation: { mode } })]) {
        expect(client.getNegotiatedProtocolVersion()).toBe(version);
        expect(await call(client, "track", { codes: [LOCKER] })).toContain("Ready for pickup");
      }
    }
  });

  test("two assistants share one list, and what they ask at once is asked of Posti once", async () => {
    const at = await server();
    fill(at.posti);
    const [one, two] = [await at.assistant(), await at.assistant()];
    const answers = await Promise.all([one, two, one, two].map((c) => call(c, "track", { codes: [LOCKER, COMING] })));
    for (const a of answers) expect(a).toContain("Ready for pickup");
    expect([at.posti.passCount, at.posti.searches.length]).toEqual([1, 2]);
    await call(one, "save_parcel", { code: LOCKER, name: "shoes" });
    expect(await call(two, "my_parcels")).toContain('"shoes"');
  });

  test("the list, the pass and a refusal are still there when Cloudflare has ended the server", async () => {
    const at = await server();
    fill(at.posti);
    const { access_token } = await at.connect();
    await call(await at.assistant(access_token), "save_parcel", { code: LOCKER, name: "shoes" });
    await at.evict();
    expect(await call(await at.assistant(access_token), "my_parcels")).toContain('"shoes" (JJFI64300000000000017): Ready for pickup');
    await call(await at.assistant(access_token), "track", { codes: [COMING] });
    expect([at.posti.passCount, at.posti.searches.length]).toEqual([1, 2]);

    at.posti.instead = () => ({ status: 429 });
    await call(await at.assistant(access_token), "track", { codes: [DONE] });
    at.posti.instead = () => undefined;
    await at.restart();
    const client = await at.assistant(access_token);
    expect(await call(client, "track", { codes: [DONE] })).toContain("leaves Posti alone until");
    expect(await call(client, "my_parcels")).toContain('"shoes"');
    expect(at.posti.searches).toHaveLength(3);
  });

  test("an answer that comes after the server has ended is asked for again only when someone asks", async () => {
    const at = await server();
    fill(at.posti);
    const { access_token } = await at.connect();
    let ended: Promise<void> | undefined;
    at.posti.instead = async (h) => {
      if (h.host !== "graphql.posti.fi" || ended) return undefined;
      await (ended = at.restart());
      return "hang up";
    };
    void call(await at.assistant(access_token), "track", { codes: [LOCKER] }).catch(() => undefined);
    await until("the server to end", () => ended !== undefined);
    await ended;
    expect(await call(await at.assistant(access_token), "track", { codes: [LOCKER] })).toContain("Ready for pickup");
    expect([at.posti.passCount, at.posti.searches.length]).toEqual([1, 2]);
  });

  // Clouds and proxies like to send such a request again by themselves
  test.each([["hangs up", "hang up"], ["says it went to the wrong place", { status: 421 }], ["says it took too long", { status: 408 }]] as const)("a search is sent once when Posti %s", async (_, answer) => {
    const at = await server();
    const client = await at.assistant();
    at.posti.instead = (h) => (h.host === "graphql.posti.fi" ? answer : undefined);
    expect(await call(client, "track", { codes: [LOCKER] })).toContain("not known now.");
    // Whatever it asks next comes after anything that it would have sent again
    at.posti.instead = () => undefined;
    await call(client, "track", { codes: [COMING] });
    expect(at.posti.asked).toEqual([LOCKER, COMING]);
  });
});

test("writes nothing to a log, and nothing that can be read to the storage", async () => {
  const at = await server();
  fill(at.posti);
  const { access_token } = await at.connect();
  const client = await at.assistant(access_token);
  await call(client, "save_parcel", { code: LOCKER, name: "shoes for the party" });
  await call(client, "track", { codes: [COMING] });
  // What usually makes programs write to a log: a wrong token, a wrong PIN, wrong questions, and answers that nobody understands
  await mcp(at.origin, { Authorization: "Bearer wrong" });
  await fetch(`${at.origin}/token`, { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: "a:b:c" }) });
  await fetch(`${at.origin}/mcp`, { method: "POST", headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: "{" });
  await at.send("/settings", { pin: "0000" });
  at.posti.instead = () => ({ status: 200, body: "<html>" });
  await call(client, "track", { codes: [DONE] });
  at.posti.instead = () => "hang up";
  await call(client, "track", { codes: [DONE] });
  expect(at.logs).toEqual([]);

  await at.mf.dispose();
  const saved = onDisk(at.folder);
  expect(saved).toContain("CREATE TABLE kept");
  const pass = Object.values(at.posti.searches[0]!.headers).filter((v): v is string => typeof v === "string" && v.length > 60);
  expect(pass.length).toBeGreaterThan(1);
  for (const secret of [LOCKER, COMING, "shoes for the party", "731946", "Kenkäkauppa", "Keksintie", access_token, `"${PIN}"`, ...pass.map((p) => p.replace("Bearer ", ""))]) expect(saved).not.toContain(secret);
});

test("an answer that leads elsewhere isn't followed, and an endless one isn't read to its end", async () => {
  const at = await server();
  const client = await at.assistant();
  at.posti.instead = (h) => (h.host === "graphql.posti.fi" ? { status: 302, headers: { Location: "https://elsewhere.example/graphql" } } : undefined);
  expect(await call(client, "track", { codes: [LOCKER] })).toContain("status 302");
  at.posti.instead = () => ({ body: `{"x":"${"x".repeat(MOST_BYTES)}"}` });
  expect(await call(client, "track", { codes: [LOCKER] })).toContain("Posti didn't answer");
  expect(at.posti.heard.map((h) => h.host)).not.toContain("elsewhere.example");
});
