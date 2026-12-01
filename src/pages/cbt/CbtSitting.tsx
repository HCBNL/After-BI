/**
 * One CBT sitting, from both sides of the staffroom.
 *
 *   office    the exam address and QR code for the lab computers, the PIN
 *             slips, a new PIN for a pupil who lost theirs or locked it, PINs
 *             for anybody admitted since, and closing or cancelling.
 *   both      who has signed in and handed in, theory marking, and THE SCORE
 *             SHEET — admission number, name, score, in exactly the order the
 *             score-entry grid lists the class. That order is the whole reason
 *             teachers will accept this: they type straight down a column.
 *
 * Nothing here writes to the broadsheet. The teacher types the scores in by
 * hand, the same as for a paper exam; the app's job ends at the sheet.
 */

import { useT } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  Copy,
  Download,
  KeyRound,
  Lock,
  PenLine,
  Printer,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  SegmentedControl,
  StatTile,
  useToast,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { useSchoolBrand } from '@/context/BrandContext';
import {
  cancelSitting,
  closeSitting,
  getSitting,
  listAttempts,
  listSittingPins,
  listStudents,
  reissuePin,
  saveTheoryMarks,
  syncSittingRoll,
} from '@/lib/db';
import {
  ATTEMPT_LABEL,
  PHASE_LABEL,
  PHASE_TONE,
  attemptState,
  buildScoreSheet,
  examUrl,
  sittingPhase,
  theoryItems,
  totalMarks,
  unmarkedTheory,
} from '@/lib/cbt';
import { saveScoreSheetPdf, saveSlipsPdf, sittingWindow } from '@/lib/cbtPdf';
import { classLabel } from '@/lib/classLabel';
import { getActiveSchool } from '@/lib/tenant';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { ExamAttempt, ExamSitting, SittingPin } from '@/types';
import { Hint } from '@/components/ui/Hint';

