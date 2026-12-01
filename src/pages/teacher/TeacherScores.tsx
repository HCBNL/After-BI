/**
 * Score entry, as a spreadsheet.
 *
 * Teachers already keep their marks in Excel — that is the standard way, and
 * fighting it is how school software gets abandoned. So this grid behaves like
 * the thing they already know:
 *
 *   • **Paste a block straight in.** Copy a column (or a whole rectangle) from
 *     Excel, click the first cell, Ctrl+V. Rows and columns land where you would
 *     expect and clamp to each column's maximum.
 *   • **Ctrl+D fills down** from the cell above, as in every spreadsheet.
 *   • **Enter moves down**, so a whole column is typed without touching a mouse.
 *   • **It saves itself.** Three seconds after the typing stops the sheet goes
 *     up, and a copy stays in the browser — so a dropped connection or a closed
 *     laptop never costs an afternoon of marks.
 *
 * The only thing that can refuse a write is a super administrator's lock.
 * Submitting and publishing deliberately do not.
 */

import { useT } from '@/lib/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CloudOff, Download, Lock, RotateCcw, Save, Send } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Badge, Button, Card, ConfirmDialog, useToast,
  HintFooter,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { type ClassFilter } from '@/components/ClassPicker';
import { TermPicker } from '@/components/TermPicker';
import { ClassSubjectBar } from '@/components/ClassSubjectBar';
import { subjectsForClass } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import {
  listLocks,
  listScores,
  listStudents,
  saveScores,
  teachableClasses,
  teachableSubjects,
} from '@/lib/db';
import { useSchool } from '@/context/SchoolContext';
import { scoreEditability } from '@/lib/permissions';
import {
  ASSESSMENT_COLUMNS,
  average,
  bandIn,
  scaleForClass,
  clampScore,
  computeTotal,
  rankBy,
} from '@/lib/grading';
import { useAuth } from '@/context/AuthContext';
import { downloadCsv } from '@/lib/download';
import { cn } from '@/lib/cn';
import type { ScoreRecord, Student } from '@/types';
import { classLabel } from '@/lib/classLabel';
import { sortForBroadsheet } from '@/lib/rosterOrder';

type Column = (typeof ASSESSMENT_COLUMNS)[number]['key'];

const GRADE_TONE = {
  excellent: 'text-[#0a7a0a] dark:text-[#4ec54e]',
  good: 'text-[#128a63] dark:text-[#3fc79b]',
  credit: 'text-[#1c5cab] dark:text-[#7cb1f0]',
  pass: 'text-[#8a6100] dark:text-[#fab219]',
  fail: 'text-status-critical',
} as const;

/** Where an unsent sheet waits out a bad connection. */
const draftKey = (termId: string, classId: string, subjectId: string) =>
  `sss.scores.${termId}.${classId}.${subjectId}`;

