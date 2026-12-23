/**
 * Posti's own names for things, as its tracking page listed them in December
 * 2026, and what this program says for them. `null`: known, and not worth a word
 * to the person. A name that isn't here is shown as Posti wrote it.
 */
type Words = Record<string, string | null>;

export const STATUS: Words = {
  WAITING: "Posti is waiting to get it from the sender",
  ORDER_RECEIVED: "Posti is waiting to get it from the sender",
  RECEIVED: "Posti has it",
  IN_TRANSPORT: "On its way",
  IN_DELIVERY: "Being delivered",
  READY_FOR_PICKUP: "Ready for pickup",
  DELIVERED: "Delivered",
  RETURN_WAITING: "A return: Posti is waiting to get it",
  RETURN_IN_TRANSPORT: "On its way back to the sender",
  RETURN_READY_FOR_PICKUP: "Went back, and is ready for the sender to pick up",
  RETURN_DELIVERED: "Went back to the sender",
  UNKNOWN: "Posti gives no status for it",
};

export const SUB_STATUS: Words = {
  ABROAD: "still abroad, before Posti in Finland has it",
  DECLARED: "cleared by customs",
  DO_NOT_DECLARE: null,
  HANDLING_FEE_NOT_PAID: null,
  IOSS: null,
  IOSS_NOT_OK: null,
  ITEM_DECLINED: "the delivery was cancelled, so it goes back to the sender",
  LAST_MILE: "will be delivered soon",
  MARKED_AS_DROPPED_OFF: "the sender says it was dropped off",
  MISSING_PDDP_PAYMENT: null,
  MISSING_PRODUCT_ID: null,
  MULTI_SHIPMENT_SHELVING: "several parcels are in the same locker, so take them all",
  NON_IOSS: null,
  NO_CUSTOMS_VALUE: null,
  PICKUP_POINT_CHANGED_BY_USER: "the recipient changed the pickup point",
  RETURNED_FROM_CUSTOMS: "came back from customs",
  RETURNED_MISSING_CUSTOMS_DATA: null,
  SENDING_LABEL_PRINTED: "the sender has printed its label",
  UNDECLARED: "waits for customs clearance",
};

export const EXCEPTION: Words = {
  CUSTOM_CLEARANCE_ENDING_SOON: "The time for clearing customs ends soon.",
  DO_NOT_DECLARE: "It wasn't declared to customs in time, so it goes back to the sender. Don't try to declare it any more.",
  HOME_DELIVERY_FAILED: "Home delivery failed, so it was taken to a pickup point.",
  HOME_DELIVERY_FAILED_CONTACT_PENDING: "Home delivery failed. Posti will say what happens next.",
  HOME_DELIVERY_FAILED_EN_ROUTE_TO_PICKUP_POINT: "Home delivery failed, so it's being taken to a pickup point.",
  HOME_DELIVERY_FAILED_PHONE_CALL_PENDING: "Home delivery failed. Posti will call about a new time.",
  HOME_DELIVERY_SELECTION_FULFILLMENT_FAILURE: "The chosen delivery time has to change.",
  HOME_DELIVERY_WILL_BE_RETURNED: "It couldn't be delivered, so it goes back to the sender.",
  LAST_MILE_DELAYED: "The delivery is running late.",
  LOCKER_RESERVATION_EXPIRED: "The sender's locker reservation has ended.",
  LOW_COST_DELIVERY_FAILED: "It couldn't be delivered to the home, so it goes to a pickup point.",
  LOW_COST_TOO_LARGE: "It's too large for the mailbox or doorstep, so it goes to a pickup point.",
  MISSING_PDDP_PAYMENT: "Customs or handling fees weren't paid, so it goes back to the sender.",
  MISSING_PRODUCT_ID: "The sender left out what customs needs, so it goes back to the sender.",
  NON_TRACKABLE_SHIPMENT: "It goes to the mailbox, and tracking may not show every step.",
  PICKUP_POINT_DELAYED: "It comes later than planned.",
  PICKUP_POINT_RUNNING_OUT_OF_SPACE: "The pickup point is filling up, so it may change.",
  REDIRECTED_TO_NEW_PICKUP_POINT: "The pickup point was changed.",
  RETURN_MISSING_CUSTOMS_DATA: "The sender left out what customs needs, so it goes back to the sender.",
  XXS_DELIVERY_FAILED: "It couldn't be delivered to the mailbox, so it goes to a pickup point.",
};

export const REDIRECTION: Words = {
  INCLUDES_CASH_ON_DELIVERY: "Cash on delivery is paid there.",
  LOCKER_FULL: "The first one had no free locker of the right size.",
  POSTI_SERVICE_POINT_FULL: "The first one was full.",
  TOO_LARGE_FOR_LOCKER: "It's too large for a parcel locker.",
};

