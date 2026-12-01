/**
 * The public website: the pictures on the product page, and the blog.
 *
 * WHY THIS IS IN FIRESTORE AND NOT IN THE FILE IT REPLACES
 *
 * The product page used to carry a `MEDIA` constant with six empty strings in
 * it and a comment saying "the only edit this file needs". That is true and it
 * is also the problem: changing the walkthrough video meant editing TypeScript,
 * committing, and waiting for a deploy. A marketing page whose owner cannot
 * change a picture without a build is a marketing page that never changes.
 *
 * WHERE IT LIVES, AND WHO MAY TOUCH IT
 *
 *   site/home        one document, the pictures and the video
 *   posts/{slug}     one document per article, the slug as its own id
 *
 * Both are root collections, not per-school, because neither belongs to a
 * school: this is GetSchool's own website. `firestore.rules` lets anybody read
 * a published post and refuses everybody but the platform owner every write.
 * A draft is readable only by the owner — the rule tests `status` on the
 * document itself, so an unpublished article is not merely hidden by the
 * screen, it is refused by the database.
 *
 * NO COMPOSITE INDEX
 *
 * The blog list filters on `status` and sorts by date, which together would
 * normally need an index deployed by hand before the page works at all. It
 * sorts in the browser instead. A blog is tens of articles, not thousands, and
 * a page that works the moment it is deployed beats one that is marginally
 * cheaper to query and dead until somebody remembers a console step.
 */

import { SUPPORT_WHATSAPP } from './constants';
import type { PartnerSettings } from './partners';

/**
 * FIRESTORE IS FETCHED WHEN IT IS USED, NOT WHEN THIS FILE IS IMPORTED.
 *
 * This module is imported by the public shell, which is imported by the front
 * page, which is the first thing React renders. A plain `import` of the SDK at
 * the top of this file therefore put the whole Firebase client in front of the
 * first paint: the browser had to download, parse and start a database client
 * before one word of the marketing page appeared, for a page whose content is
 * a headline and two buttons.
 *
 * Every function below is already async, and every one that a visitor can
 * reach already survives a failure, so loading the SDK inside them costs one
 * round trip on first use and buys the entire first paint. The browser fetches
 * the chunk once and keeps it for the rest of the visit.
 */
async function store() {
  const [firestore, { requireDb }] = await Promise.all([
    import('firebase/firestore'),
    import('./firebase'),
  ]);
  return { ...firestore, database: requireDb() };
}

const SITE = 'site';
const POSTS = 'posts';

/** Enough for any blog this product will have. Guards a runaway read. */
const MAX_POSTS = 100;

/* -------------------------------------------------------------- home media */

/**
 * What is left of the site's own media, now that the marketing page is gone.
 *
 * This document used to carry a walkthrough video, a poster and four feature
 * photographs for the old product page. That page has been cleared and
 * redesigned, and its content comes from the blog now, so those fields were
 * removed rather than left as controls that set pictures nothing draws. What
 * remains is genuinely still used: the feature pictures, the walkthrough
 * videos, the founder's photograph and the blog's "follow us" links. An old
 * `site/home` document may still hold the removed keys; they are ignored.
 */
export interface SiteHome {
  /*
   * There are no `kpiRoll`, `kpiResults` or `kpiNotes` fields any more.
   *
   * They were three photographs, set once for the whole platform, drawn behind
   * the three summary cards on every portal home screen. The cards are drawn
   * rather than dressed now — see `BannerCard` in
   * `components/home/HomeSlides.tsx` for why a number on a photograph was the
   * wrong idea. An old `site/home` document may still hold the three keys;
   * nothing reads them.
   */

  /**
   * The walkthroughs, on the front door. Up to four.
   *
   * WHY A LIST, AND WHY THE POSTER FIELD WENT
   *
   * It was one video with three fields beside it — url, poster, title — which
   * was right when there was one thing to show and wrong the moment there were
   * two. A second walkthrough meant editing TypeScript, which is the exact
   * problem this document was created to remove.
   *
   * The poster upload went with it, and that is the part worth explaining. It
   * asked the owner to produce a 1280 × 720 still for every video, by hand, for
   * a picture the site could already work out for itself: a YouTube or Vimeo
   * link carries its own thumbnail, and a Cloudinary video can be asked for a
   * frame by changing its file extension (`videoStill` in `lib/cloudinary.ts`).
   * So the field was asking for work that was either unnecessary or, more often,
   * simply skipped — leaving a tinted panel where a picture should have been.
   * A field most people leave empty because the automatic answer is better is a
   * field that should not exist.
   *
   * ONE FIELD, THREE KINDS OF LINK, STILL DELIBERATE.
   *
   * A YouTube link, a Vimeo link, or the URL of a video file uploaded
   * anywhere — `parseVideo` below sorts out which it is and how to play it.
   * The owner is never asked to know the difference, and nothing has to be
   * hosted here: putting it on YouTube costs the site nothing in bandwidth
   * and gives the video its own audience.
   *
   * An empty list draws no row at all, rather than a black rectangle with a
   * play button that does nothing.
   */
  videos?: SiteVideo[];

