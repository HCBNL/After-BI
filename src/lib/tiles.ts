/**
 * Everything a person can do, as one flat catalogue.
 *
 * The home screen is a grid of tiles, the way a banking app's home is. That
 * shape only works if there is a single list of actions that the grid, the
 * desktop rail, the phone's menu sheet and the "All actions" page all read from
 *: the moment those drift, a rep finds a tile that does not appear in the
 * menu, or worse, a screen that exists in the app and cannot be reached from
 * anywhere.
 *
 * The AfterBI this replaces had that drift built in: `NAV_CONFIG` in
 * `DashboardLayout.jsx` was 250 lines of hand-maintained menu, repeated almost
 * verbatim for each of eight roles, plus a separate `more:` array per role
 * holding the screens that did not fit. Nine of the app's routes appeared in no
 * role's menu at all, reachable only by typing the URL. One array fixes that by
 * construction: a screen with no row here is a screen nobody can reach, which
 * is a thing you notice, and a row here with no route is a 404 the first time
 * anyone taps it.
 *
 * So: one `ACTIONS` array. Roles filter it, `GROUP_ORDER` sections it, and
 * nothing else in the app hard-codes a destination.
 *
 * Ordering inside a group is not alphabetical, it is frequency. A rep opens
 * Orders every single morning and Targets once a month, and the array says so.
 */

import {
  LayoutDashboard,
  ShieldCheck,
  BarChart3,
  BellRing,
  Boxes,
  Building2,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  Factory,
  FileSpreadsheet,
  BookOpen,
  FileText,
  Globe,
  LifeBuoy,
  ListTodo,
  Image,
  LineChart,
  Megaphone,
  Package,
  PackageCheck,
  Receipt,
  RotateCcw,
  Settings,
  ScanText,
  ShoppingCart,
  Sun,
  Target as TargetIcon,
  TrendingUp,
  Truck,
  UserPlus,
  Users,
  Wallet,
  Warehouse,
  type LucideIcon,
  IdCard,
  Contact,
  Calculator,
  Landmark,
  UsersRound,
  ScanLine,
  Scale,
  Barcode,
  Newspaper,
  Send,
  MapPinCheck,
  HandCoins,
} from 'lucide-react';
import type { Role } from '@/types';
import { isActionLocked } from './plans';

/**
 * Groups exist for the rail, the menu sheet and the "All actions" page, which
 * are long lists and need headings. The tile grid ignores them.
 */
export type ActionGroup =
  | 'Daily'
  | 'Sales'
  | 'Stock'
  | 'Finance'
  | 'Partners'
  | 'Team'
  | 'Company'
  /*
   * The platform owner's two. Nobody inside a customer's organisation ever
   * sees either.
   *
   * Split because they are two different jobs done on two different days:
   * `Platform` is running the business, who is on it, what they pay, and
   * `Content` is what every tenant sees. Six items under one heading is a
   * list, not a section.
 */
  | 'Platform'
  | 'Content';

/**
 * The categories, in the order they are shown everywhere.
 *
 * One list, read by the desktop rail, the phone's menu sheet and the All
 * actions page, so the three cannot drift into three different shapes of the
 * same app.
 */
export const GROUP_ORDER: ActionGroup[] = [
  'Daily',
  'Sales',
  'Stock',
  'Finance',
  'Partners',
  'Team',
  'Company',
  'Platform',
  'Content',
];

export const GROUP_ICON: Record<ActionGroup, LucideIcon> = {
  Daily: Sun,
  Sales: TrendingUp,
  Stock: Boxes,
  Finance: Wallet,
  Partners: Building2,
  Team: UsersRound,
  Company: Settings,
  Platform: Globe,
  Content: Megaphone,
};

export interface AppAction {
  /** Stable across releases. Referred to by `BAR` below and by nothing else. */
  id: string;
  /** What the tile says. Two words at most; it sits under a 44px icon. */
  label: string;
  /** Sentence for the "All actions" page, and the tile's accessible name. */
  description: string;
  icon: LucideIcon;
  /**
   * A leaf path, resolved against the role's portal root by `resolveTo`.
   *
   * Leaf rather than absolute for almost everything, because the same screen
   * appears under several portals: Orders is `/portal/office/orders` for an
   * administrator and `/portal/sales/orders` for a rep, and it is the same
   * component either way. Anything starting with `/` is absolute and passes
   * through untouched.
 */
  to: string;
  roles: Role[];
  group: ActionGroup;
  /** Marks a destination that is not built yet, so the grid can dim it. */
  soon?: boolean;
}

