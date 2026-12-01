/**
 * `/blog/:slug` — one article.
 *
 * The cover is the banner, behind the title, the category and who wrote it.
 * Under it the article sits on its own card with a narrow column beside it
 * that follows the page down: updates by email, sharing, following, and more
 * to read. On a phone the column comes after the article, and sharing and
 * following are in the article itself.
 *
 * The reading area can be switched to light (`useBlogTheme`); it opens dark,
 * like every public page. The banner stays dark in both.
 */

import { Link, useParams } from 'react-router-dom';
import { Seo, SITE_URL } from '@/components/Seo';
import { Prose } from '@/components/Prose';
import { Carousel } from '@/components/Carousel';
import { VideoBlock } from '@/components/VideoBlock';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { imageUrl } from '@/lib/cloudinary';
import { cn } from '@/lib/cn';
import {
  getPost,
  localisePost,
  getSiteHome,
  listPublishedPosts,
  postDate,
  readingTime,
  socialLinks,
  type Post,
  type SocialLink,
} from '@/lib/site';
import { PublicShell, Stop } from '@/components/marketing/kit';
import { btn, container } from '@/components/marketing/tokens';
import { useLang, useT } from '@/lib/i18n';
import {
  BlogSurface,
  CoverBanner,
  FollowList,
  RelatedList,
  ShareButtons,
  SideCard,
  SubscribeInline,
  ThemeSwitch,
  useBlogTheme,
} from '@/components/marketing/blog';

interface Loaded {
  post: Post | null;
  related: Post[];
  social: SocialLink[];
}

async function loadArticle(slug: string): Promise<Loaded> {
  const [post, all, home] = await Promise.all([getPost(slug), listPublishedPosts(), getSiteHome()]);
  const others = all.filter((p) => p.id !== slug);
  // Same category first; if that comes up short, fill from the newest others.
  const sameCategory = post?.category ? others.filter((p) => p.category === post.category) : [];
  const related = [...sameCategory, ...others.filter((p) => !sameCategory.includes(p))].slice(0, 3);
  return { post, related, social: socialLinks(home.social) };
}

export default function BlogPost() {
  const t = useT();
  const { slug = '' } = useParams();
  /* Keyed on the slug: following a link from one article to another otherwise
     rendered the previous post's body, title and share card under the new
     URL, which is the version a search engine would have crawled. */
  const { data, loading } = useAsync(() => loadArticle(slug), [slug], {
    key: slug,
    handleError: true,
  });
  const waiting = loading && !data;
  const post = data?.post ?? null;

  return (
    <PublicShell>
      {waiting ? (
        <div className={cn(container, 'py-16')}>
          <Loading label={t('Fetching the article')} />
        </div>
      ) : !post ? (
        <div className={cn(container, 'py-20')}>
          <Seo title={t('Article not found')} description={t('That article is not on the GetSchool blog.')} path={`/blog/${slug}`} icon="/icon.svg" noindex />
          <h1 className="font-display text-[2rem] font-extrabold tracking-[-0.025em] text-[#161618] sm:text-[2.6rem]">
            {t('That article is not here')}
            <Stop />
          </h1>
          <p className="mt-3 max-w-[32rem] text-[16px] leading-relaxed text-[#161618]/70">
            {t('It may have been taken down, or the link has a typing mistake in it.')}
          </p>
          <Link to="/blog" className={cn(btn.line, 'mt-7')}>
            {t('All articles')}
          </Link>
        </div>
      ) : (
        <ArticleView post={post} related={data?.related ?? []} social={data?.social ?? []} />
      )}
    </PublicShell>
  );
}

