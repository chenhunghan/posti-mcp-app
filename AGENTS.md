# Instructions for agents

An MCP server that follows parcels by tracking code through Posti's public tracking page. It runs on the person's own computer, or in their own Cloudflare account, with the same tools and answers. Keep it small. Ask the maintainer before changing a rule.

## Never

- Contact Posti's servers, not even once. Only a person does that, with a code of their own. Posti's web pages that anyone can read are fine.
- Use a Posti account, or ask anyone for one.
- Put a real tracking code, name, address or pickup code in code, tests, issues, commit messages or logs. Everything in `test/emulator` is invented.
- Pass for a browser or for Posti's app, send an `Origin` that isn't ours, work around a block, or ask more often than `src/posti/client.ts` does.
- Give the server background work or a schedule of its own, or change anything at Posti. An assistant's call, also from a routine or on its own initiative, is a person's use: the texts tell assistants to be proactive.
- Make up a delivery day, or say that a parcel doesn't exist because Posti shows nothing.
- Copy code from Posti's page. Facts about its interface are fine.
- Claim that Posti allows this, use Posti's logo, or make a page look like Posti's.
- Tell anyone to run `npx posti-mcp-app`: the name on npm isn't ours yet.

## How it's built

Shared by both versions:

- `src/posti/client.ts`: the only code that asks Posti for something: the pass, one search for each code, limits, and pauses after a no.
- `src/posti/parcel.ts`: reads one parcel. Never fails: what's missing is left out, what isn't understood is counted. `words.ts` has our words for Posti's names. `code.ts` finds the code in what a person pastes.
- `src/parcels.ts`: the person's list, and which codes Posti has to be asked about.
- `src/report.ts`: the texts of the answers. `src/server.ts`: the tools.
- `src/kept.ts`: what's remembered: values by name, each until its time, in SQLite. Synchronous, so nothing comes between reading and writing.
- `src/probe.ts`: what a person can show us of a real answer.

On a computer, `src/local`: `index.ts` is the command, one process for each assistant. They share a folder (`files.ts`), and a lock lets one at a time ask Posti.

On Cloudflare, `src/worker`:

- `index.ts`: OAuth, limits, and which page. It passes an assistant's request on to one Durable Object, `object.ts`, which does everything else.
- `relay.ts`: where requests to Posti leave from: the Worker's `fetch` handler, which `placement` runs in Finland. It doesn't apply to Durable Objects, so the object decides what's asked and when, and has the handler send it. Every call that may ask Posti goes through `visit()`. What was on its way when the handler was lost is sent once more, which counts against the limits. An assistant that hangs up doesn't end the handler before that's there. It's where the visitors are, not a way around a block: a 403 or 429 is one as soon as it begins, also when its page is lost.
- `vault.ts`: wrong PINs and disconnected assistants. `keys.ts`: sealing and signing.
- `words.ts`: every text on the pages, in both languages.
- `wrangler.jsonc`: people's copies get resource ids written into it. Never rename a binding, the class or the objects "owner" and "keyring", and only add migrations.
- `docs/update-posti-mcp-app.yml` is the update workflow for people's copies, which don't get `.github/`. The one in `.github/workflows` is the same file. A copy's workflow can't update itself, so its logic is in `scripts/merge-wrangler.mjs`.
- No script named `build`: Cloudflare would run it before each deploy.

## What's known about Posti's answers

Seen in December 2026, by a person: the two requests that the page makes, with one code, `PUBLIC_SHIPMENTS`, a page of 20 and the locale `en`. Both work without a browser. A parcel that's too old gives an empty list. The page of one parcel is `https://www.posti.fi/en/tracking/<code>`. The page's own reasons for "not found": a typing error, spaces or several codes, not handed over yet, and shipped more than 2.5 months ago.

Read in the page's own scripts: the names of the fields and of most values, and what the page makes of them. An exception replaces the usual opening hours. A locker's number ends at the slash. With `DELAYED`, the time is the first estimate.

**Not known:** which fields a visitor gets for a real parcel, how they're filled, whether a refused field comes back empty with an error beside it, whether other locales translate the events, and whether Posti answers Cloudflare, also from Finland. So no answer may need more than a status and the events, or even those.

After somebody has run the probe, correct `test/emulator`, the parser and this part. The probe's text itself stays out of the project.

## To be found

- `server.json` is the entry in the official MCP registry, which other lists copy. The job `registry` in the release workflow sends it at each release (GitHub's sign-in, no token). It leads only to the README: the program isn't on npm, and an address in it would look like a hosted server. Once somebody has tried a real parcel, change its description too.
- `glama.json` lets the owner claim the Glama listing. The README's first lines and questions use the words people search for. Claim nothing there that isn't true.

## Work

- `npm run check`, `npm test`, `npm run build:local`, `npm run build:check` (the Worker's bundle and its size). `npx playwright install chromium` once.
- `SIZES=1` prints some answers and their sizes, with `npx vitest run test/tools.test.ts --reporter=default`. `PAGES_OUT=file` saves the pages.
- Whatever a tool says must be the same in both versions: `test/worker/assistants.test.ts` asks both.
- Answers are short, and what the person has to do comes first.
- Tests stay on this computer (`test/support/offline.mjs` for Node.js, `--host-resolver-rules` for the browser), and wait for a result, not for a time.
- Each rule has a test that fails without it.
- Pages: one question, few words, Finnish and English, WCAG 2.2 AA.
- A pressed button says that its answer is on its way (`BUSY_SCRIPT` in `src/worker/html.ts`, on every page with a form). Every form must work without the script.
- Exact versions in package.json, the newest MCP SDK, few packages.
- Comments only for a why that isn't obvious. Conventional commits: release-please makes the releases from them.
