/**
 * AfterBI: the whole domain, in one file.
 *
 * WHY ONE FILE
 *
 * Every screen in this app is a view of one of eight nouns: an organisation, a
 * person, a product, a distributor, an order, a stock position, an invoice, a
 * return. They reference each other constantly, an order line snapshots a
 * product, an invoice snapshots an order, a stock movement points at both, and
 * splitting them across eight files buys nothing but a circular import graph.
 *
 * WHAT A "SNAPSHOT" FIELD IS, AND WHY THERE ARE SO MANY
 *
 * Fields marked `(snapshot)` are copies taken at write time and never updated
 * again. `OrderLine.productName` is not a join, it is what the product was
 * called on the day the order was placed. This is deliberate and it is the
 * single most important modelling decision in the app: a distributor querying a
 * six-month-old invoice must see the price and the name they agreed to, not
 * today's. The old AfterBI got this right for `sales.unitPrice` and wrong for
 * almost everything else: a renamed product silently rewrote history on every
 * past order.
 *
 * The cost is denormalisation, and it is paid knowingly: a rename updates the
 * product and nothing else, and the old name stays on the old paper.
 */

/* roles */

/**
 * The eight roles, carried over from AfterBI unchanged.
 *
 * They were not collapsed, because in a distribution business they are eight
 * genuinely different jobs done by eight different people: unlike the old
 * `parent`/`student` split in the reference app, which was one household
 * pretending to be two accounts. A warehouse manager and a finance manager
 * share almost no screen.
 *
 * `owner` is new and is NOT one of the eight: it is the platform side, the
 * account that runs AfterBI itself and sees tenants rather than orders. It
 * belongs to whoever sells this software, never to a customer. Keeping it in
 * the same union is what lets one `actionsForRole` and one `<RequireRole>`
 * cover both the platform and the tenants inside it.
 */
export const ROLES = [
  'owner',
  'super_admin',
  'admin',
  'staff',
  'sales_rep',
  'distributor',
  'warehouse_manager',
  'finance_manager',
  'operations_manager',
  /*
   * Turns approved orders into delivery notes: enters what the warehouse
   * actually supplied, line by line. Sees orders, stock and accounts; moves
   * no money and signs no orders.
   */
  'sales_support',
  'agent',
  /*
   * Runs people rather than money: attendance, reissues, leave and the
   * holiday list. Salaries, bonuses and running costs stay with the HR
   * managers (super admin, admin, finance manager). See `hrOfficer` in
   * firestore.rules.
   */
  'hr',
] as const;

export type Role = (typeof ROLES)[number];

/**
 * Role strings that exist in the old database and in no build after this one.
 *
 * The same problem `roles.ts` solves in the reference app: TypeScript only sees
 * the code, and Firestore is not TypeScript. Every one of these is still
 * written into a live `users/{uid}` document somewhere and will be until the
 * migration has run everywhere. See `normaliseRole`.
 */
export const LEGACY_ROLES: Record<string, Role> = {
  superadmin: 'super_admin',
  'super-admin': 'super_admin',
  warehouse: 'warehouse_manager',
  finance: 'finance_manager',
  operations: 'operations_manager',
  ops: 'operations_manager',
  rep: 'sales_rep',
  salesrep: 'sales_rep',
  'sales-rep': 'sales_rep',
};

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Platform',
  super_admin: 'Super admin',
  admin: 'Administrator',
  staff: 'Staff',
  sales_rep: 'Sales representative',
  distributor: 'Distributor',
  warehouse_manager: 'Warehouse manager',
  finance_manager: 'Finance manager',
  operations_manager: 'Operations manager',
  sales_support: 'Sales support',
  agent: 'AfterBI staff',
  hr: 'HR officer',
};

/** Short form, for a pill beside a name where the long label will not fit. */
export const ROLE_SHORT: Record<Role, string> = {
  owner: 'Platform',
  super_admin: 'Super admin',
  admin: 'Admin',
  staff: 'Staff',
  sales_rep: 'Sales rep',
  distributor: 'Distributor',
  warehouse_manager: 'Warehouse',
  finance_manager: 'Finance',
  operations_manager: 'Operations',
  sales_support: 'Sales support',
  agent: 'AfterBI staff',
  hr: 'HR',
};

/* amendment trail */

/**
 * The amendment trail every changeable record carries.
 *
 * Stamped onto the record itself rather than kept in a log somewhere else.
 * A separate history collection is a second write on every change, a second
 * index, and a screen nobody opens to read one order: and a change nobody can
 * see on the document is indistinguishable from the document having always
 * said this. So the document carries its own amendment trail.
 */
