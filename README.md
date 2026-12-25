# posti-mcp-app: an MCP server for Posti parcels in Finland

Ask Claude, ChatGPT, Muse or another AI assistant about your parcels at Posti, by tracking code, with a free MCP server that you run yourself. For example:

- Where is this parcel, and when does it come?
- Is anything ready to pick up? Until when, where, and is it open today?
- What's the code for the locker?
- Save this one as "shoes".
- Do I have to pay or clear customs for anything?

> **Unofficial.** It isn't made by, connected to or approved by Posti.

> **Not tried with a real parcel yet.** Asking Posti's page and getting "nothing found" was seen in December 2026. How a real parcel looks to it is a guess, made from the page itself. Until somebody has tried it, check what matters on [Posti's own page](https://www.posti.fi/en/tracking). [You can help](#what-may-not-work-yet).

**Suomeksi:** Kysy tekoälyavustajaltasi, kuten ChatGPT:ltä tai Claudelta, missä Postin pakettisi on ja milloin sen voi noutaa. Tarvitset vain lähetystunnuksen. Palvelin on maksuton, ja otat sen itse käyttöön omalla Cloudflare-tililläsi tai tietokoneellasi. Epävirallinen: se ei ole Postin tekemä eikä hyväksymä. Sitä ei ole vielä kokeiltu oikealla paketilla. Ohjeet ovat englanniksi.

## How it asks Posti

It looks a code up the way Posti's public tracking page does for anyone, without an account. That isn't a documented interface: Posti can change it or refuse it at any time, and then this stops working. We don't claim that Posti allows it. Nobody registers or logs in, so OmaPosti's terms, which its registered users accept, don't come into it.

- Each request names this program and its version. It never passes for a browser or for Posti's app.
- It never asks by itself, only when your assistant looks something up: because you asked, in a routine that you've set up, or because it thinks that it helps you. One code at a time. The answer is used again for 5 minutes. At most 20 codes a minute and 400 a day.
- When Posti says no, it stops for 15 minutes or an hour, or as long as Posti asks. It never looks for a way around.

## What it can do

| You want to | It uses |
|---|---|
| Look up one or more codes | `posti_track` |
| See your saved parcels: what's new, and the ones that need you first | `posti_my_parcels` |
| Save a code, with a name if you like | `posti_save_parcel` |
| Remove one from your list | `posti_remove_parcel` |

An answer looks like this:

> JJFI64300000000000017: Ready for pickup
> - Pick it up by Tue 29 Dec 2026 (in 6 days)
> - Where: Parcel locker, K-Market Esimerkki, Keksintie 1, 00999 HELSINKI (Next to the entrance)
> - Hours: today 07:00–22:00, open now; tomorrow 09:00–13:00 (special hours)
> - Getting it: locker 14, code 731946 (private). The pickup code is enough, no identity document needed.

It says whether a delivery day is confirmed, an estimate or not known, and never makes one up. When Posti leaves something out, such as the pickup code, it says so.

It changes nothing at Posti. To pay, clear customs or change the pickup point, it gives you the address of Posti's page. It doesn't watch your parcels or send notifications by itself, but your assistant can look [in a routine](#does-it-tell-me-when-a-parcel-arrives).

Your list holds up to 20 parcels. A delivered one leaves it 14 days after its last event, and one that nothing is heard of after 90 days.

## What may not work yet

- **Everything about a real parcel.** Which parts Posti gives to someone without an account isn't known. The pickup place, the last day and the locker code may be missing. They're then in Posti's message to the recipient or in the OmaPosti app.
- **On Cloudflare with the real Posti.** Posti may refuse requests from Cloudflare.

With a parcel from the last 2.5 months you can help. Follow the steps for [your own computer](#on-your-own-computer), then run `npm run probe` in the program's folder and paste the code there. It shows which parts of the answer are filled, without what they say. [Send us that text](https://github.com/chenhunghan/posti-mcp-app/issues), never the code.

## Two ways to run it

Both do the same, and are free.

| | [On Cloudflare](#on-cloudflare) | [On your own computer](#on-your-own-computer) |
| --- | --- | --- |
| Works with | any assistant, also on your phone and the web | assistants on that computer |
| Works while | always | the computer is on |
| Your list is kept | in your own Cloudflare account | on your computer only |
| You need | a Cloudflare and a GitHub account | [Node.js](https://nodejs.org) 22.19 or newer |

## On Cloudflare

You need a free [Cloudflare](https://dash.cloudflare.com/sign-up) account and a free [GitHub](https://github.com/signup) account. Cloudflare puts your own copy of this program on GitHub, and runs your server from it.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/chenhunghan/posti-mcp-app)

1. Press **Deploy to Cloudflare**, log in, and connect GitHub when it asks. Tick **Create private Git repository**.
2. Enter **OWNER_PIN**: a new PIN that only you know, at least 4 characters. Leave everything else as it is, and press **Deploy**.
3. Open your server's address, `https://posti-mcp-app.<you>.workers.dev`. It shows how to add it to your assistant.
4. On the same page, open **Settings**, then **Updates**, and follow the steps.

Never type your PIN into a chat: your server asks for it on its own page.

### Updates

Your copy looks for a new version every day, and Cloudflare then updates your server. Your PIN, parcels and assistants stay. To update at once: your copy on GitHub, then *Actions* → **Update posti-mcp-app** → *Run workflow*.

Whoever controls this repository can then change what your server does. Turn updates on only if you trust that. Without them your server stays as it is, also when Posti changes something and it stops working.

### Removing it

Delete the Worker in Cloudflare, and your copy on GitHub.

## On your own computer

For assistants that run on that computer, such as Claude Code and Claude Desktop. It isn't on npm, so you build it yourself, with [Git](https://git-scm.com) and Node.js:

```sh
git clone https://github.com/chenhunghan/posti-mcp-app.git
cd posti-mcp-app
npm ci && npm run build:local
```

For Claude Code, then run this in the same folder:

```sh
claude mcp add --scope user posti -- node "$PWD/dist/index.js"
```

For another assistant, add a local (stdio) MCP server there, with the command `node` and the full path of `dist/index.js`.

**To update,** run `git pull && npm ci && npm run build:local` in the folder, and restart your assistant.

**To delete it,** run `node dist/index.js reset` in the folder, which deletes the saved parcels. Then remove the server from your assistant, and delete the folder.

## What's kept

Your list: the codes, the names you gave, and what Posti last said about them, also a pickup code. And for an hour at most, the pass that Posti gives to every visitor. A code that you only look up isn't saved. On Cloudflare both are encrypted, and stored and used inside the EU.

Nothing is logged, and nothing is sent anywhere except to Posti and to your assistant. **What you ask about goes to the company behind your assistant,** pickup codes too. Details: [SECURITY.md](SECURITY.md).

## When something is wrong

- **"Posti shows nothing for this code"** doesn't mean there's no parcel. Often it isn't handed over to Posti yet. Or the code has a typing error, another carrier has the parcel, or it was sent more than about 2.5 months ago.
- **"Posti turned this program's requests away"**: wait until the time it says. Posti's own page may still work.
- **You forgot your PIN**: in Cloudflare, open your Worker, then *Settings* → *Variables and Secrets*, and change `OWNER_PIN`.

Never put a tracking code in a public issue: it shows your parcel to anyone.

## Questions and answers

### Is there an MCP server for Posti?

This is one, unofficial. It looks parcels up by tracking code, without a Posti account, and [hasn't been tried with a real parcel yet](#what-may-not-work-yet).

### How do I ask Claude or ChatGPT where my parcel is?

Set this server up, add it to your assistant, and ask *"Where is my parcel?"* with the tracking code. Claude Desktop and Claude Code can use it [on your own computer](#on-your-own-computer). ChatGPT, Muse, and Claude on the web or your phone need it [on Cloudflare](#on-cloudflare).

### Does it tell me when a parcel arrives?

Not by itself. If your assistant can run routines, ask it: *"Look at my parcels each morning and evening, and tell me when one can be picked up."* A few times a day is enough. Posti's own messages and the OmaPosti app tell you without that.

## Development

```sh
npm ci
npx playwright install chromium
npm run check && npm test
npm run dev                    # the Worker on this computer; put OWNER_PIN in .dev.vars first
```

The tests never reach Posti: [test/emulator](test/emulator) imitates it, with invented parcels. [AGENTS.md](AGENTS.md) says how the program is built, and what's known about Posti's answers.

## Licence

[MIT](LICENSE). Posti and OmaPosti are trademarks of their owner.