  /**
   * The single video this replaced.
   *
   * Read, never written. A site saved before `videos` existed has its one
   * walkthrough here, and `homeVideos()` below folds it into the list so that
   * nothing disappears from the front door the moment this deploys. The owner
   * console writes only the new field, so the old one drains away on the first
   * save and is never recreated.
   */
  video?: string;
  /** @deprecated Legacy single-video fields. See `video` above. */
  videoPoster?: string;
  /** @deprecated Legacy single-video fields. See `video` above. */
  videoTitle?: string;

  /**
   * Where the blog says "follow us". Each is a full URL, and each is optional:
   * a channel with nothing in it simply does not draw an icon, so the row grows
   * and shrinks with what the school actually keeps up rather than showing five
   * dead links because a template had five slots. WhatsApp above all, because
   * that is the channel a Nigerian school's parents are already on.
   */
  social?: SiteSocial;

  /*
   * There is no `banners` field any more.
   *
   * The front page's picture ships with the build — see
   * `components/marketing/Banner.tsx`. Documents written before that still
   * carry the old array; nothing reads it, and leaving it there costs a few
   * bytes and breaks nothing.
   */

  /**
   * One picture per feature, keyed by the feature page's slug, plus `offline`
   * for the sixth card on the front page's shelf. 16:9, 1600 × 900. A feature
   * with none draws a designed panel with its name instead.
   */
  featureImages?: Record<string, string>;

  /** The owner's own photograph, beside their name on the About page. 4:5. */
  aboutFounder?: string;

  /**
   * Pages about the founder elsewhere (a LinkedIn profile, an article that
   * cites him), one address per line. They become the `sameAs` list of the
   * Person record in the About page's JSON-LD, which is how a search engine
   * ties those citations to the name.
   */
  founderLinks?: string;

  /** The Partner Programme page: the numbers, packages and people's words. */
  partners?: PartnerSettings;

  updatedAt?: string;
}

/**
 * The blog list, kept on the device between visits.
 *
 * The front page fetches it in the background once it has finished opening
 * (see `PublicShell`), so tapping Blog later draws the articles on the first
 * frame and refreshes them behind the page rather than showing a loader.
 */
const POSTS_CACHE = 'gs.blog-posts';

export function cachedPosts(): Post[] | undefined {
  try {
    const raw = localStorage.getItem(POSTS_CACHE);
    const posts = raw ? (JSON.parse(raw) as Post[]) : undefined;
    return posts && posts.length > 0 ? posts : undefined;
  } catch {
    return undefined;
  }
}

export function rememberPosts(posts: Post[]): void {
  if (posts.length === 0) return;
  try {
    localStorage.setItem(POSTS_CACHE, JSON.stringify(posts.slice(0, 30)));
  } catch {
    /* storage full or blocked: the next visit fetches, that is all */
  }
}

/** `founderLinks` as a clean list: full web addresses only, no repeats, at most ten. */
export function founderLinkList(raw: string | undefined): string[] {
  const seen = new Set<string>();
  for (const part of (raw ?? '').split(/\s+/)) {
    const value = part.trim();
    if (/^https?:\/\/[^\s/]+\.[^\s]+/i.test(value)) seen.add(value);
    if (seen.size >= 10) break;
  }
  return [...seen];
}

/** The links behind the "follow us" row. Empty strings draw nothing. */
export interface SiteSocial {
  whatsapp?: string;
  facebook?: string;
  instagram?: string;
  x?: string;
  tiktok?: string;
  linkedin?: string;
}

/** One walkthrough on the front door. */
export interface SiteVideo {
  /** YouTube, Vimeo, or a direct .mp4 — `parseVideo` decides which. */
  url: string;
  /** The line on the card. Left empty it reads "Watch the walkthrough". */
  title?: string;
}

/** As many as the front door will show. Four fills two rows on a laptop. */
export const MAX_HOME_VIDEOS = 4;

