# GetSchool

School management software for African schools.

Private. All rights reserved.

## Two modes, three addresses

| address | what it is |
| --- | --- |
| getschool.app | the website (home, features, pricing, blog, create your school) |
| app.getschool.app | School mode: sign in, then the portals |
| game.getschool.app | Game mode: the game sign in, then the game |

One Vercel project and one build serve all three (`src/lib/hosts.ts` and `vercel.json` send each page to its address). On localhost and Vercel previews everything is on one address and the game sits under `/game`.

On load, the home page and the school sign in ask once per visit: **School mode** or **Game mode** (`src/components/ModePicker.tsx`):

| mode | sign in | create account |
| --- | --- | --- |
| School | app.getschool.app/login | getschool.app/create |
| Game | game.getschool.app/login | game.getschool.app/create |

Game mode is the Entrepreneurship Academy (the Farmer journey), in `src/academy`, loaded only when the game is opened:

* `/login`, `/create`: drawn like the school sign in, in blue (`src/pages/game/GameAuthPage.tsx`)
* `/app` home, `/app/farm`, `/app/farm/play` (the farm), leaderboard, certificates, premium
* `/verify/<code>`: public certificate check
* Server: `api/academy.js`. Its nightly clean up runs inside the existing `/api/cleanup` cron.
* Its styles (`src/academy/academy.css`) only apply inside the game screens.
* Game accounts use their own sign in, so a learner and a school never share a login. Same Firebase project and the same Vercel variables; nothing new to add.
* Firestore: the game's four collections (`academy_users`, `academy_scores`, `academy_certificates`, `academy_runs`) are refused to every browser in `firestore.rules`; only the server reads and writes them. Its queries need no composite index; `firestore.indexes.json` switches indexing off for its large fields (the move log and farm data) so a long season can never hit Firestore's index limit.
* Without Firebase settings (local test) the game runs in Local mode in the browser.
* Give a learner Premium: Firestore, `academy_users`, the learner's document, set `premium` to `true`.

## Languages

The site and the app are published in English and French. English lives at
the root; French lives under `/fr`, which is a real address with its own
canonical, its own `hreflang` pair and its own entry in the sitemap — a
query string would have been one document to a crawler and would have left
the French edition competing with the English one for a single result.

Everything about it is in `src/lib/i18n/`:

| file | what it is |
| --- | --- |
| `locale.ts` | the languages, the URL prefix, `localePath` |
| `translate.ts` | `t()`, pluralisation, dates, numbers, money |
| `boot.ts` | settles the language before React mounts; `switchLang` |
| `LangContext.tsx` | `useT()` for components |
| `dictionaries/fr.ts` | the French, keyed by the English sentence |

### Adding French to a screen

The key IS the English sentence, so a screen with no translations renders
correct English rather than `pricing.cta.primary`. That is what lets French
arrive screen by screen without a flag or a broken page in between.

1. `const t = useT();` in the component.
2. Wrap each sentence: `Save` becomes `{t('Save')}`, `title="Save"` becomes
   `title={t('Save')}`.
3. Values go in braces: `t('Step {n} of {total}', { n, total })`. Never
   build a sentence by concatenation — French word order is not English
   word order, and a translator must be able to move the pieces.
4. Add the entry to `dictionaries/fr.ts`. Leave it out and the English
   shows, which is a degraded state and not a broken one.

Two identical English strings that need different French take a context:
`t('Open', { _: 'status' })`, keyed `Open||status` in the dictionary.

### Commands

```
npm run i18n:scan          # user-facing English not going through t(), public site
npm run i18n:scan -- --all # …across every screen, portal included
npm run build && npm run check:i18n   # drives both editions in a real browser
npm run sitemap            # regenerate public/sitemap.xml after adding a route
```

`check:i18n` needs a preview server on 5219 (`npx vite preview --port 5219`).

### Where it stands

