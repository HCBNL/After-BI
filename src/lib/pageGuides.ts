/**
 * The guide behind every page's (i), top right.
 *
 * It replaces the old first-time tour. A page with a few things worth knowing
 * gets a short story (slides that play on their own, tap to move on, hold to
 * pause); every other page gets one card made from its own description. Keyed
 * by the page's title as it is shown in its header.
 *
 * KEEP IT TRUE: every sentence names a real thing on that screen. When a
 * screen changes, its slides change in the same commit.
 */

export interface GuideSlide {
  title: string;
  body: string;
}

export const PAGE_GUIDES: Record<string, GuideSlide[]> = {
  Home: [
    { title: 'Your day starts here', body: 'Your shortcuts or your figure cards sit at the top. Choose which one you prefer in Home screen, inside the plus button.' },
    { title: 'Recent activity', body: 'Your last few actions: orders raised, approvals and payments. Tap one to see its summary.' },
    { title: 'The plus button', body: 'Bottom right: language, hide balances, light or dark mode, your home screen and, on a laptop, full screen.' },
    { title: 'Help on every page', body: 'Every screen has this (i) at the top right. Tap it for a short guide to that page. Step by step guides for everything are in Help.' },
  ],
  Orders: [
    { title: 'From draft to delivered', body: 'Every purchase order, from draft to fulfilment, and who still has to sign before it can move.' },
    { title: 'Raising an order', body: 'Start a new order from the Catalogue. Pick the distributor and the prices follow their tier: OT, MT or SA.' },
    { title: 'Signing', body: 'Orders above the threshold set in Settings wait in Approvals. Any discount shows there, so it is seen before anyone signs.' },
    { title: 'The delivery note', body: 'Sales support enters what the warehouse actually supplied. Only that leaves stock and is invoiced; the rest is not billed and the order closes.' },
    { title: 'Final once saved', body: 'A delivery note can never be edited, not even by the super admin. To reverse goods, raise a return on the customer’s account.' },
  ],
  Catalogue: [
    { title: 'Your price list', body: 'Every product you sell, at the price for the tier you choose.' },
    { title: 'Start an order', body: 'Tap New order and choose the distributor. The catalogue prices itself for that distributor’s tier.' },
    { title: 'Units and cartons', body: 'A unit is one single item. A carton is the case it comes in. Orders are keyed in both.' },
  ],
  Approvals: [
    { title: 'Waiting on you', body: 'Everything that needs your signature. Nothing here can move until you decide.' },
    { title: 'Read before you sign', body: 'Open an item to see its lines, and any discount given against the normal price.' },
    { title: 'Approve or reject', body: 'Approving sends it on to the next step. Every approval and rejection is kept in the audit log.' },
  ],
  Invoices: [
    { title: 'Every invoice', body: 'Raised, issued, part paid and overdue, with the days each one is late.' },
    { title: 'Payments', body: 'Record money as it lands. A part payment is fine: the balance left updates itself.' },
    { title: 'Changing a price', body: 'For a delivered order that is not yet paid, issue a credit note. It flows through to the statement and to your analytics.' },
    { title: 'Chasing', body: 'Overdue invoices show in red here and in Reminders, so nobody has to remember who is late.' },
  ],
  'Credit limits': [
    { title: 'How much each can owe', body: 'Each distributor’s ceiling: the most they may owe at once.' },
    { title: 'Who is over', body: 'Anyone above their limit is flagged here and in Reminders, with how far over they are.' },
    { title: 'On the record', body: 'Every change to a limit is kept in the audit log, with who made it.' },
  ],
  Stock: [
    { title: 'What you hold', body: 'Every product in every depot, right now.' },
    { title: 'Running low', body: 'Lines below their threshold are flagged here and in Reminders before they run out.' },
    { title: 'How stock changes', body: 'Only through recorded movements: goods received, orders fulfilled, returns and approved adjustments. Each one is listed in Movements.' },
  ],
  'Stock count': [
    { title: 'Count by scanning', body: 'Scan the AfterBI sticker on a carton to open its product, then enter what you find.' },
    { title: 'Section, then row', body: 'Choose where you are counting: the depot’s section, then its row.' },
    { title: 'Lines and loose units', body: 'Count lines times cartons per line, plus any loose units. Loose units roll into cartons by themselves.' },
    { title: 'A count changes nothing', body: 'It is a report. When it is closed, the variance shows what the system held against what was found. Corrections go through a stock adjustment.' },
  ],
  'Stock adjustments': [
    { title: 'Correcting a balance', body: 'When the system holds the wrong number, raise an adjustment with its reason.' },
    { title: 'Two signatures', body: 'Finance and operations must both approve. The stock moves only when the second one signs.' },
    { title: 'Until then', body: 'The balance is untouched. Once approved, the change appears in Movements like any other.' },
  ],
  Costing: [
    { title: 'Your true unit cost', body: 'Add the product cost and what it took to land it: freight, clearance and delivery. Divided by the quantity, that is your cost per unit.' },
    { title: 'Price at any margin', body: 'Choose a margin, such as 20% or 50%, and the selling price works itself out.' },
    { title: 'Why it matters', body: 'Priced from the landed cost, every carton you sell covers what it really cost to bring in.' },
    { title: 'Import calculator', body: 'Type a supplier price and your steps (freight, duty, delivery) to see the landed cost. Or type the market price to find the most you can pay.' },
  ],
  Reports: [
    { title: 'Download your data', body: 'Pick a report and a period, then download. Files open in Excel or Google Sheets.' },
    { title: 'Files for FounderBell', body: 'They have their own page: Finance, For FounderBell. Files from here are not the ones FounderBell takes.' },
  ],
  Payables: [
    { title: 'What we owe suppliers', body: 'Record a bill when goods come in. Its goods go into the depot you choose, and the bill is due by the supplier’s terms.' },
    { title: 'Paying', body: 'Finance opens a bill and records each payment, in full or in parts. Reminders call out bills due within three days or late.' },
    { title: 'Supplier statement', body: 'Every bill and payment for one supplier, with the balance we still owe. Print it to agree figures with them.' },
  ],
  Suppliers: [
    { title: 'Who we buy from', body: 'Each supplier keeps their logo, trading and registered names, CAC number, TIN, website, contacts, bank and payment terms. Tap one to see it all.' },
    { title: 'What we owe them', body: 'Worked out from their bills: the total still owed, anything overdue and when the next one falls due.' },
    { title: 'Change anything later', body: 'Open a supplier and tap Edit details. A supplier you stop buying from is set Inactive: kept for history, gone from new bills.' },
    { title: 'Statement and bills', body: 'From a supplier, open their statement or record a new bill for them in one tap.' },
  ],
  'For FounderBell': [
    { title: 'Download here, upload there', body: 'Pick the month (the one just closed is already picked), then download. In FounderBell, choose the file and import. Nothing to set.' },
    { title: 'Monthly sales', body: 'What each depot sold. In FounderBell: Operations, Sold from AfterBI.' },
    { title: 'Invoices and payments', body: 'For FounderBell’s books, with cost of sales. Download as an admin. In FounderBell: Books, Receivables.' },
    { title: 'Not Analytics', body: 'The Analytics download is for reading, with shares and ranks. FounderBell turns it away.' },
  ],
  People: [
    { title: 'Everyone who signs in', body: 'Staff and distributor logins, with their role and status.' },
    { title: 'Employee code', body: 'Company letters, staff number, then the role. Changing the role changes the ending.' },
    { title: 'Position', body: 'Printed on their ID and business card.' },
  ],
  Distributors: [
    { title: 'Your trading partners', body: 'Every distributor with their tier, territory, credit and what they owe right now.' },
    { title: 'On their documents', body: 'Registered name, CAC number, address and state print on their proformas, invoices and statements. The state also feeds the coverage map.' },
    { title: 'Owed and overdue', body: 'Outstanding is what each one owes. Anything overdue is in red, and Credit left goes below zero when they pass their limit.' },
    { title: 'Sales reps', body: 'A distributor can have several sales reps and can be moved to another rep at any time. Reps see only their own accounts.' },
  ],
  Leads: [
    { title: 'Before they buy', body: 'A lead is a business being followed up before it becomes a customer.' },
    { title: 'Log everything', body: 'Add every visit, call and message to the lead’s trail.' },
    { title: 'Make it a customer', body: 'When it is ready to order, ask for it to be confirmed. A manager approves it and its customer account opens.' },
    { title: 'Leads expire', body: 'A lead that is never confirmed is due to be removed, so the list stays real.' },
  ],
  Targets: [
    { title: 'Your number', body: 'The target you are carrying, and how far through it you are.' },
    { title: 'What counts', body: 'Targets count what is invoiced, paid or not.' },
    { title: 'The ranking', body: 'Scorecards ranks every rep and every distributor against target, by value.' },
  ],
  Setup: [
    { title: 'In this order', body: 'Depots first, then products and their OT, MT and SA prices, then distributors, then people. Each step needs the one before it.' },
    { title: 'It ticks itself off', body: 'Each step is marked done as soon as its records exist.' },
    { title: 'Who signs', body: 'Set the approval threshold in Settings, and the roles that sign above it. With no role chosen, orders come to the super admin.' },
  ],
  Settings: [
    { title: 'On every document', body: 'Your company details, logo, RC number and tax ID print on every proforma, invoice and statement, and on staff cards.' },
    { title: 'Bank accounts', body: 'Printed with a note that payment anywhere else is not recognised. This is your guard against payment fraud.' },
    { title: 'Documents', body: 'The invoice footer is one line under the totals. Proforma validity is how many days a quoted price holds.' },
    { title: 'Who signs', body: 'Orders at or above the threshold need a signature from the roles you tick. Tick nobody and your super admin signs.' },
    { title: 'Discounts', body: 'The roles you choose can give a lower price than the tier. The discount prints on the invoice.' },
    { title: 'Locked after saving', body: 'Settings lock when saved, so stray typing never reaches a printout. Tap the lock to edit again.' },
  ],
  Products: [
    { title: 'Your catalogue', body: 'Every product with its unit, carton size and tier prices.' },
    { title: 'Units and cartons', body: 'A unit is one single item; a carton is the box units come in. Units per carton links the two.' },
    { title: 'Tier prices', body: 'OT, MT and SA each have a price. Leave a tier blank and that tier cannot order the product.' },
    { title: 'Services', body: 'Delivery or any charge that is not goods. Never counted as stock; its price is typed on the order line.' },
    { title: 'Details and pictures', body: 'Pack size, barcode and features show on the catalogue sheet. The sales note is for staff only. The cover photo should be the clearest.' },
  ],
  Profile: [
    { title: 'Your details', body: 'Your photo, phone and position. Your name and role are set by an administrator.' },
    { title: 'PIN and password', body: 'The PIN locks AfterBI on this device when you step away. Forgot your password? We email you a link.' },
    { title: 'Your look', body: 'Pick a colour, the language and what home shows first. Each device keeps its own choices.' },
  ],
  'Add person': [
    { title: 'Nothing is emailed', body: 'You create the sign in and hand them the details yourself.' },
    { title: 'Employee code', body: 'Given in order of joining, ending in the role.' },
    { title: 'Position and location', body: 'Printed on their ID and business card. Location is head office or one of your depots.' },
    { title: 'Password', body: 'At least six characters. They can change it later.' },
  ],
  Organisations: [
    { title: 'Every company on AfterBI', body: 'Each organisation, its plan and its status.' },
    { title: 'Organisation ID', body: 'Permanent: lower case letters, numbers and hyphens.' },
    { title: 'Plan', body: 'Decides the badge everyone sees and which features start locked. Choosing a plan resets them.' },
    { title: 'Status', body: 'Suspending an organisation signs everyone in it out.' },
  ],
  'My tasks': [
    { title: 'Your own list', body: 'Add anything you need to do, give it a day, and flag it Important when it is.' },
    { title: 'Reminders do the watching', body: 'Late invoices, low stock and accounts over their limit are in Reminders. This list is only what you add yourself.' },
    { title: 'Done', body: 'Tick a task when it is done. Finished tasks stay for 30 days, then clear themselves.' },
  ],
};

/** The slides for a page: its own story, or one card from its description. */
export function guideSlides(title: string, description?: string): GuideSlide[] {
  return PAGE_GUIDES[title] ?? (description ? [{ title, body: description }] : []);
}
