/** Invented parcels. No code, name or address here is anyone's. */
import type { Raw } from "./posti.js";

export const LOCKER = "JJFI64300000000000017";
export const SERVICE = "JJFI64300000000000025";
export const COMING = "JJFI64300000000000033";
export const CUSTOMS = "RR123456785CN";
export const DONE = "JJFI64300000000000041";

const event = (timestamp: string, eventDescription: string, city: string | null = null): Raw => ({ timestamp, eventDescription, city, reasonDescription: null });
const week = (opens: string, closes: string, saturday: [string, string] | null = null): Raw[] =>
  ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"].map((dayOfWeek, i) => {
    const [from, to] = i < 5 ? [opens, closes] : i === 5 && saturday ? saturday : [null, null];
    return { dayOfWeek, closed: from === null, open24h: false, opens: from, closes: to, validFrom: null, validThrough: null };
  });
/** 24 to 26 December 2026 */
const CHRISTMAS: Raw[] = [
  { closed: false, open24h: false, opens: "09:00", closes: "13:00", validFrom: "2026-12-24", validThrough: "2026-12-24" },
  { closed: true, open24h: false, opens: null, closes: null, validFrom: "2026-12-25", validThrough: "2026-12-26" },
];

const base = (code: string): Raw => ({
  shipmentId: `s-${code}`, shipmentType: "PARCEL", userRole: "ANONYMOUS_USER", displayId: code, displayName: null, references: [], delivery: null, pickupPoint: null, dropOffPoint: null, payments: [],
  status: { account: [], activeServices: [], main: "IN_TRANSPORT", subStatus: [], exception: null, redirectionReason: null }, callToAction: null, additionalActions: [], measurements: null, events: [], packages: [{ trackingNumber: code, events: [] }],
});
const status = (main: string, subStatus: string[] = [], exception: string | null = null, redirectionReason: string | null = null): Raw => ({ account: [], activeServices: [], main, subStatus, exception, redirectionReason });

/** In a parcel locker in a shop, with a code. Seen from 23 December 2026 */
export const inLocker = (code = LOCKER): Raw => ({
  ...base(code),
  displayName: "Kenkäkauppa Esimerkki Oy",
  delivery: { method: "PICKUP_POINT", restrictions: null, time: { type: "ESTIMATED", timestamp: "2026-12-22T22:00:00.000Z", timestampLatest: null }, destination: { name: "Maija Esimerkki", street: "Keksitty katu 5 A 12", postcode: "00999", city: "HELSINKI" } },
  pickupPoint: {
    type: "LOCKER", status: "SHELVED", lastCollectionDate: "2026-12-29", codPayableOnLocation: false, pupCode: "0099901",
    pickupDetails: { identification: "PIN", pickupMethod: "LOCKER_CODE", pinCode: "731946", lockerId: "14/2", shelfId: null, itemId: null },
    address: { streetAddress: "Keksintie 1", specificLocation: "Next to the entrance", postcode: "00999", city: "HELSINKI", publicName: "Parcel locker, K-Market Esimerkki" },
    openingHours: week("07:00", "22:00", ["09:00", "21:00"]),
    exceptions: CHRISTMAS,
  },
  status: status("READY_FOR_PICKUP"),
  events: [event("2026-12-23T12:02:11.000Z", "The item is ready for pickup in the parcel locker", "HELSINKI"), event("2026-12-23T03:40:00.000Z", "The item is in transport", "VANTAA"), event("2026-12-21T16:13:19.000Z", "The item has been registered")],
});

/** At a service point, with cash on delivery */
export const atServicePoint = (code = SERVICE): Raw => ({
  ...inLocker(code),
  displayName: null,
  pickupPoint: { ...(inLocker()["pickupPoint"] as Raw), type: "POSTI_SERVICE_POINT", lastCollectionDate: "2026-12-26T21:59:59.000Z", codPayableOnLocation: true, pickupDetails: { identification: "SHOW_ID", pickupMethod: null, pinCode: null, lockerId: null, shelfId: "B27", itemId: null }, address: { streetAddress: "Asemakuja 3", specificLocation: null, postcode: "00998", city: "HELSINKI", publicName: "Posti Esimerkki" } },
  payments: [{ type: "COD", amount: 25.9, currency: "EUR", paid: false }],
  callToAction: { type: "PAY_CASH_ON_DELIVERY", url: "https://www.posti.fi/pay?key=private", actionTarget: "POSTI_INTERNAL" },
});

/** On its way to the door, with a time that Posti has confirmed */
export const coming = (code = COMING, type = "CONFIRMED"): Raw => ({
  ...base(code),
  delivery: { method: "DESTINATION_ADDRESS", restrictions: null, time: { type, timestamp: "2026-12-28T15:00:00.000Z", timestampLatest: "2026-12-28T19:00:00.000Z" }, destination: null },
  status: status("IN_TRANSPORT"),
  events: [event("2026-12-23T03:40:00.000Z", "The item is in sorting", "VANTAA")],
});

/** From outside the EU: the recipient has to clear customs */
export const inCustoms = (code = CUSTOMS): Raw => ({ ...base(code), status: status("IN_TRANSPORT", ["UNDECLARED", "NON_IOSS", "HANDLING_FEE_NOT_PAID"]), callToAction: { type: "CLEAR_CUSTOMS", url: "https://tulli.fi/", actionTarget: "EXTERNAL_BROWSER" }, events: [event("2026-12-20T08:00:00.000Z", "The item has arrived in Finland", "VANTAA")] });

export const delivered = (code = DONE, at = "2026-12-21T14:30:00.000Z"): Raw => ({ ...base(code), delivery: { method: "PICKUP_POINT", time: null }, status: status("DELIVERED"), events: [event(at, "The item has been delivered", "HELSINKI")] });

export { base, event, status };