/* role bundles */

const ADMINS: Role[] = ['super_admin', 'admin'];
const OFFICE: Role[] = ['super_admin', 'admin', 'staff'];
const SELLING: Role[] = ['super_admin', 'admin', 'staff', 'sales_rep'];
const OPS: Role[] = ['super_admin', 'admin', 'operations_manager', 'warehouse_manager'];
const MONEY: Role[] = ['super_admin', 'admin', 'finance_manager'];
/** Everybody inside a tenant. Deliberately excludes `owner`. */
const EVERYONE: Role[] = [
  'super_admin',
  'admin',
  'staff',
  'sales_rep',
  'distributor',
  'warehouse_manager',
  'finance_manager',
  'operations_manager',
  'sales_support',
];

/** On the payroll: everyone inside the business except distributors, who are customers. */
const PAYROLL: Role[] = ['super_admin', 'admin', 'staff', 'sales_rep', 'warehouse_manager', 'finance_manager', 'operations_manager', 'sales_support', 'hr'];

/* catalogue */

const ACTIONS: AppAction[] = [
  /* platform */
  /*
   * The owner's five. They are in the same catalogue as everything else, and
   * that is the point: the tile grid, the menu sheet and the bottom bar all
   * read this array, so the platform console gets the shape of the rest of the
   * app for free rather than growing its own navigation that drifts from it.
   *
   * `roles: ['owner']` keeps them out of every tenant. An administrator cannot
   * see them because `actionsForRole` never returns them, and could not reach
   * them anyway: `firestore.rules` refuses every collection behind them to
   * anybody but the owner.
 */
  {
    id: 'platform-requests',
    label: 'Sign up requests',
    description: 'People who asked for an account on the website. Call them within 48 hours.',
    icon: UserPlus,
    to: 'requests',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'platform-orgs',
    label: 'Organisations',
    description: 'Every business on the platform: seats, subscription, status, and the way in.',
    icon: Building2,
    to: 'organisations',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'platform-pricing',
    label: 'Pricing',
    description: 'Plans in naira, per seat per month, and what every organisation actually pays.',
    icon: Wallet,
    to: 'pricing',
    roles: ['owner'],
    group: 'Platform',
  },
  /*
   * The first thing in `Content`, and the reason that group was declared.
   *
   * It is not `Platform` because it is a different job done on a different
   * day: `Platform` is running the business, who is on it, what they pay , 
   * and this is the shop window everybody who is NOT on it looks at.
   */
  {
    id: 'platform-website',
    label: 'Website',
    description: 'Demo videos, follow links, the Custom offer and the Partner Programme.',
    icon: Image,
    to: 'website',
    roles: ['owner'],
    group: 'Content',
  },
  {
    id: 'platform-blog',
    label: 'Blog',
    description: 'Write, publish and take down articles on the public blog.',
    icon: Newspaper,
    to: 'blog',
    roles: ['owner'],
    group: 'Content',
  },
  {
    id: 'platform-banks',
    label: 'Bank profiles',
    description: 'Bank names and logos organisations pick from when they add their accounts.',
    icon: Landmark,
    to: 'banks',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'platform-handbook',
    label: 'Handbook',
    description: 'The AfterBI Handbook: product, prices and how we start, as a PDF to send to a company coming on board.',
    icon: BookOpen,
    to: 'handbook',
    roles: ['owner', 'agent'],
    group: 'Platform',
  },
  {
    id: 'platform-staff',
    label: 'AfterBI staff',
    description: 'Create accounts for the people who sell AfterBI. They get their own ID card, business card and the Handbook.',
    icon: IdCard,
    to: 'staff',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'staff-id-card',
    label: 'My ID card',
    description: 'Your AfterBI staff ID card, front and back, signed by the CEO. Download and print.',
    icon: IdCard,
    to: 'id-card',
    roles: ['agent'],
    group: 'Platform',
  },
  {
    id: 'staff-card',
    label: 'Business card',
    description: 'Your digital contact card. Share the link or let people scan it.',
    icon: Contact,
    to: 'card',
    roles: ['agent'],
    group: 'Platform',
  },

  /* daily */
  /*
   * First in almost everyone's list, because an order is the one thing in this
   * product that has to happen at a particular time or the depot misses the
   * loading window. Everything else can wait until after lunch.
   */
  {
    id: 'reminders',
    label: 'Reminders',
    description: 'What is overdue, waiting or running out, read back from your own records.',
    icon: BellRing,
    to: 'reminders',
    roles: EVERYONE.concat('hr'),
    group: 'Daily',
  },
  {
    id: 'tasks',
    label: 'My tasks',
    description: 'Your own to do list, with due dates, plus suggestions the app works out from your records.',
    icon: ListTodo,
    to: 'tasks',
    roles: EVERYONE.concat('hr'),
    group: 'Daily',
  },
  {
    id: 'guide',
    label: 'Help',
    description: 'How to do anything in AfterBI, step by step, and what every role is for.',
    icon: LifeBuoy,
    to: 'guide',
    roles: [...EVERYONE, 'owner', 'agent'],
    group: 'Daily',
  },

  {
    id: 'orders',
    label: 'Orders',
    description: 'Purchase orders from draft to fulfilment, with who still has to sign.',
    icon: ShoppingCart,
    to: 'orders',
    roles: EVERYONE,
    group: 'Daily',
  },
  {
    id: 'approvals',
    label: 'Approvals',
    description: 'Everything waiting on your signature: orders, returns and credit.',
    icon: ClipboardCheck,
    to: 'approvals',
    roles: [
      'super_admin',
      'admin',
      'staff',
      'finance_manager',
      'operations_manager',
      'warehouse_manager',
    ],
    group: 'Daily',
  },
  {
    /*
     * After orders, because that is the order of the work: the distributor buys
     * in, then the shops buy out, and only the second one tells you whether the
     * first was real. A depot full of stock that never left is a sale on paper.
     */
    id: 'sell-out',
    label: 'Sell-out',
    description: 'What actually left the shelves, by outlet and by day. The number behind the number.',
    icon: TrendingUp,
    to: 'sell-out',
    roles: SELLING.concat('distributor'),
    group: 'Daily',
  },
  {
    id: 'deliveries',
    label: 'Deliveries',
    description: 'Confirm what arrived, against what was sent. A shortage raises a return here.',
    icon: Truck,
    to: 'deliveries',
    roles: ['super_admin', 'admin', 'distributor', 'warehouse_manager', 'operations_manager', 'sales_support'],
    group: 'Daily',
  },

  /* sales */
  {
    id: 'catalogue',
    label: 'Catalogue',
    description: 'What is for sale, at your price, with what is actually in stock.',
    icon: Package,
    to: 'catalogue',
    roles: EVERYONE,
    group: 'Sales',
  },
  {
    id: 'smart-lpo',
    label: 'Smart LPO',
    description: 'Paste or snap an order as it was sent; get it matched to your products, priced and ready to export.',
    icon: ScanText,
    to: 'smart-lpo',
    roles: SELLING.concat('operations_manager', 'finance_manager'),
    group: 'Sales',
  },
  {
    id: 'leads',
    label: 'Leads',
    description: 'Businesses you are working on, by stage, with what each is worth.',
    icon: ClipboardList,
    to: 'leads',
    roles: SELLING,
    group: 'Sales',
  },
  {
    id: 'targets',
    label: 'Targets',
    description: 'The number you are carrying this month, and how far through it you are.',
    icon: TargetIcon,
    to: 'targets',
    roles: EVERYONE,
    group: 'Sales',
  },
  {
    id: 'scorecards',
    label: 'Scorecards',
    description: 'Every rep and every distributor against target, ranked, for the monthly pack.',
    icon: LineChart,
    to: 'scorecards',
    roles: ADMINS.concat('operations_manager'),
    group: 'Sales',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    description: 'Sell-out by month, the lines and accounts carrying it, and who covers where.',
    icon: BarChart3,
    to: 'analytics',
    roles: ADMINS,
    group: 'Sales',
  },

  /* stock */
  {
    id: 'stock',
    label: 'Stock',
    description: 'What is in each depot right now, and what has fallen below its threshold.',
    icon: Warehouse,
    to: 'stock',
    /* Not distributors: depot stock is inside information, and the rules
       refuse it to a partner, so the tile only ever opened an empty screen. */
    roles: OPS.concat('staff', 'sales_support'),
    group: 'Stock',
  },
  {
    id: 'stock-count',
    label: 'Stock count',
    description: 'Count a depot by scanning the sticker on each carton, then see the variance against the system.',
    icon: ScanLine,
    to: 'stock-count',
    roles: OPS.concat('staff', 'finance_manager'),
    group: 'Stock',
  },
  {
    id: 'adjustments',
    label: 'Adjustments',
    description: 'Corrections to a stock balance. Each needs finance and operations to approve before stock moves.',
    icon: Scale,
    to: 'adjustments',
    roles: OPS.concat('finance_manager'),
    group: 'Stock',
  },
  {
    id: 'products',
    label: 'Products',
    description: 'The catalogue itself: names, units, the three price tiers, minimum order.',
    icon: Package,
    to: 'products',
    roles: ADMINS,
    group: 'Stock',
  },
  {
    id: 'costing',
    label: 'Costing',
    description: 'Landed cost per unit from product, freight, clearance and delivery, then your price at any margin.',
    icon: Calculator,
    to: 'costing',
    roles: ADMINS,
    group: 'Stock',
  },
  {
    id: 'stickers',
    label: 'Stickers',
    description: 'Print the barcode sticker for each product, to put on its cartons for stock counts.',
    icon: Barcode,
    to: 'stickers',
    roles: ADMINS,
    group: 'Stock',
  },
  {
    id: 'movements',
    label: 'Movements',
    description: 'Every unit in and out, who moved it and what the balance was after.',
    icon: FileSpreadsheet,
    to: 'movements',
    roles: OPS.concat('staff'),
    group: 'Stock',
  },
  {
    id: 'warehouses',
    label: 'Depots',
    description: 'Where stock is held, and which manager is responsible for each.',
    icon: Factory,
    to: 'warehouses',
    roles: ADMINS.concat('operations_manager'),
    group: 'Stock',
  },
  {
    id: 'returns',
    label: 'Returns',
    description: 'Goods coming back (damage, shortage, expiry) and the credit each one raises.',
    icon: RotateCcw,
    to: 'returns',
    roles: OPS.concat('staff', 'distributor', 'finance_manager'),
    group: 'Stock',
  },

  /* finance */
  {
    id: 'finance',
    label: 'Finance dashboard',
    description: 'The business at a glance: invoiced, collected, owed, overdue and who owes it.',
    icon: LayoutDashboard,
    to: 'finance',
    roles: MONEY,
    group: 'Finance',
  },
  {
    id: 'invoices',
    label: 'Invoices',
    description: 'Raised, issued, part paid and overdue, with the days each one is late.',
    icon: Receipt,
    to: 'invoices',
    roles: EVERYONE,
    group: 'Finance',
  },
  {
    id: 'statement',
    label: 'Statement',
    description: 'One account, every invoice and payment, to the balance carried forward.',
    icon: FileText,
    to: 'statement',
    roles: EVERYONE,
    group: 'Finance',
  },
  {
    id: 'credit',
    label: 'Credit limits',
    description: 'What each distributor may owe at once, and who is against their ceiling.',
    icon: CreditCard,
    to: 'credit',
    roles: MONEY,
    group: 'Finance',
  },
  {
    id: 'founderbell',
    label: 'For FounderBell',
    description: 'The monthly files FounderBell takes exactly as they are: sales, invoices and payments, and products.',
    icon: Send,
    to: 'founderbell',
    roles: MONEY,
    group: 'Finance',
  },
  {
    id: 'payables',
    label: 'Payables',
    description: 'What we owe suppliers: bills from goods received, due dates, payments and each supplier’s statement.',
    icon: HandCoins,
    to: 'payables',
    roles: ['super_admin', 'admin', 'finance_manager', 'operations_manager'],
    group: 'Finance',
  },
  {
    id: 'suppliers',
    label: 'Suppliers',
    description: 'Who we buy from: logo, CAC, website, contacts, bank, payment terms and what we owe each one.',
    icon: Truck,
    to: 'suppliers',
    roles: ['super_admin', 'admin', 'finance_manager', 'operations_manager'],
    group: 'Finance',
  },
  {
    id: 'reports',
    label: 'Reports',
    description: 'Sales, stock and debtors, as a spreadsheet, for whoever asked for it in Excel.',
    icon: FileSpreadsheet,
    to: 'reports',
    roles: MONEY.concat('staff', 'operations_manager'),
    group: 'Finance',
  },

  /* partners */
  {
    id: 'distributors',
    label: 'Distributors',
    description: 'Every trading partner: tier, territory, credit, and the people on the account.',
    icon: Building2,
    to: 'distributors',
    roles: OFFICE.concat('operations_manager', 'finance_manager', 'sales_support'),
    group: 'Partners',
  },

  /* team */
  {
    id: 'attendance',
    label: 'Clock in',
    description: 'Clock in and out wherever you are working, with your exact location. The super admin and administrator see and export everyone.',
    icon: MapPinCheck,
    to: 'attendance',
    roles: PAYROLL,
    group: 'Team',
  },
  {
    id: 'company-info',
    label: 'Company info',
    description: 'The company\'s bank account and contact details. Tap anything to copy it.',
    icon: Landmark,
    to: 'company',
    roles: EVERYONE.concat('hr'),
    group: 'Team',
  },
  /*
   * The ID card and the business card, as one screen with two tabs.
   *
   * They were two menu rows filled from the same details: a person typed their
   * position and phone on one and was then sent to the other to see them used.
   * One place to keep your details and both cards that come out of them.
   */
  {
    id: 'org-cards',
    label: 'My cards',
    description: 'Your staff ID card and your business card, from the same details. Share, download and print.',
    icon: IdCard,
    to: 'cards',
    roles: PAYROLL,
    group: 'Team',
  },

  /* company */
  {
    id: 'setup',
    label: 'Setup',
    description: 'The whole setup in order: depots, products, price tiers, distributors, people.',
    icon: PackageCheck,
    to: 'setup',
    roles: ADMINS,
    group: 'Company',
  },
  {
    id: 'users',
    label: 'People',
    description: 'Who has an account, what they may open, and who has been suspended.',
    icon: Users,
    to: 'users',
    roles: ADMINS,
    group: 'Company',
  },
  {
    id: 'invite',
    label: 'Add person',
    description: 'Create a sign-in for someone in your organisation.',
    icon: UserPlus,
    to: 'invite',
    roles: ADMINS,
    group: 'Company',
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Company details, logo, invoice footer, tax ID and the approval threshold.',
    icon: Settings,
    to: 'settings',
    roles: ADMINS,
    group: 'Company',
  },
  {
    id: 'audit',
    label: 'Audit log',
    description: 'Who made each major decision and when: payment corrections, invoice edits, credit notes, approvals, limits, roles and prices.',
    icon: ShieldCheck,
    to: 'audit',
    roles: ['super_admin', 'admin'],
    group: 'Company',
  },
];