export function ArticleView({ post: raw, related, social }: { post: Post; related: Post[]; social: SocialLink[] }) {
  const { lang, t } = useLang();
  /*
   * The article in the reader's language, or the English with a notice.
   * Everything below — the title, the share card, the JSON-LD, the body —
   * reads from this one object, so the page cannot end up half translated.
   */
  const post = localisePost(raw, lang);
  const [theme, setTheme] = useBlogTheme();
  const url = `${SITE_URL}/blog/${post.id}`;
  const author = post.author?.trim() || 'GetSchool';
  const meta = [postDate(post.publishedAt), readingTime(post.body)].filter(Boolean).join(' · ');

  return (
    <>
      <Seo
        title={post.title}
        description={post.excerpt || `${post.title}, on the GetSchool blog.`}
        path={`/blog/${post.id}`}
        image={post.cover ? imageUrl(post.cover, { width: 600 }) : undefined}
        icon="/icon.svg"
        siteName="GetSchool"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: post.title,
          ...(post.excerpt ? { description: post.excerpt } : {}),
          ...(post.cover ? { image: imageUrl(post.cover, { width: 600 }) } : {}),
          datePublished: post.publishedAt,
          author: { '@type': 'Organization', name: author },
          publisher: { '@id': `${SITE_URL}/#organization` },
          mainEntityOfPage: url,
          /*
           * The language this page is actually written in, not the edition
           * it is being read on. An untranslated article served under /fr
           * is still English, and telling Google otherwise is how a French
           * search result turns out to be an English page.
           */
          inLanguage: post.translated ? lang : 'en',
        }}
      />

      {/* ------------------------------------------------------ the banner */}
      <CoverBanner cover={post.cover}>
        <div className={cn(container, 'pb-10 pt-7 sm:pb-14 sm:pt-9')}>
          <div className="flex items-center justify-between gap-4">
            <nav aria-label={t('Breadcrumb')} className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-[#161618]/70">
              <Link to="/blog" className="transition-colors hover:text-[#161618]">
                {t('Blog')}
              </Link>
              {post.category && (
                <>
                  <span aria-hidden className="text-[#161618]/35">
                    /
                  </span>
                  <span className="truncate text-[#161618]">{t(post.category)}</span>
                </>
              )}
            </nav>
            <ThemeSwitch theme={theme} onChange={setTheme} />
          </div>

          {post.category && (
            <span className="mt-6 inline-block rounded-full bg-brand-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-white">
              {post.category}
            </span>
          )}
          <h1 className="mt-4 max-w-[24ch] font-display text-[2.1rem] font-extrabold leading-[1.05] tracking-[-0.025em] text-[#161618] sm:text-[2.9rem] lg:text-[3.3rem]">
            {post.title}
          </h1>

          <div className="mt-6 flex items-center gap-3">
            <span
              aria-hidden
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 font-display text-[15px] font-bold text-white"
            >
              {author.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[14.5px] font-semibold text-[#161618]">{author}</p>
              {meta && <p className="text-[13px] text-[#161618]/60">{meta}</p>}
            </div>
          </div>
        </div>
      </CoverBanner>

      {/* -------------------------------------------------------- the body */}
      <BlogSurface theme={theme}>
        <div className={cn(container, 'grid gap-6 py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start')}>
          <article className="min-w-0 rounded-2xl surface-card p-5 shadow-card ring-1 ring-inset ring-[var(--border-hairline)] sm:p-8">
            {/*
              Told once, at the top, before the reader starts.
              A French reader who has reached the article already saw the
              badge on the card; this is the line that explains it rather
              than leaving them to work out that nothing is broken.
            */}
            {!post.translated && (
              <p className="mb-5 rounded-xl border border-hairline bg-[var(--surface-sunken)] px-4 py-2.5 text-[13px] text-secondary">
                {t('This article has not been translated yet. It is shown in English.')}
              </p>
            )}
            {post.excerpt && (
              <p className="border-l-[3px] border-brand-600 pl-4 text-[17px] leading-[1.65] text-primary">{post.excerpt}</p>
            )}

            <Prose body={post.body} className={post.excerpt ? 'mt-7' : undefined} />

            {post.gallery.length > 0 && (
              <section className="mt-10">
                <h2 className="mb-4 text-[13px] font-bold text-primary">{t('In pictures')}</h2>
                <Carousel images={post.gallery} />
              </section>
            )}

            {post.video && (
              <section className="mt-10">
                <h2 className="mb-4 text-[13px] font-bold text-primary">{t('Watch')}</h2>
                <VideoBlock url={post.video} />
              </section>
            )}

            <div className="mt-10 border-t border-hairline pt-6">
              <h2 className="text-[13.5px] font-bold text-primary">{t('Share this article')}</h2>
              <ShareButtons url={url} title={post.title} className="mt-3" />
            </div>

            {/*
              The "Follow GetSchool" panel and the sidebar's "Share article"
              list both came out of here.

              Each was the second copy of something already on the page: the
              sidebar carries Follow us, and the article carries Share this
              article directly above where the panel used to sit. So a reader
              who finished a piece met five share buttons, then five follow
              buttons, then five more of each in the margin — twenty links to
              somewhere else, stacked under the last paragraph.

              A thing offered twice is not offered twice as convincingly. One
              share row in the article, one follow list in the margin, and the
              next article is the loudest thing left on the screen, which is
              what the page is for.
            */}
            <Link to="/blog" className={cn(btn.line, 'mt-8 h-11 px-5 text-[14px]')}>
              {t('Back to the blog')}
            </Link>
          </article>

          <aside className="space-y-4 lg:sticky lg:top-24">
            <SideCard title={t('Get updates by email')}>
              <SubscribeInline />
            </SideCard>
            {social.length > 0 && (
              <SideCard title={t('Follow us')} className="hidden lg:block">
                <FollowList social={social} />
              </SideCard>
            )}
            {related.length > 0 && (
              <SideCard title={t('Related articles')}>
                <RelatedList related={related} />
              </SideCard>
            )}
          </aside>
        </div>
      </BlogSurface>
    </>
  );
}
