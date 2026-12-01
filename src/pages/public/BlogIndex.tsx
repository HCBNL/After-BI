/**
 * `/blog` — the articles, laid out like the front page.
 *
 * The newest article is the banner: its cover pushed back behind its title,
 * the way the front page's slides are. Under it, the articles sit on shelves,
 * the newest first and then one shelf per category, so the page reads like
 * the rest of the site. A search or a category turns the shelves into a grid
 * of just what matched.
 *
 * The reading area can be switched to light (`useBlogTheme`); it opens dark,
 * like every public page.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Seo, SITE_URL } from '@/components/Seo';
import { BRAND, breadcrumbJsonLd } from '@/lib/seo';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import {
  localisePost,
  cachedPosts,
  getSiteHome,
  listPublishedPosts,
  postDate,
  readingTime,
  rememberPosts,
  socialLinks,
  type Post,
  type SocialLink,
} from '@/lib/site';
import { cn } from '@/lib/cn';
import { PublicShell, Row, Stop } from '@/components/marketing/kit';
import { btn, container } from '@/components/marketing/tokens';
import { Art } from '@/components/marketing/art';
import { EduArt, Eyebrow } from '@/components/marketing/contoric';
import { imageUrl } from '@/lib/cloudinary';
import { useLang, useT } from '@/lib/i18n';
import {
  BlogSurface,
  FollowIcons,
  PostTile,
  SubscribeInline,
  ThemeSwitch,
  useBlogTheme,
} from '@/components/marketing/blog';

/** The blog list and the website's social links, fetched together. */
async function loadBlog(): Promise<{ posts: Post[]; social: SocialLink[] }> {
  const [posts, home] = await Promise.all([listPublishedPosts(), getSiteHome()]);
  return { posts, social: socialLinks(home.social) };
}

export default function BlogIndex() {
  const t = useT();
  const { data, loading } = useAsync(loadBlog, [], { handleError: true });
  /* What the front page fetched in the background, so this page has articles
     on its first frame and the fetch only refreshes them. */
  const [remembered] = useState(cachedPosts);
  const posts = data?.posts ?? remembered ?? [];
  const waiting = loading && !data && !remembered;

  useEffect(() => {
    if (data?.posts) rememberPosts(data.posts);
  }, [data]);

  return (
    <PublicShell>
      <Seo
        title={t('Blog')}
        description={t('Notes on running a school: terms, results, report cards, registers and parents, from the people building GetSchool.')}
        path="/blog"
        icon="/icon.svg"
        siteName={BRAND}
        /*
         * Without this the page has no og:image and a shared link renders as a
         * line of text instead of a card. The school-logo fallback inside
         * `Seo` has no school out here. Same note as on the feature pages.
         */
        image={`${SITE_URL}/og.png`}
        /*
         * A `Blog` rather than a plain page, so the articles under it are
         * filed as posts belonging to one publication instead of as loose
         * pages that happen to share a path. The articles themselves are not
         * listed here: they live in Firestore and are published from the
         * console, so anything hardcoded would be wrong by the next one. The
         * crawler follows the links on the page for those.
         */
        jsonLd={{
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'Blog',
              '@id': `${SITE_URL}/blog#blog`,
              url: `${SITE_URL}/blog`,
              name: `${BRAND} blog`,
              description: t('Notes on running a school, from the people building GetSchool.'),
              inLanguage: 'en',
              isPartOf: { '@id': `${SITE_URL}/#website` },
              publisher: { '@id': `${SITE_URL}/#organization` },
            },
            breadcrumbJsonLd('/blog', 'Blog'),
          ],
        }}
      />
      <BlogIndexView posts={posts} social={data?.social ?? []} loading={waiting} />
    </PublicShell>
  );
}

const shelfItem = 'w-[78vw] max-w-[22rem] shrink-0 sm:w-[20rem] lg:w-[23rem] lg:max-w-none';

