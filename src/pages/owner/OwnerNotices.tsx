/**
 * Writing the line that runs above everybody's home screen.
 *
 * WHAT MAKES THIS DIFFERENT FROM THE BLOG
 *
 * Reach, and the fact that it cannot be ignored. A blog article is read by
 * whoever chooses to; this appears above the summary cards of every head
 * teacher, every teacher and every parent on the platform, on the screen they
 * open first. So the form is built to make two things hard to get wrong:
 *
 *   1. The end date is required. A notice with no end is a notice that is
 *      still there in March saying something about December, and by then every
 *      one after it is read as furniture.
 *   2. The strip is drawn on this page, at the real speed, from the real
 *      component. What is previewed is what is shipped — a mock-up of a
 *      scrolling line is exactly the thing a mock-up cannot tell you about.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { ArrowLeft, Megaphone, Plus, Save, Trash2 } from 'lucide-react';
import { MarkdownEditor } from '@/components/MarkdownEditor';
import { ImagePicker } from '@/components/ImagePicker';
import { NoticeCard } from '@/components/home/NoticePop';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  SegmentedControl,
  Switch,
  useToast,
  HintFooter,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import {
  deleteNotice,
  listAllNotices,
  saveNotice,
  showing,
  today,
  type Notice,
  type NoticeTone,
} from '@/lib/notices';
import { useBootDone } from '@/lib/boot';

/** Two weeks, which is about as long as anything stays worth reading. */
function inDays(days: number): string {
  const when = new Date();
  when.setDate(when.getDate() + days);
  return when.toISOString().slice(0, 10);
}

const BLANK = (): Notice => ({
  id: '',
  title: '',
  body: '',
  /* The default call to action on a new notice. Translated where it is
     painted, not here: this object is module-level. */
  cta: 'Learn more',
  tone: 'brand',
  startsAt: today(),
  endsAt: inDays(14),
  active: true,
});

const TONES: { value: NoticeTone; label: string }[] = [
  { value: 'brand', label: 'Normal' },
  { value: 'warning', label: 'Important' },
  { value: 'info', label: 'Quiet' },
];

function status(notice: Notice): { label: string; tone: 'good' | 'info' | 'warning' | 'critical' } {
  if (!notice.active) return { label: 'Off', tone: 'info' };
  if (showing(notice)) return { label: 'Showing now', tone: 'good' };
  if (notice.startsAt > today()) return { label: 'Scheduled', tone: 'warning' };
  return { label: 'Ended', tone: 'info' };
}

