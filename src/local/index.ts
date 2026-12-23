/** The command for a person's own computer. */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import packageJson from "../../package.json" with { type: "json" };
import { tidy } from "../posti/code.js";
import { probe } from "../probe.js";
import { Tell } from "../tell.js";
import { openKept } from "./files.js";
import { send } from "./send.js";

const HELP = `${packageJson.name} ${packageJson.version}, not made by Posti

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

async function main(command: string | undefined): Promise<void> {
  switch (command) {
    case "probe": {
      const code = tidy(await hiddenLine("Paste a tracking code of yours and press Enter. It isn't shown: "));
      if (!code) throw new Tell("That isn't a tracking code. Start again, and paste only the code: letters and digits, such as JJFI and 17 digits.");
      process.exitCode = (await probe(code, openKept().kept, send, say)) ? 0 : 1;
      break;
    }
    default:
      say(HELP);
      process.exitCode = ["help", "--help", "-h", "--version", "-v"].includes(command ?? "") ? 0 : 1;
  }
}

main(process.argv[2]).catch((err: unknown) => {
  // Its own words. The rest is a fault, and its text could hold personal data
  process.stderr.write(`${err instanceof Tell ? err.message : "Something in this program went wrong."}\n`);
  process.exitCode = 1;
});