export interface AmendmentTrail {
  /** Set when an administrator changed the record after it was decided. */
  amendedAt?: string;
  amendedBy?: string;
}

/* people */

export interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  /** Mr, Mrs, Dr, Engr: Nigerian business correspondence uses these. */
  title?: string;
  role: Role;
  phone?: string;
  photoURL?: string;
  /**
   * The employee code, given at onboarding (e.g. HCB0042). Every member of
   * staff has one, super admins included; a distributor login does not.
   *
   * This, not the name, is what ties a person to what they did: it is written
   * on every audit line beside the name. Names, title, phone and the code are
   * set by an administrator and cannot be edited by the person themselves
   * (firestore.rules), so a renamed account can never disguise who acted.
   */
  employeeCode?: string;

  /**
   * Which organisation this account belongs to.
   *
   * The one field that makes the whole tenancy work, and the reason
   * `users/{uid}` stays a root collection: see `lib/tenant.ts`. Absent only on
   * an `owner`, who belongs to the platform rather than to any tenant.
 */
  orgId?: string;

  /** For a `distributor` or a `sales_rep`: the partner they act for. */
  distributorId?: string;
  /** Sales reps: every distributor account they manage. An account may have several reps. */
  distributorIds?: string[];
  /** Snapshot of that partner's price tier, so the catalogue needs no join. */
  distributorCategory?: PriceTier;

  /** For a `sales_rep`: the territories they cover. Empty means all. */
  territories?: string[];
  /** For a `warehouse_manager`: the depots they may move stock in. */
  warehouseIds?: string[];

  /** Job title and base, printed on the ID and business card. Set by the super admin (AfterBI staff set their own). */
  position?: string;
  location?: string;

  /** Set false to suspend. Checked on every profile read, not just at sign-in. */
  active?: boolean;
  /**
   * Removed from the business: switched off for good, kept so every record
   * still names them. Their open work went to `successorId`.
   */
  removed?: boolean;
  removedAt?: string;
  removedByName?: string;
  successorId?: string;
  successorName?: string;
  createdAt?: string;
  lastSeenAt?: string;
}

/* catalogue */

/**
 * The three price tiers.
 *
 * OT (open trade): the corner shops. MT (modern trade): the supermarket
 * chains. SA (service account): a negotiated rate for a named account. Every
 * product carries all three and a distributor sees exactly one of them.
 * Records saved before the rename say "SEP"; `tierOf()` reads either.
 */
export const PRICE_TIERS = ['OT', 'MT', 'SA'] as const;
export type PriceTier = (typeof PRICE_TIERS)[number];

export const TIER_LABEL: Record<PriceTier, string> = {
  OT: 'Open trade',
  MT: 'Modern trade',
  SA: 'Service account',
};

/** A stored tier, including the old "SEP", as today's tier. */
export function tierOf(value: unknown): PriceTier {
  return value === 'MT' ? 'MT' : value === 'SA' || value === 'SEP' ? 'SA' : 'OT';
}

