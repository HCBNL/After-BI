import { Suspense, lazy, useEffect } from 'react';
import { moveToNewBuildIfAny, watchForNewBuild } from '@/lib/freshness';
import { crossHost, onAppHost, onGameHost } from '@/lib/hosts';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth, HOME_FOR_ROLE } from '@/context/AuthContext';
import { hadSession } from '@/lib/session';
import { ScrollToTop } from '@/components/ScrollToTop';
import { InlineLoader } from '@/components/brand/Loader';
import type { Role } from '@/types';

import { ErrorBoundary } from '@/components/ErrorBoundary';

/*
 * THE PORTAL SHELLS ARE LOADED WITH THE PORTAL, NOT WITH THE SITE.
 *
 * These two were static imports, and each drags a great deal behind it:
 * `AppShell` brings `SchoolContext` and the announcements hook, which bring
 * `notices.ts` and `announcements.ts`, which are Firestore. So the furniture
 * of a signed-in portal — and the database client under it — was downloaded
 * by every visitor who opened the front page and would never see either.
 *
 * They sit inside the same `<Suspense>` as the screens they wrap, whose
 * fallback is already the app's own start-up furniture, so a head teacher
 * opening the portal sees exactly what they saw before.
 */
const AppShell = lazy(() => import('@/components/layout/AppShell'));
const OwnerShell = lazy(() =>
  import('@/components/layout/OwnerShell').then((module) => ({ default: module.OwnerShell })),
);

/*
 * Screens are loaded when they are opened, not when the app starts.
 *
 * Every screen used to be a static import, so one bundle carried all twenty of
 * them and a parent signing in to read a report card downloaded the score
 * grid, the broadsheet, the onboarding wizard and the platform owner's console
 * on the way. On a Nigerian mobile connection that is most of the wait before
 * the first paint.
 *
 * `HomePage` and `LoginPage` stay eager: they are the two screens somebody
 * arrives on, and making the front door wait for a second request would undo
 * the point. Everything else is fetched the moment it is needed and then
 * cached by the browser for the rest of the visit.
 *
 * A chunk that fails to load because a deploy went out mid-visit is already
 * handled — `ErrorBoundary` recognises it and reloads once.
 */
import LoginPage from '@/pages/auth/LoginPage';
import HomePage from '@/pages/public/HomePage';

const ForgotPasswordPage = lazy(() => import('@/pages/auth/ForgotPasswordPage'));
const CheckPage = lazy(() => import('@/pages/public/CheckPage'));
const VerifyPage = lazy(() => import('@/pages/public/VerifyPage'));
const CreateSchoolPage = lazy(() => import('@/pages/public/CreateSchoolPage'));
const BookDemoPage = lazy(() => import('@/pages/public/BookDemoPage'));
const AboutPage = lazy(() => import('@/pages/public/AboutPage'));
const PricingPage = lazy(() => import('@/pages/public/PricingPage'));
const PartnersPage = lazy(() => import('@/pages/public/PartnersPage'));
const BlogIndex = lazy(() => import('@/pages/public/BlogIndex'));
/*
 * The five feature pages, and the list of them.
 *
 * They share one chunk deliberately. Somebody who opens one opens a second
 * about half the time — the whole reason they exist is to be a small set of
 * destinations a person moves between — and five separate chunks would mean
 * five round trips to read what is one document's worth of text.
 */
