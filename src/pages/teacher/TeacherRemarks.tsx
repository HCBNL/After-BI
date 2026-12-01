/**
 * The teacher's remark, one class at a time.
 *
 * WHY THIS SCREEN EXISTS AND WHY IT IS HERE RATHER THAN ON THE SCORE SHEET
 *
 * The intended order of work is: the teacher writes a sentence about each
 * child, and only then does the head sign the card off. But a remark cannot be
 * written before there is a report card to write it on, and a report card does
 * not exist until the office presses Compile — that is the step that turns
 * score sheets into `results` documents.
 *
 * So the order in practice is: teachers enter marks, the office compiles, and
 * this screen is where teachers do their half before the head does theirs. The
 * alternative was to let a teacher compile their own class, which means opening
 * the results write rule to every member of staff, and a compile also
 * recalculates position and class average for everybody in the class. One
 * teacher pressing it while another is still entering marks would publish a
 * position built from half a class.
 *
 * WHAT A TEACHER CAN AND CANNOT DO HERE
 *
 * One field. `firestore.rules` checks `affectedKeys().hasOnly([...])` against
 * the stored document, so even a modified client cannot use this screen to
 * change a mark, a position, or the head's sentence. A published card is out of
 * reach entirely — a correction to one of those goes through the office,
 * because it has already been shown to a parent.
 *
 * The class list is the teacher's own, from `teacherClasses`. A teacher who is
 * not assigned a class sees nothing to pick, which is the honest empty state.
 */

import { useT } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, MessageSquare, Sliders, Users } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  SearchInput,
  Select,
  useToast,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import type { ClassFilter } from '@/components/ClassPicker';
import { ClassSubjectBar } from '@/components/ClassSubjectBar';
import { CommentPicker } from '@/components/CommentPicker';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { useAsync, useDebounced } from '@/hooks/useAsync';
import { listResults, saveRatings, saveRemark, teachableClasses } from '@/lib/db';
import { bankFor, usedNumbers, type Comment } from '@/lib/comments';
import { cn } from '@/lib/cn';
import { AFFECTIVE_TRAITS, PSYCHOMOTOR_SKILLS, RATING_LABEL, ordinal } from '@/lib/grading';
import type { RatingScore, TermResult } from '@/types';
import { resultReadiness } from '@/lib/readiness';