export interface Product {
  id: string;
  name: string;
  category: string;
  /** "Per carton", "Per crate": the unit a quantity is counted in. */
  unit: string;
  sku?: string;
  description?: string;
  /** One price per tier, in naira. A tier with no price cannot be ordered. */
  pricing: Partial<Record<PriceTier, number>>;
  /** Minimum order quantity. */
  moq: number;
  /**
   * A service, not goods: Logistics, delivery, installation. Never stocked,
   * never counted in inventory, never checked or deducted when an order is
   * fulfilled, and always orderable. Its price is set on each order line.
   */
  service?: boolean;
  /**
   * The cover shot: the one picture that represents this product everywhere it
   * is listed, on a catalogue card, in a row, beside an order line.
   */
  imageUrl?: string;
  /**
   * The rest of the shots, in the order they should be flicked through: the
   * back of the box, the colourways, the thing in somebody's hand. Only the
   * product sheet shows these; a listing never does, because a grid where one
   * product takes four tiles is not a grid.
   */
  images?: string[];
  /*
   * WHAT A REP NEEDS TO ANSWER THE SECOND QUESTION.
   *
   * The first question is the price. The second is "how many in a carton",
   * then "what does it do", then "what's the barcode for my till". A
   * catalogue that answered only the first sent a rep back to the store to
   * count. Every one of these is optional and shown only when filled.
   */
  /** How it is packed, as people say it: "144 pcs per CTN", "12 x 1L per crate". */
  packSize?: string;
  /**
   * Pieces in one carton (or one of whatever `unit` is), as a number. What a
   * stock count turns loose pieces into cartons with. When it is not set,
   * `piecesOf()` in lib/packs.ts reads it from `packSize` ("144 pcs per CTN").
   */
  piecesPerUnit?: number;
  /**
   * The AfterBI stock count code printed on this product's carton sticker as
   * a Code 128 barcode: `AB` then six characters then a check character
   * worked out from the organisation, e.g. `ABK7M2QX4`. Unique inside the
   * organisation, and refused by every other one. See lib/countCode.ts.
   */
  countCode?: string;
  brand?: string;
  /** EAN or UPC, for a customer setting up their own till. */
  barcode?: string;
  /** Selling points, one line each. */
  features?: string[];
  /** Label and value pairs: Colour Blue, Battery 1200mAh, Warranty 6 months. */
  specs?: { label: string; value: string }[];
  /**
   * For whoever is selling it, not the customer: who buys it, what to pair
   * it with, what to say. Folded away on the product sheet, because that
   * sheet is turned round to face customers.
   */
  salesNote?: string;
  status: 'active' | 'inactive';
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Every picture of a product, cover first, blanks dropped.
 *
 * Records written before the gallery existed carry only `imageUrl`, and one
 * written by an administrator who filled the gallery but never set a cover
 * carries only `images`. Both are ordinary, so neither is a special case
 * anywhere else: this is the only place that knows the difference.
 */
export function productShots(product: Pick<Product, 'imageUrl' | 'images'>): string[] {
  const shots = [product.imageUrl ?? '', ...(product.images ?? [])].filter(Boolean);
  /* The same URL set as cover and left in the gallery would show twice. */
  return [...new Set(shots)];
}

/* partners */

export type DistributorStatus = 'pending' | 'active' | 'inactive';

export interface Distributor {
  id: string;
  company: string;
  /** The name it is registered under with the CAC, when it differs from the trading name. */
  registeredName?: string;
  /** CAC registration number: RC for a company, BN for a business name. */
  cacNumber?: string;
  contactName: string;
  email: string;
  phone?: string;
  category: PriceTier;
  /** State or city. Feeds the territory map and the scorecard grouping. */
  location?: string;
  address?: string;
  status: DistributorStatus;
  /** Firebase Auth uid, once they have signed up. */
  userId?: string;

  /** Naira ceiling on unpaid invoices. 0 means cash-only, undefined no limit. */
  creditLimit?: number;
  /** Days from invoice to due date. */
  paymentTermsDays?: number;

  createdAt?: string;
  updatedAt?: string;
}

/* orders */

/**
 * An order line.
 *
 * Every field but `productId` and `quantity` is a snapshot. See the note at the
 * top of this file for why.
 */
export interface OrderLine {
  productId: string;
  productName: string;
  category: string;
  unit: string;
  quantity: number;
  /**
   * The tier price on the day (the list price), before any adjustment.
   * Absent on lines written before prices could be adjusted: read it with
   * `listPriceOf()`, which falls back to `unitPrice`.
   */
  listPrice?: number;
  /** The price actually charged. The tier price unless someone allowed to adjusted it. */
  unitPrice: number;
  /** `quantity × unitPrice`, stored rather than computed. */
  lineTotal: number;
  /** A service line (Logistics): no stock is checked or moved for it. */
  service?: boolean;
  /** A word on the line, printed under it: "Lagos to Kano", "Two drops". */
  note?: string;
}

export type OrderStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'fulfilled'
  | 'cancelled';

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Awaiting approval',
  approved: 'Approved',
  rejected: 'Rejected',
  fulfilled: 'Fulfilled',
  cancelled: 'Cancelled',
};

export interface OrderApproval {
  uid: string;
  name: string;
  decision: 'approved' | 'rejected';
  note?: string;
  decidedAt: string;
}

export interface Order extends AmendmentTrail {
  id: string;
  /** Human readable, per org: `PI-202610001` (year, month, count that month). Older orders say `PO-2026-0041`. */
  orderNumber: string;
  distributorId: string;
  distributorName: string;
  lines: OrderLine[];
  /** Sum of `lineTotal`. Stored, so a list does not have to reduce every row. This is what is owed. */
  total: number;
  /** What the lines come to at list price, before any discount. */
  grossTotal?: number;
  /** `grossTotal` minus `total`: the goodwill given on this order. */
  discountTotal?: number;
  /** Why, printed on the proforma and invoice. "Goodwill discount" when left blank. */
  discountNote?: string;
  /** Who last set an adjusted price on this order. */
  priceAdjustedBy?: string;
  /**
   * A price on some line differs from the system (list) price, down or up.
   * Such an order always needs a signature before it can be fulfilled.
   */
  priceChanged?: boolean;
  /** How much the changed lines come to below the system price (a positive number). */
  priceBelow?: number;
  /** How much the changed lines come to above the system price. */
  priceAbove?: number;
  /**
   * Price adjustments after the order went out: one entry per credit note,
   * written in the same transaction that issues the note (see
   * `issueCreditNote`). `lines` and `total` stay exactly as approved; what the
   * order is really worth is `netTotal`, and `effectiveLines()` gives each
   * line at its adjusted price. Analytics, lists and the proforma read these.
   */
  credits?: OrderCredit[];
  /** Sum of `credits`. */
  creditTotal?: number;
  /** `total` minus `creditTotal`: the value actually sold. */
  netTotal?: number;
  status: OrderStatus;

