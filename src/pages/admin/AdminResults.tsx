import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/lib/i18n';
import { useSearchParams } from 'react-router-dom';
import { HOLD_CHOICES, HOLD_MINUTES, holdLabel, holdRemaining, isHeld, isLive } from '@/lib/release';
import {
  CheckCircle2,
  Clock,
  Download,
  FileBarChart,
  MessageSquare,
  RefreshCw,
  Send,
  TrendingUp,
  Undo2,
  Users,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  SearchInput,
  StatTile,
  useToast,
  type Column,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync, useDebounced } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { ClassPicker, type ClassFilter } from '@/components/ClassPicker';
import { TermPicker } from '@/components/TermPicker';
import {
  compileResults,
  retractResults,
  releaseResultsNow,
  unpublishResults,
  listResults,
  publishResults,
  saveRemark,
} from '@/lib/db';
import { CommentPicker } from '@/components/CommentPicker';
import { bankFor, isRepeat, usedNumbers, type Comment } from '@/lib/comments';
import { useSchool } from '@/context/SchoolContext';
import { average, bandIn, ordinal, scaleForClass } from '@/lib/grading';
import type { TermResult } from '@/types';
import { cn } from '@/lib/cn';
import { classLabel } from '@/lib/classLabel';
import { resultReadiness } from '@/lib/readiness';

