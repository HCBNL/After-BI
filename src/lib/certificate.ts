/**
 * The certificate studio's engine: draws an A4 portrait certificate on a
 * canvas (1240 × 1754, 150 dpi) and exports it as PNG or PDF.
 *
 * The look comes from the certificate engine Collins supplied: a contour
 * "terrain" border, a flowing wordmark of the institution's name across the
 * paper, the crest on top, gothic and script type, and two signatures. Three
 * patterns are built on it:
 *
 *   undergraduate   Bachelor's degrees (BA, BSc, BEd, BEng, LLB…) with a class
 *   masters         Master's degrees (MA, MSc, MBA, MEd…) with an award
 *   certification   a plain certificate (completion, achievement, participation…)
 *
 * The institution's profile (name, place, crest, signatures, signatories) is
 * saved for the owner in `ownerStudio/certificates`. Pictures are scaled down
 * and stored inline, so nothing goes to Cloudinary and the document stays small.
 */

export const W = 1240;
export const H = 1754;

export const CERT_FONTS = ['UnifrakturMaguntia', 'UnifrakturCook'] as const;
export type CertFont = (typeof CERT_FONTS)[number];

/* Old English: Maguntia for the running text, Cook (bold) for what is filled in. */
const FONT_FILES: Record<CertFont, string> = {
  UnifrakturMaguntia: 'unifrakturmaguntia-latin-400-normal',
  UnifrakturCook: 'unifrakturcook-latin-700-normal',
};

const loaded = new Map<CertFont, Promise<void>>();

/** Loads a certificate face once, from /public/certificate/fonts. */
export function loadCertFont(font: CertFont): Promise<void> {
  let job = loaded.get(font);
  if (!job) {
    const face = new FontFace(`cert-${font}`, `url(/certificate/fonts/${FONT_FILES[font]}.woff2)`);
    job = face.load().then((f) => {
      document.fonts.add(f);
    });
    loaded.set(font, job);
  }
  return job;
}

/* ---------------------------------------------------------------- the data */

export type CertKind = 'undergraduate' | 'masters' | 'certification';

export interface Signatory {
  name: string;
  role: string;
  /** A small PNG data URL, or empty. */
  image: string;
}

/** What is saved: the institution, its crest and who signs. */
export interface CertProfile {
  institution: string;
  place: string;
  logo: string;
  left: Signatory;
  right: Signatory;
}

export const EMPTY_PROFILE: CertProfile = {
  institution: 'GetSchool Academy',
  place: 'Lagos',
  logo: '',
  left: { name: '', role: 'Vice-Chancellor', image: '' },
  right: { name: '', role: 'Registrar', image: '' },
};

export interface CertStyle {
  paper: string;
  ink: string;
  /** The guilloche border. */
  line: string;
  /** The institution's name repeated behind the text. */
  wmColour: string;
  wmOpacity: number;
  seed: number;
}

/** One certificate: what is printed for one person. */
export interface CertDetails {
  kind: CertKind;
  title: string;
  recipient: string;
  /** Undergraduate and masters: the degree, e.g. "Bachelor of Science". */
  degree: string;
  /** The course, programme or subject. */
  course: string;
  /** Undergraduate: the class. Masters: the award. Certification: the kind of programme. */
  standing: string;
  /** ISO date, yyyy-mm-dd. */
  date: string;
  /** When set, printed instead of the standard paragraph. */
  bodyOverride: string;
}

export interface CertPattern {
  kind: CertKind;
  label: string;
  titles: string[];
  degrees: string[];
  standings: string[];
  standingLabel: string;
  defaultRoles: [string, string];
  style: CertStyle;
  sample: Omit<CertDetails, 'kind' | 'bodyOverride' | 'date'>;
}

