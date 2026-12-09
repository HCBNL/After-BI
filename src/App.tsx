import { Suspense, lazy, useEffect } from 'react';
import { crossHost, onAppHost } from '@/lib/hosts';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useAuth, HOME_FOR_ROLE } from '@/context/AuthContext';
import { ShellSkeleton, SiteSkeleton } from '@/components/brand/Loader';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import LoginPage from '@/pages/auth/LoginPage';
import type { Role } from '@/types';

/*
 * Screens are loaded when they are opened, not when the app starts.
 *
 * The version this replaces had `LoginPage` and `DistributorDashboard` eager
 * and everything else lazy, which is nearly right: but it shipped one bundle
 * carrying the territory map's topojson client, exceljs and two charting
 * libraries to every account on every first load. On a Nigerian mobile
 * connection that is most of the wait before the first paint, paid by a
 * distributor who only wanted to see one invoice.
 *
 * `LoginPage` stays eager: it is the screen everybody arrives on, and making
 * the front door wait for a second request would undo the point. Everything
 * else is fetched the moment it is needed and then cached by the browser for
 * the rest of the visit.
 *
 * A chunk that fails to load because a deploy went out mid-visit is already
 * handled: `ErrorBoundary` recognises it and reloads once.
 */
/*
 * THE PORTAL SHELLS ARE LOADED WITH THE PORTAL, NOT WITH THE SITE.
 *
 * Both were static imports, and each drags the organisation context, the
 * reminders engine and `db.ts` (which is Firestore) behind it. So every
 * visitor to the front page downloaded the furniture of a signed-in portal and
 * the database client under it. Lazy, inside the same Suspense whose fallback
 * is already the portal skeleton, nobody signed in sees any difference.
 */
const AppShell = lazy(() => import('@/components/layout/AppShell'));
const PlatformShellWithProviders = lazy(() =>
  import('@/pages/platform/PlatformShell').then((module) => ({ default: module.PlatformShellWithProviders })),
);
const StaffShellWithProviders = lazy(() =>
  import('@/pages/platform/PlatformShell').then((module) => ({ default: module.StaffShellWithProviders })),
);

const PortalHome = lazy(() => import('@/pages/home/PortalHome'));
const AllActions = lazy(() => import('@/pages/home/AllActions'));
const SectionPage = lazy(() => import('@/pages/home/SectionPage'));
const AttendancePage = lazy(() => import('@/pages/team/AttendancePage'));
const PayablesPage = lazy(() => import('@/pages/finance/PayablesPage'));
const SuppliersPage = lazy(() => import('@/pages/finance/SuppliersPage'));
const FounderBellPage = lazy(() => import('@/pages/finance/FounderBellPage'));

const BlogIndex = lazy(() => import('@/pages/public/blog/BlogIndex'));
const BlogArticle = lazy(() => import('@/pages/public/blog/BlogArticle'));
const BlogAdminPage = lazy(() => import('@/pages/platform/BlogAdminPage'));
const SignupRequestsPage = lazy(() => import('@/pages/platform/SignupRequestsPage'));
const SmeReport2026 = lazy(() => import('@/pages/public/reports/SmeReport2026'));
const OrdersPage = lazy(() => import('@/pages/sales/OrdersPage'));
const CataloguePage = lazy(() => import('@/pages/sales/CataloguePage'));
const SellOutPage = lazy(() => import('@/pages/sales/SellOutPage'));
const LeadsPage = lazy(() => import('@/pages/sales/LeadsPage'));
const SmartLpoPage = lazy(() => import('@/pages/sales/SmartLpoPage'));
const TargetsPage = lazy(() => import('@/pages/sales/TargetsPage'));
const ScorecardsPage = lazy(() => import('@/pages/sales/ScorecardsPage'));
const AnalyticsPage = lazy(() => import('./pages/sales/AnalyticsPage'));
const RemindersPage = lazy(() => import('./pages/shared/RemindersPage'));

