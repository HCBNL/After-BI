/**
 * The owner's frame.
 *
 * WHAT IT WAS, AND WHY THAT STOPPED WORKING
 *
 * The smallest possible shell: a header saying whose account this is, a way to
 * sign out, and one screen underneath. That was true right up until the
 * console grew notices, a website editor and a blog, which went behind a row
 * of tabs on the one screen. So the platform got what every school has: a home
 * screen of tiles, a bar at the bottom, and a menu with everything in it.
 *
 * ONE CONSOLE, TWO SHAPES
 *
 * A phone gets the bar at the bottom and the menu sheet behind it. A laptop
 * gets a rail down the left with every screen grouped on it, a slim strip
 * carrying the page's name, and neither a bottom bar nor a modal menu: those
 * are a phone's answers to a small screen, and a dashboard read on a laptop
 * has a column of space down the left that a row of tabs only wastes.
 *
 * NAVY, EITHER WAY
 *
 * The console is drawn on the same navy as getschool.app, whatever theme the
 * schools are on. It is the platform's own room: the red panel on the home
 * screen, navy under it, and the wordmark at the top left.
 *
 * THE SAME HOME AS EVERY OTHER ROLE
 *
 * The schools' home screen then grew its panel: the greeting and photograph on
 * the brand colour, the numbers or the tiles, the chooser between those two
 * layouts, and on a laptop a rail down the side. The owner's did not, which is
 * why it looked like a different product. Now it draws the same panel, and
 * this shell provides what that panel reaches for, the menu, its search and
 * the layout chooser, through `ShellProvider`, and hides its own header on
 * home because the panel is the header there. Exactly as `AppShell` does.
 *
 * It is still deliberately NOT `AppShell`. That one is school-scoped: it loads
 * a term, a class list, a subject list and a crest before it will draw
 * anything, and the owner belongs to no school and is refused every one of
 * those collections by `firestore.rules`. The shared panel reads the school
 * through `useOptionalSchool`, and simply shows no term for the owner.
 */

import { Suspense, useEffect, useMemo, useState } from "react";
import { InlineLoader } from "@/components/brand/Loader";
import { useAccentSync } from "@/hooks/useAccent";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { HomeChooser } from "@/components/home/HomeChooser";
import { EnquiryWatch } from "@/components/owner/EnquiryWatch";
import { useAuth } from "@/context/AuthContext";
import { BottomBar } from "./BottomBar";
import { useCompactLandscape } from "@/hooks/useCompactLandscape";
import { Squares } from "@/components/home/HomeArt";
import { AttentionBell } from "./AttentionBell";
import { MenuSheet } from "./MenuSheet";
import { NavRail } from "./NavRail";
import { QuickDial } from "./QuickDial";
import { PageHeadingProvider, usePageHeading } from "./PageHeading";
import { ShellProvider, type ShellApi } from "./ShellContext";
import { actionsForRole, resolveTo, PORTAL_ROOT } from "@/lib/tiles";

const ROOT = PORTAL_ROOT.owner;

/**
 * The console uses the same sidebar as the school portals (`NavRail`, role
 * owner) and the same page panels (`PageHeadingProvider panels`), so the two
 * read as one product. Dark mode is the app's charcoal, not a navy of its own.
 */
export function OwnerShell() {
  return (
    <PageHeadingProvider panels>
      <OwnerChrome />
    </PageHeadingProvider>
  );
}

