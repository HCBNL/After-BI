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
const O = site.origin;
const shell = readFileSync(path.join(DIST, 'index.html'), 'utf8');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const org = { '@type': 'Organization', name: 'FounderBell', url: O, logo: `${O}/icon-512.png`, parentOrganization: { '@type': 'Organization', name: 'Contoric Ltd' } };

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
    `<meta property="og:image" content="${O}/icon-512.png" />`,
    `<meta name="twitter:card" content="summary" />`,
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
const faq = [
  ['Who approves an expense?', 'Operations, then Finance, then the MD. Above the threshold set in Settings, the Chairman too. Then the Cashier pays it.'],
  ['How does FounderBell work with AfterBI?', 'AfterBI runs selling: orders, invoices and deliveries. Each month its sales export is imported into FounderBell as income and stock sold, and FounderBell delivery notes carry a DN number the warehouse receives in AfterBI.'],
  ['Can one FounderBell run a whole group?', 'Yes. One FounderBell holds the group: several companies, head offices, branches, warehouses and departments. Each role sees only its own part.'],
];

urls.push(
  page({
    route: '/',
    title: 'FounderBell: office control that works with AfterBI',
    description: 'Approvals, accounts, attendance, payroll and stock for organisations that buy, stock and sell goods. FounderBell works with AfterBI so groups see the money, the people and the stock in one place.',
    ld: [
      { '@context': 'https://schema.org', ...org },
      { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'FounderBell', applicationCategory: 'BusinessApplication', operatingSystem: 'Web, iOS, Android', url: O },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ],
    body: `<h1>Run the office in one place.</h1><p>Approvals, accounts, attendance, payroll and stock for organisations that buy, stock and sell goods. With AfterBI beside it, the whole group sees the money, the people and the stock.</p><h2>AfterBI sells. FounderBell controls.</h2><p>AfterBI runs orders, invoices and deliveries. FounderBell runs approvals, pay and stock. Monthly sales, delivery notes and counts keep them in step.</p>${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}<p><a href="/blog">Blog</a> <a href="/reports/${site.report.slug}">${esc(site.report.title)}</a></p>`,
  }),
);

urls.push(
  page({
    route: '/blog',
    title: 'The FounderBell blog: approvals, stock and people',
    description: 'Practical writing on approvals, spending ceilings, stock counts, attendance and running AfterBI and FounderBell together.',
    ld: { '@context': 'https://schema.org', '@type': 'Blog', name: 'The FounderBell blog', url: `${O}/blog`, publisher: org },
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
        { '@type': 'Person', '@id': `${O}/#founder`, name: f.name, alternateName: f.alternateName, jobTitle: f.role, image: `${O}${f.photo}`, sameAs: f.profiles, worksFor: { '@type': 'Organization', name: 'Contoric Ltd' } },
      ],
    },
    author: f.name,
    body: `<article><h1>${esc(r.title)}</h1><p>By <a href="${esc(f.profiles[1] ?? f.profiles[0])}" rel="author">${esc(f.name)}</a>, ${esc(f.role)}</p><p>${esc(r.description)}</p><h2>The cost</h2><p>Certified fraud examiners estimate organisations lose 5% of revenue to fraud each year; the 2026 study covered 2,402 cases in 143 countries and territories.</p><h2>Why it happens</h2><p>About a third of cases came from a lack of internal controls and roughly one in five from an override of existing controls.</p><h2>What helps</h2><p>Management review was linked with a 55% lower median loss.</p><h2>Stock that leaks</h2><p>Average retail shrink reached 1.6% of sales in fiscal 2022.</p></article>`,
  }),
);

const today = new Date().toISOString().slice(0, 10);
writeFileSync(
  path.join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`,
);
writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /app\nDisallow: /login\n\nSitemap: ${O}/sitemap.xml\n`);
console.log(`SEO pages: ${urls.length}, sitemap written`);
