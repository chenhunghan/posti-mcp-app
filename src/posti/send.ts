/** One request to Posti. Both requests that this program makes are a POST and change nothing. */
export type Send = (url: string, headers: Record<string, string>, body: string | undefined, again: Again) => Promise<Answer>;
/** Counts one more request, for when the same has to be sent twice. False when there have been enough */
export type Again = () => boolean;

export interface Answer {
  status: number;
  /** Names in lower case */
  headers: Record<string, string>;
  body: string;
}

export class NoAnswer extends Error {
  constructor() {
    super("Posti didn't answer");
  }
}

const MINUTE = 60_000;
/** How long Posti is left alone after a no, unless it asks for longer. It's one as soon as it begins, also when its page is lost on the way */
export const PAUSE_MS = { 403: 60 * MINUTE, 429: 15 * MINUTE } as Record<number, number>;

export const ANSWER_MS = 20_000;
export const MOST_BYTES = 2 * 1024 * 1024;
