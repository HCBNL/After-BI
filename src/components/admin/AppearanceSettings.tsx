/**
 * Settings → Appearance: the colour the portal wears for this school.
 *
 * Everybody at the school sees it until they pick their own from the menu.
 * The preview shows the same few pieces in light and in dark — the header
 * panel, a button, a tab, a link, a badge — drawn from exactly the palette the
 * app will use, so the office sees what a yellow or a custom maroon really
 * becomes before anybody else does.
 */

import { useT } from '@/lib/i18n';
import { useState } from 'react';
import { Languages, Palette } from 'lucide-react';
import { LangToggle } from '@/components/LangToggle';
import { Alert, Button, Card, CardHeader, useToast } from '@/components/ui';
import { ColourPicker } from '@/components/ColourPicker';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { usePersonalAccent } from '@/hooks/useAccent';
import { saveSettings } from '@/lib/db';
import { cleanChoice, DEFAULT_ACCENT, paletteFor, PRESETS, STEPS, type AccentChoice } from '@/lib/accent';

function Preview({ choice, dark, schoolName }: { choice: AccentChoice; dark: boolean; schoolName: string }) {
  const t = useT();
  const p = paletteFor(choice);
  /* By shade name — 50 … 950 — not by position in the array. */
  const s = Object.fromEntries(STEPS.map((step, i) => [step, p.scale[i]])) as Record<(typeof STEPS)[number], string>;
  const page = dark ? '#0b0d10' : '#ffffff';
  const card = dark ? '#14171c' : '#ffffff';
  const text = dark ? '#f2f4f7' : '#14171c';
  const muted = dark ? '#8a94a3' : '#6b7686';
  const line = dark ? 'rgba(255,255,255,0.1)' : 'rgba(20,23,28,0.1)';

  return (
    <div className="overflow-hidden rounded-2xl border" style={{ background: page, borderColor: line }}>
      <div className="px-4 pb-6 pt-4" style={{ background: dark ? p.heroDark : p.hero }}>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-white/70">{dark ? 'Dark' : 'Light'}</p>
        <p className="mt-1 truncate text-[16px] font-extrabold text-white">{schoolName}</p>
      </div>
      <div className="-mt-3 rounded-t-2xl px-4 pb-4 pt-4" style={{ background: card }}>
        <div className="flex gap-4 border-b text-[12.5px] font-semibold" style={{ borderColor: line }}>
          <span className="border-b-2 pb-2" style={{ borderColor: dark ? s[400] : s[600], color: dark ? s[400] : s[700] }}>
            {t('Overview')}
          </span>
          <span className="pb-2" style={{ color: muted }}>{t('Results')}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className="rounded-lg px-3 py-1.5 text-[12.5px] font-semibold"
            style={{ background: dark ? s[500] : s[900], color: dark ? s[950] : '#ffffff' }}
          >
            {t('Save')}
          </span>
          <span
            className="rounded-lg px-3 py-1.5 text-[12.5px] font-semibold"
            style={{ background: dark ? `${s[900]}66` : s[50], color: dark ? s[100] : s[900] }}
          >
            {t('Secondary')}
          </span>
          <span
            className="rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase"
            style={{ background: dark ? `${s[900]}66` : s[50], color: dark ? s[200] : s[800] }}
          >
            {t('Badge')}
          </span>
        </div>
        <p className="mt-3 text-[12.5px]" style={{ color: text }}>
          {t('Read the')} <span className="font-semibold underline" style={{ color: dark ? s[400] : s[700] }}>report card</span>.
        </p>
      </div>
    </div>
  );
}

export function AppearanceSettings() {
  const t = useT();
  const { user } = useAuth();
  const { settings, reload } = useSchool();
  const toast = useToast();
  const saved = cleanChoice(settings.interfaceColour) ?? DEFAULT_ACCENT;
  const [draft, setDraft] = useState<AccentChoice>(saved);
  const [saving, setSaving] = useState(false);
  const [mine, setMine] = usePersonalAccent();

  const save = async () => {
    setSaving(true);
    try {
      await saveSettings({ interfaceColour: draft }, user);
      toast.success(t('Colour saved'), t('Everybody who has not picked their own sees it from their next page.'));
      reload();
    } catch (error) {
      toast.error(t('Could not save'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const name = PRESETS[draft].name;

  return (
    <>
    <Card>
      <CardHeader
        icon={<Palette size={17} />}
        title={t('Interface colour')}
        subtitle={t('What the portal wears for everybody at this school: Charcoal, Grey or Blue. Report cards and printed papers are not affected.')}
      />

      <ColourPicker value={draft} onChange={(next) => setDraft(next ?? DEFAULT_ACCENT)} label={`Colour · ${name}`} />

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Preview choice={draft} dark={false} schoolName={settings.name} />
        <Preview choice={draft} dark schoolName={settings.name} />
      </div>


      {mine && (
        <Alert tone="info" className="mt-4" title={t('You have your own colour set')} defaultOpen>
          {t('So the app around you will not change when you save this. Everybody else&rsquo;s will.')}
          <Button className="mt-2" size="sm" variant="secondary" onClick={() => setMine(null)}>
            {t('Use the school&rsquo;s colour myself')}
          </Button>
        </Alert>
      )}

      <div className="mt-5 flex justify-end gap-2">
        {draft !== saved && (
          <Button variant="ghost" onClick={() => setDraft(saved)} disabled={saving}>
            {t('Undo')}
          </Button>
        )}
        <Button onClick={() => void save()} loading={saving} disabled={draft === saved}>
          {t('Save for the school')}
        </Button>
      </div>
    </Card>

    {/*
      Language, in its own card and explicitly not a school-wide setting.

      The colour above is saved to the school and everybody sees it. This one
      is not, and putting them in the same card would say otherwise: a head
      who set the school to French and assumed every teacher's screen had
      changed would be wrong, and would find out from a teacher rather than
      from the screen. It is here because it was asked for in Settings; the
      menu sheet carries the same control on every screen in the app.
    */}
    <Card className="mt-5">
      <CardHeader
        icon={<Languages size={17} />}
        title={t('Language')}
        subtitle={t('English or French, for your own screens only — this is not saved for the school. Everyone chooses their own, here or from the menu on any screen. What changes is the app\'s own wording: buttons, headings and labels. Names you have typed in — the school, pupils, staff, classes and subjects — stay exactly as they were entered.')}
      />
      <LangToggle full className="mt-4 max-w-sm" />
    </Card>
    </>
  );
}