/**
 * The videos to draw, new field and old one together.
 *
 * Every consumer goes through this rather than reading `home.videos`, so a
 * site that has not been re-saved since the single-video days keeps showing
 * its walkthrough instead of losing it to a schema change. Entries with no
 * url are dropped here rather than at each call site — an empty row in the
 * editor should cost nothing on the page.
 */
export function homeVideos(home: SiteHome | null | undefined): SiteVideo[] {
  if (!home) return [];

  const list = (home.videos ?? []).filter((v) => v?.url?.trim());
  if (list.length) return list.slice(0, MAX_HOME_VIDEOS);

  return home.video?.trim() ? [{ url: home.video.trim(), title: home.videoTitle?.trim() || undefined }] : [];
}

export const EMPTY_HOME: SiteHome = {
  videos: [],
  social: {},
};

/**
 * What the product page should show.
 *
 * Never throws. This runs on the front door, for a visitor who has not signed
 * in and may be on a connection that drops — and a marketing page that shows
 * an error instead of itself because a picture could not be looked up is worse
 * than one with no pictures. A failure reads as "no media set", which is
 * exactly what the page was built to survive.
 */
export async function getSiteHome(): Promise<SiteHome> {
  try {
    const { getDoc, doc, database } = await store();
    const snap = await getDoc(doc(database, SITE, 'home'));
    return snap.exists() ? { ...EMPTY_HOME, ...(snap.data() as Partial<SiteHome>) } : EMPTY_HOME;
  } catch {
    return EMPTY_HOME;
  }
}

/**
 * The same document, for the page that cannot draw without it.
 *
 * WHY THE FRONT PAGE DOES NOT USE `getSiteHome`
 *
 * It would work, and it would cost the visitor the Firestore client first: a
 * couple of hundred kilobytes downloaded, parsed and started before the banner
 * knows which picture it is showing. The banner is the first thing on the
 * screen, so that wait is the whole impression the site makes.
 *
 * `/api/home` is the same document read on the server and cached at the edge
 * — one short request, no library. If it is slow, missing, or this is a
 * deployment without the function, the database client answers instead, and
 * the page is exactly as it was before this existed.
 *
 * The console does not use this. It reads through Firestore because it needs
 * what is there now, not what the edge has.
 */
