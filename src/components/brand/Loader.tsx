/**
 * What a screen looks like before its data arrives.
 *
 * WHAT THIS REPLACED, AND WHY
 *
 * A brand mark whose four squares pulsed in sequence, held back 320ms so it
 * would not flash. It was the nicest thing in the app and it was the wrong
 * answer, for three reasons that only became obvious once the app was fast:
 *
 *   1. It says "wait" without saying what for. A logo breathing at somebody
 *      carries no information about what is coming or how much of it.
 *   2. It takes no room, or the wrong room. Every screen using it collapsed to
 *      a centred badge and then sprang open when the content landed, so the
 *      page moved twice on every load — which is most of what "the site feels
 *      slow" actually is. Movement reads as slowness even when the numbers say
 *      otherwise.
 *   3. The 320ms delay was a patch on the first two. A loader you have to hide
 *      for a third of a second to stop it being annoying is a loader that
 *      should not exist.
 *
 * A skeleton has none of those problems. It appears immediately, because it is
 * not an apology for a wait, it is the page arriving in two stages: the shape
 * first, the words second. Nothing moves when the second stage lands, which is
 * the whole trick.
 *
 * THE OBJECTION, ANSWERED
 *
 * The old comment here argued against skeletons: "a skeleton is a promise
 * about a shape, and every screen has a different shape, so the promise was
 * usually wrong." That is true of one generic skeleton used everywhere, and it
 * is why this one takes a `variant`. Four shapes cover every screen in the
 * app — a list of cards, a grid of cards, a table, a page of prose — and a
 * caller that picks the wrong one is a two-word fix rather than an argument
 * against the technique.
 *
 * `label` is still read out to a screen reader. It is simply no longer printed
 * on the page, because a person watching the shape of their own screen build
 * itself does not need to be told it is loading.
 */

import { cn } from '@/lib/cn';
import { Art, type ArtName } from '@/components/marketing/art';

/*
 * The Contoric loader: three of the owner's primary artworks, each turning,
 * hopping one after another. It replaced the "GetSchool." wordmark over a
 * running red line, so a wait looks like the rest of the app.
 */
const TRIO: ArtName[] = ['bloom', 'pinwheel', 'fourfold'];

export function ArtLoader({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <span aria-hidden className={cn('inline-flex items-end', className)} style={{ gap: size * 0.32 }}>
      {TRIO.map((name, i) => (
        <span key={name} className="gs-hop inline-flex" style={{ animationDelay: `${i * 0.18}s` }}>
          <Art name={name} motion="spin" speed={6} shift={i} style={{ width: size, height: size }} />
        </span>
      ))}
    </span>
  );
}

/**
 * A quiet in-place loader. The branded start-up splash lives in index.html
 * (see src/lib/boot.ts) and covers every first load, so nothing in the app
 * draws a second full-screen splash: anything that is still waiting after the
 * splash has gone gets this small running line where the page will be.
 */
export function SplashScreen({ label }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex min-h-[50vh] w-full items-center justify-center px-6">
      <ArtLoader />
      <p className="sr-only">{label ?? 'Loading'}</p>
    </div>
  );
}

/** The small inline loader used inside a layout while a page's code arrives. */
export function InlineLoader() {
  return <SplashScreen />;
}

export function Loading({
  label = 'Loading',
  className,
  compact = false,
}: {
  label?: string;
  className?: string;
  compact?: boolean;
  /** Kept so older call sites still compile. The loader has one shape now. */
  variant?: string;
  /** Kept so older call sites still compile. The loader has one shape now. */
  rows?: number;
}) {
  /* The Contoric loader, with what it is waiting for underneath. */
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex flex-col items-center justify-center gap-4 text-center',
        compact ? 'py-6' : 'min-h-[220px] py-12',
        className,
      )}
    >
      <ArtLoader size={compact ? 22 : 30} />
      <p className="text-[12.5px] font-medium text-muted">{label}</p>
    </div>
  );
}

/** A portal screen's code, or the sign-in, on its way: the start-up screen. */
export function ShellSkeleton() {
  return <SplashScreen />;
}

/**
 * What a screen shows while the school is loading. The school gate in
 * `AppShell` and the home screen both use it, with the same words, so the
 * hand-over from one to the other is invisible.
 */
export function BrandLoader({ label = 'Getting your school ready' }: { label?: string }) {
  return <SplashScreen label={label} />;
}
