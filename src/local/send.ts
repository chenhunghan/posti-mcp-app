/** One request from a person's own computer. */
import { request } from "node:https";
import { ANSWER_MS, MOST_BYTES, NoAnswer, PAUSE_MS, type Send } from "../posti/send.js";

export const send: Send = (url, headers, body = "") =>
  new Promise((resolve, reject) => {
    const fail = () => reject(new NoAnswer());
    let brokeOff = fail;
    const req = request(url, {
      method: "POST",
      headers: { ...headers, "Content-Length": String(Buffer.byteLength(body)) },
      signal: AbortSignal.timeout(ANSWER_MS),
      // One connection for each request: nothing is kept open between them
      agent: false,
    });
    req.once("response", (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      const done = () =>
        resolve({
          status: res.statusCode ?? 0,
          headers: Object.fromEntries(Object.entries(res.headers).map(([name, value]) => [name, String(value)])),
          body: Buffer.concat(chunks).toString("utf8"),
        });
      if (res.statusCode! in PAUSE_MS) brokeOff = done;
      res.on("data", (chunk: Buffer) => {
        chunks.push(chunk);
        if ((size += chunk.length) <= MOST_BYTES) return;
        // First, or what has come so far could still pass for the whole answer
        fail();
        req.destroy();
      });
      res.once("end", done);
      // An answer that breaks off ends with "close" only
      res.once("close", brokeOff).once("error", brokeOff);
    });
    // Without "close", an answer that is neither would be waited for forever (101)
    req.once("error", () => brokeOff()).once("close", () => brokeOff());
    req.end(body);
  });