export async function getSiteHomeFast(): Promise<SiteHome> {
  try {
    /*
     * Capped, because the point of this route is to be quick. A slow answer
     * is worse than no answer: the database client is already on its way by
     * the time this gives up, and whichever arrives first is what draws.
     */
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 2500);
    try {
      const response = await fetch('/api/home', { signal: stop.signal, headers: { accept: 'application/json' } });
      if (response.ok) {
        const data = (await response.json()) as Partial<SiteHome> | null;
        /* An empty object is the route saying "nothing published", which is a
           real answer. Anything unparseable falls through to Firestore. */
        if (data && typeof data === 'object') return { ...EMPTY_HOME, ...data };
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    /* Aborted, offline, or a deployment without the route. */
  }
  return getSiteHome();
}

export async function saveSiteHome(patch: Partial<SiteHome>): Promise<void> {
  const { setDoc, doc, database } = await store();
  await setDoc(
    doc(database, SITE, 'home'),
    { ...patch, updatedAt: new Date().toISOString() },
    { merge: true },
  );
}

/* --------------------------------------------------------------- the blog */

export type PostStatus = 'draft' | 'published';

/**
 * The categories offered in the writer, and the chips shown on the blog.
 *
 * A suggestion list rather than a closed set: the writer offers these and also
 * takes anything typed, so a one-off category costs nothing and the common ones
 * stay consistent instead of drifting into "News", "news" and "New". The blog's
 * own filter chips are built from the categories that published articles
 * actually carry, not from this list — an empty category never shows a chip.
 */
export const POST_CATEGORIES = [
  'News',
  'Guides',
  'Product',
  'Stories',
  'For parents',
  'For teachers',
  'Partners',
] as const;

export interface Post {
  /** The slug, and the document id. `/blog/{id}` is one read, never a query. */
  id: string;
  title: string;
  /** One or two sentences, for the card and the share preview. */
  excerpt: string;
  /** Cover picture, 16:9. Empty draws a tinted panel at the same ratio. */
  cover: string;
  /** Markdown. Headings, lists, links, pictures and quotes. */
  body: string;
  status: PostStatus;
  /** ISO date. What the list sorts on and what the article shows. */
  publishedAt: string;
  author: string;
  /**
   * What the article is about, in one word. Drives the badge on the card, the
   * filter chips on the blog and the "related articles" list on an article.
   * Free text — see `POST_CATEGORIES`. Empty is allowed and draws no badge.
   */
  category: string;
  /**
   * The picture carousel at the FOOT of the article, distinct from `cover`.
   *
   * This is the thing the cover is not: a set of photographs that come after
   * the words — a gallery from a sports day, screenshots of a feature — shown
   * as a swipeable strip rather than one still at the top. Empty means no
   * carousel, and the article simply ends at its last paragraph.
   */
  gallery: string[];
  /**
   * An optional video shown at the foot of the article, under the carousel.
   *
   * A YouTube or Vimeo link is embedded; any other URL (a direct MP4, a
   * Cloudinary video) is played inline. `parseVideo` decides which. Empty means
   * no video.
   */
  video?: string;
  updatedAt?: string;

  /* ------------------------------------------------------------- français */

  /**
   * The French edition of this article, when somebody has written one.
   *
   * WHY THE DICTIONARY CANNOT DO THIS
   *
   * Every other string on the site is translated by `t()`, which maps a known
   * English sentence to a known French one. An article's title and body are
   * neither known nor finite: they are free text typed into Owner → Blog last
   * Tuesday, and no dictionary shipped with the build could contain them. So
   * the blog's furniture translated and its articles did not, which is
   * exactly what a reader sees when they toggle FR on /blog.
   *
   * A translation therefore has to be written and stored beside the English,
   * which is what these three fields are.
   *
   * ALL THREE ARE OPTIONAL, AND A MISSING ONE FALLS BACK
   *
   * An article with no French version still appears on the French blog, in
   * English, marked as such — rather than vanishing from it. A blog that
   * silently loses nine of its twelve articles when a reader switches
   * language looks broken; one that says "in English" is honest and still
   * useful. See `localisePost`.
   */
  titleFr?: string;
  excerptFr?: string;
  bodyFr?: string;
}

/**
 * This article as the reader should see it.
 *
 * Returns the French fields when reading in French AND they have been
 * written; otherwise the English, with `translated: false` so the card can
 * say so. Per field, deliberately: a translator who has done the title and
 * the body but not yet the excerpt gets both of the finished ones rather
 * than neither.
 */
export function localisePost(post: Post, lang: 'en' | 'fr'): Post & { translated: boolean } {
  if (lang !== 'fr') return { ...post, translated: true };
  const title = post.titleFr?.trim();
  const excerpt = post.excerptFr?.trim();
  const body = post.bodyFr?.trim();
  /*
   * The body is what decides whether this counts as translated. A French
   * headline over an English article is worse than an English headline over
   * one, because the reader only discovers it after committing to the page.
   */
  return {
    ...post,
    title: title || post.title,
    excerpt: excerpt || post.excerpt,
    body: body || post.body,
    translated: Boolean(body),
  };
}

/**
 * A title, as a url.
 *
 * Slug rather than a generated id, because the address bar is read by people
 * and `/blog/why-scratch-cards-fail` says what `/blog/aB3xK9` cannot.
 */
export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 70);
}

function hydrate(id: string, data: Record<string, unknown>): Post {
  const text = (key: string, fallback = ''): string => {
    const value = data[key];
    return typeof value === 'string' ? value : fallback;
  };
  /* A list of URLs, with anything that is not a non-empty string dropped — a
     document written by an older build has no `gallery` at all, and a slot the
     owner cleared can leave an empty string behind. */
  const list = (key: string): string[] => {
    const value = data[key];
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      : [];
  };
  return {
    id,
    title: text('title', 'Untitled'),
    excerpt: text('excerpt'),
    cover: text('cover'),
    body: text('body'),
    status: data.status === 'published' ? 'published' : 'draft',
    publishedAt: text('publishedAt', text('updatedAt')),
    author: text('author', 'GetSchool'),
    category: text('category'),
    gallery: list('gallery'),
    video: text('video') || undefined,
    updatedAt: text('updatedAt') || undefined,
    /*
     * The French edition, if one was written.
     *
     * `hydrate` builds the object field by field and drops anything it does
     * not name, so leaving these out here would mean a translation saved
     * from the console came back empty on the next read — written, stored,
     * and invisible. Undefined rather than '' so `localisePost` can tell
     * "not translated" from "translated to an empty string".
     */
    titleFr: text('titleFr') || undefined,
    excerptFr: text('excerptFr') || undefined,
    bodyFr: text('bodyFr') || undefined,
  };
}