const FeatureIndex = lazy(() =>
  import('@/pages/public/FeaturePage').then((module) => ({ default: module.FeatureIndex })),
);
const FeatureDetail = lazy(() => import('@/pages/public/FeaturePage'));
const BlogPost = lazy(() => import('@/pages/public/BlogPost'));
const OwnerHome = lazy(() => import('@/pages/owner/OwnerHome'));
const OwnerSchools = lazy(() => import('@/pages/owner/OwnerDashboard'));
const OwnerNotices = lazy(() => import('@/pages/owner/OwnerNotices'));
const OwnerWebsite = lazy(() => import('@/pages/owner/OwnerWebsite'));
const OwnerCertificates = lazy(() => import('@/pages/owner/OwnerCertificates'));
const OwnerBlog = lazy(() => import('@/pages/owner/OwnerBlog'));
const OwnerEnquiries = lazy(() => import('@/pages/owner/OwnerEnquiries'));
const OwnerProfile = lazy(() => import('@/pages/owner/OwnerProfile'));
const OwnerPricing = lazy(() => import('@/pages/owner/OwnerPricing'));
const OwnerAi = lazy(() => import('@/pages/owner/OwnerAi'));
const OwnerProposals = lazy(() => import('@/pages/owner/OwnerProposals'));
const OwnerFieldStaff = lazy(() => import('@/pages/owner/OwnerFieldStaff'));
/* Field staff (role `agent`): a demo portal of sample content. See FieldShell. */
const FieldShell = lazy(() => import('@/components/layout/FieldShell'));
const FieldHome = lazy(() => import('@/pages/field/FieldHome'));
const FieldResults = lazy(() => import('@/pages/field/FieldResults'));
const FieldLessonNotes = lazy(() => import('@/pages/field/FieldLessonNotes'));
const FieldTests = lazy(() => import('@/pages/field/FieldTests'));
const FieldCards = lazy(() => import('@/pages/field/FieldCards'));
/* CRM: field staff's school visits. Standalone — see src/lib/crm.ts. */
const CrmPage = lazy(() => import('@/pages/crm/CrmPage'));
/* One school and its whole trail, at an address of its own — see the note at
   the top of CrmSchool.tsx for why that is a page and not a dialog. */
const CrmSchool = lazy(() => import('@/pages/crm/CrmSchool'));
/* HR (salary countdown, clock in/out, payroll) and the company account card. */
const HrPage = lazy(() => import('@/pages/hr/HrPage'));
const OwnerHr = lazy(() => import('@/pages/hr/OwnerHr'));
const CompanyInfo = lazy(() => import('@/pages/company/CompanyInfo'));
const CardPage = lazy(() => import('@/pages/public/CardPage'));
/* The platform's own accounting. Lazy, and imported by no school route — see
   the note at the top of the file and in `src/lib/aiWallet.ts`. */
const OwnerWallet = lazy(() => import('@/pages/owner/OwnerWallet'));
const NotFoundPage = lazy(() => import('@/pages/public/NotFoundPage'));
/* A pupil's CBT screen. Public, no Firebase SDK — see `src/lib/examClient.ts`. */
const ExamPage = lazy(() => import('@/pages/exam/ExamPage'));

const PortalHome = lazy(() => import('@/pages/home/PortalHome'));

/*
 * GAME MODE (the Entrepreneurship Academy), under /game.
 *
 * Its own folder (src/academy), its own sign in and its own chunk: a school
 * visitor never downloads it. Sign in and create account are drawn like the
 * school's own sign in (GameAuthPage); the game screens keep the game's look.
 */
const GameAuthPage = lazy(() => import('@/pages/game/GameAuthPage'));
const game = () => import('@/academy/bridge');
const AcademyRoot = lazy(() => game().then((m) => ({ default: m.AcademyRoot })));
const GameIndex = lazy(() => game().then((m) => ({ default: m.GameIndex })));
const GameShell = lazy(() => game().then((m) => ({ default: m.GameShell })));
const GameVerify = lazy(() => game().then((m) => ({ default: m.GameVerify })));
const GameStudio = lazy(() => game().then((m) => ({ default: m.GameStudio })));
const GameHome = lazy(() => game().then((m) => ({ default: m.GameHome })));
const GameFarm = lazy(() => game().then((m) => ({ default: m.GameFarm })));
const GameFarmPlay = lazy(() => game().then((m) => ({ default: m.GameFarmPlay })));
const GameLeaderboard = lazy(() => game().then((m) => ({ default: m.GameLeaderboard })));
const GameCertificates = lazy(() => game().then((m) => ({ default: m.GameCertificates })));
const GamePremium = lazy(() => game().then((m) => ({ default: m.GamePremium })));

