/**
 * Posti, imitated: a visitor's pass and the search of the tracking page. Built
 * after what was seen in December 2026 (the two requests, and an empty answer)
 * and the page's own list of fields. How a real parcel is filled in is a guess
 * until a probe has shown it. Strict about what's asked, and gives only the
 * fields that were asked for.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export type Raw = { [key: string]: unknown };

/** The fields that Posti's page asks for; any other is an error there */
const HOURS = "closed open24h opens closes validFrom validThrough";
const ADDRESS = "address { streetAddress specificLocation postcode city publicName }";
const SCHEMA = selection(`{ shipmentId shipmentType userRole displayId displayName references { type reference }
delivery { method restrictions signatureRequired result information { arrivalAnnouncement } time { type timestamp timestampLatest } destination { name street postcode city } }
pickupPoint { type lastCollectionDate codPayableOnLocation status pupCode pickupDetails { identification pickupMethod pinCode lockerId shelfId itemId } ${ADDRESS} openingHours { ${HOURS} dayOfWeek } exceptions { ${HOURS} } }
dropOffPoint { type pupCode ${ADDRESS} openingHours { ${HOURS} dayOfWeek } exceptions { ${HOURS} } sendingDetails { method pinCode lockerId errandCode reservationExpiration { earliest latest } } }
payments { type amount currency paid } status { account activeServices { type } main subStatus exception redirectionReason }
callToAction { type url actionTarget } additionalActions { type url actionTarget }
measurements { size weight { unit value } height { unit value } width { unit value } length { unit value } volume { unit value } packageQuantity { unit value } loadingMeters { unit value } freightWeight { unit value } }
events { city eventDescription reasonDescription timestamp } packages { trackingNumber events { city eventDescription reasonDescription timestamp } } }`);

interface Fields {
  [name: string]: Fields | true;
}
/** "{ a b { c } }" as an object */
function selection(text: string): Fields {
  const words = text.match(/\w+|[{}]/g) ?? [];
  let at = 1;
  const read = (): Fields => {
    const fields: Fields = {};
    while (words[at] !== "}") {
      const name = words[at++];
      if (name === undefined) throw new Error("Not closed");
      if (words[at] === "{") {
        at++;
        fields[name] = read();
      } else fields[name] = true;
    }
    at++;
    return fields;
  };
  return read();
}

export interface Heard {
  host: string;
  path: string;
  method: string;
  headers: IncomingMessage["headers"];
  /** The search's variables */
  variables: { searchTerms: string[]; locale: string } & Raw;
  body: string;
}
/** `stops`: its page begins and never ends */
type Instead = { status?: number; headers?: Record<string, string>; body?: string; stops?: boolean } | "hang up" | undefined;

const token = (n: number, ends: number): string => [{ alg: "none" }, { sub: `visitor-${n}`, exp: Math.floor(ends / 1000) }].map((part) => Buffer.from(JSON.stringify(part)).toString("base64url")).join(".") + ".signature";

export class FakePosti {
  /** What's found for a code */
  parcels = new Map<string, Raw[]>();
  heard: Heard[] = [];
  /** How long a pass is good */
  passMs = 3_600_000;
  /** Fields that a visitor doesn't get, by their last name */
  withheld = new Set<string>();
  /** Another answer than the usual, for the tests of what goes wrong */
  instead: (heard: Heard) => Instead | Promise<Instead> = () => undefined;
  now: () => number = Date.now;
  private passes = new Map<string, number>();
  private server: Server | undefined;
  url = "";

  add(code: string, ...parcels: Raw[]): this {
    this.parcels.set(code, parcels);
    return this;
  }
  /** The requests that were a search */
  get searches(): Heard[] {
    return this.heard.filter((h) => h.host === "graphql.posti.fi");
  }
  get asked(): string[] {
    return this.searches.flatMap((h) => h.variables.searchTerms);
  }
  get passCount(): number {
    return this.heard.length - this.searches.length;
  }
  endPasses(): void {
    this.passes.clear();
  }