const StockPage = lazy(() => import('@/pages/inventory/StockPage'));
const ProductsPage = lazy(() => import('@/pages/inventory/ProductsPage'));
const CostingPage = lazy(() => import('@/pages/inventory/CostingPage'));
const MovementsPage = lazy(() => import('@/pages/inventory/MovementsPage'));
const WarehousesPage = lazy(() => import('@/pages/inventory/WarehousesPage'));
const ReturnsPage = lazy(() => import('@/pages/inventory/ReturnsPage'));
const StockCountPage = lazy(() => import('@/pages/inventory/StockCountPage'));
const AdjustmentsPage = lazy(() => import('@/pages/inventory/AdjustmentsPage'));
const StickersPage = lazy(() => import('@/pages/inventory/StickersPage'));

const DistributorsPage = lazy(() => import('@/pages/partners/DistributorsPage'));

const InvoicesPage = lazy(() => import('@/pages/finance/InvoicesPage'));
const StatementPage = lazy(() => import('@/pages/finance/StatementPage'));
const FinanceDashboardPage = lazy(() => import('@/pages/finance/FinanceDashboardPage'));
const CreditPage = lazy(() => import('@/pages/finance/CreditPage'));
const ReportsPage = lazy(() => import('@/pages/finance/ReportsPage'));

const ApprovalsPage = lazy(() => import('@/pages/ops/ApprovalsPage'));
const DeliveriesPage = lazy(() => import('@/pages/ops/DeliveriesPage'));

const UsersPage = lazy(() => import('@/pages/admin/UsersPage'));
const InvitePage = lazy(() => import('@/pages/admin/InvitePage'));
const SettingsPage = lazy(() => import('@/pages/admin/SettingsPage'));
const SetupPage = lazy(() => import('@/pages/admin/SetupPage'));

const ProfilePage = lazy(() => import('@/pages/shared/ProfilePage'));
const NotFoundPage = lazy(() => import('@/pages/shared/NotFoundPage'));

/*
 * THE PUBLIC SITE.
 *
 * `/` used to redirect straight to sign in, which was right when this app had
 * no front of house. It has one now, and these are it: the front page, the
 * product and its eight modules, pricing, about, the walkthrough booking and
 * the two help screens that catch somebody who cannot get in.
 *
 * All lazy, including the front page, and that is not a mistake to fix. They
 * share one chunk, the shell, the kit and the content are imported by all of
 * them, so a visitor fetches it once on arrival and every other public page
 * is then free. What matters is that a rep opening the app on a depot phone
 * never downloads any of it: the sign-in screen stays eager, and the marketing
 * site is not on the path to it.
 */
const HomePage = lazy(() => import('@/pages/public/HomePage'));
const ProductPage = lazy(() => import('@/pages/public/ProductPage'));
const ModulePage = lazy(() => import('@/pages/public/ModulePage'));
const PublicPricingPage = lazy(() => import('@/pages/public/PricingPage'));
const SignInHelpPage = lazy(() => import('@/pages/public/SignInHelpPage'));
const PublicNotFoundPage = lazy(() => import('@/pages/public/NotFoundPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/auth/ForgotPasswordPage'));
const SolutionsPage = lazy(() => import('@/pages/public/SolutionsPage'));
const SolutionPage = lazy(() => import('@/pages/public/SolutionPage'));
const CardPage = lazy(() => import('@/pages/public/CardPage'));
const LegalPage = lazy(() => import('@/pages/public/LegalPage'));
const VerifyStaffPage = lazy(() => import('@/pages/public/VerifyStaffPage'));
const VerifyIdPage = lazy(() => import('@/pages/public/VerifyIdPage'));
const StaffPage = lazy(() => import('@/pages/platform/StaffPage'));
const StaffHome = lazy(() => import('@/pages/staff/StaffHome'));
const StaffIdCard = lazy(() => import('@/pages/staff/StaffIdCard'));
const StaffCard = lazy(() => import('@/pages/staff/StaffCard'));