/* section menus */

/**
 * Sections that open as their own page.
 *
 * The rail listed every screen of every section, which ran long. Now Sales,
 * Stock, Finance, Team and Company are each one row that opens a page holding
 * that section's screens, with the two this role opens most kept under it for
 * one click. `quick` is in order of preference; the first two this role can
 * open are kept. A section with only two screens or fewer stays as it was.
 */
export const SECTION: Partial<Record<ActionGroup, { slug: string; quick: string[] }>> = {
  Sales: { slug: 'sales', quick: ['analytics', 'catalogue', 'leads', 'targets'] },
  Stock: { slug: 'stock', quick: ['products', 'stock-count', 'stock', 'returns'] },
  Finance: { slug: 'finance', quick: ['finance', 'invoices', 'payables', 'statement'] },
  Team: { slug: 'team', quick: ['attendance', 'company-info', 'org-cards'] },
  Company: { slug: 'company', quick: ['users', 'settings', 'setup'] },
};

const QUICK = 2;

export interface MenuSection {
  group: ActionGroup;
  /** The row that opens the section's own page; absent when the section is short. */
  page?: AppAction;
  /** What the menu shows: the quick ones under `page`, or everything. */
  items: AppAction[];
  /** Everything in the section, for the section's page. */
  all: AppAction[];
}