export default function AdminResults() {
  const t = useT();

  const { currentTerm, terms, classes, settings } = useSchool();
  const toast = useToast();
  const { user } = useAuth();
  /* '' when the school has no current term, exactly as before — the
     screen is gated on that case by `TermGate` in AppShell. */
  const [termId, setTermId] = useState(currentTerm?.id ?? '');
  const [filter, setFilter] = useState<ClassFilter>({});
  const [compiling, setCompiling] = useState(false);
  const [search, setSearch] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  /* How long this publish is held back for. See `lib/release.ts`. */
  const [hold, setHold] = useState<number>(HOLD_MINUTES);
  const [undoing, setUndoing] = useState<'retract' | 'release' | 'takedown' | null>(null);
  const [takeDownOpen, setTakeDownOpen] = useState(false);
  /*
   * A tick, once a minute, so the countdown is not stale.
   *
   * Only while something is actually being held — an interval running on
   * every results screen in the country to redraw a strip that is not there
   * is a background cost nobody asked for.
   */
  const [, setTick] = useState(0);
  const debounced = useDebounced(search, 200);

  /*
   * The head's remark, one child at a time.
   *
   * `editing` holds the row whose remark is open. The head edits the
   * principal's remark here; the teacher's is shown read-only beside it so
   * that whoever is signing off can see what has already been said about this
   * child before adding to it — which is the whole point of the second
   * signature, and was impossible before because nothing in the app displayed
   * a remark at all.
   */
  const [editing, setEditing] = useState<TermResult | null>(null);
  const bank: Comment[] = useMemo(
    () => bankFor((settings as { commentBank?: Comment[] } | undefined)?.commentBank),
    [settings],
  );

  /*
   * Land on the class the link named, or on the first one.
   *
   * The link matters more than it looks. The office now enters marks on
   * `/portal/admin/scores`, and the step straight after submitting a sheet is
   * compiling that same class — so the score grid hands the class and term
   * over in the address rather than dropping the head teacher on Primary 1
   * and letting them find JSS 2 again. Anything unrecognised is ignored and
   * the old behaviour stands.
   */
  const [params] = useSearchParams();
  const askedClassId = params.get('classId') ?? '';
  const askedTermId = params.get('termId') ?? '';

  useEffect(() => {
    if (!askedTermId || !terms.some((t) => t.id === askedTermId)) return;
    setTermId(askedTermId);
  }, [askedTermId, terms]);

  useEffect(() => {
    if (filter.classId || !classes.length) return;
    const asked = askedClassId ? classes.find((c) => c.id === askedClassId) : undefined;
    const landing = asked ?? classes[0];
    setFilter({ section: landing.section, classId: landing.id });
  }, [classes, filter.classId, askedClassId]);

  const classId = filter.classId ?? '';

  /*
   * The ladder this class is actually marked against, resolved once. Every
   * grade badge and the distribution chart below read it, so a school that
   * marks A–F never sees a WAEC letter on this screen again.
   */
  const theClass = classes.find((c) => c.id === classId);
  const scale = useMemo(
    () => scaleForClass(settings, { section: theClass?.section, className: theClass?.name }),
    [settings, theClass],
  );

  /*
   * `key` on the class. Switching class in the picker left the previous
   * class's broadsheet, average, pass rate and grade spread on screen under
   * the new class's name — and `exportBroadsheet` wrote a CSV of the wrong
   * class.
   */
  const { data: results, loading, reload } = useAsync(
    () => (classId ? listResults({ termId, classId }) : Promise.resolve([])),
    [termId, classId],
    /*
     * Deliberately NOT cached, unlike the lists and summaries. This screen
     * renders compiled marks and is where an administrator publishes them, so
     * it is the one place a figure that has just changed must not be shown from
     * memory even for the moment before the revalidation lands. The identity
     * `key` still stops the previous class's broadsheet appearing under the new
     * class's name.
     */
    { key: `${termId}|${classId}` },
  );

  const filtered = useMemo(() => {
    let rows = results ?? [];
    if (debounced) {
      const q = debounced.toLowerCase();
      rows = rows.filter((r) => r.studentName.toLowerCase().includes(q) || r.admissionNo.toLowerCase().includes(q));
    }
    return [...rows].sort((a, b) => a.position - b.position);
  }, [results, debounced]);

  const stats = useMemo(() => {
    if (!results?.length) return null;
    const averages = results.map((r) => r.average);
    // The school's own ladder, not the WAEC one. This chart used to report a
    // primary school's results in grades that school does not use.
    const distribution = scale.map((band) => ({
      label: band.grade,
      value: results.reduce(
        (count, result) => count + result.subjects.filter((s) => s.total >= band.min && s.total <= band.max).length,
        0,
      ),
      tone:
        band.tone === 'excellent' ? 'var(--series-7)'
        : band.tone === 'good' ? 'var(--series-1)'
        : band.tone === 'credit' ? 'var(--series-2)'
        : band.tone === 'pass' ? 'var(--series-5)'
        : 'var(--series-8)',
    }));

    return {
      classAverage: average(averages),
      highest: Math.max(...averages),
      lowest: Math.min(...averages),
      passRate: Math.round((results.filter((r) => r.average >= 50).length / results.length) * 100),
      distribution,
      published: results.filter((r) => isLive(r)).length,
    };
  }, [results]);

  /*
   * What state this class's publish is in.
   *
   * Taken from the cards themselves rather than a flag on the class, because
   * the cards are what a family reads and they are the only thing that can
   * be wrong. `held` is the one that matters: published, inside the hold,
   * nobody outside this office able to see a thing.
   */
  /*
   * What is still missing before a parent should see any of this.
   *
   * Computed here rather than only at publish, so the office can see the
   * gaps while the class is still a draft and chase the right teacher,
   * instead of discovering them in a dialog at five o'clock on the last day
   * of term.
   */
  const readiness = useMemo(() => resultReadiness(results ?? []), [results]);

  const release = useMemo(() => {
    const rows = results ?? [];
    const held = rows.filter((r) => isHeld(r));
    const out = rows.filter((r) => isLive(r));
    const longest = held.reduce((most, r) => Math.max(most, holdRemaining(r)), 0);
    return { held: held.length, out: out.length, remaining: longest };
  }, [results]);

  useEffect(() => {
    if (!release.held) return;
    const timer = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(timer);
  }, [release.held]);

  const selectedClass = classes.find((c) => c.id === classId);
  const selectedTerm = terms.find((t) => t.id === termId);

  const columns: Column<TermResult>[] = [
    {
      key: 'position',
      header: 'Pos.',
      align: 'center',
      width: '64px',
      sortValue: (r) => r.position,
      cell: (r) => (
        <span
          className={`inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-1.5 text-[12px] font-bold tabular ${
            r.position <= 3
              ? 'bg-gold-100 text-gold-800 dark:bg-gold-900/40 dark:text-gold-300'
              : 'text-secondary'
          }`}
        >
          {r.position}
        </span>
      ),
    },
    {
      key: 'student',
      header: 'Student',
      sortValue: (r) => r.studentName,
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-bold text-primary">{r.studentName}</p>
          <p className="truncate font-mono text-[11.5px] text-muted">{r.admissionNo}</p>
        </div>
      ),
    },
    {
      key: 'subjects',
      header: 'Subjects',
      align: 'center',
      hideOnMobile: true,
      cell: (r) => <span className="tabular text-[13px] text-secondary">{r.subjectCount}</span>,
    },
    {
      key: 'total',
      header: 'Total',
      align: 'center',
      hideOnMobile: true,
      sortValue: (r) => r.totalScore,
      cell: (r) => <span className="tabular text-[13px] text-secondary">{r.totalScore}</span>,
    },
    {
      key: 'average',
      header: 'Average',
      align: 'center',
      sortValue: (r) => r.average,
      cell: (r) => {
        const band = bandIn(scale, r.average);
        return (
          <span
            className={`tabular text-[13.5px] font-bold ${
              band.tone === 'fail' ? 'text-status-critical' : 'text-primary'
            }`}
          >
            {r.average.toFixed(1)}%
          </span>
        );
      },
    },
    {
      key: 'grade',
      header: 'Grade',
      align: 'center',
      cell: (r) => {
        const band = bandIn(scale, r.average);
        return (
          <Badge
            tone={
              band.tone === 'fail' ? 'critical'
              : band.tone === 'pass' ? 'warning'
              : band.tone === 'credit' ? 'info'
              : 'good'
            }
          >
            {band.grade}
          </Badge>
        );
      },
    },
    {
      key: 'attendance',
      header: 'Attendance',
      align: 'center',
      hideOnMobile: true,
      cell: (r) => (
        <span className="tabular text-[12.5px] text-muted">
          {r.attendance.present}/{r.attendance.daysOpen}
        </span>
      ),
    },
    {
      key: 'remark',
      header: 'Remarks',
      align: 'center',
      width: '110px',
      cell: (r) => {
        // A head who has copied the teacher's sentence has published a card
        // that says one thing twice. Flagged in the table, not just inside the
        // dialog, so it is visible while scanning a whole class.
        const repeated = isRepeat(r.teacherRemark, r.principalRemark);
        return (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditing(r)}
            className={repeated ? 'text-status-warning' : undefined}
          >
            <MessageSquare size={14} />
            {repeated ? 'Repeated' : r.principalRemarkNo ? `#${r.principalRemarkNo}` : 'Edit'}
          </Button>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right',
      /*
        "held" rather than "pending", because `pending` is a word about the
        database and "held" is the thing that is true: it is published and it
        has not gone anywhere.
      */
      cell: (r) => (
        <Badge
          tone={
            isLive(r) ? 'good' : isHeld(r) ? 'warning' : r.status === 'approved' ? 'info' : 'neutral'
          }
          dot
        >
          {isHeld(r) ? 'held' : isLive(r) ? 'published' : r.status}
        </Badge>
      ),
    },
  ];

  const doCompile = async () => {
    if (!classId || !user) return;
    setCompiling(true);
    try {
      const { compiled, skipped } = await compileResults(termId, classId, user);
      toast.success(
        `${compiled} report cards built`,
        skipped ? `${skipped} children have no marks entered yet.` : 'Review them, then publish.',
      );
      reload();
    } catch (error) {
      toast.error(t('Could not compile'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setCompiling(false);
    }
  };

  const doPublish = async () => {
    setPublishing(true);
    try {
      /*
       * `anyway` is set because this screen has already shown the gaps in
       * the dialog the user just pressed through. The guard in
       * `publishResults` is still what protects every other caller.
       */
      const count = await publishResults(termId, classId, user ?? undefined, hold, {
        anyway: !readiness.ready,
      });
      toast.success(
        hold > 0 ? 'Held, not sent yet' : 'Results published',
        hold > 0
          ? `${count} report cards go out in ${holdLabel(hold * 60_000)}. You can pull them back until then.`
          : `${count} report cards released. Families can see them in the portal now.`,
      );
      reload();
    } catch (error) {
      toast.error(t('Could not publish'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setPublishing(false);
      setConfirmOpen(false);
    }
  };

  /** Pull the whole class back while it is still being held. */
  const doRetract = async () => {
    setUndoing('retract');
    try {
      const count = await retractResults(termId, classId, user ?? undefined);
      toast.success(t('Pulled back'), `${count} report cards never went out. The marks are editable again.`);
      reload();
    } catch (error) {
      toast.error(t('Could not pull it back'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setUndoing(null);
    }
  };

  /** Stop waiting out the hold. */
  const doReleaseNow = async () => {
    setUndoing('release');
    try {
      const count = await releaseResultsNow(termId, classId, user ?? undefined);
      toast.success(t('Sent'), `${count} report cards are with families now.`);
      reload();
    } catch (error) {
      toast.error(t('Could not send it'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setUndoing(null);
    }
  };

  /** Take a class back down after it has already gone out. */
  const doTakeDown = async () => {
    setUndoing('takedown');
    try {
      const count = await unpublishResults(termId, classId, user ?? undefined);
      toast.success(t('Taken down'), `${count} report cards are no longer visible to families.`);
      reload();
    } catch (error) {
      toast.error(t('Could not take it down'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setUndoing(null);
      setTakeDownOpen(false);
    }
  };

  const exportBroadsheet = () => {
    if (!filtered.length) return;
    const subjects = filtered[0].subjects.map((s) => s.subjectName);
    const header = ['Position', 'Admission No', 'Student', ...subjects, 'Total', 'Average'];
    const rows = filtered.map((r) => [
      r.position,
      r.admissionNo,
      r.studentName,
      ...subjects.map((name) => r.subjects.find((s) => s.subjectName === name)?.total ?? ''),
      r.totalScore,
      r.average.toFixed(1),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `broadsheet-${selectedClass?.name.replace(/\s/g, '')}-${selectedTerm?.name.replace(/\s/g, '')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(t('Broadsheet exported'), `${filtered.length} students written to CSV.`);
  };

  return (
    <>
      <PageHeader
        title={t('Results')}

        actions={
          <>
            <Button variant="outline" icon={<Download size={16} />} onClick={exportBroadsheet} disabled={!filtered.length}>
              {t('Export broadsheet')}
            </Button>
            <Button variant="outline" icon={<RefreshCw size={16} />} onClick={doCompile} loading={compiling}>
              {t('Compile')}
            </Button>
            {/*
              One button, three states.

              Publish while nothing is out; Send now while it is being held,
              because that is the only thing left to decide; Take down once
              it has gone, which is a different act and says so.
            */}
            {release.held > 0 ? (
              <Button icon={<Send size={16} />} onClick={() => void doReleaseNow()} loading={undoing === 'release'}>
                {t('Send now')}
              </Button>
            ) : release.out > 0 ? (
              <Button
                variant="outline"
                icon={<Undo2 size={16} />}
                onClick={() => setTakeDownOpen(true)}
                loading={undoing === 'takedown'}
              >
                {t('Take down')}
              </Button>
            ) : (
              <Button icon={<Send size={16} />} onClick={() => setConfirmOpen(true)} disabled={!filtered.length}>
                {t('Publish class')}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          {/*
            THE HOLD, WHILE IT LASTS.

            The one thing a head teacher needs to know in this hour is that
            nothing has gone out yet and roughly how long is left to change
            their mind. So it says exactly that, in words, with the undo
            next to it rather than buried in a menu — the whole point of the
            hold is that pulling it back has to be easier than the mistake
            was.
          */}
          {release.held > 0 && (
            <div className="flex flex-wrap items-start gap-3 rounded-[var(--radius-card)] border border-[#fab219]/40 bg-[#fab219]/10 px-4 py-3.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#fab219]/20 text-[#8a6100] dark:text-[#fab219]">
                <Clock size={16} aria-hidden />
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold text-primary">{t('Held — nothing has gone out yet')}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-secondary">
                  {release.held} {t('report')} {release.held === 1 ? 'card goes' : 'cards go'} to families in{' '}
                  <strong className="text-primary">{holdLabel(release.remaining)}</strong>{t('. Until then no parent can open them, and the marks underneath can still be corrected.')}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  icon={<Undo2 size={14} />}
                  onClick={() => void doRetract()}
                  loading={undoing === 'retract'}
                >
                  {t('Pull it back')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Send size={14} />}
                  onClick={() => void doReleaseNow()}
                  loading={undoing === 'release'}
                >
                  {t('Send it now')}
                </Button>
              </div>
            </div>
          )}

          {/*
            WHAT IS STILL MISSING, SAID BEFORE ANYBODY PRESSES PUBLISH.

            Drawn whenever a class has been compiled and is not finished, and
            only then — a complete class gets no banner, because a product
            that congratulates you for doing your job is a product you stop
            reading. Every line names the children, so the office knows which
            teacher to ask rather than only that somebody is behind.
          */}
          {!readiness.ready && readiness.total > 0 && release.out === 0 && (
            <div className="rounded-2xl border border-gold-400/50 bg-gold-50 p-4 dark:border-gold-400/30 dark:bg-gold-400/10">
              <p className="text-[14px] font-bold text-gold-900 dark:text-gold-200">
                {t('Not ready for parents yet')}
              </p>
              <ul className="mt-2 space-y-1.5">
                {readiness.gaps.map((gap) => (
                  <li key={gap.kind} className="text-[13px] leading-relaxed text-gold-900/85 dark:text-gold-100/85">
                    <span className="font-semibold">{gap.label}</span>
                    {gap.names.length > 0 && (
                      <span className="text-gold-900/65 dark:text-gold-100/60">
                        {' '}
                        {gap.names.join(', ')}
                        {gap.count > gap.names.length ? ` and ${gap.count - gap.names.length} more` : ''}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-2.5 text-[12.5px] text-gold-900/70 dark:text-gold-100/60">
                {t('The subject teacher fills these in under Remarks. You can publish anyway, and the card will go out with those parts blank.')}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <ClassPicker
              classes={classes}
              value={filter}
              onChange={setFilter}
              className="w-auto min-w-[200px]"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            {/* Session then term. A flat list of every term the school has
                ever run is unreadable by year three — see `TermPicker.tsx`. */}
            <TermPicker
              terms={terms}
              value={termId}
              onChange={setTermId}
              label={null}
              markClosed
              className="min-w-[260px]"
            />
            <div className="min-w-[200px] flex-1">
              <SearchInput value={search} onChange={setSearch} placeholder={t('Find a student…')} />
            </div>
          </div>
        </div>
      </PageHeader>

      {results?.length === 0 && !loading && (
        <Alert tone="info" className="mb-5" title={t('Nothing compiled for this class yet')}>
          {t('Press')} <strong>{t('Compile')}</strong> to build the report cards from the marks teachers have entered.
        </Alert>
      )}

      {/*
        Gated on `loading` alone.

        This used to be `loading || !stats`, and `stats` is null whenever the
        class has nothing compiled — so four shimmering blocks animated forever
        underneath the alert that had already explained why. A permanent
        animation on a cheap Android phone is battery, jank, and a screen that
        looks like it is still working when it has finished.
      */}
      <div className="gs-tiles grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? (
          <Loading label={t('Compiling the figures')} className="col-span-full" variant="cards" rows={3} />
        ) : !stats ? null : (
          <>
            <StatTile
              label={t('Class average')}
              value={`${stats.classAverage.toFixed(1)}%`}

              icon={<TrendingUp size={17} />}
              tone="brand"
            />
            <StatTile
              label={t('Highest average')}
              value={`${stats.highest.toFixed(1)}%`}

              icon={<FileBarChart size={17} />}
              tone="good"
            />
            <StatTile
              label={t('Pass rate')}
              value={`${stats.passRate}%`}

              icon={<CheckCircle2 size={17} />}
              tone={stats.passRate >= 80 ? 'good' : stats.passRate >= 60 ? 'warning' : 'critical'}
            />
            <StatTile
              label={t('Published')}
              value={`${stats.published} / ${filtered.length}`}

              icon={<Users size={17} />}
              tone="gold"
            />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.6fr]">
        

        <Card padded={false}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-4">
            <div>
              <h3 className="text-[15px] font-bold text-primary">{t('Top of the class')}</h3>
              <p className="mt-0.5 text-[12.5px] text-muted">
                {classLabel(selectedClass)} · {selectedTerm?.name}
              </p>
            </div>
          </div>
          <ol className="divide-y divide-[var(--border-hairline)]">
            {filtered.slice(0, 6).map((result) => (
              <li key={result.id} className="flex items-center gap-3 px-5 py-3">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold tabular ${
                    result.position === 1
                      ? 'bg-gold-400 text-gold-950'
                      : result.position <= 3
                        ? 'bg-gold-100 text-gold-800 dark:bg-gold-900/40 dark:text-gold-300'
                        : 'surface-sunken text-secondary'
                  }`}
                >
                  {result.position}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-bold text-primary">{result.studentName}</p>
                  <p className="text-[11.5px] text-muted">
                    {ordinal(result.position)} {t('of')} {result.classSize} · {result.subjectCount} {t('subjects')}
                  </p>
                </div>
                <span className="shrink-0 text-[14px] font-bold tabular text-primary">
                  {result.average.toFixed(1)}%
                </span>
              </li>
            ))}
            {!loading && filtered.length === 0 && (
              <li className="px-5 py-10 text-center text-sm text-muted">{t('No results compiled for this class yet.')}</li>
            )}
          </ol>
        </Card>
      </div>

      <div className="mt-6">
        <DataTable
          rows={filtered}
          columns={columns}
          getRowId={(r) => r.id}
          loading={loading}
          dense
          emptyIcon={<FileBarChart size={24} />}
          emptyTitle="No results for this class and term"
          emptyDescription="Teachers may not have submitted their score sheets yet."
        />
      </div>

      {editing && (
        <CommentPicker
          open
          onClose={() => setEditing(null)}
          bank={bank}
          audience="principal"
          studentName={editing.studentName}
          studentId={editing.studentId}
          termId={editing.termId}
          average={editing.average}
          current={editing.principalRemark}
          currentNo={editing.principalRemarkNo}
          // The teacher has already signed one sentence onto this sheet; the
          // head cannot be offered it a second time.
          excludeNo={editing.teacherRemarkNo}
          usedNumbers={usedNumbers(filtered).principal}
          onPick={async (text, n) => {
            if (!user) return;
            const row = editing;
            try {
              await saveRemark(row.id, 'principal', text, n, user);
              toast.success(t('Remark saved'), row.studentName);
              reload();
            } catch (error) {
              toast.error(
                t('Could not save that remark'),
                error instanceof Error ? error.message : 'Please try again.',
              );
            }
          }}
        />
      )}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={doPublish}
        loading={publishing}
        title={`Publish ${classLabel(selectedClass) || 'class'} results?`}
        confirmLabel={
          !readiness.ready
            ? 'Publish anyway'
            : hold > 0
              ? `Publish, held for ${holdLabel(hold * 60_000)}`
              : 'Send it out now'
        }
        message={
          <>
            <span className="block">
              {filtered.length} report card{filtered.length === 1 ? '' : 's'}{t(', readable in full and free — there is nothing to buy and no code to enter.')}
            </span>

            {/*
              The gaps again, here, where the decision is actually made.
              A banner further up the page is read once and forgotten; this
              is the last thing between an incomplete card and a parent.
            */}
            {!readiness.ready && (
              <span className="mt-3 block rounded-xl border border-gold-400/50 bg-gold-50 p-3 dark:border-gold-400/30 dark:bg-gold-400/10">
                <span className="block text-[13px] font-bold text-gold-900 dark:text-gold-200">
                  {t('These cards are not finished')}
                </span>
                {readiness.gaps.map((gap) => (
                  <span key={gap.kind} className="mt-1 block text-[12.5px] text-gold-900/85 dark:text-gold-100/80">
                    {gap.label}
                  </span>
                ))}
                <span className="mt-1.5 block text-[12.5px] text-gold-900/70 dark:text-gold-100/60">
                  {t('Publishing now sends them with those parts blank.')}
                </span>
              </span>
            )}

            {/*
              THE HOLD, CHOSEN HERE RATHER THAN ASSUMED.

              A head teacher publishing the whole school on the last day of
              term wants the hour; one re-publishing a single corrected class
              at four o'clock does not. Asking costs one tap and removes the
              need for either of them to work around the other's default.
            */}
            <span className="mt-4 block space-y-2">
              {HOLD_CHOICES.map((choice) => (
                <button
                  key={choice.minutes}
                  type="button"
                  onClick={() => setHold(choice.minutes)}
                  aria-pressed={hold === choice.minutes}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors',
                    hold === choice.minutes
                      ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/30'
                      : 'border-hairline hover:bg-[var(--surface-sunken)]',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                      hold === choice.minutes ? 'border-brand-600 bg-brand-600' : 'border-[var(--border-strong)]',
                    )}
                  >
                    {hold === choice.minutes && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold text-primary">{choice.label}</span>
                    <span className="block text-[12.5px] text-muted">{choice.hint}</span>
                  </span>
                </button>
              ))}
            </span>

            <span className="mt-3 block text-[12.5px] text-muted">
              {hold > 0
                ? 'Nothing reaches a family until the hold runs out, and you can pull the whole class back until then.'
                : 'Families can open them the moment you press this.'}
            </span>
          </>
        }
      />

      <ConfirmDialog
        open={takeDownOpen}
        onClose={() => setTakeDownOpen(false)}
        onConfirm={() => void doTakeDown()}
        loading={undoing === 'takedown'}
        tone="danger"
        title={`Take ${classLabel(selectedClass) || 'this class'} back down?`}
        confirmLabel={t('Take it down')}
        message={
          <>
            {/*
              Said plainly, because it is the difference between this and a
              retraction. Inside the hold nobody could have seen anything;
              here they could, and taking it down does not unsee it.
            */}
            {t('These')} {release.out} report card{release.out === 1 ? '' : 's'} {t('have already gone out, so families may have opened them. Taking them down hides them again while you correct something — it does not undo anyone having read one. Nothing is deleted: the marks, the remarks and the ratings all stay.')}
          </>
        }
      />
    </>
  );
}
