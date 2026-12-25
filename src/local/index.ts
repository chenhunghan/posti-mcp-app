/**
 * The command. Without a word after it, it's an MCP server on stdio for the
 * assistant that started it. The others are for the person, in a terminal.
 */
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import packageJson from "../../package.json" with { type: "json" };
import { Parcels } from "../parcels.js";
import { Posti } from "../posti/client.js";
import { tidy } from "../posti/code.js";
import { probe } from "../probe.js";
import { createServer } from "../server.js";
import { Tell } from "../tell.js";
import { clear, locked, openFolder, openKept } from "./files.js";
import { send } from "./send.js";

const HELP = `${packageJson.name} ${packageJson.version}, not made by Posti

An assistant starts it without anything after its name. You can use:
  reset     delete the saved parcels
  probe     show how Posti's answer about a parcel is built, without what it says
`;

const say = (line: string): void => void process.stdout.write(`${line}\n`);

/** One line that isn't shown while it's typed: what's on the screen gets copied to others. */
function hiddenLine(question: string): Promise<string> {
  process.stdout.write(question);
  const nowhere = new Writable({ write: (_chunk, _encoding, done) => done() });
  const lines = createInterface({ input: process.stdin, output: nowhere, terminal: process.stdin.isTTY === true });
  return new Promise((resolve) => {
    let line = "";
    lines.once("line", (typed) => {
      line = typed;
      lines.close();
    });
    lines.once("close", () => {
      process.stdout.write("\n");
      process.stdin.unref?.();
      resolve(line);
    });
  });
}

const FILE = "data.sqlite";

function runServer(): void {
  // Standard output belongs to MCP, and nothing is logged anywhere
  for (const way of ["log", "info", "debug", "warn", "error"] as const) console[way] = () => undefined;
  const folder = openFolder();
  const { kept } = openKept(join(folder, FILE));
  const parcels = new Parcels(kept, new Posti(kept, send), (run) => locked(join(folder, "posti.lock"), run));
  // The assistant has gone
  process.stdin.once("end", () => process.exit()).once("close", () => process.exit());
  process.stdout.once("error", () => process.exit());
  serveStdio(() => createServer(parcels));
}

async function main(command: string | undefined): Promise<void> {
  switch (command) {
    case undefined:
      return runServer();
    case "reset": {
      const folder = openFolder();
      // An answer that's still on its way would be written after it
      await locked(join(folder, "posti.lock"), async () => clear(join(folder, FILE)));
      say(`Everything saved is deleted from ${folder}.`);
      break;
    }
    case "probe": {
      const code = tidy(await hiddenLine("Paste a tracking code of yours and press Enter. It isn't shown: "));
      if (!code) throw new Tell("That isn't a tracking code. Start again, and paste only the code: letters and digits, such as JJFI and 17 digits.");
      process.exitCode = (await probe(code, openKept().kept, send, say)) ? 0 : 1;
      break;
    }
    default:
      say(HELP);
      process.exitCode = ["help", "--help", "-h", "--version", "-v"].includes(command) ? 0 : 1;
  }
}

main(process.argv[2]).catch((err: unknown) => {
  // Its own words. The rest is a fault, and its text could hold personal data
  process.stderr.write(`${err instanceof Tell ? err.message : "Something in this program went wrong."}\n`);
  process.exitCode = 1;
});
