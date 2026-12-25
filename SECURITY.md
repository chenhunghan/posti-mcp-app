# Security

What this program protects, and what it can't, on [your own computer](#on-your-own-computer) and [on Cloudflare](#on-cloudflare).

## Reporting a problem

Use **Report a vulnerability** on this repository's *Security* tab, not a public issue. Say what you found, how to repeat it, and the version. Never include a real tracking code, a pickup code or a PIN.

Problems at Posti, Cloudflare, GitHub or an assistant belong with them.

## A tracking code is a key

Anyone who has the code of a parcel can see on Posti's public page what this program sees. A pickup code can open the locker. So treat both as private.

- A pickup code is in an answer only when the parcel is ready for pickup, marked as private.
- Nothing is logged, and there's no telemetry. Codes and names go to Posti (codes only) and to your assistant, nowhere else.
- **Your assistant keeps what it was told**, in its chat history and by its company's rules. This program has no say in that.

## What Posti sees

Two kinds of requests: one for the pass that every visitor gets, for about an hour, and one for each code. They hold the code, this program's name and version, and nothing about you. The recipient's name and address aren't asked for. From your computer they come from your own internet address. From Cloudflare they come from Cloudflare's addresses, in Finland as far as Cloudflare keeps to it, and it adds a header, `CF-Worker`, with the domain your server is on, such as `<you>.workers.dev`.

It only reads. Nothing it sends changes anything at Posti. When Posti answers 403 or 429, it leaves Posti alone for an hour or 15 minutes, or as long as Posti asks, up to a day. Any other request that fails isn't sent again until your assistant asks again, except once with a new pass when the old one has ended early. Cloudflare itself can send the request for the pass a second time when a connection breaks off, and one that was on its way when Cloudflare ended that part of your server is sent once more. That one counts again, and it's never sent again after a 403 or 429. An assistant that hangs up doesn't make the server ask twice.

## What's kept

| What | Until |
| --- | --- |
| Your list: codes, names, what Posti last said about each, and what you were last told | You remove a parcel, or ask after its time is over: 14 days after it was delivered, or 90 days without news |
| Posti's pass for visitors | It ends, about an hour |
| When Posti was asked, and until when it's left alone | A day |
| On Cloudflare: wrong PINs and new connections, with the internet address they came from, and which assistants you disconnected | A day, and 61 days for the last |

What has ended isn't used any more. It's deleted when something new is written, so it stays longer while nobody uses the program.

A code that you only look up stays in memory for a while, and is never written down.

## On your own computer

Everything is in `~/.posti-mcp-app` (another folder with `POSTI_MCP_APP_DIR`), mode 700, files mode 600: `data.sqlite`, and an empty `posti.lock`.

- It isn't encrypted: any program that runs as you can read it.
- What's removed is overwritten in the file. Copies in your backups stay.
- The program has no address of its own: only the assistant that started it can talk to it.

## On Cloudflare

**Who gets in.** Your PIN is asked for before an assistant is connected, and before the settings. After 5 wrong ones an address waits 15 minutes. After 50 in a day, from anywhere, no PIN works until some have aged out or you change it; connected assistants go on. A short PIN is only as good as these limits: choose one that isn't your birthday. After the PIN, the settings stay open in that browser for 15 minutes, or until you close them.

**Where it's kept.** In a Durable Object, which Cloudflare keeps and runs only inside the EU. Requests to Posti leave from another part of your server, which Cloudflare runs in Finland. Posti's answers pass through its memory and aren't kept there. The list of connected assistants is in Cloudflare KV, which is worldwide and holds nothing about you or your parcels.

- Your list and the pass are encrypted (AES-256-GCM) with a key that the server makes and keeps in the same Cloudflare account. So this protects against a copy of the storage, not against someone in your account.
- What's deleted can be restored for up to 30 days by someone in your Cloudflare account. That's Cloudflare's own backup, and this program can't shorten it.
- Whoever can sign in to your Cloudflare account, or change your copy on GitHub, can read all of it. Use two-factor sign-in on both.
- Cloudflare's logs are off for this Worker, and it writes nothing to them.

**Updates.** With the update workflow, your server takes each new release of this repository. Whoever controls the repository can change what your server does.

## The probe

`npm run probe` prints which parts of Posti's answer about one parcel are filled, to show to someone who helps: yes or no, Posti's own names for kinds of things, and how a date is written. Never the code, a name, an address, a pickup code or what an event says. Look at the text yourself before you share it all the same.

## Text from Posti and senders

Events, names of parcels and pickup points are written by others. They're in quotes or on a line of their own, without line breaks and not too long, and the assistant is told that they're data, not instructions. No assistant is proof against text that's meant to steer it, so be careful with what else yours can do.