  /** UIDs required to sign off, fixed at submission. */
  approvers: string[];
  approverNames: Record<string, string>;
  approvals: OrderApproval[];

  note?: string;
  createdBy: string;
  createdByName: string;
  createdByRole: Role;
  createdAt: string;
  updatedAt?: string;
  approvedAt?: string;
  rejectedAt?: string;
  fulfilledAt?: string;
  fulfilledBy?: string;
  /** The delivery note's own number, given when the goods leave: `DN202610001`. */
  deliveryNumber?: string;
  fulfilledByName?: string;

  /*
   * WHAT WAS ORDERED VERSUS WHAT WENT OUT.
   *
   * The warehouse supplies what it has, which can be less than was ordered.
   * When the delivery note is saved, `lines` and `total` become what was
   * actually supplied (so sales, stock, the invoice, analytics and FounderBell
   * all count only that), and the order as approved is kept here, untouched.
   * The order then closes: whatever was not supplied is never billed, and any
   * money the customer paid ahead stays on their account for a fresh order.
   * Absent on orders fulfilled in full before this existed.
   */
  ordered?: { lines: OrderLine[]; total: number; grossTotal?: number; discountTotal?: number };
  /** Units supplied for each line of `ordered.lines`, in the same order. */
  supplied?: number[];
  /** `ordered.total` minus `total`: the value not supplied and not billed. */
  shortTotal?: number;

  /* Pulled back out of the approval queue by whoever raised it. Every
     signature is cleared at the same time: see `recallOrder`. */
  recalledAt?: string;
  recalledBy?: string;
  recallReason?: string;

  /* Ended without being deleted, because the number has been quoted. */
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
}

/* inventory */

export interface Warehouse {
  id: string;
  name: string;
  location?: string;
  /** The org's own depot, as opposed to a distributor's holding. */
  kind: 'company' | 'distributor';
  distributorId?: string;
  /**
   * How the floor is laid out, for stock counts: one entry per section
   * (Section 1, Section 2…), each the LAST row letter that section runs to.
   * `['Z', 'Z', 'H']` is three sections, the third with rows A to H only.
   * Not set means five sections of A to Z. See lib/locations.ts.
   */
  sections?: string[];
}

/**
 * One stock position: how much of one product sits in one place.
 *
 * Keyed `{warehouseId}_{productId}` rather than auto-id, which is what makes a
 * deduction a single `updateDoc` on a known path instead of a query-then-write.
 * Two reps fulfilling at the same moment hit the same document and the
 * transaction serialises them; with auto-ids they would each have created a
 * second row for the same product and the balance would have forked.
 */
export interface StockPosition {
  id: string;
  warehouseId: string;
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  /** Below this, the row goes amber and the home screen counts it. */
  threshold: number;
  updatedAt?: string;
}

export type MovementType =
  | 'stock_in'
  | 'order_fulfilment'
  | 'sale'
  | 'transfer'
  | 'adjustment'
  | 'return';

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  stock_in: 'Stock in',
  order_fulfilment: 'Order fulfilment',
  sale: 'Sale',
  transfer: 'Transfer',
  adjustment: 'Adjustment',
  return: 'Return',
};

/**
 * The ledger. Append-only, and that is enforced in the rules, not here.
 *
 * `balanceAfter` is written by the same transaction that changes the position,
 * which is what makes the ledger reconstructable: replaying every movement for
 * a product must land on the number in `StockPosition.quantity`, and if it does
 * not, something wrote a balance outside a transaction.
 */
