/**
 * What a person's own computer gives: one folder with a SQLite file, and a lock.
 * Several processes use them at once, one for each assistant.
 */
import { chmodSync, mkdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { type Database, Kept } from "../kept.js";
import { Tell } from "../tell.js";

export const DIRECTORY_VARIABLE = "POSTI_MCP_APP_DIR";

/** Not imported at the top: older Node versions don't have it, and some that do print a warning when it loads. */
function sqlite(): typeof import("node:sqlite") {
  const warn = process.emitWarning;
  process.emitWarning = () => undefined;
  try {
    const found = process.getBuiltinModule?.("node:sqlite");
    if (found) return found;
  } finally {
    process.emitWarning = warn;
  }
  throw new Tell(`It needs Node.js 22.19 or newer, and this is ${process.version}. Get the newest from https://nodejs.org.`);
}

/** The folder for everything this program keeps, readable by this user only. */
export function openFolder(): string {
  const folder = resolve(process.env[DIRECTORY_VARIABLE] ?? join(homedir(), ".posti-mcp-app"));
  process.umask(0o077);
  mkdirSync(folder, { recursive: true });
  if (process.platform !== "win32") chmodSync(folder, 0o700);
  return folder;
}

const errorOf = (err: unknown): number => ((err as { errcode?: number }).errcode ?? 0) & 0xff;

/** Runs while no other process on this computer holds the lock. The system lets go of it when a process ends, however it ends. */
export async function locked<T>(file: string, run: () => Promise<T>, waitMs = 60_000): Promise<T> {
  const db = new (sqlite().DatabaseSync)(file);
  try {
    for (const end = Date.now() + waitMs; ; await delay(40 + Math.random() * 40)) {
      try {
        db.exec("BEGIN EXCLUSIVE");
        break;
      } catch (err) {
        if (errorOf(err) !== 5) throw err;
        if (Date.now() > end) throw new Tell("Another assistant on this computer has been busy with Posti for a while. Try again in a minute.");
      }
    }
    return await run();
  } finally {
    db.close();
  }
}

class Damaged extends Tell {}
/** The file isn't a database any more */
const isDamaged = (err: unknown): boolean => err instanceof Damaged || [11, 26].includes(errorOf(err));

/** With a file, or in memory only when there's none. */
export function openKept(file = ":memory:", now?: () => number): { kept: Kept; close(): void } {
  const db = new (sqlite().DatabaseSync)(file);
  const database: Database = {
    all: (sql, ...values) => db.prepare(sql).all(...values) as Record<string, unknown>[],
    run: (sql, ...values) => Number(db.prepare(sql).run(...values).changes),
    whole(work) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = work();
        db.exec("COMMIT");
        return result;
      } catch (err) {
        try {
          db.exec("ROLLBACK");
        } catch {
          // SQLite has already done it
        }
        throw err;
      }
    },
  };
  try {
    // secure_delete and TRUNCATE: what was removed doesn't stay readable in the file or its journal
    db.exec("PRAGMA busy_timeout = 10000; PRAGMA secure_delete = ON; PRAGMA journal_mode = TRUNCATE");
    return { kept: new Kept(database, undefined, now), close: () => db.close() };
  } catch (err) {
    db.close();
    if (isDamaged(err)) throw new Damaged("The file with your parcels is damaged. Delete it with the command reset.");
    throw err;
  }
}

/**
 * Deletes everything that's saved. The file itself stays, because an assistant
 * can have it open, and would go on with a deleted one that nobody else sees.
 * Only a damaged one goes.
 */
export function clear(file: string): void {
  try {
    const { kept, close } = openKept(file);
    try {
      kept.removeAll("");
    } finally {
      close();
    }
  } catch (err) {
    if (!isDamaged(err)) throw err;
    for (const one of [file, `${file}-journal`]) rmSync(one, { force: true });
  }
}
