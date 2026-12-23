/** One request to Posti from Cloudflare. An answer that leads elsewhere isn't followed. */
import { ANSWER_MS, MOST_BYTES, NoAnswer, type Send } from "../posti/send.js";

export const fetchOnce: Send = async (url, headers, body) => {
  // Not AbortSignal.timeout(): that would keep the object awake for all this time, also after the answer
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), ANSWER_MS);
  try {
    const res = await fetch(url, { method: "POST", headers, ...(body !== undefined && { body }), redirect: "manual", signal: late.signal });
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body ?? []) {
      if ((size += chunk.length) > MOST_BYTES) throw new NoAnswer();
      chunks.push(chunk);
    }
    return { status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.concat(chunks).toString("utf8") };
  } catch {
    throw new NoAnswer();
  } finally {
    clearTimeout(timer);
  }
};