export default function OwnerNotices() {
  const t = useT();
  useBootDone();
  const toast = useToast();
  const { data, loading, error: loadError, reload } = useAsync(listAllNotices, [], { handleError: true });

  const [editing, setEditing] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Notice | null>(null);

  const notices = useMemo(() => data ?? [], [data]);
  const live = useMemo(() => notices.filter((n) => showing(n)), [notices]);

  const save = async () => {
    if (!editing) return;
    if (!editing.title.trim()) {
      setError('Write the line first. That is the part everybody reads.');
      return;
    }
    if (!editing.endsAt) {
      setError('Give it a last day. A notice with no end never comes down.');
      return;
    }
    if (editing.startsAt && editing.endsAt < editing.startsAt) {
      setError('It cannot end before it starts.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const saved = await saveNotice(editing);
      setEditing(saved);
      reload();
      toast.success(
        showing(saved) ? 'Showing now' : saved.active ? 'Saved' : 'Saved, switched off',
        showing(saved) ? 'Everybody on the platform sees it above their summary cards.' : undefined,
      );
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

  const confirmRemove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await deleteNotice(removing.id);
      if (editing?.id === removing.id) setEditing(null);
      setRemoving(null);
      reload();
      toast.success(t('Deleted'));
    } catch {
      toast.error(t('Could not delete it'), t('Check the connection and try again.'));
    } finally {
      setBusy(false);
    }
  };

  /* =============================================================== the list */

  if (!editing) {
    if (loading && !data) return <Loading label={t('Fetching the notices')} rows={2} />;

    return (
      <div className="space-y-5">
        {loadError && (
          <Alert tone="critical" title={t('Could not read the notices')}>
            {/permission/i.test(loadError.message)
              ? 'Firestore refused it. The rules in the console are older than this build, and notices are new. Publish the current firestore.rules and reload.'
              : 'Check the connection and reload.'}
          </Alert>
        )}

        {/*
          What is on screen for everybody, right now, drawn by the same
          component that draws it there. Nothing else on this page can tell you
          whether a sentence is too long to read going past.
        */}
        {live.length > 0 && (
          <Card>
            <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              {t('On every home screen right now')}
            </p>
            <div className="flex flex-wrap gap-3">
              {live.map((notice) => (
                <NoticeCard key={notice.id} notice={notice} />
              ))}
            </div>
          </Card>
        )}

        <div className="flex justify-end">
          <Button icon={<Plus size={16} />} onClick={() => { setEditing(BLANK()); setError(null); }}>
            {t('New notice')}
          </Button>
        </div>

        {loadError ? null : notices.length === 0 ? (
          <EmptyState
            icon={<Megaphone size={22} />}
            title={t('Nothing announced')}
            description={t('A notice runs as a moving line above the summary cards on every home screen, in every school, and takes itself down on the day you set. Nothing is shown while there is none.')}
          />
        ) : (
          <div className="space-y-3">
            {notices.map((notice) => {
              const meta = status(notice);
              return (
                <Card key={notice.id} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <button
                      onClick={() => { setEditing(notice); setError(null); }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[15px] font-bold leading-snug text-primary">{notice.title}</h3>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </div>
                      <p className="mt-1.5 text-[12.5px] text-secondary">
                        {notice.startsAt} {t('to')} {notice.endsAt}
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setEditing(notice)}>
                        {t('Edit')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<Trash2 size={14} />}
                        onClick={() => setRemoving(notice)}
                      >
                        <span className="sr-only">{t('Delete')}</span>
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        <ConfirmDialog
          open={Boolean(removing)}
          onClose={() => setRemoving(null)}
          onConfirm={() => void confirmRemove()}
          title={t('Delete this notice?')}
          tone="danger"
          confirmLabel={t('Delete it')}
          loading={busy}
          message={
            <>
              {t('It goes for good, and anybody holding a link to it gets a page saying there is nothing to read. To take it off the strip without losing it, switch it off instead.')}
            </>
          }
        />
      </div>
    );
  }

  /* ============================================================== the form */

  const meta = status(editing);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" icon={<ArrowLeft size={15} />} onClick={() => setEditing(null)}>
          {t('All notices')}
        </Button>
        <div className="flex items-center gap-3">
          <Badge tone={meta.tone}>{meta.label}</Badge>
          <Button icon={<Save size={16} />} loading={busy} onClick={() => void save()}>
            {t('Save')}
          </Button>
        </div>
      </div>

      {error && <Alert tone="critical" title={t('Not saved')}>{error}</Alert>}

      {/* The real strip, at the real speed, from the real component. */}
      <Card>
        <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
          {t('How it will look')}
        </p>
        {editing.title.trim() ? (
          <NoticeCard notice={editing} />
        ) : (
          <p className="text-[13.5px] text-muted">{t('Write the line below and it appears here.')}</p>
        )}
        <HintFooter>
          {t('It is a card now, not a strip: it asks once, and an unread notice stays on the to-do list until it is opened. Length is not a hard limit — but a sentence somebody has to wait for is a sentence they stop waiting for. Aim for one, under about a hundred and forty characters.')}
        </HintFooter>
      </Card>

      <Card>
        <div className="space-y-4">
          <Field label={t('The line that scrolls')} required>
            <Input
              value={editing.title}
              maxLength={220}
              onChange={(event) => setEditing({ ...editing, title: event.target.value })}
              placeholder={t('Report cards for second term open on Monday. Nothing else changes.')}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('First day')}>
              <Input
                type="date"
                value={editing.startsAt}
                onChange={(event) => setEditing({ ...editing, startsAt: event.target.value })}
              />
            </Field>
            <Field
              label={t('Last day')}
              required
              hint={t('It comes down by itself the next morning, and the summary cards close the gap.')}
            >
              <Input
                type="date"
                value={editing.endsAt}
                onChange={(event) => setEditing({ ...editing, endsAt: event.target.value })}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Weight')}>
              <SegmentedControl
                options={TONES}
                value={editing.tone}
                onChange={(tone) => setEditing({ ...editing, tone })}
                size="sm"
              />
            </Field>
            <Field label={t('What the link says')}>
              <Input
                value={editing.cta ?? ''}
                maxLength={24}
                onChange={(event) => setEditing({ ...editing, cta: event.target.value })}
                placeholder={t('Learn more')}
              />
            </Field>
          </div>

          <Switch
            checked={editing.active}
            onChange={(active) => setEditing({ ...editing, active })}
            label={t('Switched on')}
            description={t('Off means nobody but you can read it, not even by its address. Use it to write one in advance, or to pull one early without deleting it.')}
          />
        </div>
      </Card>

      <Card className="p-0">
        <div className="border-b border-hairline px-4 py-3 sm:px-5">
          <p className="text-[13.5px] font-bold text-primary">{t('The whole thing')}</p>
          <HintFooter>
            {t('What opens when somebody taps the strip. Markdown, and worth writing: one line is rarely enough to settle a rumour.')}
          </HintFooter>
        </div>
        <div className="space-y-5 p-4 sm:p-5">
          <MarkdownEditor
            value={editing.body}
            onChange={(body) => setEditing({ ...editing, body })}
            rows={12}
            placeholder={t('What is happening, in a paragraph.\n\n## What it means for you\n\n- one thing\n- another thing')}
          />

          {/*
            One picture, on the notice page only — never on the strip.

            A screenshot of the thing that changed settles a release note
            faster than three paragraphs about it. It is deliberately down
            here with the body rather than up with the line: the strip is one
            scrolling sentence above everybody's summary cards, and an image
            up there would be an advertisement on the screen every head
            teacher opens first.
          */}
          <ImagePicker
            value={editing.imageURL ?? ''}
            onChange={(imageURL) => setEditing({ ...editing, imageURL })}
            kind="notice"
            size={132}
            height={88}
            label={t('Picture')}
            hint={t('One image, under the words on the notice card. A screenshot, a flyer. Under 2 MB.')}
            placeholder={t('No picture')}
          />
        </div>
      </Card>
    </div>
  );
}