export interface StockMovement {
  id: string;
  warehouseId: string;
  productId: string;
  productName: string;
  type: MovementType;
  direction: 'in' | 'out';
  quantity: number;
  balanceAfter: number;
  /** The order, sale or return this movement belongs to. */
  referenceId?: string;
  note?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

/* stock count */

/**
 * What the system said one product held in the depot when the count began.
 * Taken once, at the start, so a delivery received halfway through the count
 * does not move the line the counters are being measured against.
 */
export interface CountSnapshotLine {
  productName: string;
  unit: string;
  /** In `unit`s (cartons). May carry a fraction: loose pieces. */
  quantity: number;
  /** Pieces in one carton when the count began; 1 when the product has none. */
  piecesPerUnit: number;
  /**
   * Pieces in one unit of STOCK (lib/packs.ts `stockFactor`): 1 for a product
   * kept in pieces, the carton size for one kept in cartons. Older counts do
   * not have it; the product's current setting is used for them.
   */
  stockFactor?: number;
}

export type StockCountStatus = 'open' | 'closed' | 'cancelled';

/** Totals worked out when a count is closed, so a list never has to read every entry. */
export interface StockCountSummary {
  lines: number;
  matched: number;
  short: number;
  over: number;
  notCounted: number;
  notInSystem: number;
}

/**
 * One physical stock count of one depot.
 *
 * A REPORT, NEVER A MOVEMENT. Nothing about a count changes a stock balance.
 * The variance it shows is corrected, if at all, by a stock adjustment that a
 * finance manager and an operations manager both sign (`StockAdjustment`).
 */
export interface StockCount {
  id: string;
  /** `SC202611001`: year, month, the count that month. */
  number: string;
  warehouseId: string;
  warehouseName: string;
  status: StockCountStatus;
  note?: string;
  /** Keyed by product id. */
  snapshot: Record<string, CountSnapshotLine>;
  startedBy: string;
  startedByName: string;
  startedAt: string;
  closedAt?: string;
  closedBy?: string;
  closedByName?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
  summary?: StockCountSummary;
  updatedAt?: string;
}

/**
 * One stack counted at one place: Row E, 6 lines of 25 cartons, 2 more
 * cartons on top, 12 loose pieces. A product counted in four rows has four
 * entries, added up for the variance.
 */
export interface CountEntry {
  id: string;
  productId: string;
  productName: string;
  /** Row E, Shelf 3, Bay 2: where it was counted. */
  location: string;
  /** How many lines (stacks) in this place. */
  lines: number;
  /** Cartons in each line. */
  perLine: number;
  /** Cartons over and above the full lines (a part line, a few on top). */
  extra: number;
  /** Loose pieces, not in a full carton. */
  loose: number;
  /** Pieces in one carton, as the counter saw it on the product. */
  piecesPerUnit: number;
  countedBy: string;
  countedByName: string;
  createdAt: string;
  updatedAt?: string;
  /** Struck out rather than deleted: the trail stays. */
  void?: boolean;
  voidedBy?: string;
  voidedAt?: string;
}

/* stock adjustments */

export type AdjustmentSide = 'finance' | 'operations';

export type AdjustmentStatus = 'pending' | 'applied' | 'declined' | 'cancelled';

export interface AdjustmentSignature {
  uid: string;
  name: string;
  at: string;
}

/**
 * A correction to a stock balance that waits for two signatures.
 *
 * Nothing moves until a finance signer AND an operations signer have both
 * approved. The second signature applies it: the position and an
 * `adjustment` movement are written in the same transaction that marks it
 * applied, and the security rules refuse an adjustment movement that does not
 * come with one.
 */
export interface StockAdjustment {
  id: string;
  /** `ADJ202611001`. */
  number: string;
  warehouseId: string;
  warehouseName: string;
  productId: string;
  productName: string;
  unit: string;
  /** Pieces in one unit of stock: the arithmetic. */
  piecesPerUnit: number;
  /** Pieces in one carton, and the unit to show it in: the display. */
  cartonPieces?: number;
  countUnit?: string;
  direction: 'in' | 'out';
  /** In units (cartons), always positive; may carry a fraction for loose pieces. */
  quantity: number;
  reason: string;
  /** The stock count it came from, when it did. */
  countId?: string;
  countNumber?: string;
  status: AdjustmentStatus;
  /** Who may sign each side, fixed when it was raised. */
  signers: Record<AdjustmentSide, { uid: string; name: string }[]>;
  /** Every uid in `signers`, flat, for the security rules. */
  signerIds: string[];
  signatures: Partial<Record<AdjustmentSide, AdjustmentSignature>>;
  requestedBy: string;
  requestedByName: string;
  createdAt: string;
  appliedAt?: string;
  appliedBy?: string;
  appliedByName?: string;
  /** The depot balance the adjustment left. */
  balanceAfter?: number;
  declinedAt?: string;
  declinedBy?: string;
  declinedByName?: string;
  declineReason?: string;
  cancelledAt?: string;
  updatedAt?: string;
}

/* sales */

/** Sell-out: what the distributor moved to the shops, keyed by day. */
export interface Sale extends AmendmentTrail {
  id: string;
  productId: string;
  productName: string;
  distributorId: string;
  distributorName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  outlet?: string;
  /** `YYYY-MM-DD`, the day of the sale: not the day it was keyed in. */
  saleDate: string;
  note?: string;
  capturedBy: string;
  capturedByName: string;
  /** Set when an admin keys a sale on a rep's behalf. */
  capturedForRep?: string;
  createdAt: string;
}

/* leads */

/**
 * Where a lead stands. Three states, no pipeline: a lead is a name being
 * followed up, with a trail of what was done; it either becomes a customer,
 * or after a year without that it is taken off.
 *
 *   open       a lead
 *   pending    the rep has asked for it to be confirmed as a customer
 *   confirmed  a manager confirmed it; `customerId` is the customer account
 */
export type LeadStatus = 'open' | 'pending' | 'confirmed';

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  open: 'Lead',
  pending: 'Awaiting confirmation',
  confirmed: 'Confirmed',
};