  async start(): Promise<this> {
    this.server = createServer(this.handle).listen(0, "127.0.0.1");
    await new Promise((done) => this.server!.once("listening", done));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }
  stop(): void {
    this.server?.close();
    this.server?.closeAllConnections();
  }

  handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks).toString("utf8");
    const heard: Heard = { host: String(req.headers.host), path: String(req.url), method: String(req.method), headers: req.headers, variables: {} as Heard["variables"], body };
    this.heard.push(heard);
    const answer = (status: number, value: unknown, headers: Record<string, string> = {}) => res.writeHead(status, { "Content-Type": "application/json", ...headers }).end(typeof value === "string" ? value : JSON.stringify(value));
    if (heard.host === "graphql.posti.fi") heard.variables = (JSON.parse(body) as { variables: Heard["variables"] }).variables;
    const other = await this.instead(heard);
    if (other === "hang up") return void req.socket.destroy();
    if (other?.stops) return void res.writeHead(other.status ?? 200, other.headers).write("{");
    if (other) return void answer(other.status ?? 200, other.body ?? "", other.headers);

    const where = `${heard.method} ${heard.host}${heard.path}`;
    if (where === "POST auth-service.posti.fi/api/v1/anonymous_token") {
      if (body) return void answer(400, { message: "No body is sent" });
      const ends = this.now() + this.passMs;
      const [id, role] = [token(this.passes.size, ends), token(this.passes.size + 1, ends)];
      this.passes.set(`${role} Bearer ${id}`, ends);
      return void answer(200, { id_token: id, role_tokens: [{ type: "anonymous", token: role }] });
    }
    if (where !== "POST graphql.posti.fi/graphql") return void answer(404, {});
    if ((this.passes.get(`${req.headers["authorization"]} ${req.headers["x-posti-token"]}`) ?? 0) <= this.now()) return void answer(401, { errors: [{ errorType: "UnauthorizedException", message: "Token has expired." }] });
    const { operationName, query } = JSON.parse(body) as { operationName: string; query: string };
    const { searchTerms, page, pageSize, type, role, locale } = heard.variables;
    const right = operationName === "SearchShipments" && page === 1 && Number.isInteger(pageSize) && type === "PUBLIC_SHIPMENTS" && role === null && typeof locale === "string" && Array.isArray(searchTerms);
    const asked = selection(query.slice(query.indexOf("{ ", query.indexOf("hits")))) as Fields;
    if (!right || !within(asked, SCHEMA)) return void answer(200, { data: null, errors: [{ errorType: null, path: null, message: "Validation error" }] });

    // Posti's page says to search for one code at a time
    const found = searchTerms.length === 1 ? (this.parcels.get(searchTerms[0]!) ?? []) : [];
    const errors: object[] = [];
    const hits = found.map((parcel, i) => this.pick(inLocale(parcel, locale), asked, ["consumerSearchShipments", "hits", i], errors));
    return void answer(200, { data: { consumerSearchShipments: { hits } }, ...(errors.length && { errors }) });
  };

  private pick(value: unknown, asked: Fields | true, path: (string | number)[], errors: object[]): unknown {
    if (value === undefined || value === null) return null;
    if (asked === true) return value;
    if (Array.isArray(value)) return value.map((one, i) => this.pick(one, asked, [...path, i], errors));
    return Object.fromEntries(
      Object.entries(asked).map(([name, of]) => {
        const at = [...path, name];
        if (this.withheld.has(name)) {
          errors.push({ path: at, data: null, errorType: "Unauthorized", message: `Not Authorized to access ${name}` });
          return [name, null];
        }
        return [name, this.pick((value as Raw)[name], of, at, errors)];
      }),
    );
  }
}

const within = (asked: Fields, known: Fields): boolean => Object.entries(asked).every(([name, of]) => Object.hasOwn(known, name) && (known[name] === true ? of === true : of !== true && within(of, known[name] as Fields)));

/** Whether the real one translates the events isn't known; this one does */
const inLocale = (parcel: Raw, locale: string): Raw => (locale === "en" ? parcel : { ...parcel, events: ((parcel["events"] ?? []) as Raw[]).map((e) => ({ ...e, eventDescription: `(${locale}) ${String(e["eventDescription"])}` })) });