export default function TeacherRemarks() {
  const t = useT();
  const { user } = useAuth();
  const { currentTerm, terms, classes, settings } = useSchool();
  const toast = useToast();

  /* '' when the school has no current term, exactly as before — the
     screen is gated on that case by `TermGate` in AppShell. */
  const [termId, setTermId] = useState(currentTerm?.id ?? '');
  const [filter, setFilter] = useState<ClassFilter>({});
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<TermResult | null>(null);
  const [rating, setRating] = useState<TermResult | null>(null);
  const debounced = useDebounced(search, 200);

  const myClasses = useMemo(() => teachableClasses(user, classes), [user, classes]);
  /* The office writes remarks for any class; see `teachableClasses`. */
  const office = user?.role === 'admin' || user?.role === 'superadmin';
  const classId = filter.classId ?? '';

  // Land on the teacher's first class rather than an empty picker.
  useEffect(() => {
    if (filter.classId || !myClasses.length) return;
    const first = myClasses[0];
    setFilter({ section: first.section, classId: first.id });
  }, [myClasses, filter.classId]);

  const bank: Comment[] = useMemo(
    () => bankFor((settings as { commentBank?: Comment[] } | undefined)?.commentBank),
    [settings],
  );

  const { data, loading, error, reload } = useAsync(
    async () => {
      if (!classId) return null;
      return { rows: await listResults({ termId, classId }) };
    },
    [termId, classId],
    // `key` so a row from the previous class is never on screen under this
    // class's heading — the same guard the score sheet needs, for the same
    // reason: the buttons here act on the row.
    { key: `${termId}|${classId}`, handleError: true },
  );

  const rows = data?.rows ?? [];

  const filtered = useMemo(() => {
    const q = debounced.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.studentName.toLowerCase().includes(q));
  }, [rows, debounced]);

  const written = rows.filter((r) => r.teacherRemark?.trim()).length;
  /*
   * What is still outstanding on this class, counted the same way the
   * office's publish gate counts it.
   *
   * The badge used to say only "18 of 30 written", which meant a teacher who
   * had written every remark saw a green tick and walked away with thirty
   * empty psychomotor tables behind them. Ratings were never counted
   * anywhere, which is exactly how a blank table reached a parent.
   */
  const readiness = useMemo(() => resultReadiness(rows), [rows]);
  const rated = rows.filter(
    (r) =>
      PSYCHOMOTOR_SKILLS.every((t) => (r.psychomotor?.[t] ?? 0) > 0) &&
      AFFECTIVE_TRAITS.every((t) => (r.affective?.[t] ?? 0) > 0),
  ).length;
  const ratedCount = (r: TermResult) =>
    Object.keys(r.affective ?? {}).length + Object.keys(r.psychomotor ?? {}).length;
  const locked = rows.filter((r) => r.status === 'published').length;

  return (
    <>
      <PageHeader
        title={t('Remarks & ratings')}
        description={t('Tap Ratings beside a child to score psychomotor and affective traits 1 to 5. They print on the report card.')}
      />

      <div className="mb-5 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          {/* One dropdown beside the term, rather than a field of class tiles
              above it — same reasoning as the score sheet. */}
          <ClassSubjectBar
            className="min-w-[9rem] flex-1"
            classes={myClasses}
            classId={filter.classId ?? ''}
            onClassChange={(id) => {
              const chosen = myClasses.find((c) => c.id === id);
              setFilter({ section: chosen?.section, classId: id });
            }}
          />
          <Select
            value={termId}
            onChange={(e) => setTermId(e.target.value)}
            aria-label={t('Term')}
            className="w-auto"
          >
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} · {t.sessionName}
              </option>
            ))}
          </Select>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t('Find a child')}
            className="min-w-[180px] flex-1"
          />
        </div>

        {rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
            <Badge tone={written === rows.length ? 'good' : 'neutral'} dot>
              {written} {t('of')} {rows.length} {t('remarks')}
            </Badge>
            {/* The half nobody was counting. */}
            <Badge tone={rated === rows.length ? 'good' : 'neutral'} dot>
              {rated} {t('of')} {rows.length} {t('rated')}
            </Badge>
            {locked > 0 && (
              <span>
                {locked} {t('already published — those are read-only now.')}
              </span>
            )}
          </div>
        )}

        {/*
          THE ONE SENTENCE THAT STOPS A BLANK CARD REACHING A PARENT.

          Drawn only while something is outstanding. It is the teacher's half
          of the same check the office sees before publishing, so the two
          never disagree about whether a class is finished.
        */}
        {rows.length > 0 && !readiness.ready && (
          <div className="rounded-xl border border-gold-400/50 bg-gold-50 px-3.5 py-3 dark:border-gold-400/30 dark:bg-gold-400/10">
            <p className="text-[13px] font-bold text-gold-900 dark:text-gold-200">
              {t('This class is not finished')}
            </p>
            {readiness.gaps.map((gap) => (
              <p key={gap.kind} className="mt-1 text-[12.5px] leading-relaxed text-gold-900/85 dark:text-gold-100/80">
                {gap.label}
              </p>
            ))}
            <p className="mt-1.5 text-[12.5px] text-gold-900/70 dark:text-gold-100/60">
              {t('The office cannot send these to parents until they are done.')}
            </p>
          </div>
        )}
      </div>

      {/*
        The empty state that is not an error. A teacher arriving before the
        office has compiled needs to be told that, not shown a blank list and
        left to wonder whether the app is broken.
      */}
      {error ? (
        <EmptyState
          icon={<MessageSquare size={22} />}
          title={t('Could not load this class')}
          description={error instanceof Error ? error.message : 'Try again in a moment.'}
        />
      ) : !myClasses.length ? (
        <EmptyState
          icon={<Users size={22} />}
          title={office ? 'This school has no classes yet' : 'No class is assigned to you yet'}
          description={
            office
              ? 'Create the year groups under Classes, and every class’s remarks appear here.'
              : 'Ask the office to add you to a class and this screen will fill itself in.'
          }
        />
      ) : loading || !data ? (
        <Card>
          <Loading label={t('Fetching the class')} variant="text" />
        </Card>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<MessageSquare size={22} />}
          title={t('Report cards for this class have not been built yet')}
          description={t('The office compiles results once every subject teacher has entered their marks. Your remarks can be written the moment that is done.')}
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-[var(--border-hairline)]">
            {filtered.map((row) => {
              const done = Boolean(row.teacherRemark?.trim());
              const published = row.status === 'published';
              return (
                <li key={row.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                  <span className="tabular mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg surface-sunken text-[12px] font-bold text-secondary">
                    {row.position}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-bold text-primary">
                      {row.studentName}
                    </p>
                    <p className="text-[11.5px] text-muted">
                      {ordinal(row.position)} {t('of')} {row.classSize} · {row.average.toFixed(1)}%
                    </p>

                    {done ? (
                      <p className="mt-1.5 text-[12.5px] italic leading-snug text-secondary">
                        “{row.teacherRemark}”
                        {row.teacherRemarkNo ? (
                          <span className="ml-1.5 not-italic text-muted">#{row.teacherRemarkNo}</span>
                        ) : (
                          <span className="ml-1.5 not-italic text-muted">your own words</span>
                        )}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[12.5px] text-muted">{t('No remark yet.')}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1 self-center">
                    {published ? (
                      <Badge tone="good" dot>
                        {t('published')}
                      </Badge>
                    ) : (
                      <>
                      <Button variant="ghost" size="sm" onClick={() => setRating(row)} title={t('Psychomotor and affective ratings')}>
                        <Sliders size={14} />
                        {t('Ratings')} {ratedCount(row)}/{AFFECTIVE_TRAITS.length + PSYCHOMOTOR_SKILLS.length}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setEditing(row)}>
                        {done ? (
                          <>
                            <CheckCircle2 size={14} />
                            {t('Change')}
                          </>
                        ) : (
                          <>
                            <MessageSquare size={14} />
                            {t('Write')}
                          </>
                        )}
                      </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}

            {filtered.length === 0 && (
              <li className="px-5 py-10 text-center text-sm text-muted">
                {t('No child here matches “')}{search}”.
              </li>
            )}
          </ul>
        </Card>
      )}

      {locked > 0 && rows.length > 0 && (
        <Alert tone="info" className="mt-4">
          {t('A published report card has already been shown to a parent, so its remark is fixed. Ask the office to unpublish the class if one has to be corrected.')}
        </Alert>
      )}

      {rating && (
        <RatingsDialog
          row={rating}
          onClose={() => setRating(null)}
          onSave={async (next) => {
            if (!user) return;
            const row = rating;
            try {
              await saveRatings(row.id, next, user);
              toast.success(t('Ratings saved'), row.studentName);
              setRating(null);
              reload();
            } catch (err) {
              toast.error(
                t('Could not save those ratings'),
                err instanceof Error ? err.message : 'Please try again.',
              );
            }
          }}
        />
      )}

      {editing && (
        <CommentPicker
          open
          onClose={() => setEditing(null)}
          bank={bank}
          audience="teacher"
          studentName={editing.studentName}
          studentId={editing.studentId}
          termId={editing.termId}
          average={editing.average}
          current={editing.teacherRemark}
          currentNo={editing.teacherRemarkNo}
          // The head's number, if they have already written one. Ranges do not
          // overlap, so this only bites for a school that added its own
          // entries to both — but that is exactly when it is needed.
          excludeNo={editing.principalRemarkNo}
          usedNumbers={usedNumbers(rows).teacher}
          onPick={async (text, n) => {
            if (!user) return;
            const row = editing;
            try {
              await saveRemark(row.id, 'teacher', text, n, user);
              toast.success(t('Remark saved'), row.studentName);
              reload();
            } catch (err) {
              toast.error(
                t('Could not save that remark'),
                err instanceof Error ? err.message : 'Please try again.',
              );
            }
          }}
        />
      )}
    </>
  );
}


/**
 * Conduct and skills, rated 5 to 1, for one child.
 *
 * A grid of buttons rather than fourteen dropdowns: a teacher does a whole
 * class in one sitting, and fourteen dropdowns per child is forty-two taps a
 * pupil. Tapping a rating that is already chosen clears it — an unrated trait
 * has to stay reachable, because "I have not judged this" is a real answer and
 * a teacher who mis-taps needs a way back to it.
 *
 * Nothing is pre-filled. Defaulting every trait to 3 would put an assessment
 * on a report card that nobody made, which is worse than a blank row.
 */
function RatingsDialog({
  row,
  onClose,
  onSave,
}: {
  row: TermResult;
  onClose: () => void;
  onSave: (next: {
    affective: Record<string, RatingScore>;
    psychomotor: Record<string, RatingScore>;
  }) => void;
}) {
  const t = useT();
  const [affective, setAffective] = useState<Record<string, RatingScore>>(row.affective ?? {});
  const [psychomotor, setPsychomotor] = useState<Record<string, RatingScore>>(row.psychomotor ?? {});
  const [busy, setBusy] = useState(false);

  const groups = [
    { title: t('Psychomotor skills'), traits: PSYCHOMOTOR_SKILLS, values: psychomotor, set: setPsychomotor },
    { title: t('Affective traits'), traits: AFFECTIVE_TRAITS, values: affective, set: setAffective },
  ] as const;

  const done = Object.keys(affective).length + Object.keys(psychomotor).length;
  const total = AFFECTIVE_TRAITS.length + PSYCHOMOTOR_SKILLS.length;

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={t('Conduct and skills')}
      description={`${row.studentName} · ${done} of ${total} rated`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button
            loading={busy}
            onClick={() => {
              setBusy(true);
              onSave({ affective, psychomotor });
            }}
          >
            {t('Save ratings')}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {groups.map((g) => (
          <div key={g.title}>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{g.title}</p>
              <span className="flex gap-1 pr-1 text-[10px] font-bold text-muted">
                {[5, 4, 3, 2, 1].map((n) => (
                  <span key={n} className="w-7 text-center">
                    {n}
                  </span>
                ))}
              </span>
            </div>

            <ul className="divide-y divide-[var(--border-hairline)] rounded-xl border border-hairline">
              {g.traits.map((trait) => (
                <li key={trait} className="flex items-center gap-2 px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-[13px] text-primary">{trait}</span>
                  <span className="flex gap-1">
                    {([5, 4, 3, 2, 1] as RatingScore[]).map((n) => {
                      const on = g.values[trait] === n;
                      return (
                        <button
                          key={n}
                          type="button"
                          title={RATING_LABEL[n]}
                          aria-label={`${trait}: ${RATING_LABEL[n]}`}
                          aria-pressed={on}
                          onClick={() =>
                            g.set((cur) => {
                              const next = { ...cur };
                              if (next[trait] === n) delete next[trait];
                              else next[trait] = n;
                              return next;
                            })
                          }
                          className={cn(
                            'h-7 w-7 rounded-lg border text-[11px] font-bold transition-colors',
                            on
                              ? 'border-brand-500 bg-brand-600 text-white'
                              : 'border-hairline text-muted hover:bg-[var(--surface-sunken)]',
                          )}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Modal>
  );
}
