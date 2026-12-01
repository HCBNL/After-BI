/**
 * The pieces of the site that are set from inside the product: the About
 * page links, the Partners page, the walkthrough videos (links only) and the
 * "follow us" links. The site carries no uploaded pictures; every picture
 * slot draws the designed artwork instead.
 */

import { useT } from '@/lib/i18n';
import { siteUrl } from '@/lib/hosts';
import { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { Alert, Button, Card, Field, Input, useToast,
  HintFooter,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { homeVideos, MAX_HOME_VIDEOS, type SiteVideo, EMPTY_HOME, getSiteHome, saveSiteHome, type SiteHome, type SiteSocial } from '@/lib/site';
import { VideoPicker } from './website/VideoPicker';
import { PartnerCard } from './website/PartnerEditor';
import { useBootDone } from '@/lib/boot';

/**
 * The "follow us" links, shown on the blog. WhatsApp first, because that is the
 * channel a Nigerian school's parents are already on. A blank field draws no
 * icon, so the row only ever shows what the school actually keeps up.
 */
const SOCIALS: { key: keyof SiteSocial; label: string; placeholder: string }[] = [
  { key: 'whatsapp', label: 'WhatsApp', placeholder: 'https://wa.me/2348012345678' },
  { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/getschool' },
  { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/getschool' },
  { key: 'x', label: 'X (Twitter)', placeholder: 'https://x.com/getschool' },
  { key: 'tiktok', label: 'TikTok', placeholder: 'https://www.tiktok.com/@getschool.app' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/company/getschool' },
];

export default function OwnerWebsite() {
  const t = useT();
  useBootDone();
  const toast = useToast();
  const { data, loading, reload } = useAsync(getSiteHome, [], { handleError: true });

  const [draft, setDraft] = useState<SiteHome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /*
   * The draft is seeded from the server copy on first render after it lands,
   * and never again. Re-seeding on every render would throw away a picture
   * that has been uploaded but not yet saved.
   */
  /*
   * Blank slides that were saved before are dropped on the way IN as well.
   *
   * Filtering only on save would mean the stray "Slide 2" already sitting in
   * the document kept appearing until somebody happened to press Save — so the
   * screen would go on showing an empty slide and the owner would go on
   * wondering what it was for. Applied to the server copy only: a slide added
   * during this session lives in `draft`, which is untouched, so pressing
   * "Add a slide" still gives you an empty one to fill.
   */
  const media = draft ?? data ?? EMPTY_HOME;
  const set = (patch: Partial<SiteHome>) => setDraft({ ...media, ...patch });

  /*
   * THE VIDEO LIST HAS TO BE ITS OWN STATE, AND THIS IS WHY.
   *
   * It was derived straight from `homeVideos(media)`, which is the function
   * the FRONT PAGE reads with — and that one drops any entry with no url,
   * because a visitor should never meet a blank card. Correct there, fatal
   * here: pressing "Add another" appends `{ url: '' }`, the derivation
   * immediately filters it back out, and the button does nothing at all. No
   * error, no row, nothing to diagnose.
   *
   * A reader built for the published page is the wrong reader for the editor,
   * where a half-filled row is the entire point. So the list is held here,
   * unfiltered, seeded once from what a visitor currently sees — the legacy
   * single walkthrough included, so nothing is lost on the first edit — and
   * emptied on save so the next session re-reads from the server.
   */
  const [videoDraft, setVideoDraft] = useState<SiteVideo[] | null>(null);
  const videos = videoDraft ?? homeVideos(data ?? EMPTY_HOME);

  const setVideos = (next: SiteVideo[]) => {
    setVideoDraft(next);
    set({ videos: next });
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      /*
       * The list is the truth on save, and the legacy fields are cleared.
       *
       * Without this the old single-video fields would sit in the document for
       * ever, because a merge write does not remove what it does not mention.
       * They are harmless while `videos` has something in it — `homeVideos`
       * prefers the list — but the day somebody removes every video, the
       * fallback would find the old `video` field and put the original
       * walkthrough back on the front page. A deletion that undoes itself is
       * the worst kind of bug to be told about by a customer.
       *
       * Empty strings rather than a `deleteField()`: `homeVideos` treats an
       * empty url as absent, so this reads identically and keeps the save path
       * to one plain object.
       */
      await saveSiteHome({
        ...media,
        videos: videos.filter((clip) => clip.url.trim()),
        video: '',
        videoPoster: '',
        videoTitle: '',
      });
      setDraft(null);
      setVideoDraft(null);
      reload();
      toast.success(t('The website is updated'), t('Refresh getschool.app to see it.'));
    } catch (err) {
      setError(
        err instanceof Error && /permission/i.test(err.message)
          ? 'Firestore refused that write. The rules in the console are older than this build. Publish the current firestore.rules.'
          : 'Could not save that. Check the connection and try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <Loading label={t('Fetching the website')} rows={2} />;

  return (
    <div className="space-y-5">
      {/* -------------------------------------------------- About page: you */}
      <Card>
        <h2 className="text-[16px] font-bold text-primary">{t('About page: you')}</h2>
        <div className="mt-5">
          <Field
            label={t('Pages about you')}
            hint={t('One link per line: your LinkedIn, and articles or pages that cite you by name. Search engines use them to connect those citations to Collins C. Nwobodo on this site.')}
          >
            <textarea
              value={media.founderLinks ?? ''}
              onChange={(event) => set({ founderLinks: event.target.value })}
              rows={5}
              placeholder={'https://www.linkedin.com/in/...\nhttps://...'}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-transparent px-3.5 py-3 font-mono text-[12.5px] leading-relaxed text-primary outline-none transition-colors focus:border-brand-600"
            />
          </Field>
        </div>
      </Card>

      {/* ------------------------------------------- the Partners page */}
      <PartnerCard media={media} set={set} />

      {/* ---------------------------------------------- the walkthroughs */}
      <Card>
        <h2 className="text-[16px] font-bold text-primary">{t('Walkthrough videos')}</h2>
        <HintFooter label={t('Where do these show?')}>
          {t('In their own row under "Latest updates" on the front page, above the articles. Up to')} {MAX_HOME_VIDEOS}{t('. Paste a YouTube or Vimeo link. With none set, the row does not appear at all.')}
        </HintFooter>
        <HintFooter label={t('How does a video behave?')}>
          {t('Nothing plays until a visitor presses it. The page shows a still and a play button, and fetches the player only on the press.')}
        </HintFooter>

        <div className="mt-5 space-y-5">
          {videos.map((clip, index) => (
            <div
              key={index}
              className="rounded-2xl border border-hairline surface-sunken p-4 sm:p-5"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-[12px] font-bold uppercase tracking-[0.09em] text-muted">
                  {t('Video')} {index + 1}
                </p>
                <button
                  type="button"
                  onClick={() => setVideos(videos.filter((_, i) => i !== index))}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-status-critical hover:underline"
                >
                  <Trash2 size={14} aria-hidden />
                  {t('Remove')}
                </button>
              </div>

              <div className="space-y-4">
                <VideoPicker
                  label={t('Video')}
                  value={clip.url}
                  onChange={(url) => setVideos(videos.map((v, i) => (i === index ? { ...v, url } : v)))}
                  hint={t('A YouTube or Vimeo link, or an .mp4 hosted elsewhere.')}
                />

                <Field label={t('The line on the card')} hint={t('Optional. Empty reads "Watch the walkthrough".')}>
                  <Input
                    value={clip.title ?? ''}
                    onChange={(event) =>
                      setVideos(videos.map((v, i) => (i === index ? { ...v, title: event.target.value } : v)))
                    }
                    placeholder={t('See a term compiled in four minutes')}
                    maxLength={80}
                  />
                </Field>
              </div>
            </div>
          ))}

          {/*
            The button disappears at the ceiling rather than sitting there
            disabled. A control that cannot be pressed is a question the
            reader has to answer ("why not?"); its absence is not.
          */}
          {videos.length < MAX_HOME_VIDEOS ? (
            <Button
              variant="outline"
              icon={<Plus size={16} />}
              onClick={() => setVideos([...videos, { url: '' }])}
            >
              {videos.length === 0 ? 'Add a video' : 'Add another'}
            </Button>
          ) : (
            <p className="text-[13px] text-muted">
              {t('That is the')} {MAX_HOME_VIDEOS} {t('the front page shows. Remove one to add another.')}
            </p>
          )}
        </div>
      </Card>

      {/* ------------------------------------------------- follow-us links */}
      <Card>
        <h2 className="text-[16px] font-bold text-primary">{t('Follow us')}</h2>
        <HintFooter>
          {t('The links behind the "follow us" row on the blog. Leave one empty and it simply does not show — the row is only ever as long as what you keep up.')}
        </HintFooter>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {SOCIALS.map((item) => (
            <Field key={item.key} label={item.label}>
              <Input
                value={media.social?.[item.key] ?? ''}
                onChange={(event) =>
                  set({ social: { ...media.social, [item.key]: event.target.value } })
                }
                placeholder={item.placeholder}
                className="font-mono text-[12.5px]"
              />
            </Field>
          ))}
        </div>
      </Card>

      {error && <Alert tone="critical" title={t('Could not save')}>{error}</Alert>}

      <div className="flex flex-wrap items-center gap-3">
        <Button icon={<Save size={16} />} loading={busy} onClick={() => void save()} disabled={!draft}>
          {t('Save the website')}
        </Button>
        {draft && (
          <Button variant="ghost" onClick={() => setDraft(null)} disabled={busy}>
            {t('Undo my changes')}
          </Button>
        )}
        <a
          href={siteUrl('/')}
          target="_blank"
          rel="noreferrer"
          className="text-[13.5px] font-semibold text-secondary hover:text-primary"
        >
          {t('Open the page →')}
        </a>
      </div>
    </div>
  );
}