const AdminStudents = lazy(() => import('@/pages/admin/AdminStudents'));
const AdminFamilies = lazy(() => import('@/pages/admin/AdminFamilies'));
const AdminAccounts = lazy(() => import('@/pages/admin/AdminAccounts'));
const AdminStudentDetail = lazy(() => import('@/pages/admin/AdminStudentDetail'));
const AdminStaff = lazy(() => import('@/pages/admin/AdminStaff'));
const AdminClasses = lazy(() => import('@/pages/admin/AdminClasses'));
const AdminSubjects = lazy(() => import('@/pages/admin/AdminSubjects'));
const AdminRegister = lazy(() => import('@/pages/admin/AdminRegister'));
const AdminSetup = lazy(() => import('@/pages/admin/AdminSetup'));
const AdminResults = lazy(() => import('@/pages/admin/AdminResults'));
const AdminSettings = lazy(() => import('@/pages/admin/AdminSettings'));
const AdminApprovals = lazy(() => import('@/pages/admin/AdminApprovals'));
const AdminReportCards = lazy(() => import('@/pages/admin/AdminReportCards'));
const AdminFees = lazy(() => import('@/pages/admin/AdminFees'));
const AdminAi = lazy(() => import('@/pages/admin/AdminAi'));
const AdminIdCards = lazy(() => import('@/pages/admin/AdminIdCards'));

const TeacherScores = lazy(() => import('@/pages/teacher/TeacherScores'));
const TeacherClasses = lazy(() => import('@/pages/teacher/TeacherClasses'));
const TeacherLessonNotes = lazy(() => import('@/pages/teacher/TeacherLessonNotes'));
const TeacherQuestions = lazy(() => import('@/pages/teacher/TeacherQuestions'));
const TeacherRegister = lazy(() => import('@/pages/teacher/TeacherRegister'));
const TeacherScheme = lazy(() => import('@/pages/teacher/TeacherScheme'));
const TeacherRemarks = lazy(() => import('@/pages/teacher/TeacherRemarks'));

/* CBT: the office opens sittings; office and teachers print sheets and mark. */
const CbtSittings = lazy(() => import('@/pages/cbt/CbtSittings'));
const CbtSitting = lazy(() => import('@/pages/cbt/CbtSitting'));

const FamilyResults = lazy(() => import('@/pages/family/FamilyResults'));
const FamilyChildren = lazy(() => import('@/pages/family/FamilyChildren'));
const FamilyAttendance = lazy(() => import('@/pages/family/FamilyAttendance'));
const FamilyFees = lazy(() => import('@/pages/family/FamilyFees'));

const SharedProfile = lazy(() => import('@/pages/shared/SharedProfile'));
const NoticePage = lazy(() => import('@/pages/shared/NoticePage'));

/**
 * Waiting to find out who is signed in.
 *
 * This was a spinner and the word "Loading…" in the middle of an empty screen,
 * which is the one thing every fast app has in common: none of them do it. It
 * draws the app instead — header, a summary card, the shortcuts grid, the
 * bottom bar — in the same grey blocks the static shell in `index.html` is
 * already showing. So the browser paints furniture from the first frame, React
 * takes over painting the same furniture, and the real screen fills it in.
 * There is no moment where anything is centred, spinning or blank.
 *
 * Firebase resolves this from its own local cache in a few milliseconds on a
 * return visit, so on most loads this is one or two frames.
 */
/* Hidden under the start-up splash on a first load; a quiet line after that. */
function FullPageLoader() {
  return <InlineLoader />;
}

/**
 * Game mode's screens, mounted at `base`: '/game' beside the school, or '/'
 * when game.getschool.app owns the whole address.
 */