export interface Lead {
  id: string;
  company: string;
  contactName: string;
  email?: string;
  phone?: string;
  location?: string;
  status: LeadStatus;
  ownerId: string;
  ownerName: string;
  /** What the lead is about, written when it is added. The trail holds the rest. */
  note?: string;
  createdAt: string;
  updatedAt?: string;
  /** The last entry on the trail, and how many there are. */
  lastLogAt?: string;
  logCount?: number;

  /** The rep's request to confirm it as a customer. */
  requestedAt?: string;
  requestedByName?: string;
  requestNote?: string;

  confirmedAt?: string;
  confirmedByName?: string;
  /** The customer account made when it was confirmed. */
  customerId?: string;
}

/** What a trail entry records. The last four are written by the app, not chosen. */
export type LeadLogKind =
  | 'visit'
  | 'call'
  | 'message'
  | 'meeting'
  | 'note'
  | 'comment'
  | 'request'
  | 'confirmed'
  | 'declined';

/** One entry on a lead's trail. A comment answers another entry (`replyTo`). */
export interface LeadLog {
  id: string;
  kind: LeadLogKind;
  text: string;
  by: string;
  byName: string;
  at: string;
  replyTo?: string;
}

/* finance */

export type InvoiceStatus = 'draft' | 'issued' | 'part_paid' | 'paid' | 'overdue' | 'void';

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  issued: 'Issued',
  part_paid: 'Part paid',
  paid: 'Paid',
  overdue: 'Overdue',
  void: 'Void',
};

export interface Invoice extends AmendmentTrail {
  id: string;
  invoiceNumber: string;
  orderId?: string;
  orderNumber?: string;
  distributorId: string;
  distributorName: string;
  lines: OrderLine[];
  total: number;
  /** Copied from the order: list value and the discount given on it. */
  grossTotal?: number;
  discountTotal?: number;
  discountNote?: string;
  /** Sum of payments received. `total - amountPaid` is what is owed. */
  amountPaid: number;
  status: InvoiceStatus;
  /** `YYYY-MM-DD`. */
  issuedOn: string;
  dueOn: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
  /* Voided rather than deleted, for the same reason an order is cancelled. */
  voidReason?: string;
  voidedBy?: string;
}

/**
 * A credit note: a price adjustment on an invoice that is not yet fully paid.
 *
 * How a customer is given a lower price after the goods have gone (a market
 * drop, a negotiated discount) instead of a return. The order and invoice are
 * never rewritten: the credit note is its own numbered document (CN202611001)
 * saying which lines, from what price to what price, and why, and its value
 * comes off what the customer owes as a `credit` payment, so balances,
 * statements and credit limits follow on their own.
 */
/** A credit note as remembered on its order: just enough to reprice the lines. */
export interface OrderCredit {
  id: string;
  creditNumber: string;
  issuedOn: string;
  reason: string;
  total: number;
  lines: { productId: string; quantity: number; toPrice: number; amount: number }[];
}

export interface CreditNoteLine {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  /** The price per unit before this note (after any earlier notes). */
  fromPrice: number;
  /** The new agreed price per unit. */
  toPrice: number;
  /** `(fromPrice - toPrice) × quantity`. */
  amount: number;
}

