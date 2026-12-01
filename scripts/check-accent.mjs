/**
 * The interface colours (Charcoal, Grey, Blue), held to the contrast rules
 * they promise:
 *
 *   700 on white          ≥ 4.5   links and labels
 *   900 under white text  ≥ 7     primary buttons
 *   panel / white         ≥ 4.5   the panel every page opens on
 *
 *   npm run check:accent
 */

const { PRESETS, PRESET_ORDER, contrastRatio, cleanChoice, effectiveAccent, DEFAULT_ACCENT } = await import('../src/lib/accent.ts');

let bad = 0;
const check = (ok, name) => {
  if (!ok) bad += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}`);
};

for (const id of PRESET_ORDER) {
  const p = PRESETS[id];
  const s = p.scale;
  const link = contrastRatio(s[7], '#ffffff');
  const button = contrastRatio(s[9], '#ffffff');
  const hero = contrastRatio(p.hero, '#ffffff');
  const heroDark = contrastRatio(p.heroDark, '#ffffff');
  check(
    s.length === 11 && link >= 4.5 && button >= 7 && hero >= 4.5 && heroDark >= 4.5,
    `${id.padEnd(9)} link ${link.toFixed(1)} · button ${button.toFixed(1)} · panel ${hero.toFixed(1)} · dark panel ${heroDark.toFixed(1)}`,
  );
}

check(
  cleanChoice('grey') === 'grey' && cleanChoice('red') === null && cleanChoice('#abcdef') === null,
  'only Charcoal, Grey and Blue are accepted',
);
check(
  effectiveAccent(null, 'blue') === 'blue' && effectiveAccent('grey', 'blue') === 'grey' && effectiveAccent(undefined, 'red') === DEFAULT_ACCENT,
  `person, then school, then the default (${DEFAULT_ACCENT})`,
);

if (bad) process.exit(1);