/** The menu for this role: sections in order, the long ones folded into their own page. */
export function menuSections(role: Role): MenuSection[] {
  return groupsForRole(role)
    .map(({ group, actions }) => ({ group, actions: actions.filter((a) => !a.soon && a.id !== 'reminders') }))
    .filter(({ actions }) => actions.length > 0)
    .map(({ group, actions }) => {
      const section = SECTION[group];
      if (!section || actions.length <= QUICK) return { group, items: actions, all: actions };
      const quick = section.quick
        .map((id) => actions.find((a) => a.id === id))
        .filter((a): a is AppAction => Boolean(a))
        .slice(0, QUICK);
      const page: AppAction = {
        id: `section-${section.slug}`,
        label: group,
        description: actions.map((a) => a.label).join(', '),
        icon: GROUP_ICON[group],
        to: `menu/${section.slug}`,
        roles: [role],
        group,
      };
      return { group, page, items: quick, all: actions };
    });
}

/** One section's page, by its address, if this role has it. */
export function sectionBySlug(role: Role, slug: string): MenuSection | undefined {
  return menuSections(role).find((s) => s.page && SECTION[s.group]?.slug === slug);
}

/**
 * The menu row to light for an address: the screen itself when it is in the
 * menu, otherwise the section page it lives in.
 */