export const PATTERNS: Record<CertKind, CertPattern> = {
  undergraduate: {
    kind: 'undergraduate',
    label: 'Undergraduate (BA, BSc)',
    titles: [],
    degrees: [
      'Bachelor of Science',
      'Bachelor of Arts',
      'Bachelor of Education',
      'Bachelor of Engineering',
      'Bachelor of Technology',
      'Bachelor of Laws',
      'Bachelor of Agriculture',
    ],
    standings: [
      'First Class Honours',
      'Second Class Honours (Upper Division)',
      'Second Class Honours (Lower Division)',
      'Third Class Honours',
      'Pass',
    ],
    standingLabel: 'Class of degree',
    defaultRoles: ['Vice-Chancellor', 'Registrar'],
    style: { paper: '#efe9dc', ink: '#121212', line: '#9c2f43', wmColour: '#6f6a62', wmOpacity: 0.2, seed: 7 },
    sample: {
      title: '',
      recipient: 'Nwobodo, Chukwueloka Collins',
      degree: 'Bachelor of Science',
      course: 'Pure and Industrial Chemistry',
      standing: 'Second Class Honours (Lower Division)',
    },
  },
  masters: {
    kind: 'masters',
    label: 'Masters (MA, MSc, MBA)',
    titles: [],
    degrees: [
      'Master of Science',
      'Master of Arts',
      'Master of Business Administration',
      'Master of Education',
      'Master of Engineering',
      'Master of Laws',
      'Master of Public Health',
    ],
    standings: ['Distinction', 'Merit', 'Credit', '(no award)'],
    standingLabel: 'Award',
    defaultRoles: ['Vice-Chancellor', 'Registrar'],
    style: { paper: '#eee9df', ink: '#121212', line: '#1f2f5c', wmColour: '#6c6a66', wmOpacity: 0.19, seed: 23 },
    sample: {
      title: '',
      recipient: 'Mensah, Kwame Kofi',
      degree: 'Master of Science',
      course: 'Data Analytics',
      standing: 'Distinction',
    },
  },
  certification: {
    kind: 'certification',
    label: 'Certification',
    titles: [
      'Certificate of Completion',
      'Certificate of Achievement',
      'Certificate of Participation',
      'Certificate of Excellence',
      'Certificate of Merit',
    ],
    degrees: [],
    standings: ['course', 'programme', 'training', 'workshop', 'examination'],
    standingLabel: 'Kind of programme',
    defaultRoles: ['Director', 'Programme Coordinator'],
    style: { paper: '#efebe2', ink: '#121212', line: '#1d5e4a', wmColour: '#6b6f66', wmOpacity: 0.18, seed: 41 },
    sample: {
      title: 'Certificate of Completion',
      recipient: 'Diallo, Fatou Aminata',
      degree: '',
      course: 'Digital Skills for Teachers',
      standing: 'programme',
    },
  },
};

/* ------------------------------------------------------------ date in words */

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const ORD: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function words(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '');
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${words(n % 100)}` : ''}`;
  const rest = n % 1000;
  return `${words(Math.floor(n / 1000))} thousand${rest ? (rest < 100 ? ` and ${words(rest)}` : ` ${words(rest)}`) : ''}`;
}