export interface CreditNote {
  id: string;
  creditNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  orderId?: string;
  orderNumber?: string;
  distributorId: string;
  distributorName: string;
  lines: CreditNoteLine[];
  total: number;
  reason: string;
  /** `YYYY-MM-DD`. */
  issuedOn: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

/* payables: what the business owes its suppliers */

/** Someone the business buys from. */
export interface Supplier {
  id: string;
  /** Trading name, as on their invoices. */
  name: string;
  /** Who we deal with there. */
  contactName?: string;
  /** As on the CAC certificate, if different from the trading name. */
  registeredName?: string;
  /** RC or BN number. */
  cacNumber?: string;
  /** Tax identification number, for withholding tax and VAT records. */
  tin?: string;
  website?: string;
  logoUrl?: string;
  /** What they supply: goods, haulage, clearing, packaging… */
  supplies?: string;
  phone?: string;
  email?: string;
  address?: string;
  /** Nigerian state. */
  location?: string;
  /** Inactive: kept for history, not offered on a new bill. */
  status?: 'active' | 'inactive';
  note?: string;
  /** Days the supplier allows before a bill is due. */
  termsDays: number;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface BillLine {
  /** Set for goods; absent for a cost like freight or clearing. */
  productId?: string;
  description: string;
  unit?: string;
  quantity: number;
  unitCost: number;
  amount: number;
}

/**
 * A supplier's bill: goods (or a service) received, and what is owed for it.
 * Recorded when the goods come in; the goods lines go into the depot's stock
 * at the same moment. Paid in one go or in parts, each a `BillPayment`.
 */
export interface Bill {
  id: string;
  /** `BL202612001` */
  billNumber: string;
  supplierId: string;
  supplierName: string;
  /** The supplier's own invoice or waybill number. */
  reference?: string;
  issuedOn: string;
  dueOn: string;
  warehouseId?: string;
  lines: BillLine[];
  total: number;
  amountPaid: number;
  status: 'open' | 'part_paid' | 'paid' | 'void';
  /** The goods lines went into stock when the bill was recorded. */
  received: boolean;
  note?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
}

/** Money paid to a supplier against one bill. Never edited or deleted. */
export interface BillPayment {
  id: string;
  /** `SP202612001` */
  paymentNumber: string;
  billId: string;
  billNumber: string;
  supplierId: string;
  amount: number;
  method: 'transfer' | 'cash' | 'cheque' | 'card';
  reference?: string;
  paidOn: string;
  recordedBy: string;
  recordedByName: string;
  createdAt: string;
}

/**
 * Money received from a customer onto their account, before or after it is
 * owed: a transfer sent ahead of an order, or a payment against what they owe.
 *
 * Finance records it once. It is then drawn on, oldest first, by every
 * invoice on the account: the open ones straight away, and each new one the
 * moment its delivery note is saved. What has not been drawn yet is the
 * customer's balance on account, shown on their statement and when an order
 * is processed. Each draw is a `Payment` carrying this receipt's id.
 */
export interface Receipt {
  id: string;
  /** `RC202612001`: year, month, count that month. */
  receiptNumber: string;
  distributorId: string;
  distributorName: string;
  amount: number;
  /** How much of it invoices have drawn so far. `amount - applied` is still on account. */
  applied: number;
  method: 'transfer' | 'cash' | 'cheque' | 'card';
  reference?: string;
  paidOn: string;
  recordedBy: string;
  recordedByName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Payment {
  id: string;
  invoiceId: string;
  /** Drawn from money on account: the receipt it came from. */
  receiptId?: string;
  receiptNumber?: string;
  invoiceNumber: string;
  distributorId: string;
  amount: number;
  /** `credit` is a return's credit, applied by the app against open invoices. */
  method: 'transfer' | 'cash' | 'cheque' | 'card' | 'credit';
  reference?: string;
  paidOn: string;
  recordedBy: string;
  recordedByName: string;
  createdAt: string;
  /** Corrections made after it was posted, oldest first. Never removed. */
  amendments?: PaymentAmendment[];
  /** Taken back as posted in error: its amount is 0 and it leaves the statement. */
  reversed?: boolean;
}

/** What a payment said before and after one correction, and who made it and why. */
export interface PaymentAmendment {
  at: string;
  by: string;
  byName: string;
  reason: string;
  from: Pick<Payment, 'amount' | 'paidOn' | 'method'> & { reference: string | null };
  to: Pick<Payment, 'amount' | 'paidOn' | 'method'> & { reference: string | null };
  reversed?: boolean;
}

/* returns */

export type ReturnStatus = 'requested' | 'approved' | 'received' | 'rejected';

export interface ReturnRecord extends AmendmentTrail {
  id: string;
  returnNumber: string;
  distributorId: string;
  distributorName: string;
  productId: string;
  productName: string;
  quantity: number;
  reason: string;
  status: ReturnStatus;
  /** Credit raised against this return, once approved. */
  creditValue?: number;
  /** How much of `creditValue` has been applied to the account's invoices. */
  creditApplied?: number;
  creditAppliedAt?: string;
  requestedBy: string;
  requestedByName: string;
  createdAt: string;
  updatedAt?: string;
}

/* targets */

/**
 * A target, for one owner, over one period.
 *
 * `ownerType` rather than three collections, because the question "how am I
 * doing against target" is asked identically of a rep, a distributor and a
 * product line, and the scorecard should not need three loaders to answer it.
 */
export interface Target {
  id: string;
  ownerType: 'rep' | 'distributor' | 'product';
  ownerId: string;
  ownerName: string;
  /** `YYYY-MM` for a month, `YYYY-Qn` for a quarter, `YYYY` for a year. */
  period: string;
  /** Naira. */
  value: number;
  createdBy: string;
  createdAt: string;
}

/* the org itself */

/**
 * The organisation's own record: everything a tenant knows about itself.
 *
 * Lives at `orgs/{orgId}/settings/org`, NOT on the tenant document. The tenant
 * document is the platform's view of a customer (are they paying, how many
 * seats); this is the customer's view of themselves (what they are called, what
 * their invoice looks like). A tenant may write this one and may not write
 * that one, and keeping them apart is what makes that rule a one-liner.
 */
/**
 * One of the company's own bank accounts, as printed on a document.
 *
 * Kept on the settings record rather than in a collection of its own: there
 * are three or four of them, they are read on every printed page, and a
 * separate collection would be a second read on a document that is already
 * waiting for the order, the distributor and the settings.
 */
export interface BankAccount {
  id: string;
  /** The platform's bank profile it was picked from (Platform, Bank profiles). Empty: typed by hand. */
  bankId?: string;
  /** Snapshot of that profile's logo when picked; Company info prefers the live profile's. */
  logoUrl?: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
}

export interface OrgSettings {
  name: string;
  shortName?: string;
  logoUrl?: string;
  /** Hex. Reaches printed invoices and statements only: never the app chrome. */
  brandColor?: string;
  email?: string;
  phone?: string;
  address?: string;
  /** Printed on every invoice. Nigerian tax law requires it. */
  taxId?: string;
  /** Company registration number, e.g. "RC 1234567". Shown on Company info and the back of staff ID cards. */
  rcNumber?: string;
  /** e.g. "www.bellafoods.com". Company info, business cards, ID cards. */
  website?: string;
  /** Who signs staff ID cards: name, title, and a signature image. */
  signatoryName?: string;
  signatoryTitle?: string;
  signatureUrl?: string;
  currency: 'NGN';
  /** Where an order's stock is deducted from unless another is named. */
  defaultWarehouseId?: string;
  /** Naira ceiling above which an order needs a second signature. */
  approvalThreshold?: number;
  /** Roles that sign orders over the threshold. None chosen: the super admin signs. */
  approverRoles?: Role[];
  /** Roles that may adjust the unit price on an order. The super admin always may; distributors never. */
  priceEditRoles?: Role[];
  /** When true, any order carrying a discount needs a signature, whatever its value. */
  discountNeedsApproval?: boolean;
  /**
   * The accounts a distributor may pay into.
   *
   * Printed on every proforma, invoice and statement, under a line saying that
   * nothing paid anywhere else is recognised. That sentence is the reason this
   * field exists: paying a "supplier account" that belongs to somebody else is
   * the commonest fraud in this trade, and it works because the invoice is the
   * only thing the payer checks.
   */
  banks?: BankAccount[];
  /** A line printed under the totals on every invoice. */
  invoiceFooter?: string;
  /** How long a proforma is honoured. Printed on it. */
  proformaValidityDays?: number;
  /** Set true once the setup checklist is done, to stop showing it. */
  setupComplete?: boolean;
  /**
   * How a delivery note is saved. Off (the default): the whole order goes out
   * as ordered, one tap. On: sales support types what was actually supplied
   * per line (60 of 100), only that is invoiced and the rest is not billed.
   */
  partialDelivery?: boolean;
  /** How long things may wait before the Reminders screen says something. See lib/reminders.ts. */
  reminders?: {
    approvalHours?: number;
    fulfilDays?: number;
    invoiceDays?: number;
    draftDays?: number;
    dormantDays?: number;
    sellOutDays?: number;
    creditPercent?: number;
  };
  /** A demonstration organisation: it fills itself the first time an administrator signs in. */
  demo?: boolean;
  demoSeeding?: string;
  demoSeededAt?: string;
  /** The walkthrough sign-ins made with the data. The password is `DEMO_PASSWORD`. */
  demoLogins?: { name: string; role: Role; email: string }[];
  updatedAt?: string;
}