function gameRoutes(base: '/' | '/game') {
  return (
    <Route path={base} element={<AcademyRoot />}>
      <Route index element={<GameIndex />} />
      <Route path="login" element={<GameAuthPage mode="login" />} />
      <Route path="create" element={<GameAuthPage mode="create" />} />
      <Route path="verify/:code" element={<GameVerify />} />
      <Route path="farm-studio" element={<GameStudio />} />
      <Route path="app" element={<GameShell />}>
        <Route index element={<GameHome />} />
        <Route path="farm" element={<GameFarm />} />
        <Route path="farm/play" element={<GameFarmPlay />} />
        <Route path="leaderboard" element={<GameLeaderboard />} />
        <Route path="certificates" element={<GameCertificates />} />
        <Route path="premium" element={<GamePremium />} />
      </Route>
      <Route path="*" element={<Navigate to={base} replace />} />
    </Route>
  );
}

/** Blocks a route until the user is signed in and holds one of `roles`. */
function RequireRole({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (!roles.includes(user.role)) return <Navigate to={HOME_FOR_ROLE[user.role]} replace />;

  return <>{children}</>;
}

/**
 * GetSchool — the whole app, in one file, sectioned.
 *
 * FOUR PORTALS, AND WHO IS IN EACH
 *
 *   /                 the product page, the blog, sign-in — no account needed
 *   /portal/owner     the platform. Not a school; sees no child and no mark.
 *   /portal/admin     the office: superadmin and admin
 *   /portal/teacher   the staffroom
 *   /portal/family    one account per household — parent, guardian, and the
 *                     child themselves, all on the same login
 *
 * Each portal is one `<Route>` with a `RequireRole` guard and a shell, and its
 * children are the screens. A screen that is not listed under a portal cannot
 * be reached from it, whatever a link elsewhere says — which is the property
 * that makes the wildcard at the bottom of each block a 404 rather than a
 * silently blank page.
 *
 * WHAT EACH PORTAL HOLDS TODAY
 *
 *   owner     schools · notices · pricing · AI credits · website · blog
 *   office    students · staff · onboarding · classes · subjects · register ·
 *             scheme of work · lesson notes · question bank · approvals ·
 *             CBT sittings · results · report cards · school fees · AI credits ·
 *             settings
 *   teacher   register · scores · lesson notes · question bank · scheme of
 *             work · my classes · CBT (score sheets, theory marking)
 *   family    results · attendance · school fees · my children
 *
 * plus, in every portal, home, All actions, notices and a profile.
 *
 * WHAT WAS REMOVED, AND STAYED REMOVED
 *
 * Promotions, the record book, admissions enquiries and the public application
 * form, announcements, the calendar, the timetable and the roles screen. Every
 * one was work a school already does somewhere else — in a book, on WhatsApp,
 * in the head teacher's head — and asking somebody to do it twice is how
 * software gets abandoned in week three. Their data layer, types, collections
 * and security rules went with them; a feature that is half-deleted is worse
 * than either state, because the next person cannot tell which half is live.
 *
 * The daily register came BACK, and is now the one thing in the product that
 * has to happen at a particular time — see `TeacherRegister`. Record locks
 * never left: `listLocks` gates whether a teacher may type a mark at all.
 */
export default function App() {
  const { user, loading } = useAuth();
  const location = useLocation();
  /*
   * WHY THE FRONT PAGE NO LONGER WAITS FOR FIREBASE.
   *
   * `/` and `/login` have to know whether somebody is already signed in, so
   * that a head teacher opening the app lands in their portal instead of on
   * the marketing page. Both routes answered that by rendering nothing at all
   * until `loading` was false, which means every stranger who ever typed the
   * address waited on Firebase auth: the SDK downloading, starting, reading
   * its store and then reaching the network, all before a single word of the
   * product page was drawn. On a slow connection that is several seconds of
   * held screen, and a visitor reads a still screen as a broken site.
   *
   * The wait is now only paid by the devices it is for. If a session has ever
   * settled signed in here, this behaves exactly as it did. If it has not,
   * which is every first time visitor, the page draws immediately and a
   * signed-in user found afterwards is redirected then. Nothing is granted by
   * guessing wrong: the flag decides what to draw for a moment, never what
   * anybody may read. See `src/lib/session.ts`.
   */
  const waitForSession = loading && hadSession();

  /*
   * A newer deploy went live while this tab was open: load it now, as the
   * person moves to another screen — never in the middle of one. See
   * `src/lib/freshness.ts`.
   */
  useEffect(() => {
    watchForNewBuild();
  }, []);
  useEffect(() => {
    moveToNewBuildIfAny(`${location.pathname}${location.search}${location.hash}`);
  }, [location.pathname, location.search, location.hash]);

  /*
   * Two front doors (lib/hosts.ts): a website page opened on
   * app.getschool.app, or an app page on getschool.app, moves to the right
   * address. The full path is read from the window so /fr comes along.
   */
  const elsewhere = crossHost(window.location.pathname);
  useEffect(() => {
    if (elsewhere) window.location.replace(elsewhere + window.location.search + window.location.hash);
  }, [elsewhere]);
  if (elsewhere) return null;
  /* The app's own address opens on sign in (or the portal, once signed in). */
  if (onAppHost() && location.pathname === '/') return <Navigate to={user ? HOME_FOR_ROLE[user.role] : '/login'} replace />;

  /* game.getschool.app: Game mode only, at the root of the address. */
  if (onGameHost()) {
    return (
      <ErrorBoundary resetOn={location.pathname} home="/">
        <ScrollToTop />
        <Suspense fallback={<InlineLoader />}>
          <Routes>{gameRoutes('/')}</Routes>
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    /*
     * `resetOn`, never `key`.
     *
     * This used to be `key={location.pathname}`, and it was the single worst
     * line in the app. A changed key unmounts everything below it, so every
     * tap on a navigation button tore down the shell, both context providers
     * and all their cached data, then built it again and re-read the terms,
     * sessions, classes, subjects and settings from Firestore before the new
     * screen could even start its own query. That is why a loader appeared on
     * every navigation and why one school felt slow.
     *
     * `resetOn` clears a caught error exactly as reliably, inside the
     * boundary, without disturbing a single thing underneath it.
     */
    <ErrorBoundary resetOn={location.pathname} home={user ? HOME_FOR_ROLE[user.role] : '/'}>
      {/*
        One boundary for every lazy screen.

        WHEN THIS IS ACTUALLY SEEN, WHICH IS RARELY

        React Router runs every navigation inside a transition, so moving
        between screens does not fall back at all — the screen you are on stays
        up, fully interactive, until the next one's code has arrived. This is
        for the other case: a cold deep link, where there is no previous screen
        to keep.

        Two shapes, because there are two kinds of address. Inside the portal it
        draws the app's own furniture, which is what the static shell in
        index.html is already showing, so the handover is invisible. Everywhere
        else — the blog, the product page — it draws a plain page.
      */}
      {/*
        Outside <Suspense> on purpose. Inside it, the effect would not run
        until the lazy page had finished loading — which is a beat after the
        URL changed, and long enough for the reader to see the old page's
        footer sitting under a new page's title.
      */}
      <ScrollToTop />

      <Suspense
        fallback={<InlineLoader />}
      >
      <Routes>
        {/* ------------------------------------------------------------ public */}
        <Route
          path="/"
          element={
            user ? (
              <Navigate to={HOME_FOR_ROLE[user.role]} replace />
            ) : waitForSession ? (
              <FullPageLoader />
            ) : (
              <HomePage />
            )
          }
        />
        <Route
          path="/login"
          element={
            user ? (
              <Navigate to={HOME_FOR_ROLE[user.role]} replace />
            ) : waitForSession ? (
              <FullPageLoader />
            ) : (
              <LoginPage />
            )
          }
        />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        {/*
          The blog is public and stays public for a signed-in visitor too — a
          head teacher who is already using the app should still be able to open
          a link somebody sent them, rather than being bounced to their portal.
        */}
        <Route path="/blog" element={<BlogIndex />} />
        <Route path="/blog/:slug" element={<BlogPost />} />

        {/*
          WHAT THE PRODUCT DOES, AS FIVE ADDRESSES RATHER THAN FIVE ANCHORS.

          The stacked links under a search result are built by Google out of a
          site's own shape: a small number of clearly named destinations, each
          returning a page of its own, each linked from the navigation under
          consistent anchor text. Everything this product does used to live at
          `/#features`, which is the front page again — one document, one blue
          link, nothing to stack. See `src/lib/features.ts`.

          Public for a signed-in visitor too, like the blog: a head teacher who
          already uses the app should be able to open a link somebody sent them
          rather than being bounced to their portal.
        */}
        <Route path="/features" element={<FeatureIndex />} />
        <Route path="/features/:slug" element={<FeatureDetail />} />

        {/*
          Public on purpose. Somebody who cannot sign in cannot reach a page
          behind sign-in, and this is the page that tells them why. It reveals
          nothing: it needs the password to check anything, and only ever
          reports on the one account whose password was typed into it.
        */}
        <Route path="/check" element={<CheckPage />} />

        {/* Where the QR square on every report card lands. Public: the person
            checking a card (another school, an employer) has no account. */}
        <Route path="/verify" element={<VerifyPage />} />
        {/* A field staff member's digital business card; details ride in the link. */}
        <Route path="/card" element={<CardPage />} />
        <Route path="/verify/staff/:no" element={<VerifyPage />} />
        <Route path="/verify/student" element={<VerifyPage />} />
        <Route path="/verify/demo" element={<VerifyPage />} />
        <Route path="/verify/:reference" element={<VerifyPage />} />

        {/*
          The advertising landing page — the wizard on its own URL.
          
          `/start` and `/signup` redirect to it rather than 404ing, because an
          advert or a flyer will eventually be written with one of them on it
          and a dead link on paid traffic is money spent on an error page.
        */}
        <Route path="/create" element={<CreateSchoolPage />} />
        <Route path="/demo" element={<BookDemoPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/partners" element={<PartnersPage />} />
        {/*
          Kept as a fallback only. The real redirect is a 308 in `vercel.json`,
          served by the edge before any JavaScript runs — which is what a
          crawler needs, and what these two `<Navigate>` elements could not
          give it: the server answered 200 with the home bundle and the URL only
          changed once React had loaded.
          
          These stay because the edge rule does not apply during local
          development or if somebody reaches the route by client-side
          navigation, and a dead link in dev is a confusing half hour.
        */}
        {/*
          Where a pupil sits a CBT paper. Public on purpose — pupils have no
          accounts. Admission number + PIN from the office's slip; everything
          after that is checked by `api/exam.ts`, not by this route.
        */}
        <Route path="/exam/:schoolId" element={<ExamPage />} />

        {/* ------------------------------------------------------- game mode */}
        {/* Under /game here (localhost, previews); at the root on game.getschool.app, below. */}
        {gameRoutes('/game')}

        <Route path="/start" element={<Navigate to="/create" replace />} />
        <Route path="/signup" element={<Navigate to="/create" replace />} />

        {/* ------------------------------------------------------------- owner */}
        {/*
          A portal, not a page. It was one screen with a row of tabs on it
          until the console grew a website editor, a blog and platform
          notices — at which point the whole of its navigation lived inside
          the only screen you could reach. Same shape as a school's portal
          now: a home of tiles, a bar at the bottom, real addresses.
        */}
        {/* ------------------------------------------------------- field staff */}
        <Route
          path="/portal/field"
          element={
            <RequireRole roles={['agent']}>
              <FieldShell />
            </RequireRole>
          }
        >
          <Route index element={<FieldHome />} />
          <Route path="results" element={<FieldResults />} />
          <Route path="lesson-notes" element={<FieldLessonNotes />} />
          <Route path="tests" element={<FieldTests />} />
          {/* The owner's own proposal maker, unchanged: signed, priced from Pricing. */}
          <Route path="proposals" element={<OwnerProposals />} />
          {/* ID card and business card, one screen with a switch. Old addresses still land there. */}
          <Route path="cards" element={<FieldCards />} />
          <Route path="id-card" element={<Navigate to="../cards" replace />} />
          <Route path="card" element={<Navigate to="../cards?view=business" replace />} />
          <Route path="crm" element={<CrmPage />} />
          <Route path="crm/:prospectId" element={<CrmSchool />} />
          <Route path="hr" element={<HrPage />} />
          <Route path="company" element={<CompanyInfo />} />
          {/* Their name, photo, password and the app's colour. Shared with the owner. */}
          <Route path="profile" element={<OwnerProfile />} />
          <Route path="*" element={<NotFoundPage inPortal />} />
        </Route>

        <Route
          path="/portal/owner"
          element={
            <RequireRole roles={['owner']}>
              <OwnerShell />
            </RequireRole>
          }
        >
          <Route index element={<OwnerHome />} />
          <Route path="all" element={<Navigate to=".." replace />} />
          <Route path="schools" element={<OwnerSchools />} />
          <Route path="notices" element={<OwnerNotices />} />
          <Route path="website" element={<OwnerWebsite />} />
          <Route path="certificates" element={<OwnerCertificates />} />
          <Route path="blog" element={<OwnerBlog />} />
          {/*
            The front door's inbox. Every wizard submission and every
            walkthrough booking is filed here by `api/enquiry.ts` before it
            tries to email anybody, so a mail outage costs a confirmation
            message rather than a lead.
          */}
          <Route path="enquiries" element={<OwnerEnquiries />} />
          <Route path="proposals" element={<OwnerProposals />} />
          <Route path="field-staff" element={<OwnerFieldStaff />} />
          <Route path="crm" element={<CrmPage />} />
          <Route path="crm/:prospectId" element={<CrmSchool />} />
          <Route path="hr" element={<OwnerHr />} />
          <Route path="company" element={<CompanyInfo />} />
          <Route path="pricing" element={<OwnerPricing />} />
          <Route path="ai" element={<OwnerAi />} />
          <Route path="wallet" element={<OwnerWallet />} />
          <Route path="profile" element={<OwnerProfile />} />
          <Route path="*" element={<NotFoundPage inPortal />} />
        </Route>

        {/* ------------------------------------------------------------- admin */}
        <Route
          path="/portal/admin"
          element={
            <RequireRole roles={['superadmin', 'admin']}>
              <AppShell />
            </RequireRole>
          }
        >
          <Route index element={<PortalHome />} />
          <Route path="all" element={<Navigate to=".." replace />} />
          <Route path="students" element={<AdminStudents />} />
          <Route path="students/:studentId" element={<AdminStudentDetail />} />
          <Route path="families" element={<AdminFamilies />} />
          <Route path="staff" element={<AdminStaff />} />
          <Route path="accounts" element={<AdminAccounts />} />
          <Route path="classes" element={<AdminClasses />} />
          <Route path="subjects" element={<AdminSubjects />} />
          <Route path="scheme" element={<TeacherScheme />} />
          <Route path="register" element={<AdminRegister />} />
          {/*
            The office doing the staffroom's half of the work, on its own
            routes rather than by signing in as somebody else.

            `AdminRegister` above is the correction screen — a super
            administrator amending a register that has already been sent.
            This is the other thing: taking one, for any class, the same
            way a teacher does. The two are different jobs and neither
            replaces the other.

            Scores and remarks are the pieces that were missing entirely.
            An administrator already held `scores.edit`, `scores.submit`
            and `results.editTeacherRemark` in `permissions.ts`, and
            `firestore.rules` has always let `isAdmin()` write any class's
            sheet — there was simply no address in the office portal that
            rendered the grid. A head teacher with four members of staff,
            or one whose Mathematics teacher left in week six, had to hold
            a second login to type a mark.
          */}
          <Route path="take-register" element={<TeacherRegister />} />
          <Route path="scores" element={<TeacherScores />} />
          <Route path="remarks" element={<TeacherRemarks />} />
          <Route path="setup" element={<AdminSetup />} />
          <Route path="results" element={<AdminResults />} />
          <Route path="report-cards" element={<AdminReportCards />} />
          <Route path="fees" element={<AdminFees />} />
          <Route path="lesson-notes" element={<TeacherLessonNotes />} />
          <Route path="questions" element={<TeacherQuestions />} />
          <Route path="approvals" element={<AdminApprovals />} />
          <Route path="guide" element={<Navigate to="/portal/admin/ai?tab=ask" replace />} />
          <Route path="cbt" element={<CbtSittings />} />
          <Route path="cbt/:sittingId" element={<CbtSitting />} />
          <Route path="ai" element={<AdminAi />} />
          {/* Student ID cards: generated in the browser, nothing saved. */}
          <Route path="id-cards" element={<AdminIdCards />} />
          <Route path="settings" element={<AdminSettings />} />
          <Route path="profile" element={<SharedProfile />} />
          <Route path="notices" element={<NoticePage />} />
          <Route path="notices/:noticeId" element={<NoticePage />} />
          <Route path="*" element={<NotFoundPage inPortal />} />
        </Route>

        {/* ----------------------------------------------------------- teacher */}
        <Route
          path="/portal/teacher"
          element={
            <RequireRole roles={['teacher']}>
              <AppShell />
            </RequireRole>
          }
        >
          <Route index element={<PortalHome />} />
          <Route path="all" element={<Navigate to=".." replace />} />
          <Route path="classes" element={<TeacherClasses />} />
          <Route path="register" element={<TeacherRegister />} />
          <Route path="scheme" element={<TeacherScheme />} />
          <Route path="scores" element={<TeacherScores />} />
          <Route path="remarks" element={<TeacherRemarks />} />
          <Route path="lesson-notes" element={<TeacherLessonNotes />} />
          <Route path="questions" element={<TeacherQuestions />} />
          {/* The same two-tab GetSchool AI screen the office has. */}
          <Route path="guide" element={<AdminAi />} />
          <Route path="cbt" element={<CbtSittings />} />
          <Route path="cbt/:sittingId" element={<CbtSitting />} />
          <Route path="profile" element={<SharedProfile />} />
          <Route path="notices" element={<NoticePage />} />
          <Route path="notices/:noticeId" element={<NoticePage />} />
          <Route path="*" element={<NotFoundPage inPortal />} />
        </Route>

        {/* ------------------------------------------------------------ family */}
        {/*
          One portal where there were two.

          `/portal/parent` and `/portal/student` were the same three screens
          twice over, because a child and their parent were two accounts. They
          are one account now — `pg`, Parent/Guardian — created for the family
          when the child is admitted, so there is one portal to match.

          The two old paths still resolve, below. Not for tidiness: every
          results email this platform has ever sent contains a link to
          `/portal/parent/results`, and those are in people's inboxes forever.
        */}
        <Route
          path="/portal/family"
          element={
            <RequireRole roles={['pg']}>
              <AppShell />
            </RequireRole>
          }
        >
          <Route index element={<PortalHome />} />
          <Route path="all" element={<Navigate to=".." replace />} />
          <Route path="results" element={<FamilyResults />} />
          <Route path="children" element={<FamilyChildren />} />
          <Route path="attendance" element={<FamilyAttendance />} />
          <Route path="fees" element={<FamilyFees />} />
          <Route path="profile" element={<SharedProfile />} />
          <Route path="notices" element={<NoticePage />} />
          <Route path="notices/:noticeId" element={<NoticePage />} />
          <Route path="*" element={<NotFoundPage inPortal />} />
        </Route>

        {/*
          The old addresses.

          `results` is named explicitly rather than left to the wildcard so that
          the link in every published-results email lands on the report card
          itself, not the family home screen. Anything else under the two old
          roots goes to the home screen, which is a better answer than a 404 for
          a bookmark whose screen no longer exists.
        */}
        <Route path="/portal/parent/results" element={<Navigate to="/portal/family/results" replace />} />
        <Route path="/portal/student/results" element={<Navigate to="/portal/family/results" replace />} />
        <Route path="/portal/parent/*" element={<Navigate to="/portal/family" replace />} />
        <Route path="/portal/student/*" element={<Navigate to="/portal/family" replace />} />

        <Route path="/portal" element={<Navigate to={user ? HOME_FOR_ROLE[user.role] : '/login'} replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
