import { FRESH_MS } from "../parcels.js";
import { MOST_SEARCHES } from "../posti/client.js";

/** How Muse, which people set up by message, connects this server. */
export const musePrompt = (origin: string): string => `Connect my own Posti parcel server. It's at ${origin}. Follow ${origin}/muse.md for the setup.`;

export const museGuide = (origin: string): string => `# Connect this server in Muse

This file is for Muse. The user gave you only their server's address. Read this and do the rest.

## Connect it

Use the custom-connector setup. Save it as \`custom.posti\`. Copy each address exactly:

- MCP endpoint and resource: \`${origin}/mcp\` (Streamable HTTP)
- \`authorization_url\`: \`${origin}/authorize\`
- \`registration_url\`: \`${origin}/register\`, never \`/token\`
- Token: \`${origin}/token\`, for exchanging the code after sign-in and for refreshing access later, never for registering
- \`redirect_uri\`: Muse's own callback
- \`issuer_domain\`, \`domains\` and API host: \`${new URL(origin).host}\`
- Auth: OAuth 2.0 authorization code + PKCE, dynamic client registration
- Token endpoint auth method: \`none\` (no client secret)
- Scopes: none

Then give the user the sign-in link. They enter the PIN of their server on its own page. Never ask for it in the chat.

## Use it

Ask the server for its tools: this file doesn't name them, because updates add and change them. Each tool's description and annotations say what it does and whether it only reads.

Nothing changes at Posti: saving and removing a parcel only change the user's own list on this server.

## Be proactive

The tools that look up parcels only read, so use them on your own initiative, without asking first, and tell the user what matters.

- When a tracking code comes up, offer to save it.
- While a parcel is on its way, offer a routine that looks at the saved parcels each morning and evening. Tell them when one is ready for pickup, when its last pickup day is near, and when customs or a payment waits. Pass on what's marked NEW: it isn't marked again.
- A few times a day is enough. An answer is used again for ${FRESH_MS / 60_000} minutes, and at most ${MOST_SEARCHES.day} codes a day are looked up.
- When an answer says that Posti refused, or the user has to sign in again, tell them once and pause the routine until that's over.
- Tell a pickup code only to the user, never where others can read it.

## Check

Look at the saved parcels and tell the user in a sentence what you found. Then offer to look each morning and evening while a parcel is on its way, and to tell them when one can be picked up.
`;