export function menuRowFor(role: Role, pathname: string): string | undefined {
  const here = pathname.replace(/\/+$/, '');
  let best: { section: MenuSection; action: AppAction; to: string } | undefined;
  for (const section of menuSections(role)) {
    if (section.page && here === resolveTo(section.page, role)) return section.page.id;
    for (const action of section.all) {
      const to = resolveTo(action, role).split('?')[0];
      if ((here === to || here.startsWith(`${to}/`)) && (!best || to.length > best.to.length)) best = { section, action, to };
    }
  }
  if (!best) return undefined;
  return best.section.items.includes(best.action) || !best.section.page ? best.action.id : best.section.page.id;
}

/* lookup */

const BY_ID = new Map(ACTIONS.map((a) => [a.id, a]));

export function actionById(id: string): AppAction | undefined {
  return BY_ID.get(id);
}

/** The menu action a page title belongs to (for its icon and colour), if any. */
export function actionByLabel(label: string): AppAction | undefined {
  return ACTIONS.find((a) => a.label === label);
}

/**
 * The portal root for a role.
 *
 * Six roots for nine roles, and the sharing is deliberate. `super_admin`,
 * `admin` and `staff` share `/portal/office` because they do the same job at
 * three levels of authority: the catalogue already differs by role, so a
 * fourth root would buy nothing but three more route blocks to keep in step.
 * `warehouse_manager` and `operations_manager` share `/portal/operations` for
 * the same reason.
 *
 * What the roots are NOT is a permission boundary. A staff member who types
 * `/portal/office/settings` is refused by `RequireRole` on that route and by
 * the rules behind it, not by the root they land on.
 */
