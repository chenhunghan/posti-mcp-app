/** One request to Posti. Both requests that this program makes are a POST and change nothing. */
export type Send = (url: string, headers: Record<string, string>, body?: string) => Promise<Answer>;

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

export const ANSWER_MS = 20_000;
export const MOST_BYTES = 2 * 1024 * 1024;
