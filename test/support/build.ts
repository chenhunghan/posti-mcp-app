import { execFileSync } from "node:child_process";

/** The command as people run it, built once for the tests that start it. */
export default function build(): void {
  execFileSync(process.execPath, ["scripts/build.mjs"], { stdio: ["ignore", "ignore", "inherit"] });
}
