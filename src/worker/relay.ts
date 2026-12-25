/**
 * Where requests to Posti leave from. Cloudflare runs the Worker's `fetch`
 * handler in Finland (`placement` in wrangler.jsonc), but not the object, which
 * stays where it was made. So the object still decides what's asked and when,
 * and has the handler that called it send each request.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { type RpcStub, waitUntil } from "cloudflare:workers";
import { type Answer, ANSWER_MS, NoAnswer, type Send } from "../posti/send.js";
import { type Env, mine } from "./env.js";
import { fetchOnce } from "./fetch-once.js";

/** Nothing when Posti gave no answer: an error would lose its class on the way. It throws only when the handler is gone. */
export type Relay = (...request: Parameters<Send>) => Promise<Answer | undefined>;

/** In the handler: a call to the object that may ask Posti. */
export function visit<T>(env: Env, call: (object: ReturnType<typeof mine>, relay: Relay) => T): T {
  let letGo = (): void => undefined;
  // An assistant that gives up doesn't cut it off: Cloudflare keeps the handler for up to 30 more seconds
  waitUntil(new Promise<void>((resolve) => (letGo = resolve)));
  const relay: Relay = (...request) => fetchOnce(...request).catch(() => undefined);
  return call(mine(env), Object.assign(relay, { [Symbol.dispose]: letGo }));
}

const current = new AsyncLocalStorage<{ relay: Relay | undefined }>();

/** In the object: what `run` asks of Posti goes through `relay`, also when it has to wait for its turn and while its answer is streamed. */
export async function through(relay: Relay, run: () => Promise<Response>): Promise<Response> {
  // Cloudflare takes the function back when the call returns, and a streamed answer has only begun then
  const kept = (relay as RpcStub<Relay>).dup();
  const letGo = () => kept[Symbol.dispose]();
  try {
    const answer = await current.run({ relay: kept as unknown as Relay }, run);
    if (answer.body) return new Response(answer.body.pipeThrough(new TransformStream({ flush: letGo })), answer);
    letGo();
    return answer;
  } catch (err) {
    letGo();
    throw err;
  }
}

/** Beyond the handler's own limit. Without one here, a handler that's lost could keep everyone behind it waiting */
const MARGIN_MS = 5_000;

/**
 * From the object itself when there's no handler: for a page of the version
 * before an update, and once the handler is gone, long after its assistant. A
 * request that was with it then is sent again, once: both kinds only read.
 */
export const relayed: Send = async (...request) => {
  const way = current.getStore();
  if (!way?.relay) return fetchOnce(...request);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const lost = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => {
      way.relay = undefined;
      resolve(undefined);
    }, ANSWER_MS + MARGIN_MS);
  });
  let answer: Answer | undefined;
  try {
    answer = await Promise.race([way.relay(...request), lost]);
  } catch {
    way.relay = undefined;
    return fetchOnce(...request);
  } finally {
    clearTimeout(timer);
  }
  if (!answer) throw new NoAnswer();
  return answer;
};