The public site, the sign-in screens and the app's furniture (shells,
navigation, menus) are fully bilingual and checked. The portal screens
themselves — admin, teacher, family, owner — are still English-only; they
render correctly, they are simply not translated yet. `npm run i18n:scan --
--all` prints what is left, by file.

## Keeping the French complete

French is not one problem but four, and only two of them are visible to the
obvious tools. `npm run check:i18n-coverage` reports all of them; it must come
back clean before a release.

| Class | What it is | How it is fixed |
|---|---|---|
| **A** | `t('Save')` and the dictionary has no `Save`. | Add the entry. `npm run i18n:missing` also finds these. |
| **B** | A **catalogue** string: `tiles.ts` holds `label: 'Broadsheet'` and the rail renders `t(action.label)`. The plumbing is right and the screen is still English. | Add the entry. **No other tool can see these** — the literal never appears beside a `t(`. |
| **C** | A **raw label in a data object**: a component builds `{ label: 'On the roll' }` and something paints `{item.label}`. No `t()` at either end. | `node scripts/i18n-wrap.mjs --labels <path>`, then add the entry. |
| **D** | Plain unwrapped JSX. | `node scripts/i18n-wrap.mjs <path>`. `npm run i18n:scan` counts these, and over-counts: it is a regular expression and reads `Promise<T>` as page text. |

B and C are what left a fully translated navigation rail sitting above three
English summary cards: the code looked right, the feature worked, and the only
symptom was a word in the wrong language on somebody else's screen.

**Three things are deliberately never translated**, and the checker has an
allow-list for them:

1. **Curriculum presets** (`src/lib/curricula/`). `seedSchool` writes the class
   ladder and the subject list into Firestore, so after setup they are the
   school's own records. Translating them at display would put
   "Mathématiques" on the dashboard and "Mathematics" on the report card.
2. **Specimen records** — the names, addresses and qualifications on the
   mock-up ID card and the sample staff file. They stand in for something a
   school will type. (Specimen *placeholder text* — what to write in an empty
   box — is translated, because a reader reads it.)
3. **Proper nouns** — the product, the company, WhatsApp, the model names.

The rule behind all three: **the app's own wording changes language; a
school's data never does.**

One trap worth knowing. A sentence with a name in it must not put the slot
after a word that elides in French: `de {name}` reads "de Esther" where French
needs "d'Esther", and a template cannot know. Word those as `pour {name}`
instead. `npm run check:i18n-coverage` does not catch this; read the sentence.

## The bell

`AttentionBell` counts everything waiting for the person signed in — a register
not yet marked, notes sent back, work waiting on the head's approval, a report
card a parent has not opened — and the same counts put a dot on the button that
leads to each one. It is in-app only: a dot and a number, no pop-up, no banner,
no sound, nothing that moves the page.

Three files, and each has one job:

| File | Job |
| --- | --- |
| `src/hooks/useAttention.ts` | Works out what is waiting. Pure — it changes nothing. |
| `src/components/layout/AttentionWatch.tsx` | The only writer of the dot counts. Mounted once, by the shell. |
| `src/components/layout/AttentionBell.tsx` | The bell and its panel. |

**It must not cost a read.** Every loader in the hook passes the same `qk.*`
cache key the home screen already passes, so whichever renders first pays and
the other is served from `lib/queryCache.ts`. On a school of five thousand
pupils a second set of queries would double the reads on every sign-in for a
number already on the screen next door. `npm run check:attention-reads` holds
that claim to the source: it fails on an uncached loader, on a key the home
screen does not use, on any direct Firestore call, and on a second
`AttentionWatch` being mounted anywhere.

That last one was a bug before it was a rule. The home screen mounts two bells
— one in the coloured panel, one in the white header, hidden by CSS rather than
unmounted — and while the counting effect lived in the hook, both wrote the
counts and the first to unmount cleared them while the other stayed up with no
reason to write them again. Every dot in the app went dark. One owner, always.