export default function CbtSitting() {
  const t = useT();
  const { sittingId = '' } = useParams();
  const { user } = useAuth();
  const { classById, settings } = useSchool();
  const school = useSchoolBrand();
  const toast = useToast();
  const isOffice = user?.role === 'admin' || user?.role === 'superadmin';

  const { data, loading, error, reload } = useAsync(
    async () => {
      const sitting = await getSitting(sittingId);
      if (!sitting) return null;
      if (sitting.status === 'purged') return { sitting, attempts: [], roster: [], pins: [] as SittingPin[] };
      const [attempts, roster, pins] = await Promise.all([
        listAttempts(sitting),
        listStudents({ classId: sitting.classId }),
        isOffice ? listSittingPins(sitting.id) : Promise.resolve([] as SittingPin[]),
      ]);
      return { sitting, attempts, roster, pins };
    },
    [sittingId, isOffice],
    { key: sittingId, handleError: true, label: t('The sitting') },
  );

  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'close' | 'cancel' | null>(null);
  const [reissuing, setReissuing] = useState<SittingPin | null>(null);
  const [marking, setMarking] = useState<string | null>(null);
  const [scale, setScale] = useState<'raw' | 'exam'>('raw');

  const sitting = data?.sitting;
  const attempts = useMemo(() => data?.attempts ?? [], [data]);
  const byStudent = useMemo(() => new Map(attempts.map((a) => [a.studentId, a])), [attempts]);
  const cls = sitting ? classById(sitting.classId) : undefined;
  const label = classLabel(cls) || sitting?.className || '';
  const outOf = sitting ? totalMarks(sitting) : 0;
  const examWeight = settings.assessmentWeights?.exam ?? 0;
  const scaleTo = scale === 'exam' && examWeight && examWeight !== outOf ? examWeight : undefined;

  const sheet = useMemo(
    () => (sitting ? buildScoreSheet(data?.roster ?? [], attempts, sitting.paper, outOf, scaleTo) : null),
    [sitting, data?.roster, attempts, outOf, scaleTo],
  );

  /* Pupils with theory to mark, in broadsheet order — the order the teacher will read the scripts in. */
  const markable = useMemo(() => {
    if (!sitting?.theoryCount || !sheet) return [];
    return [...sheet.rows, ...sheet.extra].filter((r) => r.attempt).map((r) => r.attempt!) as ExamAttempt[];
  }, [sitting, sheet]);

  if (loading && !data) return <Loading label={t('Opening the sitting')} />;
  if (error) {
    return (
      <Card>
        <EmptyState
          title={t('This sitting could not be opened')}
          description={
            /permission/i.test(error.message)
              ? 'It is for a class or subject you do not take. Ask the office if that is wrong.'
              : error.message
          }
          action={<BackLink />}
        />
      </Card>
    );
  }
  if (!sitting) {
    return (
      <Card>
        <EmptyState title={t('No such sitting')} description={t('It may have been cancelled.')} action={<BackLink />} />
      </Card>
    );
  }

  const phase = sittingPhase(sitting);
  const signedIn = attempts.length;
  const handedIn = attempts.filter((a) => attemptState(a) === 'submitted' || attemptState(a) === 'timed-out').length;
  const toMark = sitting.paper ? attempts.filter((a) => unmarkedTheory(a, sitting.paper!) > 0).length : 0;
  const url = examUrl(getActiveSchool() ?? '');

  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    try {
      await work();
    } catch (e) {
      toast.error(t('That did not go through'), e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const downloadSheet = () =>
    run('sheet', async () => {
      if (!sheet) return;
      const toRow = (r: (typeof sheet.rows)[number]) => ({ admissionNo: r.admissionNo, name: r.name, score: r.printed });
      await saveScoreSheetPdf({
        sitting,
        school,
        classLabel: label,
        rows: sheet.rows.map(toRow),
        extra: sheet.extra.map(toRow),
        outOf: scaleTo ?? outOf,
        scaleNote: scaleTo ? `Scores rescaled from ${outOf} to ${scaleTo}.` : undefined,
        anyPending: sheet.anyPending,
      });
    });

  /* ---------------------------------------------------- after the purge */

  if (sitting.status === 'purged') {
    const s = sitting.summary;
    return (
      <>
        <PageHeader title={`${sitting.subjectName} · ${label}`} description={`${sitting.termName} · ${sittingWindow(sitting)}`} />
        <BackLink />
        <Card className="mt-4">
          <CardHeader
            title={t('Archived')}
            subtitle={t('The pupils’ answers were deleted thirty days after the sitting closed. This summary is what is kept.')}
          />
          {s ? (
            <div className="gs-tiles grid gap-3 sm:grid-cols-4">
              <StatTile label={t('Sat')} value={`${s.sat} / ${s.roll}`} />
              <StatTile label={t('Highest')} value={s.highest ?? '—'} hint={`out of ${s.outOf}`} />
              <StatTile label={t('Average')} value={s.average ?? '—'} hint={`out of ${s.outOf}`} />
              <StatTile label={t('Lowest')} value={s.lowest ?? '—'} hint={`out of ${s.outOf}`} />
            </div>
          ) : (
            <p className="text-sm text-muted">{t('No summary was recorded.')}</p>
          )}
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`${sitting.subjectName} · ${label}`}
        description={`${sitting.termName} · ${sittingWindow(sitting)} · ${sitting.durationMinutes} minutes each · ${sitting.objectiveCount} objective${
          sitting.theoryCount ? ` + ${sitting.theoryCount} theory` : ''
        } · out of ${outOf}`}
        actions={
          <Button variant="outline" icon={<RefreshCw size={15} />} onClick={reload} loading={loading}>
            {t('Refresh')}
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <BackLink />
        <Badge tone={PHASE_TONE[phase]} dot={phase === 'live'}>
          {PHASE_LABEL[phase]}
        </Badge>
        {sitting.topic && <span className="text-[13px] text-muted">{sitting.topic}</span>}
      </div>

      <div className="gs-tiles mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t('On the roll')} value={sitting.roll} />
        <StatTile label={t('Signed in')} value={signedIn} />
        <StatTile label={t('Handed in')} value={handedIn} />
        <StatTile label={t('Theory to mark')} value={toMark} tone={toMark ? 'warning' : 'brand'} />
      </div>

      {/* --------------------------------------------------- office: entry */}
      {isOffice && (
        <Card className="mb-5">
          <CardHeader
            icon={<KeyRound size={18} />}
            title={t('Getting pupils in')}
            subtitle={t('Open this address on every lab computer. Pupils type their admission number and the PIN on their slip.')}
          />
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <QrCode url={url} />
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg surface-sunken px-3 py-2 text-[13px]">{url}</code>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Copy size={14} />}
                  onClick={() => {
                    void navigator.clipboard?.writeText(url);
                    toast.success(t('Address copied'));
                  }}
                >
                  {t('Copy')}
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  icon={<Printer size={15} />}
                  loading={busy === 'slips'}
                  onClick={() =>
                    run('slips', async () => {
                      await saveSlipsPdf({ sitting, pins: data?.pins ?? [], school, url, classLabel: label });
                    })
                  }
                  disabled={!data?.pins.length}
                >
                  {t('PIN slips (PDF)')}
                </Button>
                <Button
                  variant="outline"
                  icon={<UserPlus size={15} />}
                  loading={busy === 'sync'}
                  onClick={() =>
                    run('sync', async () => {
                      const added = await syncSittingRoll(sitting, user!);
                      toast.success(added ? `${added} PIN${added === 1 ? '' : 's'} added` : 'Everybody already has a PIN');
                      if (added) reload();
                    })
                  }
                  disabled={sitting.status !== 'open'}
                >
                  {t('PINs for new pupils')}
                </Button>
                {sitting.status === 'open' && (
                  <Button variant="outline" icon={<Lock size={15} />} onClick={() => setConfirm('close')}>
                    {t('Close now')}
                  </Button>
                )}
                {signedIn === 0 && (
                  <Button variant="ghost" icon={<Ban size={15} />} onClick={() => setConfirm('cancel')}>
                    {t('Cancel sitting')}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* ------------------------------------------------------ score sheet */}
      <Card className="mb-5" padded={false}>
        <div className="flex flex-col gap-3 border-b border-hairline p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-primary">
              {t('Score sheet')}
              <Hint label={t('About the score sheet')}>{t('Same order as the')} {label} {t('score entry sheet. Type straight down the column.')}</Hint>
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {examWeight > 0 && examWeight !== outOf && (
              <SegmentedControl
                size="sm"
                value={scale}
                onChange={setScale}
                options={[
                  { value: 'raw', label: `Out of ${outOf}` },
                  { value: 'exam', label: `Out of ${examWeight}` },
                ]}
              />
            )}
            <Button icon={<Download size={15} />} loading={busy === 'sheet'} onClick={downloadSheet}>
              {t('Score sheet (PDF)')}
            </Button>
          </div>
        </div>

        {sheet?.anyPending && (
          <div className="px-4 pt-4 sm:px-5">
            <Alert tone="warning" title={t('Some theory is not marked yet')}>
              {t('Scores marked * are objectives plus whatever theory has been marked so far. Mark the rest before you type them in.')}
            </Alert>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="text-left text-[11.5px] uppercase tracking-wide text-muted">
                <th className="w-12 px-4 py-2.5 text-right sm:px-5">S/N</th>
                <th className="px-3 py-2.5">{t('Admission No.')}</th>
                <th className="px-3 py-2.5">{t('Name')}</th>
                <th className="px-3 py-2.5 text-center">{t('Score (/')}{scaleTo ?? outOf})</th>
                <th className="px-3 py-2.5">{t('Status')}</th>
                {isOffice && <th className="px-3 py-2.5">PIN</th>}
                <th className="px-4 py-2.5 sm:px-5" />
              </tr>
            </thead>
            <tbody>
              {sheet?.rows.map((row, i) => {
                const pin = data?.pins.find((p) => p.studentId === row.studentId);
                const state = attemptState(byStudent.get(row.studentId));
                return (
                  <tr key={row.studentId} className="border-t border-hairline">
                    <td className="px-4 py-2.5 text-right tabular-nums text-muted sm:px-5">{i + 1}</td>
                    <td className="px-3 py-2.5 tabular-nums">{row.admissionNo}</td>
                    <td className="px-3 py-2.5 font-semibold text-primary">{row.name}</td>
                    <td className={cn('px-3 py-2.5 text-center font-bold tabular-nums', row.total === null && 'text-muted')}>
                      {row.printed}
                    </td>
                    <td className="px-3 py-2.5 text-[12.5px] text-muted">
                      {ATTEMPT_LABEL[state]}
                      {row.pending > 0 && <span className="text-[#8a6100] dark:text-[#fab219]"> {t('· theory to mark')}</span>}
                    </td>
                    {isOffice && (
                      <td className="px-3 py-2.5">
                        {pin ? (
                          <span className="flex items-center gap-2">
                            <code className="tabular-nums">{pin.pin}</code>
                            {pin.locked && <Badge tone="critical">{t('Locked')}</Badge>}
                            {sitting.status === 'open' && state !== 'submitted' && (
                              <button
                                type="button"
                                className="text-[12px] font-semibold text-brand-700 hover:underline dark:text-brand-300"
                                onClick={() => setReissuing(pin)}
                              >
                                {t('New PIN')}
                              </button>
                            )}
                          </span>
                        ) : (
                          <span className="text-[12px] text-muted">{t('No PIN')}</span>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-right sm:px-5">
                      {row.attempt && sitting.theoryCount > 0 && (
                        <Button size="sm" variant="ghost" icon={<PenLine size={14} />} onClick={() => setMarking(row.attempt!.id)}>
                          {t('Mark')}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {sheet && sheet.extra.length > 0 && (
          <div className="border-t border-hairline p-4 sm:p-5">
            <p className="text-[13px] font-semibold text-secondary">{t('Sat this paper but no longer on this class’s roll')}</p>
            <ul className="mt-2 space-y-1 text-[13px]">
              {sheet.extra.map((r) => (
                <li key={r.studentId} className="flex items-center justify-between gap-3">
                  <span>
                    {r.name} · {r.admissionNo}
                  </span>
                  <span className="flex items-center gap-2 font-bold tabular-nums">
                    {r.printed}
                    {sitting.theoryCount > 0 && r.attempt && (
                      <Button size="sm" variant="ghost" icon={<PenLine size={14} />} onClick={() => setMarking(r.attempt!.id)}>
                        {t('Mark')}
                      </Button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <p className="text-[12px] text-muted">{t('Answers deleted')} {formatDateTime(sitting.purgeAfter)}</p>

      {/* ------------------------------------------------------- dialogs */}
      <ConfirmDialog
        open={confirm === 'close'}
        onClose={() => setConfirm(null)}
        title={t('Close this sitting now?')}
        message="Nobody can sign in or save after this. Pupils still writing are handed in with what they have saved."
        confirmLabel={t('Close sitting')}
        tone="danger"
        loading={busy === 'close'}
        onConfirm={() =>
          void run('close', async () => {
            await closeSitting(sitting, user!);
            setConfirm(null);
            toast.success(t('Sitting closed'));
            reload();
          })
        }
      />
      <ConfirmDialog
        open={confirm === 'cancel'}
        onClose={() => setConfirm(null)}
        title={t('Cancel this sitting?')}
        message="It and its PINs are deleted. Only possible because nobody has signed in yet."
        confirmLabel={t('Cancel sitting')}
        tone="danger"
        loading={busy === 'cancel'}
        onConfirm={() =>
          void run('cancel', async () => {
            await cancelSitting(sitting, user!);
            setConfirm(null);
            toast.success(t('Sitting cancelled'));
            window.history.back();
          })
        }
      />
      <ConfirmDialog
        open={Boolean(reissuing)}
        onClose={() => setReissuing(null)}
        title={`New PIN for ${reissuing?.studentName ?? ''}?`}
        message="Their old PIN stops working at once, and any lock from wrong tries is cleared. Their answers so far are kept."
        confirmLabel={t('Issue new PIN')}
        loading={busy === 'reissue'}
        onConfirm={() =>
          void run('reissue', async () => {
            const next = await reissuePin(sitting, reissuing!, user!);
            setReissuing(null);
            toast.success(`New PIN: ${next.pin}`, `${next.studentName} · ${next.admissionNo}`);
            reload();
          })
        }
      />

      {marking && sitting.paper && (
        <MarkTheory
          sitting={sitting}
          attempts={markable}
          startId={marking}
          onClose={() => setMarking(null)}
          onSaved={reload}
        />
      )}
    </>
  );
}

function BackLink() {
  const t = useT();
  return (
    <Link to=".." relative="path" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-secondary hover:text-primary">
      <ArrowLeft size={15} /> {t('All sittings')}
    </Link>
  );
}

function QrCode({ url }: { url: string }) {
  const t = useT();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    import('qrcode')
      .then((QR) => QR.default.toDataURL(url, { margin: 1, width: 220 }))
      .then((data) => live && setSrc(data))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [url]);
  return src ? (
    <img src={src} alt={t('QR code for the exam address')} className="h-28 w-28 shrink-0 rounded-lg border border-hairline bg-white p-1" />
  ) : (
    <span className="h-28 w-28 shrink-0 rounded-lg surface-sunken" />
  );
}

/* -------------------------------------------------------- theory marking */

/**
 * One pupil at a time, every theory answer with the marking guide beside it.
 *
 * "Save and next" walks the class in broadsheet order, which is the order the
 * sheet will be typed in — so when the last script is marked, the sheet is
 * ready. Marks are half-mark steps and capped at each question's own marks.
 */
function MarkTheory({
  sitting,
  attempts,
  startId,
  onClose,
  onSaved,
}: {
  sitting: ExamSitting;
  attempts: ExamAttempt[];
  startId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useT();
  const { user } = useAuth();
  const toast = useToast();
  const items = useMemo(() => theoryItems(sitting.paper ?? []), [sitting.paper]);
  const [at, setAt] = useState(() => Math.max(0, attempts.findIndex((a) => a.id === startId)));
  const [local, setLocal] = useState<Record<string, ExamAttempt>>({});
  const attempt = local[attempts[at]?.id] ?? attempts[at];
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!attempt) return;
    const next: Record<string, string> = {};
    for (const { index } of items) {
      const m = attempt.theoryMarks?.[index];
      next[index] = typeof m === 'number' ? String(m) : '';
    }
    setMarks(next);
  }, [attempt, items]);

  if (!attempt) return null;

  const save = async (advance: boolean) => {
    if (!user) return;
    setSaving(true);
    try {
      const parsed: Record<string, number | null> = {};
      for (const [k, v] of Object.entries(marks)) parsed[k] = v.trim() === '' ? null : Number(v);
      const updated = await saveTheoryMarks(sitting, attempt, parsed, user);
      setLocal((l) => ({ ...l, [updated.id]: updated }));
      onSaved();
      if (advance && at < attempts.length - 1) setAt(at + 1);
      else if (advance) {
        toast.success(t('Theory marked'), t('That was the last script.'));
        onClose();
      } else toast.success(t('Saved'));
    } catch (e) {
      toast.error(t('Could not save the marks'), e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  /* The same clamp `saveTheoryMarks` applies, so the running total never shows more than can be saved. */
  const total = items.reduce((sum, { index, question }) => {
    const v = Number(marks[index]);
    return sum + (Number.isFinite(v) ? Math.min(question.marks, Math.max(0, v)) : 0);
  }, 0);

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`${attempt.studentName} · ${attempt.admissionNo}`}
      description={`Script ${at + 1} of ${attempts.length} · objectives ${attempt.score} / ${sitting.objectiveMarks} · theory ${total} / ${sitting.theoryMarks}`}
      footer={
        <>
          <Button variant="ghost" onClick={() => setAt(Math.max(0, at - 1))} disabled={at === 0 || saving}>
            {t('Previous')}
          </Button>
          <Button variant="outline" onClick={() => void save(false)} loading={saving}>
            {t('Save')}
          </Button>
          <Button onClick={() => void save(true)} loading={saving}>
            {at < attempts.length - 1 ? 'Save and next' : 'Save and finish'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {items.map(({ index, question }, n) => {
          const typed = attempt.answers?.[index];
          const text = typeof typed === 'string' ? typed : '';
          return (
            <div key={index} className="rounded-xl border border-hairline p-4">
              <p className="text-[12px] font-bold uppercase tracking-wide text-muted">
                {t('Theory')} {n + 1} · {question.marks} {t('mark')}{question.marks === 1 ? '' : 's'}
              </p>
              <p className="mt-1.5 whitespace-pre-wrap text-[14px] font-semibold text-primary">{question.text}</p>
              {question.answer && (
                <details className="mt-2 text-[13px] text-secondary">
                  <summary className="cursor-pointer font-semibold">{t('Marking guide')}</summary>
                  <p className="mt-1 whitespace-pre-wrap">{question.answer}</p>
                </details>
              )}
              <div className="mt-3 rounded-lg surface-sunken p-3 text-[14px] leading-relaxed">
                {text.trim() ? <p className="whitespace-pre-wrap">{text}</p> : <p className="italic text-muted">{t('No answer.')}</p>}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <label className="text-[13px] font-semibold text-secondary" htmlFor={`mark-${index}`}>
                  {t('Mark')}
                </label>
                <div className="w-24">
                  <Input
                    id={`mark-${index}`}
                    type="number"
                    min={0}
                    max={question.marks}
                    step={0.5}
                    value={marks[index] ?? ''}
                    onChange={(e) => setMarks((m) => ({ ...m, [index]: e.target.value }))}
                    className="h-9"
                    invalid={Number(marks[index]) > question.marks || Number(marks[index]) < 0}
                    placeholder={text.trim() ? '' : '0'}
                  />
                </div>
                <span className="whitespace-nowrap text-[13px] text-muted">/ {question.marks}</span>
                {Number(marks[index]) > question.marks && (
                  <span className="text-[12px] font-semibold text-status-critical">{t('Saved as')} {question.marks}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