function OwnerChrome() {
  const t = useT();
  const landscape = useCompactLandscape();
  const { user, signOut } = useAuth();
  const { heading, panel } = usePageHeading();
  // The owner has no school, so this is their own colour or GetSchool red.
  useAccentSync();
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuSearch, setMenuSearch] = useState(false);
  const [chooserOpen, setChooserOpen] = useState(false);

  // Any navigation closes the sheet, including the browser's back button.
  useEffect(() => setMenuOpen(false), [location.pathname]);

  const shell = useMemo<ShellApi>(
    () => ({
      openMenu: (options) => {
        setMenuSearch(Boolean(options?.search));
        setMenuOpen(true);
      },
      openHomeChooser: () => {
        setMenuOpen(false);
        setChooserOpen(true);
      },
    }),
    [],
  );

  const atHome = location.pathname === ROOT;

  /* The header's name off home, from the same catalogue as the menu. */
  const title = useMemo(() => {
    if (atHome) return null;
    const match = actionsForRole("owner")
      .map((a) => ({ a, to: resolveTo(a, "owner") }))
      .filter(({ to }) => location.pathname.startsWith(to))
      .sort((x, y) => y.to.length - x.to.length)[0];
    return match?.a.label ?? "Platform";
  }, [atHome, location.pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const personName = user
    ? `${user.title ? `${user.title} ` : ""}${user.firstName} ${user.lastName}`
    : "";

  return (
    <ShellProvider value={shell}>
      <div className="console flex min-h-dvh surface-page">
        {/* The strip the phone's clock sits on. See `.status-bar-scrim`. */}
        <div className="status-bar-scrim" aria-hidden />

        <NavRail role="owner" onSignOut={() => void handleSignOut()} landscape={landscape} />

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Pages with a panel draw their own top; the rest get this band. Hidden on home. */}
          <header
            className={cn(
              "gs-hero sticky top-0 z-30 overflow-hidden text-white",
              (atHome || panel) && "hidden",
            )}
          >
            <Squares
              aria-hidden
              className="pointer-events-none absolute -right-16 -top-20 -z-10 h-64 w-64 rotate-[14deg] text-white/[0.05]"
            />
            <div className="app-top-inset" aria-hidden />
            <div
              className={cn(
                "flex items-center gap-3 px-3 sm:px-5 lg:px-8",
                "pr-[calc(0.75rem+var(--safe-right))] sm:pr-[calc(1.25rem+var(--safe-right))] lg:pr-8",
                landscape ? "h-11 sm:h-11" : "h-14 sm:h-16",
              )}
            >
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label={t("Go back")}
                className="tap -ml-1.5 flex shrink-0 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
              >
                <ArrowLeft size={20} aria-hidden />
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="truncate font-display text-[16.5px] font-extrabold leading-tight sm:text-[1.25rem]">
                  {t(heading ?? title ?? "Platform")}
                </h1>
              </div>
              <AttentionBell root={ROOT} role="owner" tone="glass" />
            </div>
          </header>

          {/* Always a size container: the panel measures this column. See `AppShell`. */}
          <main
            className={cn(
              "min-w-0 flex-1 px-3 py-4 sm:px-5 sm:py-6 lg:px-8",
              "pr-[calc(0.75rem+var(--safe-right))] sm:pr-[calc(1.25rem+var(--safe-right))] lg:pr-8",
              "pb-bottom-bar lg:pb-12",
              "landscape-tight",
              "@container",
            )}
          >
            <div className="mx-auto w-full min-w-0 max-w-[1400px]">
              <ErrorBoundary resetOn={location.pathname} home={ROOT}>
                <Suspense fallback={<InlineLoader />}>
                  <Outlet />
                </Suspense>
              </ErrorBoundary>
            </div>
          </main>
        </div>

        {/* New enquiries: a dot on the Enquiries button and a pop-up, never a bar. */}
        <EnquiryWatch />
        <BottomBar
          role="owner"
          onOpenMenu={() => setMenuOpen(true)}
          menuOpen={menuOpen}
          landscape={landscape}
        />

        <MenuSheet
          role="owner"
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          onSignOut={() => void handleSignOut()}
          schoolName="GetSchool platform"
          personName={personName}
          focusSearch={menuSearch}
          photoURL={user?.photoURL ?? undefined}
          onChooseHome={shell.openHomeChooser}
        />

        {user && (
          <HomeChooser
            open={chooserOpen}
            onClose={() => setChooserOpen(false)}
            uid={user.id}
          />
        )}
        <QuickDial />
      </div>
    </ShellProvider>
  );
}