const byNewest = (a: Post, b: Post) => (b.publishedAt || '').localeCompare(a.publishedAt || '');

/** Everything a visitor may read, newest first. */
export async function listPublishedPosts(): Promise<Post[]> {
  try {
    const { getDocs, query, collection, where, limit, database } = await store();
    const snap = await getDocs(
      query(collection(database, POSTS), where('status', '==', 'published'), limit(MAX_POSTS)),
    );
    return snap.docs.map((d) => hydrate(d.id, d.data())).sort(byNewest);
  } catch {
    // Same reasoning as `getSiteHome`. No blog is a page without a blog on it.
    return [];
  }
}

/** Everything, drafts included. The rules refuse this to anybody but the owner. */
export async function listAllPosts(): Promise<Post[]> {
  const { getDocs, query, collection, limit, database } = await store();
  const snap = await getDocs(query(collection(database, POSTS), limit(MAX_POSTS)));
  return snap.docs.map((d) => hydrate(d.id, d.data())).sort(byNewest);
}

export async function getPost(slug: string): Promise<Post | null> {
  const id = slug.trim();
  if (!id) return null;
  try {
    const { getDoc, doc, database } = await store();
    const snap = await getDoc(doc(database, POSTS, id));
    return snap.exists() ? hydrate(snap.id, snap.data()) : null;
  } catch {
    /*
     * A draft refuses the read rather than returning nothing, and to a reader
     * who is not the owner those are the same thing: this article is not here.
     * Reporting the difference would turn the blog into a list of what has not
     * been published yet.
     */
    return null;
  }
}

export async function savePost(post: Post): Promise<Post> {
  const id = post.id.trim() || slugifyTitle(post.title);
  if (!id) throw new Error('Give the article a title first. The address is made from it.');

  const row: Post = {
    ...post,
    id,
    title: post.title.trim(),
    excerpt: post.excerpt.trim(),
    category: post.category.trim(),
    /* Trimmed, and empties dropped, so a slot the owner added and then cleared
       does not persist as a blank frame in the carousel. */
    gallery: (post.gallery ?? []).map((url) => url.trim()).filter(Boolean),
    /* Undefined rather than '' — `ignoreUndefinedProperties` keeps it out of
       the document entirely, so an article with no video carries no field. */
    video: post.video?.trim() || undefined,
    /* Same treatment as `video`: trimmed, and an empty one left out of the
       document altogether rather than stored as a blank translation. */
    titleFr: post.titleFr?.trim() || undefined,
    excerptFr: post.excerptFr?.trim() || undefined,
    bodyFr: post.bodyFr?.trim() || undefined,
    publishedAt: post.publishedAt || new Date().toISOString().slice(0, 10),
    updatedAt: new Date().toISOString(),
  };

  const { setDoc, doc, database } = await store();
  await setDoc(doc(database, POSTS, id), row);
  return row;
}

export async function deletePost(slug: string): Promise<void> {
  const { deleteDoc, doc, database } = await store();
  await deleteDoc(doc(database, POSTS, slug));
}

/* ----------------------------------------------------------- for the page */

/**
 * "12 March 2026", or nothing at all.
 *
 * Written out rather than 12/03/2026, which is read as the twelfth of March in
 * Lagos and as December the third in half the places a link travels to.
 */
export function postDate(iso: string): string {
  if (!iso) return '';
  const when = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(when.getTime())) return '';
  return when.toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * "4 min read", at 200 words a minute.
 *
 * Not precise and not meant to be. It is there so somebody deciding whether to
 * open an article on mobile data knows whether it is a note or an essay.
 */