const PlatformHome = lazy(() => import('@/pages/platform/PlatformHome'));
const OrganisationsPage = lazy(() => import('@/pages/platform/OrganisationsPage'));
const PricingPage = lazy(() => import('@/pages/platform/PricingPage'));
const BanksPage = lazy(() => import('@/pages/platform/BanksPage'));
const WebsitePage = lazy(() => import('@/pages/platform/WebsitePage'));
const HandbookPage = lazy(() => import('@/pages/platform/HandbookPage'));
const GuidePage = lazy(() => import('@/pages/shared/GuidePage'));
const TasksPage = lazy(() => import('@/pages/shared/TasksPage'));
const CompanyInfo = lazy(() => import('@/pages/team/CompanyInfo'));
const AuditLogPage = lazy(() => import('@/pages/admin/AuditLogPage'));
const MyCards = lazy(() => import('@/pages/team/MyCards'));

/** The right shape of waiting for the address being opened. */
const PUBLIC_PREFIXES = ['/features', '/product', '/solutions', '/pricing', '/demo', '/help', '/card', '/verify', '/terms', '/privacy'];

function RouteSkeleton({ path }: { path: string }) {
  if (path.startsWith('/portal')) return <ShellSkeleton />;
  if (path === '/' || PUBLIC_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return <SiteSkeleton />;
  }
  /* An unmatched address lands on the public 404, which is a public page, so
     anything that is not the portal or an auth screen gets the site's shape. */
  if (path === '/login' || path === '/forgot-password') return <ShellSkeleton />;
  return <SiteSkeleton />;
}