function ordinal(n: number): string {
  const w = words(n);
  const parts = w.split('-');
  const last = parts.pop() as string;
  const o = ORD[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`);
  return [...parts, o].join('-');
}

const title = (s: string) => s.replace(/(^|[\s-])([a-z]+)/g, (_, a: string, w: string) => a + (w === 'and' ? w : w[0].toUpperCase() + w.slice(1)));

/* The certificate writes a hyphen as "~", as on the printed originals. */
const swung = (s: string) => s.replace(/-/g, '~');

/** "Twenty~First" */
export function dayInWords(iso: string): string {
  const d = Number(iso.split('-')[2]);
  return d ? swung(title(ordinal(d))) : '';
}

/** "December, Two Thousand and Twenty~Three" */
export function monthYearInWords(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  return y && m ? `${MONTHS[m - 1]}, ${swung(title(words(y)))}` : '';
}

/* ------------------------------------------------------------- the wording */

/** The paragraph after the name. Everything after it is filled in on its own lines. */
export function composeBody(d: CertDetails): string {
  if (d.kind === 'undergraduate')
    return 'having satisfactorily completed an approved course of study\nand met other prescribed requirements, has, by the authority\nof the Senate, been admitted to the Degree of';
  if (d.kind === 'masters')
    return 'having satisfactorily completed an approved programme of postgraduate\nstudy and met other prescribed requirements, has, by the authority\nof the Senate, been admitted to the Degree of';
  return `having satisfactorily completed an approved ${d.standing || 'programme'}\nof study and met other prescribed requirements,\nis awarded this certificate in`;
}

/* ---------------------------------------------------------------- drawing */

function rng(seed: number) {
  let x = (seed * 2654435761) >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 100000) / 100000;
  };
}

/* ------------------------------------------------ the contour border (certification) */

function noise(seed: number) {
  const h = (i: number, j: number) => {
    let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = sm(x - i),
      v = sm(y - j);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
}

/* The original engine's terrain border: outer padding, band width, line spacing, scale, weight. */
const C_OUT = 48,
  C_BAND = 95,
  C_STEP = 11,
  C_SCALE = 300,
  C_LW = 1.3;

function contours(g: CanvasRenderingContext2D, seed: number, colour: string) {
  const n = noise(seed),
    cs = 4,
    nx = Math.ceil(W / cs) + 1,
    ny = Math.ceil(H / cs) + 1,
    F = new Float32Array(nx * ny),
    RL = 520,
    xo = C_OUT,
    xi = C_OUT + C_BAND;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = i * cs,
        y = j * cs;
      F[j * nx + i] = (RL * (n(x / C_SCALE, y / C_SCALE) + 0.5 * n((2 * x) / C_SCALE + 9, (2 * y) / C_SCALE) + 0.25 * n((4 * x) / C_SCALE, (4 * y) / C_SCALE + 7))) / 1.75;
    }
  const pN = new Path2D(),
    pT = new Path2D();
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const X = i * cs,
        Y = j * cs,
        mx = X + cs / 2,
        my = Y + cs / 2;
      const outside = !(mx >= xo - cs && mx <= W - xo + cs && my >= xo - cs && my <= H - xo + cs);
      const middle = mx > xi + cs && mx < W - xi - cs && my > xi + cs && my < H - xi - cs;
      if (outside || middle) continue;
      const a = F[j * nx + i],
        b = F[j * nx + i + 1],
        c = F[(j + 1) * nx + i + 1],
        d = F[(j + 1) * nx + i],
        lo = Math.min(a, b, c, d),
        hi = Math.max(a, b, c, d);
      for (let m = Math.ceil(lo / C_STEP); m <= Math.floor(hi / C_STEP); m++) {
        const lv = m * C_STEP,
          P: number[] = [];
        const e = (p: number, q: number, x1: number, y1: number, x2: number, y2: number) => {
          if (p < lv !== q < lv) {
            const t = (lv - p) / (q - p);
            P.push(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
          }
        };
        e(a, b, X, Y, X + cs, Y);
        e(b, c, X + cs, Y, X + cs, Y + cs);
        e(d, c, X, Y + cs, X + cs, Y + cs);
        e(a, d, X, Y, X, Y + cs);
        const path = m % 5 === 0 ? pT : pN;
        const seg = (i1: number, i2: number) => {
          path.moveTo(P[i1], P[i1 + 1]);
          path.lineTo(P[i2], P[i2 + 1]);
        };
        if (P.length === 4) seg(0, 2);
        else if (P.length === 8) {
          seg(0, 6);
          seg(2, 4);
        }
      }
    }
  g.save();
  const ring = new Path2D();
  ring.rect(xo, xo, W - 2 * xo, H - 2 * xo);
  ring.rect(xi, xi, W - 2 * xi, H - 2 * xi);
  g.clip(ring, 'evenodd');
  g.strokeStyle = colour;
  g.lineCap = 'round';
  g.lineWidth = C_LW;
  g.stroke(pN);
  g.lineWidth = C_LW * 2;
  g.stroke(pT);
  g.restore();
  g.strokeStyle = colour;
  g.lineWidth = C_LW * 1.6;
  g.strokeRect(xo, xo, W - 2 * xo, H - 2 * xo);
  g.strokeRect(xi, xi, W - 2 * xi, H - 2 * xi);
}

/* --------------------------------------------- the guilloche border (degrees) */

/* The frame: an outer rule, a guilloche band of woven waves, an inner rule. */
const OUT = 30,
  BAND = 46,
  IN = OUT + BAND;

function guilloche(g: CanvasRenderingContext2D, colour: string, seed: number) {
  const r = rng(seed);
  const lambda = 26 + Math.round(r() * 14),
    lambda2 = lambda * 2 + Math.round(r() * 10),
    phase = r() * Math.PI * 2;
  g.save();
  const ring = new Path2D();
  ring.rect(OUT, OUT, W - 2 * OUT, H - 2 * OUT);
  ring.rect(IN, IN, W - 2 * IN, H - 2 * IN);
  g.clip(ring, 'evenodd');
  g.fillStyle = colour;
  g.globalAlpha = 0.07;
  g.fill(ring, 'evenodd');
  g.globalAlpha = 1;
  g.strokeStyle = colour;
  g.lineWidth = 1.1;
  const side = (length: number, at: (t: number, off: number) => [number, number]) => {
    for (const [amp, lam, n, alpha] of [
      [BAND * 0.42, lambda, 6, 0.85],
      [BAND * 0.36, lambda2, 4, 0.55],
    ] as const) {
      g.globalAlpha = alpha;
      for (let k = 0; k < n; k++) {
        g.beginPath();
        for (let t = -10; t <= length + 10; t += 2) {
          const off = amp * Math.sin((2 * Math.PI * t) / lam + phase + (k * 2 * Math.PI) / n);
          const [x, y] = at(t, off);
          if (t === -10) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  };
  const mid = OUT + BAND / 2;
  side(W, (t, o) => [t, mid + o]);
  side(W, (t, o) => [t, H - mid + o]);
  side(H, (t, o) => [mid + o, t]);
  side(H, (t, o) => [W - mid + o, t]);
  g.restore();
  g.strokeStyle = colour;
  g.lineWidth = 2.4;
  g.strokeRect(OUT, OUT, W - 2 * OUT, H - 2 * OUT);
  g.lineWidth = 2;
  g.strokeRect(IN, IN, W - 2 * IN, H - 2 * IN);
  g.lineWidth = 0.8;
  g.strokeRect(IN + 7, IN + 7, W - 2 * IN - 14, H - 2 * IN - 14);
}

/* The institution's name in capitals, run together row after row, gently waving. */
function watermark(g: CanvasRenderingContext2D, name: string, colour: string, opacity: number, inner: number) {
  const unit = (name || ' ').toUpperCase();
  g.save();
  g.beginPath();
  g.rect(inner + 8, inner + 8, W - 2 * inner - 16, H - 2 * inner - 16);
  g.clip();
  g.font = '600 21px Arial, "Helvetica Neue", Helvetica, sans-serif';
  g.fillStyle = colour;
  g.globalAlpha = opacity;
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  const uw = Math.max(40, g.measureText(unit).width),
    lh = 24;
  for (let row = 0, y = inner + 20; y < H - inner + lh; row++, y += lh) {
    for (let x = inner - ((row * 37) % uw); x < W - inner; x += uw) {
      g.fillText(unit, x, y + 3 * Math.sin(x / 140 + row * 0.55));
    }
  }
  g.restore();
}

const OE = (size: number) => `${size}px "cert-UnifrakturMaguntia"`;
const OEB = (size: number) => `700 ${size}px "cert-UnifrakturCook"`;

/** Text at a size that fits `max` px, returning the size used. */
function fit(g: CanvasRenderingContext2D, text: string, font: (n: number) => string, size: number, max: number): number {
  g.font = font(size);
  const w = g.measureText(text).width;
  const z = w > max ? Math.floor((size * max) / w) : size;
  g.font = font(z);
  return z;
}

function rule(g: CanvasRenderingContext2D, x1: number, x2: number, y: number, ink: string) {
  g.fillStyle = ink;
  g.globalAlpha = 0.85;
  g.fillRect(x1, y, x2 - x1, 1.6);
  g.globalAlpha = 1;
}

function picture(g: CanvasRenderingContext2D, im: HTMLImageElement | null, cx: number, bottom: number, mw: number, mh: number) {
  if (!im || !im.width) return;
  const r = Math.min(mw / im.width, mh / im.height);
  g.drawImage(im, cx - (im.width * r) / 2, bottom - im.height * r, im.width * r, im.height * r);
}

export interface CertImages {
  logo: HTMLImageElement | null;
  left: HTMLImageElement | null;
  right: HTMLImageElement | null;
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

/** Splits "Bachelor of Science" into "Bachelor of" and "Science". */
function splitDegree(degree: string): [string, string] {
  const i = degree.indexOf(' of ');
  return i > 0 ? [degree.slice(0, i + 3), degree.slice(i + 4)] : ['', degree];
}

/**
 * Draws the whole certificate onto `canvas` (W × H), in the arrangement of a
 * classic Nigerian degree certificate: crest, the institution in bold
 * capitals, then Old English throughout, with what is filled in set in bold
 * on ruled lines.
 */
export async function drawCertificate(canvas: HTMLCanvasElement, style: CertStyle, details: CertDetails, profile: CertProfile, images: CertImages, isStale: () => boolean = () => false) {
  await Promise.all([
    ...CERT_FONTS.map(loadCertFont),
    document.fonts.load('800 50px "Plus Jakarta Sans"').catch(() => undefined),
  ]);
  if (isStale()) return;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D & { letterSpacing: string };
  const ink = style.ink;
  /* Every line keeps to the same measure, well inside either border. */
  const L = 196; // left edge of the labelled lines ("in", "with", "Given at")
  const R = W - 196; // right edge of everything
  const contour = details.kind === 'certification';

  g.fillStyle = style.paper;
  g.fillRect(0, 0, W, H);
  watermark(g, profile.institution, style.wmColour, style.wmOpacity, contour ? C_OUT + C_BAND : IN);
  if (contour) contours(g, style.seed, style.line);
  else guilloche(g, style.line, style.seed);

  g.textBaseline = 'alphabetic';
  g.fillStyle = ink;

  /* Crest, then the institution in bold capitals. */
  picture(g, images.logo, W / 2, 392, contour ? 220 : 290, contour ? 220 : 290);
  g.textAlign = 'center';
  g.letterSpacing = '1px';
  g.font = '800 50px "Plus Jakarta Sans", Arial, sans-serif';
  const inst = profile.institution.toUpperCase();
  const iw = g.measureText(inst).width;
  if (iw > R - L) g.font = `800 ${Math.floor((50 * (R - L)) / iw)}px "Plus Jakarta Sans", Arial, sans-serif`;
  g.fillText(inst, W / 2, 484);
  g.letterSpacing = '0px';

  /* A certification carries its title; a degree certificate does not. */
  let y = 0;
  if (details.kind === 'certification' && details.title.trim()) {
    fit(g, details.title, OEB, 62, R - L);
    g.fillText(details.title, W / 2, 572);
    y = 62;
  }

  g.font = OE(48);
  g.fillText('This is to certify that', W / 2, 578 + y);

  /* The name, bold, on its rule. */
  fit(g, details.recipient, OEB, 60, R - L - 40);
  const nw = g.measureText(details.recipient).width;
  g.fillText(details.recipient, W / 2, 712 + y);
  const half = Math.min(Math.max(nw / 2 + 50, 330), (R - L) / 2);
  rule(g, W / 2 - half, W / 2 + half, 728 + y, ink);

  /* The paragraph, centred, wrapped to the same measure as the original. */
  /*
   * Line breaks are kept as typed. The text shrinks a little (never below
   * 34px) so each typed line stays one line; only then does a line wrap.
   */
  const para = (details.bodyOverride.trim() || composeBody(details)).replace(/[ \t]+/g, ' ');
  const pieces = para.split(/\n+/).map((piece) => piece.trim()).filter(Boolean);
  const measure = W - 2 * (contour ? C_OUT + C_BAND : IN) - 90;
  let ps = 43;
  for (; ps > 34; ps -= 1) {
    g.font = OE(ps);
    if (pieces.every((piece) => g.measureText(piece).width <= measure)) break;
  }
  g.font = OE(ps);
  const lines: string[] = [];
  for (const piece of pieces) {
    let ln = '';
    for (const word of piece.split(' ')) {
      const tt = ln ? `${ln} ${word}` : word;
      if (g.measureText(tt).width > measure && ln) {
        lines.push(ln);
        ln = word;
      } else ln = tt;
    }
    if (ln) lines.push(ln);
  }
  let py = 790 + y;
  for (const l of lines) {
    g.fillText(l, W / 2, py);
    py += 60;
  }
  y = py - 790 - 180; // how far the paragraph ran past its three lines

  if (details.kind === 'certification') {
    /* The course, bold and centred on its rule, as the degree is. */
    fit(g, details.course, OEB, 58, R - L - 100);
    const cw = g.measureText(details.course).width;
    g.fillText(details.course, W / 2, 1020 + y);
    rule(g, W / 2 - cw / 2 - 50, W / 2 + cw / 2 + 50, 1036 + y, ink);
    y -= 70;
  } else {
    /* "Bachelor of" then the subject in bold, set right of centre. */
    const [lead, main] = splitDegree(details.degree);
    g.font = OE(44);
    const lw = lead ? g.measureText(`${lead} `).width : 0;
    fit(g, main, OEB, 58, 640);
    const mw = g.measureText(main).width;
    const startX = Math.min(Math.max(L, W * 0.6 - (lw + mw) / 2), R - lw - mw);
    g.textAlign = 'left';
    g.font = OE(44);
    if (lead) g.fillText(`${lead} `, startX, 1012 + y);
    fit(g, main, OEB, 58, 640);
    g.fillText(main, startX + lw, 1012 + y);

    /* in … */
    g.font = OE(40);
    g.fillText('in', L, 1094 + y);
    fit(g, details.course, OEB, 52, R - L - 80);
    g.fillText(details.course, L + 52, 1092 + y);
    rule(g, L + 42, R, 1106 + y, ink);

    /* with … (a master's degree with no award skips the line) */
    const standing = details.standing === '(no award)' ? '' : details.standing;
    if (standing) {
      g.font = OE(40);
      g.fillText('with', L, 1168 + y);
      fit(g, standing, OEB, 52, R - L - 110);
      g.fillText(standing, L + 92, 1166 + y);
      rule(g, L + 82, R, 1180 + y, ink);
    } else y -= 74;
  }

  /* Given at …, this [day] day of : shrunk together if the place is long. */
  const given = `Given at ${profile.place.trim() || '…'} this`;
  const day = dayInWords(details.date);
  let gs = 44;
  let gw = 0,
    dw = 0,
    ow = 0,
    slot = 0;
  for (; gs > 24; gs -= 2) {
    g.font = OE(gs);
    gw = g.measureText(`${given} `).width;
    ow = g.measureText(' day of').width;
    g.font = OEB(gs + 10);
    dw = g.measureText(day).width;
    slot = Math.max(dw + 40, 200);
    if (L + gw + slot + ow <= R) break;
  }
  g.textAlign = 'left';
  g.font = OE(gs);
  g.fillText(given, L, 1244 + y);
  const sx = L + gw;
  g.font = OEB(gs + 10);
  g.textAlign = 'center';
  g.fillText(day, sx + slot / 2, 1242 + y);
  rule(g, sx, sx + slot, 1256 + y, ink);
  g.textAlign = 'left';
  g.font = OE(gs);
  g.fillText(' day of', sx + slot, 1244 + y);

  /* December, Two Thousand and Twenty~Three */
  const my = monthYearInWords(details.date);
  fit(g, my, OEB, 60, R - L - 60);
  const mw2 = g.measureText(my).width;
  g.textAlign = 'center';
  g.fillText(my, W / 2, 1346 + y);
  rule(g, W / 2 - mw2 / 2 - 30, W / 2 + mw2 / 2 + 30, 1362 + y, ink);

  /* The two signatures: picture on the rule, role in italic capitals below. */
  const sides: [Signatory, HTMLImageElement | null, number][] = [
    [profile.left, images.left, W * 0.27],
    [profile.right, images.right, W * 0.73],
  ];
  /* Inside the contour border the signatures sit higher, clear of its band. */
  const sigY = contour ? 1478 : 1572;
  for (const [who, im, x] of sides) {
    picture(g, im, x, sigY - 6, contour ? 290 : 330, 130);
    const reach = contour ? 150 : 185;
    rule(g, x - reach, x + reach, sigY, ink);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.font = 'italic 600 31px "Times New Roman", Times, Georgia, serif';
    g.letterSpacing = '1px';
    g.fillText(who.role.toUpperCase(), x, sigY + 46);
    g.letterSpacing = '0px';
    if (who.name.trim()) {
      g.font = 'italic 26px "Times New Roman", Times, Georgia, serif';
      g.globalAlpha = 0.85;
      g.fillText(who.name, x, sigY + 82);
      g.globalAlpha = 1;
    }
  }
}

/* ------------------------------------------------------------- exporting */

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function exportPng(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((b) => b && download(b, `${name}.png`), 'image/png');
}

/** A one page A4 PDF holding the certificate as a JPEG. No library needed. */
export async function exportPdf(canvas: HTMLCanvasElement, name: string) {
  const jpeg = new Uint8Array(await (await fetch(canvas.toDataURL('image/jpeg', 0.95))).arrayBuffer());
  const E = (s: string) => new TextEncoder().encode(s);
  const parts: Uint8Array[] = [];
  const at: number[] = [];
  let off = 0;
  const add = (b: Uint8Array) => {
    parts.push(b);
    off += b.length;
  };
  const obj = (n: number, s: string) => {
    at[n] = off;
    add(E(s));
  };
  add(E('%PDF-1.4\n'));
  obj(1, '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n');
  obj(2, '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n');
  obj(3, '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</XObject<</I 5 0 R>>>>>>endobj\n');
  const cs = 'q 595 0 0 842 0 0 cm /I Do Q';
  obj(4, `4 0 obj<</Length ${cs.length}>>stream\n${cs}\nendstream endobj\n`);
  at[5] = off;
  add(E(`5 0 obj<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>stream\n`));
  add(jpeg);
  add(E('\nendstream endobj\n'));
  const xref = off;
  let x = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i < 6; i++) x += `${String(at[i]).padStart(10, '0')} 00000 n \n`;
  add(E(`${x}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`));
  download(new Blob(parts as BlobPart[], { type: 'application/pdf' }), `${name}.pdf`);
}

/** Scales a picked file down to a PNG data URL no wider or taller than `max`. */
export async function shrinkPicture(file: File, max = 520): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const im = await loadImage(url);
    if (!im) throw new Error('That file is not a picture.');
    const r = Math.min(1, max / Math.max(im.width, im.height));
    const c = document.createElement('canvas');
    c.width = Math.round(im.width * r);
    c.height = Math.round(im.height * r);
    (c.getContext('2d') as CanvasRenderingContext2D).drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ------------------------------------------------------------ the profile */

async function store() {
  const [firestore, { requireDb }] = await Promise.all([import('firebase/firestore'), import('./firebase')]);
  return { ...firestore, database: requireDb() };
}

const DOC = ['ownerStudio', 'certificates'] as const;

export async function getCertProfile(): Promise<CertProfile> {
  const { getDoc, doc, database } = await store();
  const snap = await getDoc(doc(database, ...DOC));
  const data = (snap.exists() ? snap.data() : {}) as Partial<CertProfile>;
  return {
    ...EMPTY_PROFILE,
    ...data,
    left: { ...EMPTY_PROFILE.left, ...(data.left ?? {}) },
    right: { ...EMPTY_PROFILE.right, ...(data.right ?? {}) },
  };
}

export async function saveCertProfile(profile: CertProfile): Promise<void> {
  const { setDoc, doc, serverTimestamp, database } = await store();
  await setDoc(doc(database, ...DOC), { ...profile, updatedAt: serverTimestamp() });
}