export const PORTAL_ROOT: Record<Role, string> = {
  owner: '/portal/platform',
  hr: '/portal/people',
  super_admin: '/portal/office',
  admin: '/portal/office',
  staff: '/portal/office',
  sales_rep: '/portal/sales',
  distributor: '/portal/partner',
  warehouse_manager: '/portal/operations',
  operations_manager: '/portal/operations',
  sales_support: '/portal/operations',
  finance_manager: '/portal/finance',
  agent: '/portal/staff',
};

/**
 * A leaf path resolved against the role's root. Absolute paths pass through.
 */
export function resolveTo(action: AppAction, role: Role): string {
  return action.to.startsWith('/') ? action.to : `${PORTAL_ROOT[role]}/${action.to}`;
}

/** What this role can open, minus anything the organisation's plan has locked. */
export function actionsForRole(role: Role): AppAction[] {
  return ACTIONS.filter((a) => a.roles.includes(role) && !isActionLocked(a.id));
}

/**
 * The locked action an address belongs to, if any: so typing the URL of a
 * locked screen shows "not on your plan" instead of the screen.
 */
export function lockedActionAt(pathname: string, role: Role): AppAction | undefined {
  return ACTIONS.filter((a) => a.roles.includes(role) && isActionLocked(a.id))
    .map((a) => ({ a, to: resolveTo(a, role).split('?')[0] }))
    .filter(({ to }) => pathname === to || pathname.startsWith(`${to}/`))
    .sort((x, y) => y.to.length - x.to.length)[0]?.a;
}

