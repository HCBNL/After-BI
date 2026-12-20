/**
 * After `vite build`: a static copy of index.html for every public page, with
 * its own title, description, canonical address, social tags, structured
 * data and the page text inside #root, so search engines read each page even
 * without running the app. The app replaces that text the moment it starts.
 * Also writes sitemap.xml and robots.txt.
 *
 * Run by `npm run build`. Content comes from src/content/site.json.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
const site = JSON.parse(readFileSync(path.join(ROOT, 'src/content/site.json'), 'utf8'));
const caps = JSON.parse(readFileSync(path.join(ROOT, 'src/content/features.json'), 'utf8'));
const O = site.origin;
const shell = readFileSync(path.join(DIST, 'index.html'), 'utf8');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/*
 * Who FounderBell is: one graph with fixed @id addresses, the same as the app
 * writes (src/pages/site/seo.ts), so every page names the same entity.
 */
const B = site.brand;
const F = site.founder;
/* The pictures that stand for FounderBell: the logo and screenshots of the home and sign in pages. */
const IMG = {
  logo: { url: `${O}/icon-512.png`, width: 512, height: 512, caption: 'FounderBell logo' },
  wordmark: { url: `${O}/brand/founderbell-logo-wide.png`, width: 864, height: 280, caption: 'FounderBell logo and name' },
  og: { url: `${O}/brand/founderbell-og.jpg`, width: 1200, height: 630, caption: 'FounderBell home page: run the office in one place' },
  home: { url: `${O}/brand/founderbell-home.jpg`, width: 1440, height: 900, caption: 'The FounderBell home page' },
  signIn: { url: `${O}/brand/founderbell-sign-in.jpg`, width: 1440, height: 900, caption: 'Signing in to FounderBell' },
  platform: { url: `${O}/brand/founderbell-platform.jpg`, width: 1440, height: 900, caption: 'The FounderBell platform: approvals, accounting, HR, payroll and stock' },
};
const pic = (i) => ({ '@type': 'ImageObject', url: i.url, contentUrl: i.url, width: i.width, height: i.height, caption: i.caption });
const ID = { site: `${O}/#website`, org: `${O}/#organization`, app: `${O}/#software`, founder: `${O}/#founder` };
const entity = [
  { '@type': 'WebSite', '@id': ID.site, url: `${O}/`, name: B.name, alternateName: B.alternateName, description: B.definition, publisher: { '@id': ID.org }, inLanguage: 'en' },
  {
    '@type': 'Organization', '@id': ID.org, name: B.name, alternateName: B.alternateName, url: `${O}/`,
    logo: pic(IMG.logo), image: [pic(IMG.wordmark), pic(IMG.og)],
    description: B.definition, slogan: B.short, foundingDate: B.founded, founder: { '@id': ID.founder },
    parentOrganization: { '@type': 'Organization', name: B.parent.name, url: B.parent.url },
    address: { '@type': 'PostalAddress', addressLocality: B.city, addressCountry: B.country }, areaServed: B.country,
    knowsAbout: ['office management', 'expense approvals', 'accounting', 'payroll', 'HR', 'inventory', 'AfterBI'],
    ...(B.sameAs.length ? { sameAs: B.sameAs } : {}),
  },
  {
    '@type': 'SoftwareApplication', '@id': ID.app, name: B.name, alternateName: B.alternateName, applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Office management system', operatingSystem: 'Web, iOS, Android', url: `${O}/`, description: B.definition,
    publisher: { '@id': ID.org }, image: pic(IMG.og), screenshot: [pic(IMG.home), pic(IMG.signIn), pic(IMG.platform)], isRelatedTo: { '@type': 'SoftwareApplication', name: B.sister.name, url: B.sister.url },
  },
  { '@type': 'Person', '@id': ID.founder, name: F.name, alternateName: F.alternateName, jobTitle: F.role, image: `${O}${F.photo}`, sameAs: F.profiles, worksFor: { '@type': 'Organization', name: B.parent.name, url: B.parent.url } },
];
const org = { '@type': 'Organization', '@id': ID.org, name: B.name, url: `${O}/`, logo: `${O}/icon-512.png` };

