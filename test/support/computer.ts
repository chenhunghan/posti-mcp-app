/** A person's computer: the built command, with a home folder of its own and an imitated Posti. */
import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { FakePosti } from "../emulator/posti.js";
import { later, temporaryFolder } from "./setup.js";

export const COMMAND = resolve("dist/index.js");

export async function computer() {
  const posti = await new FakePosti().start();
  later(() => posti.stop());
  const home = temporaryFolder();
  const env: Record<string, string> = { PATH: process.env["PATH"] ?? "", HOME: home, TMPDIR: home, NODE_OPTIONS: `--import=${resolve("test/support/offline.mjs")}`, FAKE_POSTI: posti.url };
  const start = (args: string[] = []): ChildProcessWithoutNullStreams => {
    const child = spawn(process.execPath, [COMMAND, ...args], { env });
    later(() => child.kill("SIGKILL"));
    return child;
  };
  return {
    posti,
    folder: join(home, ".posti-mcp-app"),
    start,
    /** As in a terminal */
    run: (args: string[], typed = "") =>
      new Promise<{ code: number | null; stdout: string; stderr: string }>((done) => {
        const child = start(args);
        let [stdout, stderr] = ["", ""];
        child.stdout.on("data", (d) => (stdout += d));
        child.stderr.on("data", (d) => (stderr += d));
        child.once("close", (code) => done({ code, stdout, stderr }));
        child.stdin.on("error", () => undefined).end(typed);
      }),
  };
}
