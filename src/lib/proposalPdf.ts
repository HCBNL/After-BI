/**
 * The GetSchool proposal, as a three-page A4 PDF.
 *
 * A copy of the proposals sent to Crestfort and Meadow Hall, rebuilt so the
 * owner can change the school, the address, the prices and a few sentences
 * and get the same document back. The header, the footer and the signature
 * are the images lifted from those PDFs (public/proposal/), and the typeface is
 * the same TeX Gyre Schola, so a generated proposal is indistinguishable from
 * the hand-made ones.
 *
 * ALWAYS THREE PAGES
 *
 * Every page is laid out top to bottom with the original's spacing. After
 * each page the builder checks that nothing ran into the footer; if something
 * did, it says which page and which part, and the screen asks for shorter
 * text rather than letting a fourth page appear.
 *
 * Text may carry **bold** runs, as the originals do.
 *
 * Loaded only from the Proposals screen: jsPDF and the fonts never reach any
 * other page.
 */

import type { jsPDF as JsPdf } from "jspdf";

/* ------------------------------------------------------------------ model */

export interface ProposalPlan {
  name: string;
  /** One line under the name. What kind of school this is for, not a feature. */
  tagline: string;
  price: number;
  /**
   * The price before the discount, struck through above the real one.
   *
   * Zero or missing prints nothing, which is the honest default: a struck
   * price that was never charged is the oldest trick in retail and a head
   * teacher who spots it stops believing the rest of the sheet.
   */
  was?: number;
  /** The one small line of substance on the card. The AI allowance. */
  allowance?: string;
  badge?: string;
  popular?: boolean;
  verified?: boolean;
}

export interface ProposalInput {
  reference: string;
  /** YYYY-MM-DD */
  date: string;
  addressee: string;
  schoolName: string;
  /** What the letter calls the school mid-sentence: "Crestfort". */
  shortName: string;
  address: string[];
  /** Optional words in place of "accessible on phone, tablet and computer". */
  introExtra: string;
  /** The three price cards, in order. */
  plans: [ProposalPlan, ProposalPlan, ProposalPlan];
  /** Index into `plans` of the plan the school should take (or start on). */
  primary: number;
  /** Index of the second plan, and how it is offered. */
  goLive: string;
  /** Executive summary, first paragraph. */
  summary: string;
  /**
   * Whether the plan prices are quoted per term or per session.
   *
   * The only thing that separates the two editions of this document. The
   * figures are typed in whichever unit is chosen and printed in it — this
   * never multiplies or divides anything, because a school that agreed
   * "three thousand a term" should see three thousand a term and not a
   * derived annual figure it has to check.
   */
  basis: PriceBasis;
  /** The three timeline outcomes. */
  outcomes: [string, string, string];
  /**
   * Show "Option 3: GetSchool Custom" after the three plans: a system built
   * for this school, with scope, terms and price agreed at a meeting.
   *
   * OFF, AND NOT OFFERED IN THE FORM. It used to default on. Custom is not
   * something GetSchool is selling at the moment, and a priceless third
   * option on a page whose whole job is to make the price easy to say yes to
   * invites the one question the meeting cannot answer. The code path is
   * kept rather than deleted so switching it back on is this one default.
   */
  custom?: boolean;
}

/**
 * Who the letter is addressed to when nobody has said otherwise.
 *
 * It was "The Proprietor / Principal", which is two jobs separated by a
 * slash and reads as a form that could not decide. "The Director" is one
 * person, it is the title most of these schools use for whoever signs, and
 * it is right often enough that the field is usually left alone — which is
 * the only thing a default has to achieve. It stays editable for the
 * schools that say Principal, Headmaster or Proprietress.
 */
export const DEFAULT_ADDRESSEE = "The Director";

/** Per term, or per session. See `ProposalInput.basis`. */
export type PriceBasis = "term" | "session";

/** How the unit is written mid-sentence, and on the price cards. */
export const BASIS_WORDS: Record<PriceBasis, { long: string; short: string }> =
  {
    term: { long: "per pupil, per term", short: "per pupil, a term" },
    session: { long: "per pupil, per session", short: "per pupil, a session" },
  };

export interface ProposalResult {
  doc: JsPdf;
  /** Parts that ran past the space the layout allows. Empty when it fits. */
  overflow: string[];
}

/* --------------------------------------------------------------- defaults */

export const MODULES: [string, string][] = [
  [
    "Student & Staff Records",
    "Every pupil and staff member, by class, arm and subject.",
  ],
  ["Attendance Register", "Daily register on a phone in under a minute."],
  [
    "Results & Report Cards",
    "Scores in once; broadsheets and report cards generated.",
  ],
  [
    "Parent/Guardian Portal",
    "One login per household for results, attendance and notices.",
  ],
  [
    "GetSchool AI for Teachers",
    "Drafts lesson notes, schemes of work and question papers.",
  ],
  [
    "Approvals & Administration",
    "Controlled sign-off of results, visible to management.",
  ],
];

/**
 * One to two weeks, not four.
 *
 * The four-week version described how long this takes when nobody is in a
 * hurry, and it was quietly the weakest page in the document: a head teacher
 * reading it in the middle of a term hears "not this term, then". The work
 * itself has never needed four weeks — loading records is a day, training is
 * an afternoon — so the schedule now says what is actually true, and the
 * second week is contingency rather than plan.
 *
 * Three rows rather than four, because a four-row table whose last row says
 * "Week 2" twice reads like a table that was edited rather than written.
 */