function page({ route, title, description, type = 'website', ld, body, author }) {
  const url = `${O}${route}`;
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:site_name" content="FounderBell" />`,
    `<meta property="og:image" content="${IMG.og.url}" />`,
    `<meta property="og:image:width" content="${IMG.og.width}" />`,
    `<meta property="og:image:height" content="${IMG.og.height}" />`,
    `<meta property="og:image:alt" content="${esc(IMG.og.caption)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:image" content="${IMG.og.url}" />`,
    ...(author ? [`<meta name="author" content="${esc(author)}" />`] : []),
    `<script type="application/ld+json" id="fb-ld">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  ].join('\n    ');
  let html = shell
    .replace(/<title>[^<]*<\/title>/, '')
    .replace(/<meta name="description"[^>]*\/>/, '')
    .replace('<meta name="robots" content="noindex, nofollow" />', '<meta name="robots" content="index, follow" />')
    .replace('</head>', `    ${head}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root"><main class="fb-static">${body}</main></div>`);
  const file = route === '/' ? path.join(DIST, 'index.html') : path.join(DIST, route.slice(1), 'index.html');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, html);
  return url;
}

const urls = [];

/* The main pages, so search engines see the site's own menu (and can show them as sitelinks). */
const MAIN = [
  ['Platform overview', '/platform'],
  ...caps.features.map((x) => [x.name, `/features/${x.slug}`]),
  ['Blog', '/blog'],
  [site.report.title, `/reports/${site.report.slug}`],
];
const nav = {
  '@type': 'ItemList',
  '@id': `${O}/#navigation`,
  name: 'FounderBell site navigation',
  itemListElement: MAIN.map(([name, route], i) => ({ '@type': 'SiteNavigationElement', position: i + 1, name, url: `${O}${route}` })),
};
const crumbs = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, route], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${O}${route}` })) });

const faq = [
  ['What is FounderBell?', B.definition],
  ['Who approves an expense?', 'Operations, then Finance, then the MD. Above the threshold set in Settings, the Chairman too. Then the Cashier pays it.'],
  ['How does FounderBell work with AfterBI?', 'AfterBI runs selling: orders, invoices and deliveries. Its invoices and payments come into FounderBell’s receivables as income, its monthly sales take stock off each warehouse, and FounderBell delivery notes carry a DN number the warehouse receives in AfterBI.'],
  ['Can one FounderBell run a whole group?', 'Yes. One FounderBell holds the group: several companies, head offices, branches, warehouses and departments. Each role sees only its own part.'],
];

urls.push(
  page({
    route: '/',
    title: 'FounderBell | Approvals, Accounting, HR and Stock in One Place',
    description: 'Approvals, accounts, attendance, payroll and stock for organisations that buy, stock and sell goods. FounderBell works with AfterBI so groups see the money, the people and the stock in one place.',
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        ...entity,
        { '@type': 'WebPage', '@id': `${O}/#webpage`, url: `${O}/`, name: 'FounderBell | Approvals, Accounting, HR and Stock in One Place', isPartOf: { '@id': ID.site }, about: { '@id': ID.app }, publisher: { '@id': ID.org } },
        { '@type': 'FAQPage', '@id': `${O}/#faq`, mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
        nav,
      ],
    },
    body: `<h1>Run the office in one place.</h1><p>${esc(B.definition)}</p><p>Approvals, accounts, attendance, payroll and stock for organisations that buy, stock and sell goods. With AfterBI beside it, the whole group sees the money, the people and the stock.</p><h2>AfterBI sells. FounderBell controls.</h2><p>AfterBI runs orders, invoices and deliveries. FounderBell runs approvals, pay and stock. Monthly sales, delivery notes and counts keep them in step.</p>${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}<figure><img src="${IMG.home.url}" alt="${esc(IMG.home.caption)}" width="${IMG.home.width}" height="${IMG.home.height}" /><figcaption>${esc(IMG.home.caption)}</figcaption></figure><figure><img src="${IMG.signIn.url}" alt="${esc(IMG.signIn.caption)}" width="${IMG.signIn.width}" height="${IMG.signIn.height}" /><figcaption>${esc(IMG.signIn.caption)}</figcaption></figure><h2>The platform</h2><ul>${caps.features.map((x) => `<li><a href="/features/${x.slug}">${esc(x.name)}</a>: ${esc(x.blurb)}</li>`).join('')}</ul><p><a href="/platform">Platform overview</a> <a href="/blog">Blog</a> <a href="/reports/${site.report.slug}">${esc(site.report.title)}</a></p>`,
  }),
);