/** What the person has to do. The others only offer or show something */
export const TO_DO: Words = {
  CLEAR_CUSTOMS: "clear customs at tulli.fi",
  CLEAR_CUSTOMS_IOSS_NOT_OK: "clear customs at tulli.fi",
  PAY_CASH_ON_DELIVERY: "pay the cash on delivery",
  PAY_HANDLING_FEE: "pay Posti's handling fee",
  PAY_SMALL_ACCESSORIES: "pay a small extra fee",
  SELECT_DELIVERY_TIME: "choose a delivery time",
  CHANGE_DELIVERY_METHOD: null,
  LAST_MILE_ENTER_INSTRUCTIONS: null,
  LAST_MILE_VIEW_MAP: null,
  MAINTAIN_CURRENT_PICKUP_POINT: null,
  MARK_AS_DROPPED_OFF: null,
  OPEN_SERVICE_POINTS_MAP: null,
  RECEIVING_INSTRUCTIONS: null,
  RESPOND_TO_CSAT: null,
  RESPOND_TO_SENDING_CSAT: null,
  SELECT_SENDING_LOCATION: null,
};

export const METHOD: Words = {
  DESTINATION_ADDRESS: "to the recipient's address",
  HOME_DELIVERY_DURING_WORKING_HOURS: "to the recipient's address on a working day, 08:00–16:00",
  LETTER_PROCESS: "to the mailbox",
  LOW_COST: "to the mailbox or doorstep",
  PICKUP_POINT: "to a pickup point",
  YARD: "to the recipient's yard",
};

export const RESTRICTION: Words = {
  ALCOHOL_18: "The recipient's age is checked: 18 or over, with an identity document.",
  ALCOHOL_20: "The recipient's age is checked: 20 or over, with an identity document.",
};

export const PLACE: Words = {
  LOCKER: "parcel locker",
  LOCKER_OUTDOOR: "outdoor parcel locker",
  LOCKER_PRIVATE: "parcel locker in the building",
  POSTI_SERVICE_POINT: "service point",
  UNKNOWN: null,
};
export const PLACE_STATUS: Words = { PLANNED: null, SHELVED: null, USER_CONFIRMED: null };

export const IDENTIFICATION: Words = {
  PIN: "The pickup code is enough, no identity document needed.",
  POWER_OF_ATTORNEY: "Take an identity document. Someone else needs a power of attorney.",
  RECIPIENT_ONLY: "Only the recipient can get it, with an identity document.",
  SHOW_ID: "Take an identity document.",
};

export const PAYMENT: Words = { COD: "cash on delivery", SMALL_ACCESSORIES: "a small extra fee" };
export const TIME_TYPE: Words = { CONFIRMED: null, DELAYED: null, ESTIMATED: null, ESTIMATION_OF_DELIVERY_TIME_SELECTION: null, SELECTED: null };

/** Names that only the probe asks about */
const OTHERS = `L L_PLUS M M_PLUS S S_PLUS UNKNOWN XL XXL XXL_PLUS XXL_PLUS_2 XXS
EXPRESS_FREIGHT FREIGHT LETTER PARCEL PARCEL_GROUP SMALL_PARCEL
ANONYMOUS_USER PUBLIC_READER RECEIVER SENDER DOORSTEP MAILBOX KNOCK_DOOR RING_BELL SILENT_BEHIND_DOOR
LOCKER_CODE PICKUP_CODE QR_CODE ERRAND_CODE ALTERNATIVE_TRACKING_CODE CONSIGNOR DELIVERY_GROUP INVOICING_CODE MPS_COD_GROUP POSTI_ORDER_NUMBER
CARRY_AND_INSTALL_SERVICE PACKAGING_REMOVAL_SERVICE RECYCLING_SERVICE SAME_DAY_DELIVERY REMOVED_BY_USER UNSEEN_CHANGES
EXTERNAL_BROWSER POSTI_EXTERNAL POSTI_INTERNAL MONDAY TUESDAY WEDNESDAY THURSDAY FRIDAY SATURDAY SUNDAY
CANCEL_SENDING_LOCKER_RESERVATION CHANGE_PICKUP_POINT DECLINE_ITEM DOWNGRADE_TO_NON_CARRYING EXTEND_SENDING_LOCKER_RESERVATION EXTEND_STORAGE_TIME
RESERVE_SENDING_LOCKER RETURN_PARCEL UPGRADE_TO_CARRYING UPGRADE_TO_HOME_DELIVERY UPGRADE_TO_HOME_DELIVERY_BEFORE_SORTING
EUR KG G CM M3 MM LDM PCS`;
export const KNOWN_NAMES = new Set([...[STATUS, SUB_STATUS, EXCEPTION, REDIRECTION, TO_DO, METHOD, RESTRICTION, PLACE, PLACE_STATUS, IDENTIFICATION, PAYMENT, TIME_TYPE].flatMap(Object.keys), ...OTHERS.split(/\s+/)]);