export const TIMELINE: [string, string][] = [
  ["Days 1–3", "School set up"],
  ["Days 4–5", "Staff training"],
  ["Week 2", "Go-live & support"],
];

export const DEFAULT_OUTCOMES: [string, string, string] = [
  "Classes, subjects and grading set; records loaded.",
  "Free training for management, teachers and office staff.",
  "Parents invited; school live, with dedicated support.",
];

/**
 * Short, because this is the paragraph nobody reads twice.
 *
 * It ran to five lines and spent three of them describing paper registers
 * and spreadsheets — telling a head teacher what their own week is like,
 * at the top of a letter they are skimming to find the price. The problem
 * needs naming once; what GetSchool does about it is the part worth the
 * space, and the modules table underneath says the rest.
 */
export const DEFAULT_SUMMARY =
  "Paper registers, scattered spreadsheets and hand-compiled report cards cost staff time every term and leave management without a clear view of the school. GetSchool replaces them with one workflow: **marks are entered once and report cards are produced automatically**, attendance is taken on a phone, and parents follow their children through a single login.";

/* Limits the form enforces, chosen so the layout below always has room. */
export const LIMITS = {
  reference: 32,
  addressee: 48,
  schoolName: 60,
  shortName: 28,
  addressLine: 56,
  introExtra: 110,
  goLive: 40,
  summary: 450,
  tagline: 60,
  allowance: 44,
  outcome: 58,
} as const;

/* -------------------------------------------------------------- numbers */

export function naira(amount: number): string {
  return `₦${Math.round(amount).toLocaleString("en-US")}`;
}

export function longDate(iso: string): string {
  const when = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(when.getTime())) return iso;
  return when.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** The recommendation box's default words, from the plans and the mode. */
/*
 * `defaultRecommendation` lived here.
 *
 * It wrote two paragraphs — why the recommended plan suits the school, and
 * why the other one is worth growing into — for a recommendation box that
 * named two plans. The box names one plan now, in a single sentence built
 * from the plan's own name, so there is nothing left for it to generate.
 */

/* ------------------------------------------------------------ the assets */

