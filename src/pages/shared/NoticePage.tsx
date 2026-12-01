/**
 * The notification centre — one screen, two boards.
 *
 * WHAT CHANGED, AND WHY
 *
 * This screen used to show one thing: notices from GetSchool to every school
 * on the platform. Which meant that for the overwhelming majority of the
 * people who opened it — a parent, a teacher — it said "Nothing to read", and
 * went on saying it for weeks at a time, because the platform has nothing to
 * announce most weeks. A screen whose honest answer is usually "nothing" is a
 * screen nobody opens twice.
 *
 * The school's own board now sits above it, and that is what this address is
 * actually for. The office posts "PTA meeting, Saturday 9am"; every parent and
 * teacher in that school sees it here, and the bell in the header carries the
 * count. GetSchool's own notices keep their place underneath, clearly marked
 * as coming from somewhere else, because a parent should never have to wonder
 * whether their head teacher wrote the thing they are reading.
 *
 * WHAT IT IS NOT
 *
 * Not a chat. There is no reply, and that is a decision rather than an
 * omission: a board every parent in the school can post back to becomes a
 * WhatsApp group with worse notifications, and the school already has one of
 * those. This is the other thing — a record that the office said something, on
 * a date, to a named audience, with receipts showing who opened it. The
 * conversation still happens wherever it already happens.
 *
 * ONE ROUTE, TWO SHAPES
 *
 * `/notices` is the board. `/notices/:noticeId` is one item, which is what the
 * links inside emails and the platform's own strip point at. A deep link to a
 * notice that has since ended still opens: links outlive boards, somebody
 * forwards "read this" in a staff group, and a page saying "that notice has
 * ended" with nothing on it is worse than the notice.
 */

import { useT } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Megaphone, Pencil, Plus, Trash2, Eye } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  useToast,
} from '@/components/ui';
import { NoticePostCard } from '@/components/announcements/NoticePostCard';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { useAnnouncements, invalidateAnnouncements } from '@/hooks/useAnnouncements';
import { ComposeNotice } from '@/components/announcements/ComposeNotice';
import {
  AUDIENCE_LABEL,
  TONE_LABEL,
  countReads,
  deleteAnnouncement,
  getAnnouncement,
  live,
  markRead,
  type Announcement,
} from '@/lib/announcements';
import { getNotice, showing, type Notice } from '@/lib/notices';
import { classLabel } from '@/lib/classLabel';
import type { SchoolClass, SchoolSettings } from '@/types';

function longDate(iso: string): string {
  if (!iso) return '';
  const when = new Date(iso.length <= 10 ? `${iso.slice(0, 10)}T00:00:00` : iso);
  if (Number.isNaN(when.getTime())) return '';
  return when.toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' });
}

const TONE_BADGE = {
  notice: 'brand',
  urgent: 'critical',
  event: 'info',
} as const;

/* ------------------------------------------------- the school's own board */

/**
 * How many have opened it — fetched only for the office, and only on demand.
 *
 * `getCountFromServer` is one billed read however many receipts it counts, but
 * one per notice on a board of thirty is still thirty reads on a screen a head
 * teacher opens to *write* something. So it waits to be asked.
 */