urls.push(
  page({
    route: '/blog',
    title: 'FounderBell Blog | Approvals, Accounting, People and Stock',
    description: 'Practical writing on approvals, spending ceilings, stock counts, attendance and running AfterBI and FounderBell together.',
    ld: { '@context': 'https://schema.org', '@graph': [...entity, { '@type': 'Blog', name: 'The FounderBell blog', url: `${O}/blog`, publisher: { '@id': ID.org }, isPartOf: { '@id': ID.site } }] },
    body: `<h1>The FounderBell blog</h1>${site.posts.map((p) => `<article><h2><a href="/blog/${p.slug}">${esc(p.title)}</a></h2><p>${esc(p.excerpt)}</p></article>`).join('')}`,
  }),
);

for (const p of site.posts) {
  const body = p.body
    .map((b) => (b.t === 'h2' ? `<h2>${esc(b.x)}</h2>` : b.t === 'ul' ? `<ul>${b.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : `<p>${esc(b.x)}</p>`))
    .join('');
  const sources = p.sources.length ? `<h2>Sources</h2><ol>${p.sources.map((s) => `<li><a href="${esc(s.url)}">${esc(s.name)}</a></li>`).join('')}</ol>` : '';
  urls.push(
    page({
      route: `/blog/${p.slug}`,
      title: `${p.title} | FounderBell`,
      description: p.excerpt,
      type: 'article',
      ld: { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.excerpt, datePublished: p.date, dateModified: p.date, author: { '@type': 'Organization', name: 'FounderBell' }, publisher: org, mainEntityOfPage: `${O}/blog/${p.slug}`, citation: p.sources.map((s) => s.url) },
      body: `<article><h1>${esc(p.title)}</h1><p>${esc(p.excerpt)}</p>${body}${sources}</article>`,
    }),
  );
}

/* The platform overview and one page per capability. */
urls.push(
  page({
    route: '/platform',
    title: 'FounderBell Platform | Approvals, Accounting, HR and Stock',
    description: 'Twelve capabilities in one office system: expense approvals, spending control, payments, BellChat, books, payables and receivables, banks and taxes, statements, attendance, payroll, inventory and security.',
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        ...entity,
        crumbs([['FounderBell', '/'], ['Platform', '/platform']]),
        { '@type': 'ItemList', name: 'The FounderBell platform', itemListElement: caps.features.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, url: `${O}/features/${x.slug}` })) },
      ],
    },
    body: `<h1>One Office System for Money, People and Stock</h1><img src="${IMG.platform.url}" alt="${esc(IMG.platform.caption)}" width="1440" height="900" /><p>Twelve capabilities, each with its own role based workspace, working with AfterBI on one secure cloud.</p>${caps.groups
      .map((g) => `<h2>${esc(g.name)}</h2><ul>${caps.features.filter((x) => x.group === g.id).map((x) => `<li><a href="/features/${x.slug}">${esc(x.name)}</a>: ${esc(x.blurb)}</li>`).join('')}</ul>`)
      .join('')}`,
  }),
);
for (const x of caps.features) {
  const route = `/features/${x.slug}`;
  const g = caps.groups.find((y) => y.id === x.group);
  urls.push(
    page({
      route,
      title: `${x.title} | FounderBell`,
      description: x.intro,
      ld: {
        '@context': 'https://schema.org',
        '@graph': [
          ...entity,
          crumbs([['FounderBell', '/'], ['Platform', '/platform'], [x.name, route]]),
          { '@type': 'WebPage', '@id': `${O}${route}#webpage`, url: `${O}${route}`, name: x.title, description: x.intro, isPartOf: { '@id': ID.site }, about: { '@id': ID.app } },
          { '@type': 'FAQPage', '@id': `${O}${route}#faq`, mainEntity: x.faq.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } })) },
        ],
      },
      body: `<article><p><a href="/platform">Platform</a> / ${esc(g?.name ?? '')}</p><h1>${esc(x.headline)}</h1><p>${esc(x.intro)}</p><h2>What ${esc(x.name)} does</h2><ul>${x.points.map((pt) => `<li><strong>${esc(pt.title)}.</strong> ${esc(pt.text)}</li>`).join('')}</ul><h2>How it works</h2><ol>${x.steps.map((st) => `<li><strong>${esc(st.title)}.</strong> ${esc(st.text)}</li>`).join('')}</ol><h2>Questions</h2>${x.faq.map((q) => `<h3>${esc(q.q)}</h3><p>${esc(q.a)}</p>`).join('')}</article>`,
    }),
  );
}