export async function asDataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Could not read ${url}`));
    reader.readAsDataURL(blob);
  });
}

async function asBase64(url: string): Promise<string> {
  return (await asDataUrl(url)).split(",")[1] ?? "";
}

export type ProposalAssets = {
  header: string;
  footer: string;
  signature: string;
  verified: string;
  regular: string;
  bold: string;
};
let assets: Promise<{
  header: string;
  footer: string;
  signature: string;
  verified: string;
  regular: string;
  bold: string;
}> | null = null;

export function loadAssets() {
  assets ??= Promise.all([
    asDataUrl("/proposal/header.png"),
    asDataUrl("/proposal/footer.png"),
    asDataUrl("/proposal/signature.png"),
    asDataUrl("/proposal/verified.png"),
    asBase64("/proposal/schola-regular.ttf"),
    asBase64("/proposal/schola-bold.ttf"),
  ]).then(([header, footer, signature, verified, regular, bold]) => ({
    header,
    footer,
    signature,
    verified,
    regular,
    bold,
  }));
  assets.catch(() => {
    assets = null;
  });
  return assets;
}

/* ------------------------------------------------------------ the page */

export type Rgb = [number, number, number];
export const INK: Rgb = [10, 15, 30];
export const LABEL: Rgb = [58, 63, 79];
export const MUTED: Rgb = [107, 112, 128];
export const NOTE: Rgb = [43, 48, 64];
export const SIGN: Rgb = [74, 79, 94];
export const RED: Rgb = [232, 25, 43];
export const RULE: Rgb = [214, 216, 222];
export const ROWLINE: Rgb = [201, 204, 212];
export const ZEBRA: Rgb = [244, 245, 247];
/* GetSchool Custom's colour, the same gold as the Pricing page card. */
export const GOLD: Rgb = [214, 160, 18];
export const GOLD_WASH: Rgb = [253, 248, 234];
export const CARD_LINE: Rgb = [180, 184, 195];
export const PILL_LINE: Rgb = [158, 163, 176];

export const LEFT = 57;
export const RIGHT = 538.5;
export const WIDTH = RIGHT - LEFT;
/* The footer image starts at 789; content must end clear of it. */
export const LIMIT_Y = 772;

export interface Run {
  text: string;
  bold: boolean;
}

/** "a **b** c" → runs. Unbalanced markers are treated as text. */
export function parseRuns(text: string, bold = false): Run[] {
  const parts = text.split("**");
  if (parts.length % 2 === 0)
    return [{ text: text.replace(/\*\*/g, ""), bold }];
  return parts
    .map((part, i) => ({ text: part, bold: bold !== (i % 2 === 1) }))
    .filter((r) => r.text);
}

export class Page {
  doc: JsPdf;
  overflow: string[];

  constructor(doc: JsPdf, overflow: string[]) {
    this.doc = doc;
    this.overflow = overflow;
  }

  /*
   * The originals were set by a browser, which kerns; jsPDF does not, so the
   * same words ran about 1% wider and broke lines earlier. A small negative
   * letter-spacing puts the average back where kerning had it.
   */
  spacing = 0;

  /**
   * Everything on this page, drawn this much smaller. 1 is the design size.
   *
   * WHY A PAGE CAN SHRINK
   *
   * A proposal is a fixed number of A4 pages, and what goes on them varies:
   * a long school name, a personal sentence, the optional Custom option on
   * the last page. When that overran, the builder used to refuse — the
   * screen said "Some text is too long for the page" and produced nothing,
   * which left the only remedy as deleting words the sender wanted to say.
   *
   * A typesetter faced with one line too many does not refuse the job; they
   * tighten the leading and take the type down a fraction. This is that, and
   * `fitPage` below is what decides how far to go. Applied in one place — the
   * three methods that turn a size into a measurement — so every caller
   * shrinks together and nothing has to know it is happening.
   */
  scale = 1;

  /** A design size, at the size this page is actually being drawn. */
  private s(size: number): number {
    return size * this.scale;
  }

  font(bold: boolean, size: number, color: Rgb = INK, tracking?: number) {
    const at = this.s(size);
    this.doc.setFont("Schola", bold ? "bold" : "normal");
    this.doc.setFontSize(at);
    this.doc.setTextColor(...color);
    this.spacing = tracking ?? -0.0042 * at;
    this.doc.setCharSpace(this.spacing);
  }

  width(text: string, bold: boolean, size: number, tracking?: number): number {
    const at = this.s(size);
    this.doc.setFont("Schola", bold ? "bold" : "normal");
    const spacing = tracking ?? -0.0042 * at;
    return (
      (this.doc.getStringUnitWidth(text) * at) / this.doc.internal.scaleFactor +
      spacing * text.length
    );
  }

  /** One line. `tracking` overrides the letter-spacing (the spaced capitals in dark headers). */
  text(
    text: string,
    x: number,
    y: number,
    bold: boolean,
    size: number,
    color: Rgb = INK,
    align: "left" | "right" = "left",
    tracking?: number,
  ) {
    this.font(bold, size, color, tracking);
    const left =
      align === "right" ? x - this.width(text, bold, size, tracking) : x;
    this.doc.text(text, left, y, { baseline: "top" });
  }

  /**
   * Rich text wrapped to `width`, top at `y`. Returns the y below the last
   * line. Words keep their own weight when a line breaks inside a bold run.
   */
  para(
    source: string | Run[],
    x: number,
    y: number,
    width: number,
    size: number,
    lead: number,
    color: Rgb = INK,
    baseBold = false,
    draw = true,
  ): { y: number; lines: number } {
    const runs =
      typeof source === "string" ? parseRuns(source, baseBold) : source;
    const words: Run[] = [];
    for (const run of runs) {
      const pieces = run.text.split(/(\s+)/);
      for (const piece of pieces) {
        if (!piece) continue;
        words.push({ text: /^\s+$/.test(piece) ? " " : piece, bold: run.bold });
      }
    }

    /* Group into tokens that must not break: consecutive non-space pieces. */
    const tokens: Run[][] = [];
    let current: Run[] = [];
    for (const word of words) {
      if (word.text === " ") {
        if (current.length) tokens.push(current);
        current = [];
      } else current.push(word);
    }
    if (current.length) tokens.push(current);

    const lines: Run[][][] = [];
    let line: Run[][] = [];
    let used = 0;
    const space = this.width(" ", false, size);
    const tokenWidth = (token: Run[]) =>
      token.reduce((sum, r) => sum + this.width(r.text, r.bold, size), 0);
    for (const token of tokens) {
      const w = tokenWidth(token);
      const extra = line.length ? space + w : w;
      if (line.length && used + extra > width) {
        lines.push(line);
        line = [token];
        used = w;
      } else {
        line.push(token);
        used += extra;
      }
    }
    if (line.length) lines.push(line);

    let top = y;
    /* The leading, at this page's scale. The sizes scale inside `font` and
       `width`, so scaling `lead` here is the whole of it. */
    const step = this.s(lead);

    if (!draw) return { y: y + lines.length * step, lines: lines.length };
    for (const ln of lines) {
      let cx = x;
      ln.forEach((token, i) => {
        if (i > 0) cx += space;
        for (const r of token) {
          this.font(r.bold, size, color);
          this.doc.text(r.text, cx, top, { baseline: "top" });
          cx += this.width(r.text, r.bold, size);
        }
      });
      top += step;
    }
    return { y: top, lines: lines.length };
  }

  fill(x: number, y: number, w: number, h: number, color: Rgb) {
    this.doc.setFillColor(...color);
    this.doc.rect(x, y, w, h, "F");
  }

  line(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: Rgb,
    width = 0.7,
  ) {
    this.doc.setDrawColor(...color);
    this.doc.setLineWidth(width);
    this.doc.line(x1, y1, x2, y2);
  }

  box(
    x: number,
    y: number,
    w: number,
    h: number,
    color: Rgb,
    width = 0.7,
    radius = 0,
  ) {
    this.doc.setDrawColor(...color);
    this.doc.setLineWidth(width);
    if (radius) this.doc.roundedRect(x, y, w, h, radius, radius, "S");
    else this.doc.rect(x, y, w, h, "S");
  }

  /** "1.  Executive Summary" in red, the rule under it. Returns the y after the rule. */
  heading(number: number, title: string, y: number): number {
    this.text(`${number}.`, LEFT - 0.3, y, true, 12.2, RED);
    this.text(title, LEFT + 16.5, y, true, 12.2, INK);
    this.fill(LEFT, y + 19.5, WIDTH, 0.7, INK);
    return y + 28;
  }

  /* ------------------------------------------------- making things fit */

  /**
   * One line, shrunk until it sits inside `max`.
   *
   * For the places where a single string has to live in a fixed column — a
   * table cell, a label beside a figure — and the sender has typed a longer
   * one than the design assumed. The old answer was to record an overflow
   * and refuse the whole document over a few points of width in one cell.
   *
   * It never goes below `floor` of the design size, because type small
   * enough to fit anything is type nobody can read; past that it truncates
   * with an ellipsis, which is at least honest about what happened and is
   * still a PDF the sender can send.
   */
  fitText(
    text: string,
    x: number,
    y: number,
    max: number,
    bold: boolean,
    size: number,
    color: Rgb = INK,
    align: "left" | "right" = "left",
    floor = 0.8,
  ): void {
    let at = size;
    while (at > size * floor && this.width(text, bold, at) > max) at -= 0.2;

    let shown = text;
    if (this.width(shown, bold, at) > max) {
      while (shown.length > 1 && this.width(`${shown}…`, bold, at) > max)
        shown = shown.slice(0, -1);
      shown = `${shown.trimEnd()}…`;
    }
    this.text(shown, x, y, bold, at, color, align);
  }

  /**
   * Wrapped text, shrunk until it fits within `maxLines` (and `maxY`, if given).
   *
   * Same idea as `fitText` for a paragraph: a plan's description that wraps
   * to three lines in a four-card row is a typographic problem, not a reason
   * to produce nothing. Measured without drawing, then drawn once at the
   * size that fits.
   */
  fitPara(
    source: string,
    x: number,
    y: number,
    width: number,
    size: number,
    lead: number,
    color: Rgb = INK,
    options: { maxLines?: number; maxY?: number; floor?: number } = {},
  ): { y: number; lines: number } {
    const { maxLines = Infinity, maxY = Infinity, floor = 0.78 } = options;

    let at = size;
    let leading = lead;
    for (;;) {
      const probe = this.para(
        source,
        x,
        y,
        width,
        at,
        leading,
        color,
        false,
        false,
      );
      if ((probe.lines <= maxLines && probe.y <= maxY) || at <= size * floor)
        break;
      at -= 0.2;
      leading = lead * (at / size);
    }
    return this.para(source, x, y, width, at, leading, color, false, true);
  }

  check(y: number, what: string) {
    if (y > LIMIT_Y) this.overflow.push(what);
  }
}

/* ------------------------------------------------------------ fitting */

export interface Fit {
  /** Points to add at each of the page's flexible gaps. Negative tightens. */
  gap: number;
  /** Type size multiplier, 1 being the design size. */
  scale: number;
  /** False only when even the tightest setting still overran. */
  fits: boolean;
}

/**
 * Make a page's content fit the page.
 *
 * WHAT THIS REPLACES
 *
 * A measure-once pass that only ever shared out *spare* room. If a page had
 * slack it was spread between the sections, which is why a short proposal has
 * no gap above the footer. If a page was too full, nothing happened at all:
 * the content ran past the margin, the builder recorded an overflow and the
 * screen refused to produce a PDF, telling the sender to go and delete words.
 * Turning on the optional Custom option was enough to trigger it, which made
 * a feature of the product something you could not actually use.
 *
 * So the same mechanism now works in both directions, in the order a
 * typesetter would try:
 *
 *   1. **Share out the slack.** Unchanged, and still the common case.
 *   2. **Tighten the gaps.** The space between sections closes first, down to
 *      a floor, because nobody reads a proposal and notices four points less
 *      air above a heading.
 *   3. **Take the type down.** Only if tightening was not enough, and in
 *      small steps, stopping at the first that fits rather than going
 *      straight to the smallest. The floor is 88%: below that a proposal
 *      starts to look like a document that was squeezed, which is worse than
 *      one that runs long.
 *
 * Every step is measured on a scratch document before anything is drawn, so
 * the page is laid out at a size already known to fit.
 *
 * It reports `fits: false` rather than throwing. A page that cannot be made
 * to fit even at 88% has far too much in it, and the caller still gets a PDF
 * — a slightly overrun proposal in the sender's hands beats no proposal at
 * all, and the screen can say so.
 */
export function fitPage(
  /** Lay the page out and say where it ends. Must not draw. */
  measure: (gap: number, scale: number) => number,
  options: {
    limit: number;
    gaps: number;
    maxGap?: number;
    minGap?: number;
    minScale?: number;
  },
): Fit {
  const { limit, gaps, maxGap = 38, minGap = -6, minScale = 0.88 } = options;

  const natural = measure(0, 1);
  if (natural <= limit) {
    return {
      gap: gaps ? Math.min((limit - natural) / gaps, maxGap) : 0,
      scale: 1,
      fits: true,
    };
  }

  /* Close the gaps before touching the type. */
  if (gaps) {
    const needed = (natural - limit) / gaps;
    const gap = Math.max(-needed, minGap);
    if (measure(gap, 1) <= limit) return { gap, scale: 1, fits: true };
  }

  const tightest = gaps ? minGap : 0;
  for (let scale = 0.98; scale > minScale - 1e-9; scale -= 0.02) {
    const end = measure(tightest, scale);
    if (end <= limit) {
      /* Hand back whatever the shrink overshot, so it is not needlessly tight. */
      const gap = gaps
        ? Math.min(tightest + (limit - end) / gaps, maxGap)
        : tightest;
      return { gap, scale, fits: true };
    }
  }

  return { gap: tightest, scale: minScale, fits: false };
}

/* ------------------------------------------------------------- builder */

export async function buildProposal(
  input: ProposalInput,
  /**
   * The header, footer, signature and fonts, already read.
   *
   * `loadAssets` fetches them from `/proposal/*`, which works in a browser
   * and not anywhere else — so without this the document could only ever be
   * looked at by clicking Preview. Passing them in lets a script render the
   * PDF and check the page breaks, which is how the layout is actually
   * verified rather than eyeballed.
   */
  preloaded?: ProposalAssets,
): Promise<ProposalResult> {
  const [{ jsPDF }, files] = await Promise.all([
    import("jspdf"),
    preloaded ? Promise.resolve(preloaded) : loadAssets(),
  ]);
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  doc.addFileToVFS("schola-regular.ttf", files.regular);
  doc.addFont("schola-regular.ttf", "Schola", "normal");
  doc.addFileToVFS("schola-bold.ttf", files.bold);
  doc.addFont("schola-bold.ttf", "Schola", "bold");
  doc.setProperties({
    title: `GetSchool Proposal for ${input.schoolName}`,
    author: "GetSchool Technology Ltd",
    creator: "GetSchool",
  });

  const overflow: string[] = [];
  const p = new Page(doc, overflow);
  const primary = input.plans[input.primary];
  const short = input.shortName.trim() || input.schoolName;
  /* Per term or per session — the only difference between the two editions. */
  const words = BASIS_WORDS[input.basis ?? "term"];

  const chrome = () => {
    doc.addImage(files.header, "PNG", 17.2, 25.5, 561, 57, "header", "FAST");
    doc.addImage(files.footer, "PNG", 45, 789, 504.7, 27.7, "footer", "FAST");
  };

  /*
   * THE MODULES, TWO TO A ROW.
   *
   * This was a six-row full-width table, and it was what made a two-page
   * document impossible: 170pt is too much for the foot of page one once a
   * school has three address lines, and too much for the head of page two
   * once the price cards, the schedule and the signatures are under it.
   *
   * Six short items do not need six full-width rows. Paired up they take
   * three, the name reads as the heading it always was, and the sentence
   * under it has the room it needs.
   */
  const colW = (WIDTH - 14) / 2;
  const MOD_ROW = 28;
  const MODULES_H = 25 + Math.ceil(MODULES.length / 2) * MOD_ROW;
  const drawModules = (top: number): number => {
    let at = p.heading(2, "What GetSchool Provides", top);
    MODULES.forEach(([name, what], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = LEFT + col * (colW + 14);
      const rowTop = at + row * MOD_ROW;
      p.fill(x, rowTop + 4.6, 3.4, 3.4, RED);
      p.text(name, x + 11, rowTop, true, 9.8);
      p.fitText(what, x + 11, rowTop + 13.4, colW - 11, false, 8.9, MUTED);
    });
    at += Math.ceil(MODULES.length / 2) * MOD_ROW;
    return at;
  };

  /*
   * WHO IT CHANGES THINGS FOR.
   *
   * Added because page one ended two thirds of the way down and the empty
   * third read as a document that had run out of things to say. It earns
   * the space rather than filling it: the module list above is what the
   * software has, and this is what each of the three people in the room
   * actually gets — which is the question a head teacher is holding while
   * they read the other list.
   *
   * Three columns, one sentence each, no headings beyond the role. Any
   * longer and it competes with the summary above it.
   */
  const AUDIENCES: [string, string][] = [
    ["For management", "Every class, teacher and unpaid fee in one view."],
    ["For teachers", "Marks entered once. Notes and papers drafted."],
    ["For parents", "One login for results, attendance and notices."],
  ];
  const AUD_W = (WIDTH - 24) / 3;
  const CHANGES_H = 56;
  const drawChanges = (top: number): number => {
    p.fill(LEFT, top, WIDTH, CHANGES_H - 8, ZEBRA);
    p.fill(LEFT, top, 3, CHANGES_H - 8, RED);
    AUDIENCES.forEach(([who, what], i) => {
      const x = LEFT + 16 + i * (AUD_W + 4);
      p.text(who.toUpperCase(), x, top + 10, true, 8, LABEL, "left", 0.8);
      p.para(what, x, top + 24, AUD_W - 14, 9.2, 11.6, NOTE);
    });
    return top + CHANGES_H;
  };

  /* ============================================================ page one */
  chrome();

  p.text("Our Ref:", LEFT + 0.4, 99, true, 10);
  p.text(
    input.reference,
    LEFT + 0.4 + p.width("Our Ref: ", true, 10),
    99,
    false,
    10,
  );
  const dateText = longDate(input.date);
  p.text(dateText, RIGHT - 0.5, 99, false, 10, INK, "right");
  p.text(
    "Date:",
    RIGHT - 0.5 - p.width(dateText, false, 10) - p.width(" ", false, 10),
    99,
    true,
    10,
    INK,
    "right",
  );

  let y = 127;
  p.text(input.addressee, LEFT - 0.3, y, true, 10.5);
  y += 15.3;
  for (const line of [input.schoolName, ...input.address].filter((l) =>
    l.trim(),
  )) {
    p.text(line.trim(), LEFT - 0.3, y, false, 10.5);
    y += 15.3;
  }
  y += 13.6;
  p.text("Dear Sir/Ma,", LEFT - 0.3, y, false, 10.5);
  y += 26;
  p.text(
    "Proposal for Digital School Management with GetSchool",
    LEFT - 0.3,
    y,
    true,
    15.5,
  );
  p.fill(LEFT, y + 25.5, 62.2, 3.7, RED);
  y += 43;

  /* The optional line takes the place of "accessible on phone, tablet and
     computer", as in the Meadow Hall letter. */
  const tail =
    input.introExtra
      .trim()
      .replace(/^[,\s]+/, "")
      .replace(/[.\s]+$/, "") || "accessible on phone, tablet and computer";
  const intro = `We are pleased to present this proposal to ${input.schoolName}. GetSchool brings student records, attendance, results and report cards, parent communication and teacher support into one secure platform, ${tail}.`;
  y = p.para(intro, LEFT - 0.3, y, WIDTH, 10.5, 15.1).y + 13.5;

  /* Proposal at a glance */
  /*
   * ONE RECOMMENDED PLAN, NOT TWO.
   *
   * There was a second row — "Recommended growth", or "Alternative" — that
   * named the other plan and its price. It read as hedging: the table whose
   * job is to answer "what will this cost us" gave two answers, and the
   * reader had to decide which one the sender actually meant. The three
   * cards overleaf still show every plan and every price, so nothing is
   * hidden by saying one thing here.
   */
  const glance: [string, string][] = [
    [
      "Recommended plan",
      `**${primary.name} Plan: ${naira(primary.price)} ${words.long}** (full access)`,
    ],
  ];
  /*
   * The row that used to sit here announced the one-time onboarding fee, in
   * the summary table, before the reader had reached a price. It is gone
   * with the fee itself; what is left says what the price covers rather
   * than what it does not.
   */
  glance.push(
    ["Included free", "**Setup**, **record loading** and **staff training**"],
    ["Time to go live", `**${input.goLive}** from acceptance`],
  );

  const tableTop = y;
  p.fill(LEFT + 0.7, y + 0.4, WIDTH - 1.4, 26.2, INK);
  p.text(
    "PROPOSAL AT A GLANCE",
    68.8,
    y + 7.4,
    true,
    10,
    [255, 255, 255],
    "left",
    1,
  );
  y += 26.6;
  glance.forEach(([label, value], i) => {
    const rowTop = y;
    p.text(label, 68.8, rowTop + 5.8, true, 10.5, LABEL);
    const end = p.para(
      value,
      227.5,
      rowTop + 5.8,
      RIGHT - 227.5 - 10,
      10.5,
      15.2,
    ).y;
    y = Math.max(rowTop + 25.5, end + 5.3);
    if (i < glance.length - 1) p.fill(LEFT + 0.7, y, WIDTH - 1.4, 0.7, RULE);
  });
  p.box(LEFT + 0.4, tableTop, WIDTH - 0.8, y - tableTop, INK, 0.9);
  y += 17.5;

  y = p.heading(1, "Executive Summary", y) + 1;
  for (const paragraph of input.summary
    .split(/\n\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    y = p.para(paragraph, LEFT - 0.3, y, WIDTH, 10.5, 15.4).y + 9;
  }
  const secondPara = `We recommend ${short} adopts the **${primary.name} Plan**, with setup, training and support included, and can be live within **${input.goLive}**.`;
  y = p.para(secondPara, LEFT - 0.3, y, WIDTH, 10.5, 15.1).y;

  /*
   * WHAT PAGE ONE DOES WITH THE ROOM IT HAS LEFT.
   *
   * The letter, the glance table and the summary fill about two thirds of
   * the sheet, and what was under them was nothing. Both blocks above are
   * drawn here when they fit; whichever does not fit falls through to page
   * two, which has room for either.
   *
   * Measured rather than assumed, because the room left depends on the
   * school: a third address line, a longer name in the greeting and a
   * rewritten summary together cost about 90pt, which is most of a block.
   */
  y += 12;
  const roomOnOne = LIMIT_Y - y;
  const modulesOnOne = roomOnOne >= MODULES_H + 8;
  if (modulesOnOne) y = drawModules(y) + 6;
  const changesOnOne = LIMIT_Y - y >= CHANGES_H;
  if (changesOnOne) y = drawChanges(y);

  p.check(y, "Page 1 (the address block, or the summary)");

  /* ============================================================ page two */
  doc.addPage();
  chrome();

  y = 98;
  if (!modulesOnOne) y = drawModules(y) + 14;
  if (!changesOnOne) y = drawChanges(y) + 4;

  y = p.heading(
    3,
    "Pricing Packages",
    modulesOnOne && changesOnOne ? y : y + 4,
  );
  p.para(
    `All prices are in Naira, **${words.long}**.`,
    LEFT - 0.3,
    y + 1,
    WIDTH,
    9.8,
    12,
    NOTE,
  );

  /* The three cards */
  const cardTop = y + 24;
  const gap = 12;
  const cardW = (WIDTH - gap * 2) / 3;
  /* Off unless explicitly asked for — see `ProposalInput.custom`. */
  const showCustom = input.custom === true;
  /*
   * The cards are only as tall as their longest feature list, with modest room
   * at the foot, so there is no empty band at the bottom of each card and
   * Option 3 fits on this page when it is switched on.
   */
  /*
   * A FIXED, SHORT CARD. NO FEATURE LIST.
   *
   * Each card used to carry five bullets, and the bullets were the problem
   * rather than the height: to justify three prices they had to say what
   * the cheaper plans do not get, so the document spent its pricing page
   * telling a school what it would be missing. Every plan runs the same
   * product. What differs is the price and the allowance, so that is what
   * the card shows, and the page gets 70pt back.
   */
  /*
   * THE PAGE BREATHES ONLY WHEN IT CAN AFFORD TO.
   *
   * With both blocks up on page one, page two has about 130pt spare above
   * the signatures — better spent on the cards and the schedule than left
   * as a gap. But when a long address pushes the audience strip down here,
   * that spare is already taken, and the same generous spacing drove the
   * signatures straight through the schedule.
   *
   * So the air is conditional on the strip having stayed on page one.
   * One flag, read by the schedule and by the gaps below the cards.
   *
   * NOT by the card height. Growing the card to 160 was tried and looked
   * worse than the gap it closed: the contents are sized to themselves, so
   * the extra 28pt became an empty band inside every card, below the
   * allowance line. A card is as tall as what is in it.
   */
  const roomy = modulesOnOne && changesOnOne;
  const cardH = 132;
  input.plans.forEach((plan, i) => {
    const x = LEFT + i * (cardW + gap);
    const popular = Boolean(plan.popular);
    p.box(
      x,
      cardTop,
      cardW,
      cardH,
      popular ? RED : i === 2 ? INK : CARD_LINE,
      popular ? 1.4 : 0.9,
      9,
    );
    const inner = x + 11.5;
    const innerW = cardW - 23;

    if (plan.badge) {
      const label = plan.badge.toUpperCase();
      if (popular) {
        const w = p.width(label, true, 7.2, 0.6) + 16;
        doc.setFillColor(...RED);
        doc.roundedRect(inner, cardTop + 13.5, w, 15, 7.5, 7.5, "F");
        p.text(
          label,
          inner + 8,
          cardTop + 17.6,
          true,
          7.2,
          [255, 255, 255],
          "left",
          0.6,
        );
      } else {
        const w = p.width(label, true, 7.2, 0.6) + 26;
        p.box(inner, cardTop + 12, w, 13.5, PILL_LINE, 0.8, 6.75);
        /* the little sparkle */
        doc.setFillColor(...LABEL);
        const sx = inner + 9;
        const sy = cardTop + 18.5;
        doc.triangle(sx - 2.6, sy, sx, sy - 0.6, sx, sy + 0.6, "F");
        doc.triangle(sx + 2.6, sy, sx, sy - 0.6, sx, sy + 0.6, "F");
        doc.triangle(sx, sy - 2.6, sx - 0.6, sy, sx + 0.6, sy, "F");
        doc.triangle(sx, sy + 2.6, sx - 0.6, sy, sx + 0.6, sy, "F");
        p.text(
          label,
          inner + 15,
          cardTop + 15.4,
          true,
          7.2,
          LABEL,
          "left",
          0.6,
        );
      }
    }

    const nameY = cardTop + 32;
    p.text(plan.name, inner, nameY, true, 14);
    if (plan.verified) {
      /* The scalloped verified seal, the same one the pricing page shows. */
      const size = 13;
      const sx = inner + p.width(plan.name, true, 14) + 4;
      doc.addImage(
        files.verified,
        "PNG",
        sx,
        nameY + 1,
        size,
        size,
        "verified",
        "FAST",
      );
    }
    /*
     * ONE LINE, SHRUNK TO FIT — NEVER TWO.
     *
     * Two were allowed when the card was 200pt tall and the price sat well
     * below. On the short card the second line lands exactly where the
     * struck-through old price is drawn, and "For a larger or multi-campus
     * school" printed its last word straight through ₦5,500. There is room
     * for one line; a longer caption loses type size rather than the price
     * losing legibility.
     */
    p.fitPara(plan.tagline, inner, nameY + 19, innerW, 8.8, 11.5, LABEL, {
      maxLines: 1,
    });

    /*
     * The old price, struck through, immediately above the new one — so the
     * two are read as one movement rather than as two separate figures.
     * Drawn as a rule across the text because jsPDF has no strikethrough.
     */
    const priceY = cardTop + 82;
    if (plan.was && plan.was > plan.price) {
      const wasText = naira(plan.was);
      const wasW = p.width(wasText, false, 10.5);
      p.text(wasText, inner, priceY - 15, false, 10.5, MUTED);
      p.fill(inner, priceY - 10.4, wasW, 0.8, MUTED);
    }
    const price = naira(plan.price);
    p.text(price, inner, priceY, true, 18);
    p.text(
      ` ${words.short}`,
      inner + p.width(price, true, 18),
      priceY + 8.6,
      true,
      7.8,
      MUTED,
    );

    if (plan.allowance?.trim()) {
      p.fill(inner, cardTop + 104, innerW, 0.7, ROWLINE);
      p.fill(inner + 0.7, cardTop + 115.4, 3.7, 3.7, RED);
      p.fitText(
        plan.allowance.trim(),
        inner + 11.3,
        cardTop + 112,
        innerW - 11.5,
        false,
        8.9,
      );
    }
  });

  /*
   * Under the cards: what the price includes.
   *
   * THERE IS NO ONBOARDING FEE ANY MORE. The line that used to sit here
   * announced a second charge equal to a whole term, per pupil, immediately
   * under three prices the reader had just accepted — so the number on the
   * card was never the number, and the next question was always about the
   * fee rather than the plan. Setup, loading records and training are
   * included, which is now the whole of what this line says.
   */
  let boxTop =
    p.para(
      "Setup, loading your records and staff training are included. No joining fee, and no charge for support.",
      LEFT - 0.3,
      cardTop + cardH + 16,
      WIDTH,
      9.8,
      13.8,
      NOTE,
    ).y + 12;
  if (showCustom) {
    const top = boxTop - 4;
    const text = `A system built for ${short} alone: your own software under your own name, designed around how the school runs, built and set up by our team, with training and ongoing support. Scope, terms and pricing are agreed with you at a meeting.`;
    const end = p.para(
      text,
      LEFT + 14,
      top + 27,
      WIDTH - 26,
      9.8,
      13.8,
      INK,
      false,
      false,
    ).y;
    const h = end - top + 9;
    p.fill(LEFT, top, WIDTH, h, GOLD_WASH);
    p.fill(LEFT, top, 3, h, GOLD);
    p.text(
      "OPTION 3 · GETSCHOOL CUSTOM",
      LEFT + 14,
      top + 10,
      true,
      9.2,
      GOLD,
      "left",
      0.8,
    );
    p.para(text, LEFT + 14, top + 27, WIDTH - 26, 9.8, 13.8, NOTE);
    boxTop = top + h + 18;
  }
  p.check(boxTop - 9, "Page 2 (price cards)");

  /*
   * SECTIONS 4 AND 5 ARE GONE.
   *
   * They were "Onboarding Fee & Investment" — a seven-column table working
   * a roll of pupils up into a figure in the millions — and "An Income
   * Opportunity for the School", which did the same arithmetic again from
   * the other end to show what the school could keep.
   *
   * Both were removed for the same reason. A proposal that prints a
   * school's own roll back at it and multiplies it out is doing the
   * reader's sums in public, and the number it arrives at is the largest
   * one on the page — so the document's loudest figure stopped being the
   * price and became the bill. The three cards say what a pupil costs. A
   * head teacher can multiply by their own roll, knows it better than we
   * do, and does not need to be shown the total to be persuaded by it.
   *
   * Going with them: the `pupils` and `ictFee` inputs, which nothing else
   * read, and the last trace of the onboarding fee.
   */
  y = p.heading(4, "What We Do for You, Free of Charge", boxTop);
  const tcols = [57, 129, 258.7, 538.5];
  const headRow = roomy ? 24 : 22;
  const schedRow = roomy ? 26 : 21.6;
  const cellY = roomy ? 7.4 : 5.2;
  p.fill(LEFT, y, WIDTH, headRow, INK);
  ["Timeline", "Activity", "Outcome"].forEach((h, i) =>
    p.text(
      h,
      tcols[i] + 8.2,
      y + headRow / 2 - 4.5,
      true,
      9.5,
      [255, 255, 255],
    ),
  );
  y += headRow;
  TIMELINE.forEach(([week, activity], i) => {
    if (i % 2 === 1) p.fill(LEFT, y, WIDTH, schedRow, ZEBRA);
    p.text(week, 65.2, y + cellY, true, 10);
    p.text(activity, tcols[1] + 8.2, y + cellY, false, 10);
    const outcome = input.outcomes[i] || DEFAULT_OUTCOMES[i];
    /* Shrunk to the column rather than reported — see `fitText`. */
    p.fitText(
      outcome,
      tcols[2] + 8.2,
      y + 5.2,
      tcols[3] - tcols[2] - 14,
      false,
      10,
    );
    y += 21.6;
    p.fill(LEFT, y - 0.35, WIDTH, 0.7, ROWLINE);
  });
  y += roomy ? 18 : 10;

  y = p.heading(5, "Next Step", y);
  y = p.para(
    `We propose a **30-minute demonstration** at ${short}, using your own classes and report card format. We look forward to working with you.`,
    LEFT - 0.3,
    y,
    WIDTH,
    10.5,
    15.1,
  ).y;

  /* Sign-off: anchored to the foot of the page so it never moves. */
  /*
   * Pinned near the foot, as a letter is.
   *
   * It was briefly allowed to float up behind the text once two sections
   * were removed, on the theory that a gap above a signature reads as a
   * page that lost something. That was the wrong gap to close: it moved
   * the block to the middle and left the void underneath instead, which is
   * worse, because the eye reads the empty half as the end of the document
   * and the footer as orphaned. A letter signs off at the bottom. The
   * floor is where the block clears the footer exactly.
   */
  /*
   * Never below the point where the block would meet the footer. The floor
   * of 620 is where it sits on a normal page; the ceiling is arithmetic —
   * the block is 112pt tall and the page stops at LIMIT_Y — and without it
   * a long school name in the Next Step sentence pushed the signatures
   * through the bottom of the sheet.
   */
  const textEnd = y;
  const signTop = Math.min(Math.max(y + 34, 620), LIMIT_Y - 112);
  p.text("Yours faithfully,", 57.4, signTop, false, 10.5);
  p.text("For: GetSchool Technology Ltd", 57.4, signTop + 16, true, 10.5);
  p.text("Accepted on behalf of", 298.4, signTop, false, 10.5);
  p.para(`**${input.schoolName}**`, 298.4, signTop + 16, 238, 10.5, 13.5);
  doc.addImage(
    files.signature,
    "PNG",
    70.4,
    signTop + 36,
    92.5,
    44.9,
    "signature",
    "FAST",
  );
  p.fill(57.7, signTop + 81, 200.2, 0.7, INK);
  p.fill(298.5, signTop + 81, 200.2, 0.7, INK);
  p.text("Collins C. Nwobodo", 57.4, signTop + 86, true, 10);
  p.text("CEO & Founder", 57.4, signTop + 101.2, false, 9, SIGN);
  p.text("Name:", 298.4, signTop + 86, true, 10);
  p.text("Signature & Date", 298.4, signTop + 101.2, false, 9, SIGN);
  /*
   * Two things can go wrong, and the clamp above silently fixed the wrong
   * one: pinned to its ceiling, the block simply printed over the schedule
   * and nothing was reported, because its own foot still landed inside the
   * page. So the collision is what is checked — whether the text above ran
   * past where the signatures had to start — not just where they ended.
   */
  if (signTop < textEnd + 16)
    overflow.push("Page 2 (the schedule and the signatures collide)");
  p.check(signTop + 112, "Page 2 (too much above the signatures)");

  return { doc, overflow: [...new Set(overflow)] };
}

export function proposalFilename(schoolName: string): string {
  const bit = schoolName.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "");
  return `GetSchool_Proposal_for_${bit || "School"}.pdf`;
}