function SeenBy({ id }: { id: string }) {
  const t = useT();
  const [count, setCount] = useState<number | null>(null);
  const [asked, setAsked] = useState(false);

  if (!asked) {
    return (
      <button
        type="button"
        onClick={() => {
          setAsked(true);
          void countReads(id).then(setCount);
        }}
        className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand-700 hover:underline dark:text-brand-400"
      >
        <Eye size={14} aria-hidden />
        {t('Who has read it')}
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted">
      <Eye size={14} aria-hidden />
      {count === null ? 'Counting…' : count === 1 ? 'Opened by 1 person' : `Opened by ${count} people`}
    </span>
  );
}

function SchoolNoticeCard({
  notice,
  school,
  classes,
  canManage,
  isNew,
  alwaysOpen = false,
  onEdit,
  onDelete,
}: {
  notice: Announcement;
  school: SchoolSettings;
  classes: SchoolClass[];
  canManage: boolean;
  isNew: boolean;
  /** The single-notice page, where there is nothing to fold away from. */
  alwaysOpen?: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const targeted = (notice.classIds ?? [])
    .map((id) => classLabel(classes.find((c) => c.id === id)))
    .filter(Boolean);

  /*
   * Under the school's name: who wrote it, and the two things about a notice
   * that are not visible from reading it — that it has been corrected since
   * it went out, and that it comes down on a date.
   *
   * Not the posting date any more. That is the timestamp at the far right of
   * the card now, where every reader already looks for it.
   */
  const byline = [
    notice.authorName,
    notice.updatedAt ? 'corrected since' : '',
    notice.endsAt && live(notice) ? `until ${longDate(notice.endsAt)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <NoticePostCard
      sender={school.shortName?.trim() || school.name || 'Your school'}
      senderLogoURL={school.logoURL}
      byline={byline}
      title={notice.title}
      body={notice.body}
      imageURL={notice.imageURL}
      at={notice.createdAt}
      pinned={notice.pinned}
      unread={isNew}
      /* Unread and pinned open themselves; everything read folds away. */
      defaultOpen={isNew || Boolean(notice.pinned)}
      alwaysOpen={alwaysOpen}
      badge={
        notice.tone !== 'notice' ? (
          <Badge tone={TONE_BADGE[notice.tone]}>{TONE_LABEL[notice.tone]}</Badge>
        ) : undefined
      }
      footer={
        /*
          Who it went to, shown to the office only. A parent does not need to
          be told they are a parent, and "Sent to: Parents and guardians"
          under every notice on a family's board is noise on the screen they
          are least able to ignore.
        */
        canManage ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
            <p className="min-w-0 text-[12px] text-muted">
              {AUDIENCE_LABEL[notice.audience]}
              {targeted.length > 0 && ` · ${targeted.join(', ')}`}
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <SeenBy id={notice.id} />
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand-700 hover:underline dark:text-brand-400"
              >
                <Pencil size={14} aria-hidden />
                {t('Edit')}
              </button>
              <button
                type="button"
                onClick={onDelete}
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-status-critical hover:underline"
              >
                <Trash2 size={14} aria-hidden />
                {t('Remove')}
              </button>
            </div>
          </div>
        ) : undefined
      }
    />
  );
}

/* ------------------------------------------------------ GetSchool's own */

function PlatformNoticeCard({ notice, alwaysOpen = false }: { notice: Notice; alwaysOpen?: boolean }) {
  const t = useT();
  const showingNow = showing(notice);

  return (
    <NoticePostCard
      sender="GetSchool"
      platform
      byline={
        showingNow
          ? notice.endsAt
            ? `Showing until ${longDate(notice.endsAt)}`
            : undefined
          : notice.endsAt
            ? `Ended ${longDate(notice.endsAt)}`
            : undefined
      }
      title={notice.title}
      body={notice.body}
      imageURL={notice.imageURL}
      /*
        A platform notice has no posting timestamp — it has a window. The
        first day of that window is when it started speaking, which is the
        thing the corner of a card is answering.
      */
      at={notice.startsAt ? `${notice.startsAt.slice(0, 10)}T00:00:00` : ''}
      alwaysOpen={alwaysOpen}
      badge={!showingNow ? <Badge tone="info">{t('Ended')}</Badge> : undefined}
      footer={
        <p className="mt-4 border-t border-hairline pt-3 text-[12px] leading-relaxed text-muted">
          {t('Sent by GetSchool to every school on the platform. Your school\'s office did not write this and cannot change it.')}
        </p>
      }
    />
  );
}

/* ------------------------------------------------------------- the screen */

export default function NoticePage() {
  const t = useT();
  const { noticeId } = useParams();
  const { user, is } = useAuth();
  const { notices: platform, classes, settings } = useSchool();
  const toast = useToast();
  const board = useAnnouncements();

  const canManage = is('admin', 'superadmin');

  const [composeOpen, setComposeOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [removing, setRemoving] = useState<Announcement | null>(null);
  const [busy, setBusy] = useState(false);

  /*
   * What was unread when this screen opened, frozen.
   *
   * The receipts below mark everything read, and `unread` recomputes the
   * moment they do — so reading it live would clear every dot in the same
   * frame the page painted, and nobody would ever see which notices were the
   * new ones. This is the list as it stood on arrival, which is the question
   * the dots are actually answering.
   */
  const [wasUnread] = useState<Set<string>>(() => new Set<string>());
  useEffect(() => {
    for (const notice of board.unread) wasUnread.add(notice.id);
  }, [board.unread, wasUnread]);

  /*
   * Opening the board IS reading it.
   *
   * Two writes, and they answer two different questions. The local mark is
   * what clears the bell on this device, immediately, with no network. The
   * receipt is the school's record that this person opened it — the thing a
   * head teacher wants when a parent says nobody told them about the meeting.
   * Neither is awaited: a board that made a parent wait on bookkeeping would
   * be a board that feels slower than the WhatsApp group it replaces.
   */
  useEffect(() => {
    if (!user) return;
    for (const notice of board.unread) {
      board.markRead(notice.id);
      markRead(notice.id, user);
    }
    // `board.unread` is the trigger; `board` itself changes identity every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.unread, user]);

  /* ---------------------------------------------------------- deep links */

  /*
   * Only fetched when neither board already has it — a forwarded link to
   * something that has since ended, which is the uncommon case.
   */
  const fromBoards = useMemo(() => {
    if (!noticeId) return undefined;
    return (
      board.notices.find((n) => n.id === noticeId) ??
      platform.find((n) => n.id === noticeId)
    );
  }, [noticeId, board.notices, platform]);

  const { data: fetched, loading: fetching } = useAsync(
    async () => {
      if (!noticeId || fromBoards) return null;
      /*
       * Asked for in both places, because a link does not say which board it
       * came from. `getAnnouncement` answers null rather than throwing when
       * the id belongs to a platform notice, and `getNotice` does the same in
       * reverse, so this is two misses at worst and never an error screen.
       */
      const [school, site] = await Promise.all([getAnnouncement(noticeId), getNotice(noticeId)]);
      return school ?? site;
    },
    [noticeId, Boolean(fromBoards)],
    { key: noticeId ?? '', handleError: true, label: t('That notice') },
  );

  const single = fromBoards ?? fetched ?? null;

  /* -------------------------------------------------------------- actions */

  async function confirmRemove() {
    if (!removing) return;
    setBusy(true);
    try {
      await deleteAnnouncement(removing.id);
      invalidateAnnouncements();
      board.reload();
      toast.success(t('Notice removed'));
      setRemoving(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not remove the notice');
    } finally {
      setBusy(false);
    }
  }

  function afterSave() {
    invalidateAnnouncements();
    board.reload();
    setComposeOpen(false);
    setEditing(null);
  }

  /* ------------------------------------------------------ one notice only */

  if (noticeId) {
    const isSchoolNotice = single !== null && 'authorName' in single;

    return (
      <>
        <PageHeader title={t('Notice')} />
        {fetching && !single ? (
          <Loading label={t('Fetching the notice')} variant="text" />
        ) : !single ? (
          <EmptyState
            icon={<Megaphone size={22} />}
            title={t('That notice is gone')}
            description={t('It may have been removed by the school office. Anything still current is on the notices screen.')}
          />
        ) : isSchoolNotice ? (
          <SchoolNoticeCard
            notice={single as Announcement}
            school={settings}
            classes={classes}
            canManage={canManage}
            isNew={false}
            alwaysOpen
            onEdit={() => {
              setEditing(single as Announcement);
              setComposeOpen(true);
            }}
            onDelete={() => setRemoving(single as Announcement)}
          />
        ) : (
          <PlatformNoticeCard notice={single as Notice} alwaysOpen />
        )}

        <ComposeNotice
          open={composeOpen}
          editing={editing}
          onClose={() => {
            setComposeOpen(false);
            setEditing(null);
          }}
          onSaved={afterSave}
        />
      </>
    );
  }

  /* ------------------------------------------------------------ the board */

  const nothingAtAll = board.notices.length === 0 && platform.length === 0;

  return (
    <>
      <PageHeader
        title={t('Notices')}
        description={
          canManage
            ? 'What the office has told the school. Everyone you send to sees the same notice, and you can see who has opened it.'
            : 'Messages from the school office. Everything sent to you is kept here.'
        }
        actions={
          canManage && (
            <Button
              icon={<Plus size={16} />}
              onClick={() => {
                setEditing(null);
                setComposeOpen(true);
              }}
            >
              {t('Write a notice')}
            </Button>
          )
        }
      />

      {board.loading && board.notices.length === 0 ? (
        <Loading label={t('Fetching the notice board')} variant="text" />
      ) : nothingAtAll ? (
        <EmptyState
          icon={<Megaphone size={22} />}
          title={t('Nothing to read')}
          description={
            canManage
              ? 'Nothing has been posted yet. Write a notice and every parent and teacher you send it to will see it here, and on the bell at the top of their screen.'
              : 'The school office has not posted anything at the moment. Notices appear here, and the bell at the top of the screen carries a count when something is new.'
          }
        />
      ) : (
        <div className="space-y-6">
          {/*
            The school's board, unlabelled when it is the only one showing.
            A heading over a single group is a heading nobody needs.
          */}
          {board.notices.length > 0 && (
            <section className="space-y-3">
              {platform.length > 0 && (
                <h3 className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">
                  {t('From your school')}
                </h3>
              )}
              {board.notices.map((notice) => (
                <SchoolNoticeCard
                  key={notice.id}
                  notice={notice}
                  school={settings}
                  classes={classes}
                  canManage={canManage}
                  isNew={wasUnread.has(notice.id)}
                  onEdit={() => {
                    setEditing(notice);
                    setComposeOpen(true);
                  }}
                  onDelete={() => setRemoving(notice)}
                />
              ))}
            </section>
          )}

          {platform.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">
                {t('From GetSchool')}
              </h3>
              {platform.map((notice) => (
                <PlatformNoticeCard key={notice.id} notice={notice} />
              ))}
            </section>
          )}
        </div>
      )}

      {/*
        The board is never taken down by a failed fetch — it is behind the bell
        on every screen in the app — so a failure is said here, under whatever
        did load, rather than thrown.
      */}
      {board.error && (
        <p className="mt-6 text-[13px] text-muted">
          {t('Your school\'s notices could not be fetched.')}{' '}
          <button type="button" onClick={board.reload} className="font-semibold text-brand-700 hover:underline dark:text-brand-400">
            {t('Try again')}
          </button>
        </p>
      )}

      <ComposeNotice
        open={composeOpen}
        editing={editing}
        onClose={() => {
          setComposeOpen(false);
          setEditing(null);
        }}
        onSaved={afterSave}
      />

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => void confirmRemove()}
        title={t('Remove this notice?')}
        message={
          <>
            <strong>{removing?.title}</strong> {t('comes off the board for everybody, including the people who have already read it. The record of who opened it goes with it.')}
          </>
        }
        confirmLabel={t('Remove')}
        tone="danger"
        loading={busy}
      />
    </>
  );
}