const r = site.report;
const f = site.founder;
urls.push(
  page({
    route: `/reports/${r.slug}`,
    title: `${r.title} | FounderBell`,
    description: r.description,
    type: 'article',
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'Report', '@id': `${O}/reports/${r.slug}#report`, name: r.title, headline: r.title, description: r.description, datePublished: r.date, url: `${O}/reports/${r.slug}`, author: { '@id': `${O}/#founder` }, publisher: org },
        ...entity,
      ],
    },
    author: f.name,
    body: `<article><h1>${esc(r.title)}</h1><p>By <a href="${esc(f.profiles[1] ?? f.profiles[0])}" rel="author">${esc(f.name)}</a>, ${esc(f.role)}</p><p>${esc(r.description)}</p><h2>The cost</h2><p>Certified fraud examiners estimate organisations lose 5% of revenue to fraud each year; the 2026 study covered 2,402 cases in 143 countries and territories.</p><h2>Why it happens</h2><p>About a third of cases came from a lack of internal controls and roughly one in five from an override of existing controls.</p><h2>What helps</h2><p>Management review was linked with a 55% lower median loss.</p><h2>Stock that leaks</h2><p>Average retail shrink reached 1.6% of sales in fiscal 2022.</p></article>`,
  }),
);

const today = new Date().toISOString().slice(0, 10);
/* Pictures listed in the sitemap, so Google Images finds the logo and the screenshots. */
const PAGE_IMAGES = { '/': [IMG.og, IMG.home, IMG.signIn, IMG.logo, IMG.wordmark], '/platform': [IMG.platform] };
writeFileSync(
  path.join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls
    .map((u) => {
      const imgs = PAGE_IMAGES[u.slice(O.length) || '/'] ?? [];
      return `  <url><loc>${u}</loc><lastmod>${today}</lastmod>${imgs.map((i) => `<image:image><image:loc>${i.url}</image:loc></image:image>`).join('')}</url>`;
    })
    .join('\n')}\n</urlset>\n`,
);
/*
 * robots.txt: every search engine and AI crawler is welcome on the public
 * pages, named one by one so none of them reads silence as a no. The app
 * itself stays private.
 */
const BOTS = ['Googlebot', 'Google-Extended', 'Bingbot', 'Applebot', 'Applebot-Extended', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'DuckDuckBot', 'YandexBot', 'meta-externalagent', 'CCBot'];
const rules = (agent) => `User-agent: ${agent}\nAllow: /\nDisallow: /app\nDisallow: /login\nDisallow: /forgot-password\n`;
writeFileSync(path.join(DIST, 'robots.txt'), `${[...BOTS, '*'].map(rules).join('\n')}\nSitemap: ${O}/sitemap.xml\n`);

/* llms.txt: what FounderBell is, in plain words, for AI assistants that read it. */
writeFileSync(
  path.join(DIST, 'llms.txt'),
  `# ${B.name}\n\n> ${B.definition}\n\n${B.name} (also written ${B.alternateName.slice(0, 2).join(', ')}) is a product of ${B.parent.name} (${B.parent.url}), founded in ${B.founded} by ${F.name}. It is not related to FounderWell, a coaching service.\n\n## What it does\n\n- Expense approvals: Operations, then Finance, then the MD, and the Chairman above a threshold; the Cashier pays.\n- Accounting: double entry books for each company, banks and reconciliation, taxes (VAT, withholding tax, PAYE, pension, NHF), payables, receivables, financial statements and month end close.\n- HR: attendance by location, appraisals, payroll from attendance, payslips and salary accounts.\n- Stock: goods received, delivery notes and warehouse counts.\n- Works with ${B.sister.name} (${B.sister.url}), Contoric's sales and distribution app: its invoices and payments come in as income, and its monthly sales take stock off each warehouse.\n\n## Pages\n\n- [Home](${O}/)\n- [Platform overview](${O}/platform)\n${caps.features.map((x) => `- [${x.name}](${O}/features/${x.slug}): ${x.blurb}`).join('\n')}\n- [Blog](${O}/blog)\n- [Report: ${r.title}](${O}/reports/${r.slug})\n- [Contoric](${B.parent.url})\n- [AfterBI](${B.sister.url})\n`,
);
console.log(`SEO pages: ${urls.length}, sitemap written`);