export default function TeacherScores() {
  const t = useT();

  const { currentTerm, terms, classes, subjects: allSubjects, settings } = useSchool();
  const { user, is } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  /*
   * The office entering its own marks.
   *
   * It changes nothing about what is written — the same sheet, the same
   * audit trail, the same locks — only what the screen says is going to
   * happen next. "Submitted" means "sent to the office" to a teacher and
   * means nothing of the sort to the head teacher who IS the office, so
   * the wording and the next step differ.
   */
  const office = is('admin', 'superadmin');

  /* '' when the school has no current term, exactly as before — the
     screen is gated on that case by `TermGate` in AppShell. */
  const [termId, setTermId] = useState(currentTerm?.id ?? '');
  const [filter, setFilter] = useState<ClassFilter>({});
  const [subjectId, setSubjectId] = useState('');
  const [draft, setDraft] = useState<Record<string, ScoreRecord>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [offline, setOffline] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [retractOpen, setRetractOpen] = useState(false);

  const gridRef = useRef<HTMLTableSectionElement>(null);
  const classId = filter.classId ?? '';
  const theClass = classes.find((c) => c.id === classId);
  /* What this school calls it. See `src/lib/classLabel.ts`. */
  const className = classLabel(theClass);

  /* --------------------------------------------------------- what I teach */

  /*
   * `handleError`, because of what the failure path does.
   *
   * `persist`'s catch block ends by calling `reloadReference()` — a refetch on
   * the same connection that has just failed a save. Without this option a
   * second failure throws during render and the whole score grid unmounts into
   * the error boundary, at the exact moment the teacher has unsaved marks and
   * has just been told they are safe on the device. They are, but the screen
   * saying so disappears. An unreadable lock list is not worth a screen: with
   * none in hand `scoreEditability` simply finds nothing locked, which is the
   * same answer it gives on a school that has never locked anything.
   */
  const { data: reference, reload: reloadReference } = useAsync(
    async () => ({ locks: await listLocks() }),
    [],
    { handleError: true },
  );

  // What this teacher takes, read off their own profile.
  /*
   * Keyed on the teacher's id and their own subject list, not the whole `user`
   * object and not the lock query.
   *
   * `mySubjects` used to depend on `reference`, which this line does not read,
   * and to leave out `allSubjects`, which it does. So the moment the locks
   * resolved, `mySubjects` changed identity, which changed `subjects`, which
   * re-ran the default-subject effect and rebuilt the entire score draft from
   * the server — throwing away marks typed in the meantime and putting a
   * second skeleton over the grid. `user` itself is replaced whenever anybody
   * edits their profile, so the primitives are what belong here.
   */
  const teacherId = user?.id;
  const myLevels = user?.levels?.join(',');
  const mySubjectIds = user?.subjectIds?.join(',');

  const myClasses = useMemo(
    () => teachableClasses(user, classes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [teacherId, myLevels, classes],
  );
  const mySubjects = useMemo(
    () => teachableSubjects(user, allSubjects),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [teacherId, mySubjectIds, allSubjects],
  );

  /*
   * Only the subjects this class is actually taught.
   *
   * The field report singles this out as CloudNotte's worst bug:
   *
   *   > this option shows all the subjects the school teaches irrespective of
   *   > the class the teacher selects
   *
   * `teacherSubjects` narrows to what this teacher takes; `subjectsForClass`
   * then narrows to what this class is offered, by section and stream. Both
   * halves are needed — a teacher who takes Physics and Chemistry should not be
   * offered either one against Primary 3.
   */
  const subjects = useMemo(
    () => subjectsForClass(mySubjects, classes.find((c) => c.id === classId)),
    [mySubjects, classes, classId],
  );

  /*
   * Land on the class the link named, or on the first one.
   *
   * The student record links here with `?classId=` when the office wants to
   * correct a mark it has just noticed on a child's Subjects tab. Without
   * this the link lands on whichever class sorts first and the office has to
   * find the right one again, which is most of the reason nobody follows a
   * link like that twice. Anything unrecognised is ignored.
   */
  const [params] = useSearchParams();
  const askedClassId = params.get('classId') ?? '';
  const askedTermId = params.get('termId') ?? '';

  useEffect(() => {
    if (!askedTermId || !terms.some((t) => t.id === askedTermId)) return;
    setTermId(askedTermId);
  }, [askedTermId, terms]);

  useEffect(() => {
    if (filter.classId || !myClasses.length) return;
    const asked = askedClassId ? myClasses.find((c) => c.id === askedClassId) : undefined;
    const landing = asked ?? myClasses[0];
    setFilter({ section: landing.section, classId: landing.id });
  }, [myClasses, filter.classId, askedClassId]);

  /*
   * A subject that is no longer offered is not a selection.
   *
   * Changing class from JSS 2 to Primary 3 with Basic Technology selected has
   * to clear it, or the next thing typed files Primary 3 marks against a
   * subject Primary 3 is not taught.
   */
  useEffect(() => {
    if (subjects.length && !subjects.some((s) => s.id === subjectId)) {
      setSubjectId(subjects[0].id);
    } else if (!subjects.length && subjectId) {
      setSubjectId('');
    }
  }, [subjects, subjectId]);

  /* -------------------------------------------------------------- the grid */

  /*
   * `key` is what stops this writing to the wrong subject.
   *
   * Without it, switching the subject picker left `data` holding the PREVIOUS
   * subject's ScoreRecords — ids and all — while the heading said the new one.
   * The draft builder below then adopted those documents wholesale, so a tap
   * on Pull back or Submit wrote to the old subject's sheet, and the three
   * second autosave could do it with no tap at all. Same on the class axis:
   * the previous class's children under the new class's name.
   *
   * With it, `data` is simply `undefined` until the result for THIS class and
   * subject arrives, and everything below already handles that.
   */
  const { data, loading, error: gridError } = useAsync(
    async () => {
      if (!classId || !subjectId) return null;
      const [students, scores] = await Promise.all([
        listStudents({ classId }),
        listScores({ termId, classId, subjectId }),
      ]);
      return { students, scores };
    },
    [termId, classId, subjectId],
    { key: `${termId}|${classId}|${subjectId}`, handleError: true },
  );

  const storageKey = classId && subjectId ? draftKey(termId, classId, subjectId) : '';

  useEffect(() => {
    if (!data) return;
    const subject = subjects.find((s) => s.id === subjectId);

    const next: Record<string, ScoreRecord> = {};
    for (const student of data.students) {
      next[student.id] =
        data.scores.find((s) => s.studentId === student.id) ??
        ({
          id: `${termId}_${student.id}_${subjectId}`,
          termId,
          classId,
          studentId: student.id,
          subjectId,
          subjectName: subject?.name ?? '',
          teacherId: user?.id ?? '',
          ca1: null,
          ca2: null,
          assignment: null,
          exam: null,
          total: null,
          grade: null,
          remark: null,
          updatedAt: new Date().toISOString(),
          updatedBy: user?.id ?? '',
          submitted: false,
        } satisfies ScoreRecord);
    }

    // A sheet that never reached the server outranks what the server has.
    let restored = false;
    if (storageKey) {
      try {
        const stashed = localStorage.getItem(storageKey);
        if (stashed) {
          for (const row of JSON.parse(stashed) as ScoreRecord[]) {
            if (next[row.studentId]) next[row.studentId] = row;
          }
          restored = true;
        }
      } catch {
        /* storage unavailable — nothing to restore */
      }
    }

    setDraft(next);
    setDirty(restored);
    if (restored) {
      toast.info(t('Unsent marks restored'), t('These were saved on this device but never reached the school.'));
    }
    // `toast` is stable; leaving it out keeps this from re-running on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, termId, classId, subjectId, subjects, user?.id, storageKey]);

  const term = terms.find((t) => t.id === termId);
  const editability = scoreEditability(user, reference?.locks ?? [], { termId, classId });
  const locked = !editability.editable;

  /** Where this sheet sits in the class's subject list, and what follows it. */
  const subjectIndex = useMemo(
    () => subjects.findIndex((s) => s.id === subjectId),
    [subjects, subjectId],
  );
  const nextSubject = subjectIndex >= 0 ? subjects[subjectIndex + 1] : undefined;

  const submitted = useMemo(
    () => Object.values(draft).length > 0 && Object.values(draft).every((row) => row.submitted),
    [draft],
  );

  /*
   * THE GRADING SCALE COMES FROM THE SECTION, NOT FROM THE TEXT OF THE NAME.
   *
   * This used to be a regular expression over the words Nursery and Primary,
   * run against the class NAME, and it had two faults. The
   * small one: the levels were renamed from Primary to Grade, so every primary
   * class in the school was already being marked on the secondary scale.
   *
   * The large one: a school is now free to call Grade 5 "Diamond", and a
   * regular expression looking for the word Primary in a class name would put
   * a nine year old on the secondary scale the moment the office set a
   * nickname. `section` is the field that actually says which part of the
   * school this is, it is what `db.ts` decides the same question on, and no
   * amount of renaming can move it.
   */
  /*
   * THE SCHOOL'S SCALE, NOT A GUESS FROM THE CLASS NAME.
   *
   * This read `theClass.section` and mapped it to one of the two built-in
   * ladders, which meant the grading scale a school had set in Settings —
   * including its own mark boundaries — never reached this screen. A primary
   * school that had chosen A–F still watched WAEC grades appear as its
   * teachers typed.
   */
  const scale = scaleForClass(settings, {
    section: theClass?.section,
    className: theClass?.name,
  });

  /*
   * The order every CBT score sheet is printed in, too — see
   * `src/lib/rosterOrder.ts`. Change it there, never here, or the teacher
   * typing a printed sheet down this column puts marks on the wrong names.
   */
  const rows = useMemo(() => sortForBroadsheet(data?.students ?? []), [data]);

  const completeRows = useMemo(
    () =>
      Object.values(draft).filter((row) =>
        ASSESSMENT_COLUMNS.every((column) => row[column.key] !== null && row[column.key] !== undefined),
      ),
    [draft],
  );

  const positions = useMemo(
    () => rankBy(completeRows, (s) => s.studentId, (s) => computeTotal(s) ?? 0),
    [completeRows],
  );

  const stats = useMemo(() => {
    const totals = completeRows.map((s) => computeTotal(s) ?? 0);
    return {
      complete: completeRows.length,
      expected: rows.length,
      entered: Object.values(draft).filter((s) => computeTotal(s) !== null).length,
      average: average(totals),
      failing: totals.filter((t) => t < 40).length,
    };
  }, [draft, completeRows, rows.length]);

  /* ---------------------------------------------------------------- edits */

  const writeCells = useCallback(
    (updates: { studentId: string; column: Column; raw: string }[]) => {
      if (!updates.length) return;
      setDraft((current) => {
        const next = { ...current };
        for (const { studentId, column, raw } of updates) {
          const row = next[studentId];
          if (!row) continue;
          const max = ASSESSMENT_COLUMNS.find((c) => c.key === column)!.max;
          const updated = { ...row, [column]: clampScore(raw, max) };
          const total = computeTotal(updated);
          next[studentId] = {
            ...updated,
            total,
            grade: total === null ? null : bandIn(scale, total).grade,
            remark: total === null ? null : bandIn(scale, total).remark,
            updatedAt: new Date().toISOString(),
          };
        }
        return next;
      });
      setDirty(true);
    },
    [scale],
  );

  const focusCell = (rowIndex: number, colIndex: number) => {
    const target = gridRef.current?.querySelector<HTMLInputElement>(
      `input[data-cell="${rowIndex}-${colIndex}"]`,
    );
    target?.focus();
    target?.select();
  };

  /**
   * A paste from Excel arrives tab-separated across, newline-separated down. It
   * drops in starting at whichever cell has focus and runs as far as the grid
   * allows — anything past the edge is ignored rather than discarding the part
   * that fits.
   */
  const onPaste = (event: React.ClipboardEvent, rowIndex: number, colIndex: number) => {
    const text = event.clipboardData.getData('text/plain');
    if (!text || !/[\t\r\n]/.test(text.trim())) return; // a single value pastes normally

    event.preventDefault();
    const grid = text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => line.split('\t'));

    const updates: { studentId: string; column: Column; raw: string }[] = [];
    grid.forEach((line, r) => {
      const student = rows[rowIndex + r];
      if (!student) return;
      line.forEach((cell, c) => {
        const column = ASSESSMENT_COLUMNS[colIndex + c];
        if (!column) return;
        updates.push({ studentId: student.id, column: column.key, raw: cell.trim() });
      });
    });

    writeCells(updates);
    toast.success(`${updates.length} marks pasted`, t('Check them over, then submit.'));
  };

  const onCellKeyDown = (event: React.KeyboardEvent<HTMLInputElement>, rowIndex: number, colIndex: number) => {
    const input = event.target as HTMLInputElement;

    // Ctrl+D — copy the mark above, the spreadsheet reflex.
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      const above = rows[rowIndex - 1];
      if (!above) return;
      const column = ASSESSMENT_COLUMNS[colIndex];
      const value = draft[above.id]?.[column.key];
      if (value === null || value === undefined) return;
      writeCells([{ studentId: rows[rowIndex].id, column: column.key, raw: String(value) }]);
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
      case 'Enter':
        event.preventDefault();
        focusCell(Math.min(rows.length - 1, rowIndex + 1), colIndex);
        break;
      case 'ArrowUp':
        event.preventDefault();
        focusCell(Math.max(0, rowIndex - 1), colIndex);
        break;
      case 'ArrowRight':
        if (input.selectionStart === input.value.length) {
          event.preventDefault();
          focusCell(rowIndex, Math.min(ASSESSMENT_COLUMNS.length - 1, colIndex + 1));
        }
        break;
      case 'ArrowLeft':
        if (input.selectionStart === 0) {
          event.preventDefault();
          focusCell(rowIndex, Math.max(0, colIndex - 1));
        }
        break;
      default:
        break;
    }
  };

  /* --------------------------------------------------------------- saving */

  const persist = useCallback(
    async (mode: 'draft' | 'submit' | 'retract') => {
      if (locked || !classId) return;
      setSaving(true);
      const subject = subjects.find((s) => s.id === subjectId);
      const label = `${className} · ${subject?.name ?? ''} · ${term?.name ?? ''}`;

      try {
        const payload = Object.values(draft).map((row) => ({
          ...row,
          submitted: mode === 'submit' ? true : mode === 'retract' ? false : row.submitted,
          updatedAt: new Date().toISOString(),
          updatedBy: user?.id ?? '',
        }));

        await saveScores(termId, payload, {
          actor: user,
          before: new Map((data?.scores ?? []).map((row) => [row.id, row])),
          label,
          action: mode === 'draft' ? 'update' : mode,
          note: mode === 'retract' ? 'Pulled back to make a correction.' : undefined,
        });

        // It reached the school — the local copy has done its job.
        try {
          if (storageKey) localStorage.removeItem(storageKey);
        } catch {
          /* nothing stored */
        }

        setDirty(false);
        setOffline(false);
        setSavedAt(new Date());

        /*
         * THE SHEET NOW SAYS WHAT THE DATABASE SAYS.
         *
         * `submitted` on this screen is derived from `draft`, and `draft` was
         * never updated after a save went through — only the payload sent to
         * Firestore carried the new flag. So submitting a sheet changed
         * nothing visible: the button still read "Submit" rather than
         * "Re-submit", "Pull back" never appeared, and the Submitted badge
         * over the grid stayed off until the screen was reloaded. A teacher
         * who missed the toast had no way to tell the tap had worked, and the
         * obvious response to that is to tap it again.
         *
         * Only the flag is copied back, never the marks. A mark typed while
         * the save was in flight is newer than the payload that went up, and
         * overwriting it here would delete somebody's typing to fix a badge.
         */
        if (mode !== 'draft') {
          const nowSubmitted = mode === 'submit';
          setDraft((current) => {
            const next: Record<string, ScoreRecord> = {};
            for (const [id, row] of Object.entries(current)) {
              next[id] = { ...row, submitted: nowSubmitted };
            }
            return next;
          });
        }

        if (mode === 'submit')
          toast.success(
            office ? 'Sheet marked complete' : 'Submitted',
            office
              ? 'Compile the broadsheet to build the report cards.'
              : 'You can still correct a mark afterwards.',
          );
        if (mode === 'retract') toast.success(t('Pulled back'), t('Marked unfinished again. Nothing was erased.'));
      } catch (error) {
        // Keep the work. A failed save must never be a lost afternoon.
        try {
          if (storageKey) localStorage.setItem(storageKey, JSON.stringify(Object.values(draft)));
          setOffline(true);
        } catch {
          /* storage unavailable */
        }
        toast.error(
          t('Could not save'),
          error instanceof Error ? error.message : 'Your marks are kept on this device.',
        );
        reloadReference();
      } finally {
        setSaving(false);
        setSubmitOpen(false);
        setRetractOpen(false);
      }
    },
    [locked, classId, subjects, subjectId, term, draft, termId, user, office, data, storageKey, toast, reloadReference],
  );

  // Autosave three seconds after the typing stops.
  useEffect(() => {
    if (!dirty || locked || saving) return;
    const timer = window.setTimeout(() => void persist('draft'), 3000);
    return () => window.clearTimeout(timer);
  }, [dirty, locked, saving, persist]);

  // And a local copy the moment anything changes, in case the tab dies.
  useEffect(() => {
    if (!dirty || !storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(Object.values(draft)));
    } catch {
      /* storage unavailable */
    }
  }, [dirty, draft, storageKey]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const exportCsv = () => {
    const subject = subjects.find((s) => s.id === subjectId);
    void downloadCsv(
      `scores-${className.replace(/\s/g, '')}-${(subject?.name ?? '').replace(/\s/g, '')}.csv`,
      [
        ['Admission No', 'Student', ...ASSESSMENT_COLUMNS.map((c) => `${c.label} (${c.max})`), 'Total', 'Grade', 'Position'],
        ...rows.map((student) => {
          const row = draft[student.id];
          const total = row ? computeTotal(row) : null;
          return [
            student.admissionNo,
            `${student.lastName} ${student.firstName}`,
            row?.ca1 ?? '',
            row?.ca2 ?? '',
            row?.assignment ?? '',
            row?.exam ?? '',
            total ?? '',
            total === null ? '' : bandIn(scale, total).grade,
            positions[student.id] ?? '',
          ];
        }),
      ],
    );
  };

  return (
    <>
      <PageHeader
        title={t('Scores')}

        actions={
          <>
            <Button variant="outline" icon={<Download size={16} />} onClick={exportCsv} disabled={!rows.length}>
              {t('Export')}
            </Button>
            {submitted && !locked && (
              <Button variant="outline" icon={<RotateCcw size={16} />} onClick={() => setRetractOpen(true)}>
                {t('Pull back')}
              </Button>
            )}
            <Button icon={<Send size={16} />} onClick={() => setSubmitOpen(true)} disabled={locked || !stats.entered}>
              {submitted ? 'Re-submit' : office ? 'Mark complete' : 'Submit'}
            </Button>
            {/*
              The next step, where the step actually is.

              A head teacher who has just filled a sheet wants the report
              cards, and the broadsheet is where they are built. Carrying the
              class and term in the address means landing on the sheet they
              just typed rather than on whichever class sorts first.
            */}
            {office && submitted && (
              <Button
                variant="outline"
                icon={<ArrowRight size={16} />}
                onClick={() => navigate(`/portal/admin/results?classId=${classId}&termId=${termId}`)}
              >
                {t('Compile')}
              </Button>
            )}
          </>
        }
      >
        {/*
          The same two questions as Lesson notes, asked the same way.

          Both were dropdowns. A dropdown hides its options until it is tapped,
          opens a full-screen list on Android, and — while the subject list was
          still being fetched per screen — was empty when it opened. Four
          buttons on a line answer it without any of that, and a teacher can
          see at a glance which subject they are entering marks for, which a
          collapsed select cannot show.
        */}
        <div className="space-y-4">
          {/*
            Two dropdowns on one line, not two fields of chips.
            
            A teacher with three classes and eight subjects was giving up most
            of a phone screen to the pickers before reaching a single mark. The
            marks are the screen; the pickers are how you say which marks.
          */}
          <ClassSubjectBar
            classes={myClasses}
            classId={filter.classId ?? ''}
            onClassChange={(id) => {
              const chosen = myClasses.find((c) => c.id === id);
              setFilter({ section: chosen?.section, classId: id });
            }}
            subjects={subjects.length > 0 ? subjects : undefined}
            subjectId={subjectId}
            onSubjectChange={setSubjectId}
          />

          {/*
            Folded away, because a teacher is nearly always entering marks for
            the term the school is in and should not have to look at a control
            for that. Opened, it is session-then-term rather than a grid of
            tiles: the tiles were fine at three terms and a swipe-fest at
            eighteen. See `TermPicker.tsx`.
          */}
          {terms.length > 1 && (
            <details className="min-w-0">
              <summary className="cursor-pointer list-none text-[12.5px] font-semibold text-brand-700 dark:text-brand-400">
                {terms.find((t) => t.id === termId)?.name ?? currentTerm?.name ?? 'No term'} {t('· change term')}
              </summary>
              <div className="mt-2">
                <TermPicker terms={terms} value={termId} onChange={setTermId} label={null} />
              </div>
            </details>
          )}
        </div>
      </PageHeader>

      {locked && (
        <Alert
          tone="critical"
          className="mb-5"
          icon={<Lock size={16} />}
          title={`${editability.lock?.label ?? 'This sheet'} is locked`}
        >
          {editability.reason}
        </Alert>
      )}

      {offline && (
        /*
          Forced open: the headline alarms and the body is what stops the alarm.
          "Not sent to the school yet" on its own reads as lost work, and a
          teacher who believes their marks are lost re-types them.
        */
        <Alert
          tone="warning"
          className="mb-5"
          icon={<CloudOff size={16} />}
          title={t('Not sent to the school yet')}
          defaultOpen
        >
          {t('Your marks are safe on this device and will go up when the connection returns.')}
        </Alert>
      )}

      {gridError && (
        <Alert tone="critical" className="mb-5" title={t('Could not open the score sheet')}>
          {gridError instanceof Error
            ? gridError.message
            : 'Check your connection and try again.'}
        </Alert>
      )}

      {/* -------------------------------------------------------- the sheet */}
      {/* `!data && classId && subjectId` is the switch as well as the first
          load: with a `key` set, the previous subject's sheet is not returned
          at all, so there is nothing here to render by mistake. */}
      {loading || (!data && Boolean(classId) && Boolean(subjectId) && !gridError) ? (
        <Loading label={t('Fetching the score sheet')} variant="table" rows={8} />
      ) : rows.length === 0 ? (
        <Card>
          <HintFooter>
            {office
              ? 'No children are admitted into this class yet, or this class is not offered this subject.'
              : 'No children here yet, or you are not allocated a subject in this class.'}
          </HintFooter>
        </Card>
      ) : (
        <div className="surface-card overflow-hidden rounded-2xl border border-hairline shadow-card">
          {/* One status line, where four stat tiles used to be. */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-hairline surface-sunken px-4 py-3 text-[13px]">
            <span className="font-bold text-primary">
              {stats.complete} {t('of')} {stats.expected} {t('complete')}
            </span>
            {stats.complete > 0 && <span className="text-secondary">{t('Average')} {stats.average.toFixed(1)}%</span>}
            {stats.failing > 0 && <span className="font-semibold text-status-critical">{stats.failing} below 40%</span>}

            <span className="ml-auto">
              {saving ? (
                <Badge tone="neutral" icon={<Save size={11} />}>
                  {t('Saving')}
                </Badge>
              ) : dirty ? (
                <Badge tone="warning" dot>
                  {t('Unsaved')}
                </Badge>
              ) : savedAt ? (
                <Badge tone="good">
                  {t('Saved')} {savedAt.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}
                </Badge>
              ) : submitted ? (
                <Badge tone="good">{t('Submitted')}</Badge>
              ) : null}
            </span>
          </div>

          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-hairline">
                  <th className="w-10 px-2 py-2.5 text-left text-[11px] font-bold uppercase tracking-wide text-muted">
                    #
                  </th>
                  <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wide text-muted">
                    {t('Student')}
                  </th>
                  {ASSESSMENT_COLUMNS.map((column) => (
                    <th
                      key={column.key}
                      className="w-[80px] px-2 py-2.5 text-center text-[11px] font-bold uppercase tracking-wide text-muted"
                    >
                      {column.label}
                      <span className="block text-[9.5px] font-medium normal-case text-muted/70">/{column.max}</span>
                    </th>
                  ))}
                  <th className="w-[64px] px-2 py-2.5 text-center text-[11px] font-bold uppercase tracking-wide text-muted">
                    {t('Total')}
                  </th>
                  <th className="w-[58px] px-2 py-2.5 text-center text-[11px] font-bold uppercase tracking-wide text-muted">
                    {t('Grade')}
                  </th>
                  <th className="w-[52px] px-2 py-2.5 text-center text-[11px] font-bold uppercase tracking-wide text-muted">
                    {t('Pos')}
                  </th>
                </tr>
              </thead>

              <tbody ref={gridRef}>
                {rows.map((student: Student, rowIndex) => {
                  const row = draft[student.id];
                  const total = row ? computeTotal(row) : null;
                  const complete =
                    row !== undefined &&
                    ASSESSMENT_COLUMNS.every((c) => row[c.key] !== null && row[c.key] !== undefined);
                  const band = complete && total !== null ? bandIn(scale, total) : null;

                  return (
                    <tr
                      key={student.id}
                      className={cn(
                        'border-b border-hairline last:border-0',
                        complete && total !== null && total < 40 && 'bg-[#d03b3b]/[0.04]',
                      )}
                    >
                      <td className="px-2 py-1 text-[12px] tabular text-muted">{rowIndex + 1}</td>
                      <td className="px-3 py-1">
                        <p className="truncate text-[13px] font-semibold text-primary">
                          {student.lastName} {student.firstName}
                        </p>
                      </td>

                      {ASSESSMENT_COLUMNS.map((column, colIndex) => (
                        <td key={column.key} className="px-1.5 py-1">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={column.max}
                            disabled={locked}
                            data-cell={`${rowIndex}-${colIndex}`}
                            value={row?.[column.key] ?? ''}
                            onChange={(e) =>
                              writeCells([{ studentId: student.id, column: column.key, raw: e.target.value }])
                            }
                            onKeyDown={(e) => onCellKeyDown(e, rowIndex, colIndex)}
                            onPaste={(e) => onPaste(e, rowIndex, colIndex)}
                            onFocus={(e) => e.target.select()}
                            className={cn(
                              'h-9 w-full rounded-lg border border-hairline bg-transparent px-1 text-center text-[13px] font-semibold tabular text-primary',
                              'focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25',
                              'disabled:cursor-not-allowed disabled:opacity-60',
                            )}
                            aria-label={`${column.label} for ${student.firstName} ${student.lastName}`}
                          />
                        </td>
                      ))}

                      <td className="px-2 py-1 text-center">
                        <span
                          className={cn(
                            'text-[14px] font-bold tabular',
                            total === null
                              ? 'text-muted'
                              : complete && total < 40
                                ? 'text-status-critical'
                                : 'text-primary',
                          )}
                        >
                          {total ?? '-'}
                        </span>
                      </td>
                      <td className="px-2 py-1 text-center">
                        <span className={cn('text-[13px] font-bold', band ? GRADE_TONE[band.tone] : 'text-muted')}>
                          {band?.grade ?? '-'}
                        </span>
                      </td>
                      <td className="px-2 py-1 text-center text-[12.5px] tabular text-muted">
                        {positions[student.id] ?? '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <HintFooter>
            {t('Enter moves down · Ctrl+D copies the mark above · paste a block from Excel')}
          </HintFooter>

          {/*
            Next subject, same class.

            The one control in the field report worth copying outright. A
            teacher marking JSS 2 has eleven sheets to fill, and sending her
            back to a menu between each of them is eleven navigations to reach
            a screen that differs by one dropdown. This moves her along the
            class's own subject list and leaves everything else where it is —
            and it disappears on the last one rather than wrapping, because
            silently returning to the first sheet is how a teacher overwrites
            a column she has already done.
          */}
          {nextSubject && (
            <div className="flex items-center justify-between gap-3 border-t border-hairline px-4 py-3">
              <p className="min-w-0 text-[12.5px] text-muted">
                <span className="font-semibold text-secondary">{subjectIndex + 1}</span> {t('of')}{' '}
                {subjects.length} subjects for {className}
              </p>
              <Button size="sm" onClick={() => setSubjectId(nextSubject.id)}>
                <span className="flex items-center gap-1.5">
                  Next: {nextSubject.name}
                  <ArrowRight size={15} aria-hidden />
                </span>
              </Button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        onConfirm={() => persist('submit')}
        loading={saving}
        title={office ? 'Mark this sheet complete?' : 'Submit this sheet?'}
        confirmLabel={office ? 'Mark complete' : 'Submit'}
        message={
          stats.complete < stats.expected
            ? `${stats.expected - stats.complete} of ${stats.expected} children still have a mark missing. ${
                office
                  ? 'You can compile now and finish the rest later.'
                  : 'You can submit now and finish later.'
              }`
            : `All ${stats.expected} children are marked. You can still correct a mark afterwards.`
        }
      />

      <ConfirmDialog
        open={retractOpen}
        onClose={() => setRetractOpen(false)}
        onConfirm={() => persist('retract')}
        loading={saving}
        title={t('Pull this sheet back?')}
        confirmLabel={t('Pull back')}
        message={
          office
            ? 'It goes back to unfinished. No marks are erased, and anything already compiled stays as it is until you compile again.'
            : 'The office will see it as unfinished again. No marks are erased.'
        }
      />
    </>
  );
}