export function BlogIndexView({ posts, social, loading }: { posts: Post[]; social: SocialLink[]; loading: boolean }) {
  const { lang, t } = useLang();
  const [theme, setTheme] = useBlogTheme();
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');

  /* The categories that published articles actually carry, with how many each has. */
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      if (post.category) counts.set(post.category, (counts.get(post.category) ?? 0) + 1);
    }
    return [...counts.entries()].map(([name, count]) => ({ name, count }));
  }, [posts]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return posts.filter((post) => {
      if (category && post.category !== category) return false;
      if (!needle) return true;
      return [post.title, post.excerpt, post.body, post.category, post.author].join(' ').toLowerCase().includes(needle);
    });
  }, [posts, category, search]);

  const filtering = Boolean(category || search.trim());
  /* The banner's article in the reader's language. The shelves below go
     through `PostTile`, which localises each card itself. */
  const lead = posts[0] ? localisePost(posts[0], lang) : undefined;

  return (
    <>
      <h1 className="sr-only">{t('The GetSchool blog')}</h1>

      {/* -------------------------------------------- the featured article */}
      <section className="bg-white">
        <div className={cn(container, 'grid items-center gap-10 pb-14 pt-10 sm:pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pb-20')}>
          {lead ? (
            <>
              <div key={lead.id} className="animate-fade-up">
                <p className="flex flex-wrap items-center gap-3 text-[13px] font-semibold text-[#161618]/60">
                  {lead.category && <Eyebrow>{t(lead.category)}</Eyebrow>}
                  {[postDate(lead.publishedAt), readingTime(lead.body)].filter(Boolean).join(' · ')}
                </p>
                <h2 className="site-heavy mt-5 text-[2.2rem] text-[#161618] sm:text-[3rem]">{lead.title}</h2>
                {lead.excerpt && (
                  <p className="mt-4 line-clamp-3 max-w-[36rem] text-[16.5px] leading-[1.6] text-[#161618]/65">{lead.excerpt}</p>
                )}
                <div className="mt-7 flex flex-wrap gap-3">
                  <Link to={`/blog/${lead.id}`} className={btn.red}>
                    {t('Read the article')}
                  </Link>
                  <a href="#articles" className={btn.line}>
                    {t('All articles')}
                  </a>
                </div>
              </div>
              {/* The cover, framed and kept whole, never stretched behind the words. */}
              <Link to={`/blog/${lead.id}`} aria-label={lead.title} className="relative isolate block overflow-hidden rounded-[2.25rem] bg-[#f3f4f6] p-4 sm:p-5">
                <Art name="bloom" className="absolute -right-8 -top-8 -z-10 h-32 w-32 opacity-80" />
                <Art name="dots" className="absolute -bottom-2 left-6 -z-10 h-14 w-14" shift={2} />
                <div className="relative aspect-video overflow-hidden rounded-[1.5rem] bg-white">
                  {lead.cover ? (
                    <img src={imageUrl(lead.cover, { width: 900 })} alt="" decoding="async" className="h-full w-full object-cover" />
                  ) : (
                    <EduArt name="literature-reading" eager className="absolute inset-[12%] h-[76%] w-[76%]" />
                  )}
                </div>
              </Link>
            </>
          ) : (
            !loading && (
              <>
                <div>
                  <Eyebrow>{t('Blog')}</Eyebrow>
                  <h2 className="site-heavy mt-5 text-[2.6rem] text-[#161618] sm:text-[3.6rem]">{t('The blog')}.</h2>
                  <p className="mt-5 max-w-xl text-[17px] leading-[1.6] text-[#161618]/65">
                    {t('Notes on running a school in Africa, and on the software we are building for it.')}
                  </p>
                </div>
                <div aria-hidden className="relative hidden aspect-video overflow-hidden rounded-[2.25rem] bg-[#eaf3ff] sm:block">
                  <EduArt name="literature-reading" eager className="absolute inset-[12%] h-[76%] w-[76%]" />
                </div>
              </>
            )
          )}
        </div>
      </section>

      {/* ------------------------------------------------------ the shelves */}
      <BlogSurface theme={theme}>
        <div id="articles" className="scroll-mt-24 pb-4">
          <div className={cn(container, 'flex flex-col gap-4 pt-8 lg:flex-row lg:items-center lg:justify-between')}>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('Categories')}>
              <Chip label={t('All')} active={!category} count={posts.length} onClick={() => setCategory('')} />
              {categories.map((item) => (
                <Chip
                  key={item.name}
                  label={t(item.name)}
                  count={item.count}
                  active={category === item.name}
                  onClick={() => setCategory(category === item.name ? '' : item.name)}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <label className="relative block min-w-0 flex-1 lg:w-72 lg:flex-none">
                <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t('Search the blog')}
                  aria-label={t('Search the blog')}
                  className="h-11 w-full rounded-full border border-hairline bg-[var(--surface-card)] pl-9 pr-4 text-[14px] text-primary outline-none transition-colors placeholder:text-muted focus:border-brand-500"
                />
              </label>
              <ThemeSwitch
                theme={theme}
                onChange={setTheme}
                className={theme === 'light' ? 'bg-white text-[#161618] ring-night hover:bg-[#e9eaee]' : undefined}
              />
            </div>
          </div>

          {loading ? (
            <div className={cn(container, 'py-10')}>
              <Loading label={t('Fetching the articles')} variant="cards" />
            </div>
          ) : posts.length === 0 ? (
            <p className={cn(container, 'py-16 text-[15px] text-muted')}>{t('Nothing has been published yet. Check back soon.')}</p>
          ) : filtering ? (
            filtered.length > 0 ? (
              <div className={cn(container, 'grid gap-x-6 gap-y-10 py-8 sm:grid-cols-2 lg:grid-cols-3')}>
                {filtered.map((post) => (
                  <PostTile key={post.id} post={post} />
                ))}
              </div>
            ) : (
              <p className={cn(container, 'py-16 text-[15px] text-muted')}>
                {t('Nothing matches that. Try another word, or')}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategory('');
                  }}
                  className="font-semibold text-[var(--accent-text)] hover:underline"
                >
                  {t('clear the filters')}
                </button>
                .
              </p>
            )
          ) : (
            <>
              <Row title={t('Latest')}>
                {posts.slice(0, 12).map((post) => (
                  <PostTile key={post.id} post={post} className={shelfItem} />
                ))}
              </Row>
              {categories.length > 1 &&
                categories.map((item) => (
                  <Row key={item.name} title={item.name}>
                    {posts
                      .filter((post) => post.category === item.name)
                      .map((post) => (
                        <PostTile key={post.id} post={post} className={shelfItem} />
                      ))}
                  </Row>
                ))}
            </>
          )}
        </div>

        {/* ------------------------------------------ subscribe and follow */}
        <section className={cn(container, 'pb-14 pt-6 sm:pb-20')}>
          <div className="grid gap-6 rounded-2xl surface-card p-6 shadow-card ring-1 ring-inset ring-[var(--border-hairline)] sm:p-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
            <div>
              <h2 className="font-display text-[1.5rem] font-extrabold tracking-[-0.025em] text-primary sm:text-[1.8rem]">
                {t('Get new articles by email')}
                <Stop />
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-secondary">{t('A note when we publish something. No more than that.')}</p>
            </div>
            <div>
              <SubscribeInline />
              {social.length > 0 && <FollowIcons social={social} className="mt-5" />}
            </div>
          </div>
        </section>
      </BlogSurface>
    </>
  );
}

function Chip({ label, active, count, onClick }: { label: string; active: boolean; count?: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors',
        active
          ? 'bg-brand-600 text-white'
          : 'bg-[var(--surface-card)] text-secondary ring-1 ring-inset ring-[var(--border-hairline)] hover:text-primary hover:ring-[var(--border-strong)]',
      )}
    >
      {label}
      {count !== undefined && <span className={active ? 'text-[#161618]/75' : 'text-muted'}>{count}</span>}
    </button>
  );
}