/** The groups this role has anything in, in `GROUP_ORDER` order. */
export function groupsForRole(role: Role): { group: ActionGroup; actions: AppAction[] }[] {
  const available = actionsForRole(role);
  return GROUP_ORDER.filter((g) => available.some((a) => a.group === g)).map((group) => ({
    group,
    actions: available.filter((a) => a.group === group),
  }));
}

/* bottom bar */

/**
 * Five slots, and the fifth is always the full menu.
 *
 * A bottom bar that tries to hold every section ends up with six-point labels
 * nobody reads. Two role-specific destinations, home, everything else behind
 * `Menu`, and the person. The bar is for the things you reach for without
 * thinking.
 *
 * Each role's two are the two screens that role opens daily: not the two most
 * important screens, which is a different and much less useful list. A finance
 * manager's most important screen is Credit limits; the one they open every
 * morning is Invoices, and that is the one that gets the thumb.
 */
export interface BarSlot {
  /** An action id, or one of the two built-ins (`home`, `profile`, `menu`). */
  id: string;
  label: string;
}

export const BAR: Record<Role, BarSlot[]> = {
  agent: [
    { id: 'home', label: 'Home' },
    { id: 'staff-id-card', label: 'ID card' },
    { id: 'platform-handbook', label: 'Handbook' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  owner: [
    { id: 'home', label: 'Home' },
    { id: 'platform-requests', label: 'Requests' },
    { id: 'platform-orgs', label: 'Orgs' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  super_admin: [
    { id: 'home', label: 'Home' },
    { id: 'orders', label: 'Orders' },
    { id: 'approvals', label: 'Approvals' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  admin: [
    { id: 'home', label: 'Home' },
    { id: 'orders', label: 'Orders' },
    { id: 'approvals', label: 'Approvals' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  staff: [
    { id: 'home', label: 'Home' },
    { id: 'orders', label: 'Orders' },
    { id: 'stock', label: 'Stock' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  sales_support: [
    { id: 'home', label: 'Home' },
    { id: 'orders', label: 'Orders' },
    { id: 'statement', label: 'Accounts' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  sales_rep: [
    { id: 'home', label: 'Home' },
    { id: 'orders', label: 'Orders' },
    { id: 'sell-out', label: 'Sell-out' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  /*
   * A distributor's second slot is Invoices rather than Catalogue, because they
   * browse what to buy once a week and check what they owe every day: and an
   * overdue invoice is the thing that stops the next order shipping.
 */
  distributor: [
    { id: 'home', label: 'Home' },
    { id: 'orders', label: 'Orders' },
    { id: 'invoices', label: 'Invoices' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  warehouse_manager: [
    { id: 'home', label: 'Home' },
    { id: 'stock', label: 'Stock' },
    { id: 'movements', label: 'Movements' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  operations_manager: [
    { id: 'home', label: 'Home' },
    { id: 'stock', label: 'Stock' },
    { id: 'returns', label: 'Returns' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  finance_manager: [
    { id: 'home', label: 'Home' },
    { id: 'invoices', label: 'Invoices' },
    { id: 'credit', label: 'Credit' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  hr: [
    { id: 'home', label: 'Home' },
    { id: 'attendance', label: 'Clock in' },
    { id: 'company-info', label: 'Company' },
    { id: 'org-cards', label: 'Cards' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
};