export function readingTime(body: string): string {
  const words = (body ?? '').trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min read`;
}

/* --------------------------------------------------------------- the video */

export interface VideoEmbed {
  /** `youtube` and `vimeo` go in an iframe; `file` plays in a `<video>`. */
  kind: 'youtube' | 'vimeo' | 'file';
  /** For the two embeds, the player URL. For a file, the URL as given. */
  src: string;
}

/**
 * Work out how to play whatever the owner pasted.
 *
 * The owner is not asked to know the difference between a YouTube watch link, a
 * share link and an embed link — any of the three is recognised and turned into
 * the one an iframe needs. Vimeo the same. Anything else is treated as a file
 * and handed to a `<video>` tag, which covers a direct MP4 and a Cloudinary
 * video URL. A blank or unparseable string returns null and nothing draws.
 */
export function parseVideo(url: string | undefined): VideoEmbed | null {
  const raw = (url ?? '').trim();
  if (!raw) return null;

  // YouTube in two passes: the path forms (youtu.be, /embed, /shorts, /v,
  // /live) first, then `v=` anywhere in the query — so `watch?app=…&v=ID`,
  // where the id is not the first parameter, is caught rather than mistaken for
  // a plain file. The id is always taken from the captured group, never the
  // whole string, so a hostile URL can only ever become a youtube embed.
  const ytPath = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|shorts\/|v\/|live\/))([\w-]{6,})/i.exec(raw);
  const ytQuery = /youtube\.com\/watch\?(?:[^#]*&)?v=([\w-]{6,})/i.exec(raw);
  const youtubeId = ytPath?.[1] ?? ytQuery?.[1];
  if (youtubeId) return { kind: 'youtube', src: `https://www.youtube.com/embed/${youtubeId}` };

  // Vimeo, keeping the privacy hash of an unlisted video (vimeo.com/ID/HASH)
  // so the embed is not rejected as private.
  const vimeo = /vimeo\.com\/(?:video\/)?(\d{5,})(?:\/(\w+))?/i.exec(raw);
  if (vimeo) {
    const hash = vimeo[2] ? `?h=${vimeo[2]}` : '';
    return { kind: 'vimeo', src: `https://player.vimeo.com/video/${vimeo[1]}${hash}` };
  }

  // A direct file. Only http(s) is allowed through, for the same reason the
  // markdown renderer checks its links: a `javascript:` URL must never reach a
  // src attribute.
  if (/^https?:\/\//i.test(raw)) return { kind: 'file', src: raw };
  return null;
}

/**
 * The still YouTube already holds for a video, from its own id.
 *
 * Saves the owner uploading a poster for the one case where a perfectly good
 * one already exists. `maxresdefault` is not present on every video, so the
 * card treats a failed load as "no poster" and falls back to its tint rather
 * than showing a broken image.
 */
export function youtubePoster(url: string | undefined): string | null {
  const video = parseVideo(url);
  if (!video || video.kind !== 'youtube') return null;
  const id = video.src.split('/').pop();
  return id ? `https://i.ytimg.com/vi/${id}/maxresdefault.jpg` : null;
}

/**
 * The "follow us" row, as an ordered list of the channels that are set.
 *
 * WhatsApp leads because it is the channel a Nigerian school actually runs on.
 * A channel with no URL is left out entirely, so the row is only ever as long
 * as what the school keeps up.
 */
export interface SocialLink {
  key: keyof SiteSocial;
  label: string;
  href: string;
}

/**
 * The channels GetSchool actually keeps, used when the console has not set one.
 *
 * Defaults rather than hard-coded values: a channel typed into the owner
 * console still wins, because the console is where somebody will go to change
 * an address after this file is forgotten about. But an unconfigured
 * deployment should still link to the real pages rather than showing an empty
 * row — these are live accounts, not placeholders.
 */
const DEFAULT_SOCIAL: SiteSocial = {
  whatsapp: `https://wa.me/${SUPPORT_WHATSAPP}`,
  linkedin: 'https://www.linkedin.com/company/getshool/',
  facebook: 'https://www.facebook.com/share/1DTRXgYE49/',
  tiktok: 'https://www.tiktok.com/@getschool.app',
  x: 'https://x.com/getschool_app',
};

export function socialLinks(social: SiteSocial | undefined): SocialLink[] {
  const s = { ...DEFAULT_SOCIAL, ...(social ?? {}) };
  const order: { key: keyof SiteSocial; label: string }[] = [
    { key: 'whatsapp', label: 'WhatsApp' },
    { key: 'facebook', label: 'Facebook' },
    { key: 'instagram', label: 'Instagram' },
    { key: 'x', label: 'X' },
    { key: 'tiktok', label: 'TikTok' },
    { key: 'linkedin', label: 'LinkedIn' },
  ];
  return order
    .map(({ key, label }) => {
      // An explicitly blank value in the console means "we do not have one",
      // and must beat the default — otherwise a channel could never be removed.
      const set = social?.[key];
      let href = (typeof set === 'string' ? set : (s[key] ?? '')).trim();
      // WhatsApp always opens a direct chat with a number, never a short link.
      if (key === 'whatsapp') href = `https://wa.me/${SUPPORT_WHATSAPP}`;
      return { key, label, href };
    })
    .filter((link) => /^https?:\/\//i.test(link.href));
}