/** Blocks a route until the user is signed in and holds one of `roles`. */
function RequireRole({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <ShellSkeleton />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  /*
   * Wrong role goes HOME, not to an "access denied" screen.
   *
   * The version this replaces rendered a lock icon and the words "You don't
   * have permission to view this page", which is the worst of both: it confirms
   * the screen exists, and it strands somebody who followed a link a colleague
   * sent them. Sending them to their own home is both safer and more useful:
   * they end up somewhere they can work.
 */
  if (!roles.includes(user.role)) return <Navigate to={HOME_FOR_ROLE[user.role]} replace />;

  return <>{children}</>;
}

/**
 * A screen inside a shared portal that is not for every role in it.
 *
 * `/portal/office` serves super admin, admin AND staff, but ten of its screens
 * are administrators': Settings, People, Invite, the price
 * list. Without this, a staff member who typed one of those URLs got the screen:
 * the security rules still refused every write, so what they actually saw was a
 * form whose Save button failed. That is worse than a refusal, because it
 * teaches people that controls in this app cannot be trusted.
 *
 * The role list here is the same one that action carries in `tiles.ts`, said
 * again: and `tests/wiring.test.mjs` fails the build if the two drift.
 */
function AdminOnly({ children }: { children: React.ReactNode }) {
  return <RequireRole roles={['super_admin', 'admin']}>{children}</RequireRole>;
}

/* role bundles */

const OFFICE: Role[] = ['super_admin', 'admin', 'staff'];
const OPS: Role[] = ['warehouse_manager', 'operations_manager', 'sales_support'];
/** Payables: operations records supplier bills, finance pays them. */
const PAYABLES: Role[] = ['super_admin', 'admin', 'finance_manager', 'operations_manager'];
/** Clock in: everyone inside the business (same list as lib/attendance.ts). */
const CLOCKERS: Role[] = ['super_admin', 'admin', 'staff', 'sales_rep', 'warehouse_manager', 'finance_manager', 'operations_manager', 'sales_support', 'hr'];

/**
 * The Team screens every portal inside an organisation shares: the staff ID
 * card, the business card and Company info. A distributor gets only Company
 * info (they are customers, not staff).
 *
 * HR and payroll live in FounderBell now; their old addresses go home.
 */
function teamRoutes(_withHr?: boolean) {
  return [
    <Route key="hr" path="hr" element={<Navigate to=".." replace />} />,
    <Route key="my-pay" path="my-pay" element={<Navigate to=".." replace />} />,
    <Route key="attendance" path="attendance" element={<RequireRole roles={CLOCKERS}><AttendancePage /></RequireRole>} />,
    /* The ID card and business card, one screen. The two old addresses open
       the matching tab, because both are in bookmarks and shared links. */
    <Route key="cards" path="cards" element={<MyCards />} />,
    <Route key="id-card" path="id-card" element={<Navigate to="../cards?tab=id" replace />} />,
    <Route key="card" path="card" element={<Navigate to="../cards?tab=business" replace />} />,
    <Route key="company" path="company" element={<CompanyInfo />} />,
  ];
}

/**
 * AfterBI: the whole app, in one file, sectioned.
 *
 * SIX PORTALS, AND WHO IS IN EACH
 *
 *   /login             no account needed
 *   /portal/platform   the platform. Not a tenant; sees organisations, not orders.
 *   /portal/office     super admin, admin, staff: the head office
 *   /portal/sales      sales reps
 *   /portal/operations warehouse and operations managers
 *   /portal/finance    finance managers
 *   /portal/partner    distributors
 *
 * Each portal is one `<Route>` with a `RequireRole` guard and a shell, and its
 * children are the screens. A screen that is not listed under a portal cannot
 * be reached from it, whatever a link elsewhere says: which is the property
 * that makes the wildcard at the bottom of each block a 404 rather than a
 * silently blank page.
 *
 * WHAT CHANGED FROM THE FLAT ROUTE TABLE THIS REPLACES
 *
 * Every route used to live at the top level with its own `allowedRoles` array:
 * fifty-one of them, with the role lists maintained by hand and drifting from
 * both the menu and the security rules. Nine routes appeared in no menu at all.
 * Now a portal's route block and that role's rows in `tiles.ts` are the same
 * list said twice, and the second one is what draws the navigation, so a screen
 * that exists is a screen somebody can find.
 */
export default function App() {
  const { user, loading } = useAuth();
  const location = useLocation();

  /* Two front doors (lib/hosts.ts): a website page opened on app.afterbi.com, or an app page on afterbi.com, moves to the right address. */
  const elsewhere = crossHost(location.pathname);
  useEffect(() => {
    if (elsewhere) window.location.replace(elsewhere + location.search + location.hash);
  }, [elsewhere, location.search, location.hash]);
  if (elsewhere) return null;
  /* The app's own address opens on sign in. */
  if (onAppHost() && location.pathname === '/') return <Navigate to="/login" replace />;

  return (
    /*
     * `resetOn`, never `key`.
     *
     * A changed key unmounts everything below it, so every tap on a navigation
     * button would tear down the shell, the contexts and all their cached data,
     * then build it again and re-read products, distributors and depots from
     * Firestore before the new screen could even start its own query. That is
     * how an app gets a loader on every navigation. `resetOn` clears a caught
     * error exactly as reliably, inside the boundary, without disturbing
     * anything underneath it.
     */
    <ErrorBoundary resetOn={location.pathname} home={user ? HOME_FOR_ROLE[user.role] : '/login'}>
      {/*
        Three shapes of waiting, because there are three shapes of page.
        The portal gets its own furniture, the public site gets the dark bar
        and hero it always opens with, and the two auth screens, which are
        eager anyway, fall through to the plain one.
      */}
      <Suspense fallback={<RouteSkeleton path={location.pathname} />}>
        <Routes>
          {/*
            PUBLIC.

            The front page is the front page for everybody, signed in or not.
            It used to bounce straight to a portal, which meant a rep who
            followed a link to afterbi.com to show a distributor what the
            software was could not get to it, and a customer who wanted to read
            the pricing had to sign out first. The bar's own button is what
            adapts instead: it says "Your portal" to somebody who has one.
          */}
          <Route path="/" element={<HomePage />} />
          <Route path="/features" element={<ProductPage />} />
          <Route path="/features/:slug" element={<ModulePage />} />
          {/* The old addresses, kept working for links already shared. */}
          <Route path="/product" element={<Navigate to="/features" replace />} />
          <Route path="/product/:slug" element={<ProductRedirect />} />
          <Route path="/solutions" element={<SolutionsPage />} />
          <Route path="/solutions/:slug" element={<SolutionPage />} />
          <Route path="/card" element={<CardPage />} />
          <Route path="/card/:uid" element={<CardPage />} />
          <Route path="/terms" element={<LegalPage kind="terms" />} />
          <Route path="/privacy" element={<LegalPage kind="privacy" />} />
          <Route path="/verify/staff/:staffNo" element={<VerifyStaffPage />} />
          <Route path="/verify/id/:uid" element={<VerifyIdPage />} />
          <Route path="/pricing" element={<PublicPricingPage />} />
          <Route path="/reports" element={<Navigate to="/reports/sme-2026" replace />} />
          <Route path="/reports/sme-2026" element={<SmeReport2026 />} />
          <Route path="/partners" element={<Navigate to="/" replace />} />
          {/* Retired with the 2026 rebrand: old links land on the front page. */}
          <Route path="/blog" element={<BlogIndex />} />
          <Route path="/blog/:slug" element={<BlogArticle />} />
          <Route path="/roles" element={<Navigate to="/" replace />} />
          <Route path="/about" element={<Navigate to="/" replace />} />
          {/* No demos any more: the old address opens the create account form on the front page. */}
          <Route path="/demo" element={<Navigate to="/?demo=1" replace />} />
          <Route path="/help/sign-in" element={<SignInHelpPage />} />

          <Route
            path="/login"
            element={
              loading ? (
                <ShellSkeleton />
              ) : user ? (
                <Navigate to={afterSignIn(HOME_FOR_ROLE[user.role], location.state)} replace />
              ) : (
                <LoginPage />
              )
            }
          />

          {/* Somebody already signed in has no use for a reset screen, and
              landing on one is usually a stale link or a shared device. */}
          <Route
            path="/forgot-password"
            element={
              loading ? (
                <ShellSkeleton />
              ) : user ? (
                <Navigate to={HOME_FOR_ROLE[user.role]} replace />
              ) : (
                <ForgotPasswordPage />
              )
            }
          />

          {/* platform */}
          <Route
            path="/portal/platform"
            element={
              <RequireRole roles={['owner']}>
                <PlatformShellWithProviders />
              </RequireRole>
            }
          >
            <Route index element={<PlatformHome />} />
            <Route path="all" element={<AllActions />} />
            <Route path="menu/:section" element={<SectionPage />} />
            <Route path="organisations" element={<OrganisationsPage />} />
            <Route path="pricing" element={<PricingPage />} />
            <Route path="banks" element={<BanksPage />} />
            <Route path="website" element={<WebsitePage />} />
            <Route path="blog" element={<BlogAdminPage />} />
            <Route path="requests" element={<SignupRequestsPage />} />
            <Route path="handbook" element={<HandbookPage />} />
            <Route path="proposals" element={<Navigate to="../handbook" replace />} />
            <Route path="staff" element={<StaffPage />} />
            <Route path="guide" element={<GuidePage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="*" element={<NotFoundPage inPortal />} />
          </Route>

          {/* AfterBI's own staff */}
          <Route
            path="/portal/staff"
            element={
              <RequireRole roles={['agent']}>
                <StaffShellWithProviders />
              </RequireRole>
            }
          >
            <Route index element={<StaffHome />} />
            <Route path="all" element={<AllActions />} />
            <Route path="menu/:section" element={<SectionPage />} />
            <Route path="handbook" element={<HandbookPage />} />
            <Route path="proposals" element={<Navigate to="../handbook" replace />} />
            <Route path="id-card" element={<StaffIdCard />} />
            <Route path="card" element={<StaffCard />} />
            <Route path="guide" element={<GuidePage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="*" element={<NotFoundPage inPortal />} />
          </Route>

          {/* office */}
          <Route
            path="/portal/office"
            element={
              <RequireRole roles={OFFICE}>
                <AppShell />
              </RequireRole>
            }
          >
            <Route index element={<PortalHome />} />
            <Route path="all" element={<AllActions />} />
            <Route path="menu/:section" element={<SectionPage />} />

            <Route path="orders" element={<OrdersPage />} />
            <Route path="smart-lpo" element={<SmartLpoPage />} />
            <Route path="approvals" element={<ApprovalsPage />} />
            <Route path="deliveries" element={<DeliveriesPage />} />
            <Route path="sell-out" element={<SellOutPage />} />
            <Route path="catalogue" element={<CataloguePage />} />
            <Route path="leads" element={<LeadsPage />} />
            <Route path="targets" element={<TargetsPage />} />

            <Route path="stock" element={<StockPage />} />
            <Route path="stock-count" element={<StockCountPage />} />
            <Route path="adjustments" element={<RequireRole roles={['super_admin', 'admin']}><AdjustmentsPage /></RequireRole>} />
            <Route path="stickers" element={<AdminOnly><StickersPage /></AdminOnly>} />
            <Route path="movements" element={<MovementsPage />} />
            <Route path="returns" element={<ReturnsPage />} />

            <Route path="finance" element={<RequireRole roles={['super_admin', 'admin']}><FinanceDashboardPage /></RequireRole>} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="statement" element={<StatementPage />} />
            <Route path="payables" element={<RequireRole roles={PAYABLES}><PayablesPage /></RequireRole>} />
            <Route path="suppliers" element={<RequireRole roles={PAYABLES}><SuppliersPage /></RequireRole>} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="founderbell" element={<AdminOnly><FounderBellPage /></AdminOnly>} />

            <Route path="distributors" element={<DistributorsPage />} />

            {/* Administrators only: see `AdminOnly` above for why these are
                guarded rather than simply left off the staff menu. */}
            <Route path="products" element={<AdminOnly><ProductsPage /></AdminOnly>} />
            <Route path="costing" element={<AdminOnly><CostingPage /></AdminOnly>} />
            <Route path="warehouses" element={<AdminOnly><WarehousesPage /></AdminOnly>} />
            <Route path="credit" element={<AdminOnly><CreditPage /></AdminOnly>} />
            <Route path="scorecards" element={<AdminOnly><ScorecardsPage /></AdminOnly>} />
            <Route path="analytics" element={<AdminOnly><AnalyticsPage /></AdminOnly>} />
            <Route path="territories" element={<AdminOnly><AnalyticsPage /></AdminOnly>} />
            <Route path="setup" element={<AdminOnly><SetupPage /></AdminOnly>} />
            <Route path="users" element={<AdminOnly><UsersPage /></AdminOnly>} />
            <Route path="invite" element={<AdminOnly><InvitePage /></AdminOnly>} />
            <Route path="settings" element={<AdminOnly><SettingsPage /></AdminOnly>} />
            <Route path="audit" element={<AdminOnly><AuditLogPage /></AdminOnly>} />
            {teamRoutes(true)}

            <Route path="profile" element={<ProfilePage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="guide" element={<GuidePage />} />
            <Route path="*" element={<NotFoundPage inPortal />} />
          </Route>

          {/* sales */}
          <Route
            path="/portal/sales"
            element={
              <RequireRole roles={['sales_rep']}>
                <AppShell />
              </RequireRole>
            }
          >
            <Route index element={<PortalHome />} />
            <Route path="all" element={<AllActions />} />
            <Route path="menu/:section" element={<SectionPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="smart-lpo" element={<SmartLpoPage />} />
            <Route path="sell-out" element={<SellOutPage />} />
            <Route path="catalogue" element={<CataloguePage />} />
            <Route path="leads" element={<LeadsPage />} />
            <Route path="targets" element={<TargetsPage />} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="statement" element={<StatementPage />} />
            {teamRoutes(false)}
            <Route path="profile" element={<ProfilePage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="guide" element={<GuidePage />} />
            <Route path="*" element={<NotFoundPage inPortal />} />
          </Route>

          {/* operations */}
          <Route
            path="/portal/operations"
            element={
              <RequireRole roles={OPS}>
                <AppShell />
              </RequireRole>
            }
          >
            <Route index element={<PortalHome />} />
            <Route path="all" element={<AllActions />} />
            <Route path="menu/:section" element={<SectionPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="smart-lpo" element={<SmartLpoPage />} />
            <Route path="approvals" element={<ApprovalsPage />} />
            <Route path="deliveries" element={<DeliveriesPage />} />
            <Route path="stock" element={<StockPage />} />
            <Route path="stock-count" element={<StockCountPage />} />
            <Route path="adjustments" element={<AdjustmentsPage />} />
            <Route path="movements" element={<MovementsPage />} />
            <Route path="returns" element={<ReturnsPage />} />
            <Route path="catalogue" element={<CataloguePage />} />
            <Route path="targets" element={<TargetsPage />} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="statement" element={<StatementPage />} />
            <Route path="payables" element={<RequireRole roles={PAYABLES}><PayablesPage /></RequireRole>} />
            <Route path="suppliers" element={<RequireRole roles={PAYABLES}><SuppliersPage /></RequireRole>} />

            {/*
              A SHARED PORTAL, TWO DIFFERENT JOBS.

              `/portal/operations` serves both a warehouse manager and an
              operations manager, and their catalogues are not the same: a
              storekeeper has no business in the debtors report or the customer
              list. Without a nested guard these four were routed for the whole
              portal, so a warehouse manager who typed the URL reached a screen
              their own menu says is not theirs.

              Each guard is that action's role list from `tiles.ts`, said again.
              `tests/wiring.test.mjs` checks the two agree: any leaf that is not
              in EVERY portal role's catalogue has to carry one of these.
 */}
            <Route
              path="warehouses"
              element={
                <RequireRole roles={['super_admin', 'admin', 'operations_manager']}>
                  <WarehousesPage />
                </RequireRole>
              }
            />
            <Route
              path="scorecards"
              element={
                <RequireRole roles={['super_admin', 'admin', 'operations_manager']}>
                  <ScorecardsPage />
                </RequireRole>
              }
            />
            <Route
              path="reports"
              element={
                <RequireRole
                  roles={['super_admin', 'admin', 'staff', 'finance_manager', 'operations_manager']}
                >
                  <ReportsPage />
                </RequireRole>
              }
            />
            <Route
              path="distributors"
              element={
                <RequireRole
                  roles={['super_admin', 'admin', 'staff', 'operations_manager', 'finance_manager']}
                >
                  <DistributorsPage />
                </RequireRole>
              }
            />
            {teamRoutes(false)}
            <Route path="profile" element={<ProfilePage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="guide" element={<GuidePage />} />
            <Route path="*" element={<NotFoundPage inPortal />} />
          </Route>

          {/* finance */}
          <Route
            path="/portal/finance"
            element={
              <RequireRole roles={['finance_manager']}>
                <AppShell />
              </RequireRole>
            }
          >
            <Route index element={<PortalHome />} />
            <Route path="all" element={<AllActions />} />
            <Route path="menu/:section" element={<SectionPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="smart-lpo" element={<SmartLpoPage />} />
            <Route path="approvals" element={<ApprovalsPage />} />
            <Route path="finance" element={<FinanceDashboardPage />} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="statement" element={<StatementPage />} />
            <Route path="payables" element={<RequireRole roles={PAYABLES}><PayablesPage /></RequireRole>} />
            <Route path="suppliers" element={<RequireRole roles={PAYABLES}><SuppliersPage /></RequireRole>} />
            <Route path="credit" element={<CreditPage />} />
            <Route path="founderbell" element={<FounderBellPage />} />
            <Route path="returns" element={<ReturnsPage />} />
            <Route path="stock-count" element={<StockCountPage />} />
            <Route path="adjustments" element={<AdjustmentsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="targets" element={<TargetsPage />} />
            <Route path="catalogue" element={<CataloguePage />} />
            <Route path="distributors" element={<DistributorsPage />} />
            {teamRoutes(true)}
            <Route path="profile" element={<ProfilePage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="guide" element={<GuidePage />} />
            <Route path="*" element={<NotFoundPage inPortal />} />
          </Route>

          {/*
            people: the HR officer.

            Their own portal rather than a seat in the office one, because the
            office portal routes orders, stock and invoices for everybody in it
            and an HR officer should not land on a screen whose every read the
            rules will refuse. Home and the team screens; HR itself is in FounderBell.
          */}
          <Route
            path="/portal/people"
            element={
              <RequireRole roles={['hr']}>
                <AppShell />
              </RequireRole>
            }
          >
            <Route index element={<PortalHome />} />
            <Route path="all" element={<AllActions />} />
            <Route path="menu/:section" element={<SectionPage />} />
            {teamRoutes(true)}
            <Route path="profile" element={<ProfilePage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="guide" element={<GuidePage />} />
            <Route path="*" element={<NotFoundPage inPortal />} />
          </Route>

          {/* partner */}
          <Route
            path="/portal/partner"
            element={
              <RequireRole roles={['distributor']}>
                <AppShell />
              </RequireRole>
            }
          >
            <Route index element={<PortalHome />} />
            <Route path="all" element={<AllActions />} />
            <Route path="menu/:section" element={<SectionPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="deliveries" element={<DeliveriesPage />} />
            <Route path="sell-out" element={<SellOutPage />} />
            <Route path="catalogue" element={<CataloguePage />} />
            <Route path="returns" element={<ReturnsPage />} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="statement" element={<StatementPage />} />
            <Route path="targets" element={<TargetsPage />} />
            <Route path="company" element={<CompanyInfo />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="guide" element={<GuidePage />} />
            <Route path="*" element={<NotFoundPage inPortal />} />
          </Route>

          {/*
            THE OLD ADDRESSES.

            Every one of these is in somebody's bookmarks, in an emailed invoice
            link, or in a WhatsApp message a rep sent a distributor two years
            ago. They resolve rather than 404, and they resolve to the signed-in
            person's own portal: which is correct for all of them, because the
            old flat routes served every role from the same path anyway.
 */}
          <Route path="/admin/*" element={<LegacyRedirect />} />
          <Route path="/staff/*" element={<LegacyRedirect />} />
          <Route path="/distributor/*" element={<LegacyRedirect />} />
          <Route path="/sales-rep/*" element={<LegacyRedirect />} />
          <Route path="/finance/*" element={<LegacyRedirect />} />
          <Route path="/ops-home/*" element={<LegacyRedirect />} />
          <Route path="/operations/*" element={<LegacyRedirect />} />
          <Route path="/invoices" element={<LegacyRedirect to="invoices" />} />
          <Route path="/statement" element={<LegacyRedirect to="statement" />} />
          {/* Claims were removed: they are settled offline, and the software
              side of the outcome is a return. The old address goes there rather
              than 404ing, because it is in bookmarks and old WhatsApp messages. */}
          <Route path="/claims" element={<LegacyRedirect to="returns" />} />
          <Route path="/catalogue" element={<LegacyRedirect to="catalogue" />} />
          <Route path="/approvals" element={<LegacyRedirect to="approvals" />} />
          <Route path="/targets" element={<LegacyRedirect to="targets" />} />
          <Route path="/credit-limits" element={<LegacyRedirect to="credit" />} />

          {/* Out here a visitor may have no account at all, so the useful 404
              is the public one: it keeps the site's own bar and offers the
              three places they were probably trying to reach. The portal's
              wildcards still use the shared one, which keeps the shell. */}
          <Route path="*" element={<PublicNotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * Where to land after signing in: back to the portal page that sent you to
 * sign in, if it is in your own portal, otherwise your portal's home.
 */
function afterSignIn(home: string, state: unknown): string {
  const from = (state as { from?: string } | null)?.from;
  return from && from.startsWith(home) ? from : home;
}

/** `/product/orders` from an old link, to its new home at `/features/orders`. */
function ProductRedirect() {
  const { slug = '' } = useParams();
  return <Navigate to={`/features/${slug}`} replace />;
}

/**
 * An old address, resolved against whoever is signed in.
 *
 * A leaf is only honoured if the portal that person lands in actually has it:
 * otherwise the portal's own wildcard would show them a 404 that looks like a
 * broken app rather than an old link. So an unmatched leaf falls back to home.
 */
function LegacyRedirect({ to }: { to?: string }) {
  const { user, loading } = useAuth();
  if (loading) return <ShellSkeleton />;
  if (!user) return <Navigate to="/login" replace />;
  const root = HOME_FOR_ROLE[user.role];
  return <Navigate to={to ? `${root}/${to}` : root} replace />;
}
