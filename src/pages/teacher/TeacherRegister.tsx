/**
 * The morning register. Everyone is here until you say otherwise.
 *
 * WHY UNSELECT AND NOT SELECT
 *
 * Because in a class of forty, thirty-eight children are present. A screen
 * that asks a teacher to tick thirty-eight names is a screen that gets ticked
 * once and abandoned, and every teacher who has used one will tell you they
 * ended up marking the whole class present in a single tap and going to
 * breakfast. The absences are the information; the presences are the default.
 *
 * So the whole roll starts present and the teacher taps only the children who
 * are not in the room. Two taps on an ordinary morning, and the common case —
 * a full class — is submitting without touching a single name.
 *
 * Late is a second tap on the same card, not a separate mode. A child who
 * comes in at half nine is present and late, which is one fact about them, and
 * making the teacher find a different control for it is how "late" stops being
 * recorded at all.
 *
 * ONCE IT IS SENT, IT IS SENT
 *
 * Submitting is one-way for the teacher, and not just visually: the
 * `attendance` rule refuses them every write to a document whose stored
 * `submitted` is true. What they see afterwards is the register, read-only,
 * with the day's figures on it — not an empty screen, because a teacher who
 * opens it at noon wants to check what they sent, not to be told they cannot.
 *
 * A super administrator can amend it. That is on the office's screen, not
 * this one, and it writes an audit entry naming who was added and who was
 * removed. See `correctRegister` in `db.ts` for why that is the right shape.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { CalendarCheck, Check, Clock, Lock, Send, UserX } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  SearchInput,
  Select,
  useToast,
  HintFooter,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync, useDebounced } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { getRegister, listStudents, submitRegister, teachableClasses } from '@/lib/db';
import { todayISO, formatDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { AttendanceDay, Student } from '@/types';
import { classLabel } from '@/lib/classLabel';

export default function TeacherRegister() {
  const t = useT();
  const { user } = useAuth();
  const { classes, currentTerm } = useSchool();
  const toast = useToast();

  const today = todayISO();

  const mine = useMemo(() => teachableClasses(user, classes), [user, classes]);
  /* The office takes a register for any class; see `teachableClasses`. */
  const office = user?.role === 'admin' || user?.role === 'superadmin';
  const [classId, setClassId] = useState('');
  const active = mine.find((c) => c.id === classId) ?? mine[0] ?? null;

  /*
   * ANY teacher of the class may mark it; the FIRST one to send it wins.
   *
   * Once today's register is in, it is locked for everybody. Another teacher
   * opening it sees that it is already marked — not by whom. Only the office
   * (Registers) sees who sent it. No form teacher to assign.
   */
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 200);

  /*
   * The two sets the teacher is building. Sets rather than arrays because the
   * only operations are "is this child in it" and "toggle" — both O(1), and on
   * a forty-child roll that is the difference between a snappy tap and a
   * visible pause on a cheap phone.
   */
  const [absent, setAbsent] = useState<Set<string>>(new Set());
  const [late, setLate] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<AttendanceDay | null>(null);

  const { data, loading, error } = useAsync(
    async () => {
      if (!active) return null;
      const [students, existing] = await Promise.all([
        listStudents({ classId: active.id }),
        getRegister(active.id, today),
      ]);
      /*
       * Tagged with the class it belongs to.
       *
       * `useAsync` keeps the previous result while the next one loads, so
       * switching class showed the OLD class's children and the OLD class's
       * lock state under the new class's name, with no loader. A teacher who
       * tapped names in that window and pressed Send wrote the wrong roll into
       * the new class's register — which is one-way and unamendable.
       */
      return { classId: active.id, students, existing };
    },
    [active?.id, today],
    { handleError: true },
  );

  /*
   * A register already on the server wins over whatever is in local state.
   *
   * Two reasons. A draft saved earlier this morning should come back when the
   * teacher reopens the screen, and a submitted one must show as submitted
   * even if this tab still thinks it is editable — which is exactly what
   * happens when the same teacher has the screen open on a phone and a
   * desktop.
   */
  /* Believe the result only when it is this class's. See the loader above. */
  const forThisClass = data && active && data.classId === active.id ? data : null;
  const settling = Boolean(active) && !forThisClass;

  const stored = sent ?? forThisClass?.existing ?? null;
  const locked = Boolean(stored?.submitted);

  const roll = useMemo(
    () =>
      [...(forThisClass?.students ?? [])].sort(
        (a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName),
      ),
    [forThisClass],
  );

  const shown = useMemo(() => {
    const q = debounced.trim().toLowerCase();
    if (!q) return roll;
    return roll.filter((s) =>
      `${s.firstName} ${s.lastName} ${s.admissionNo}`.toLowerCase().includes(q),
    );
  }, [roll, debounced]);

  /* A submitted register is read from the document, not from local state. */
  const isAbsent = (id: string) => (locked ? Boolean(stored?.absent.includes(id)) : absent.has(id));
  const isLate = (id: string) => (locked ? Boolean(stored?.late.includes(id)) : late.has(id));

  const away = locked ? (stored?.absent.length ?? 0) : absent.size;
  const tardy = locked ? (stored?.late.length ?? 0) : late.size;
  const present = roll.length - away;

  /**
   * One card, three states, cycled by tapping.
   *
   * present → absent → late → present. A cycle rather than three buttons
   * because the card is the tap target on a phone and three small controls
   * inside it would each be under the 44px minimum. The state is written on
   * the card in words as well as colour, so it does not depend on being able
   * to tell the red from the amber.
   */
  const cycle = (id: string) => {
    if (locked) return;
    if (absent.has(id)) {
      setAbsent((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
      setLate((s) => new Set(s).add(id));
      return;
    }
    if (late.has(id)) {
      setLate((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
      return;
    }
    setAbsent((s) => new Set(s).add(id));
  };

  const send = async () => {
    if (!active || !user) return;
    setBusy(true);
    try {
      const row = await submitRegister(
        {
          id: `${active.id}_${today}`,
          classId: active.id,
          date: today,
          termId: (currentTerm?.id ?? ''),
          roll: roll.length,
          absent: [...absent],
          late: [...late],
          markedBy: user.id,
          markedAt: new Date().toISOString(),
        },
        user,
        `${classLabel(active)} · ${formatDate(today)}`,
      );
      setSent(row);
      setConfirming(false);
      toast.success(
        t('Register sent'),
        away === 0
          ? 'A full class. Nothing else to do today.'
          : `${away} absent, ${tardy} late. It cannot be changed now.`,
      );
    } catch (err) {
      /*
       * The likeliest failure here is not a network one: it is the same
       * teacher having the screen open on a phone and a laptop, sending from
       * one and then the other. The second write is refused by the rules, and
       * Firebase's own wording for that is "Missing or insufficient
       * permissions", which reads as though the teacher is not allowed to mark
       * their own class.
       */
      const raw = err instanceof Error ? err.message : '';
      const alreadySent = /permission|insufficient|already/i.test(raw);
      toast.error(
        alreadySent ? 'Already marked for today' : 'Could not send it',
        alreadySent
          ? "Today's register for this class was sent a moment ago. If something in it is wrong, ask the office."
          : raw || 'Please try again.',
      );
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  if (!mine.length) {
    /*
      Two different dead ends, and telling them apart matters.

      A teacher with no classes is waiting on somebody else and should be
      told who. The office reaches this screen only when the school itself
      has no classes yet — and "ask the office to add you to a class" sent
      to the head teacher is the app telling them to ask themselves.
    */
    return (
      <>
        <PageHeader title={t('Register')} />
        <EmptyState
          icon={<CalendarCheck size={22} />}
          title={office ? 'This school has no classes yet' : 'You have no classes yet'}
          description={
            office
              ? 'Create the year groups under Classes, and a register for each of them appears here every morning.'
              : 'The office sets which year groups you take. Once they have, your register appears here every morning.'
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title={t('Register')} />

      {/* ------------------------------------------------- class and day */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {mine.length > 1 && (
          <Select
            value={active?.id ?? ''}
            onChange={(e) => {
              setClassId(e.target.value);
              /* A different class is a different register. Start it clean. */
              setAbsent(new Set());
              setLate(new Set());
              setSent(null);
              setSearch('');
            }}
            className="min-w-[11rem]"
            aria-label={t('Class')}
          >
            {mine.map((c) => (
              <option key={c.id} value={c.id}>{classLabel(c)}</option>
            ))}
          </Select>
        )}
        <p className="text-[13.5px] text-secondary">{formatDate(today)}</p>
        {locked && (
          <Badge tone="good">
            <Lock size={11} className="mr-1 inline" aria-hidden /> {t('Sent')}
          </Badge>
        )}
      </div>

      {locked && stored?.markedBy !== user?.id && (
        <Alert tone="info" className="mb-4" title={t('Already marked for today')}>
          {t('Today&apos;s register for')} {classLabel(active)} {t('has been sent. It cannot be marked again.')}
        </Alert>
      )}

      {error ? (
        <Alert tone="critical" title={t('Could not open the register')}>
          {error instanceof Error ? error.message : 'Check your connection and try again.'}
        </Alert>
      ) : settling || (loading && !data) ? (
        <Loading label={t('Fetching the roll')} variant="table" />
      ) : roll.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck size={22} />}
          title={`No children in ${classLabel(active)} yet`}
          description={t('Once the office admits children into this class they show up here.')}
        />
      ) : (
        <>
          {/* --------------------------------------------------- the count */}
          <Card className="mb-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Present')}</p>
                  <p className="mt-0.5 text-[24px] font-bold leading-none text-primary tabular-nums">
                    {present}
                    <span className="text-[15px] font-semibold text-muted"> / {roll.length}</span>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Absent')}</p>
                  <p className="mt-0.5 text-[24px] font-bold leading-none tabular-nums text-[#b3261e] dark:text-red-300">
                    {away}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Late')}</p>
                  <p className="mt-0.5 text-[24px] font-bold leading-none tabular-nums text-[#8a5a00] dark:text-gold-300">
                    {tardy}
                  </p>
                </div>
              </div>

              {locked ? (
                <p className="flex items-center gap-2 text-[13px] font-semibold text-secondary">
                  <Lock size={14} aria-hidden />
                  {stored?.markedBy === user?.id ? 'You sent it' : 'Already marked'}{' '}
                  {stored?.markedAt ? `at ${new Date(stored.markedAt).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}` : ''}
                </p>
              ) : (
                <Button icon={<Send size={16} />} onClick={() => setConfirming(true)} size="lg">
                  {t('Send the register')}
                </Button>
              )}
            </div>

            {!locked && (
              <HintFooter label={t('How do I mark the register?')}>
                {t('Everyone is marked present. Tap only the children who are not here — once for absent, again for late. Sending is final: it cannot be changed afterwards, and only a super administrator can amend it.')}
              </HintFooter>
            )}
          </Card>

          {roll.length > 12 && (
            <div className="mb-3">
              <SearchInput value={search} onChange={setSearch} placeholder={t('Find a child')} />
            </div>
          )}

          {/* ---------------------------------------------------- the roll */}
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((student) => (
              <RollCard
                key={student.id}
                student={student}
                absent={isAbsent(student.id)}
                late={isLate(student.id)}
                locked={locked}
                onTap={() => cycle(student.id)}
              />
            ))}
          </div>

          {shown.length === 0 && (
            <p className="py-8 text-center text-[13.5px] text-muted">{t('Nobody matches “')}{search}”.</p>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => void send()}
        title={t('Send today\'s register?')}
        confirmLabel={t('Send it')}
        loading={busy}
        /*
          The warning names the actual numbers rather than saying "are you
          sure". A teacher who has mis-tapped will notice "7 absent" on a day
          they know two children were away; "are you sure" tells them nothing
          they can check.
        */
        message={
          away === 0 && tardy === 0
            ? `You are marking all ${roll.length} children present in ${classLabel(active)}. This cannot be changed afterwards.`
            : `${present} present, ${away} absent, ${tardy} late in ${classLabel(active)}. This cannot be changed afterwards — only a super administrator can amend a register once it is sent.`
        }
      />
    </>
  );
}

/* ------------------------------------------------------------- one child */

/**
 * A child on the roll.
 *
 * The whole card is the tap target, which on a phone is the only size that
 * works — a checkbox at the end of a row is a 20px target on a moving bus.
 * State is carried by the border and a word, never by colour alone.
 */
function RollCard({
  student,
  absent,
  late,
  locked,
  onTap,
}: {
  student: Student;
  absent: boolean;
  late: boolean;
  locked: boolean;
  onTap: () => void;
}) {
  const state = absent ? 'absent' : late ? 'late' : 'present';

  return (
    <button
      type="button"
      onClick={onTap}
      disabled={locked}
      aria-pressed={absent || late}
      className={cn(
        'tap flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors',
        locked && 'cursor-default',
        state === 'present' && 'border-hairline surface-card',
        state === 'absent' && 'border-[#b3261e]/45 bg-[#b3261e]/[0.06] dark:border-red-400/40 dark:bg-red-500/10',
        state === 'late' && 'border-gold-500/50 bg-gold-100/60 dark:border-gold-400/40 dark:bg-gold-900/25',
      )}
    >
      <Avatar name={`${student.firstName} ${student.lastName}`} src={student.photoURL} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-bold text-primary">
          {student.lastName} {student.firstName}
        </p>
        <p className="truncate font-mono text-[11px] text-muted">{student.admissionNo}</p>
      </div>

      <span
        className={cn(
          'flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold',
          state === 'present' && 'text-muted',
          state === 'absent' && 'bg-[#b3261e] text-white',
          state === 'late' && 'bg-gold-500 text-[#3a2600]',
        )}
      >
        {state === 'present' && <Check size={12} aria-hidden />}
        {state === 'absent' && <UserX size={12} aria-hidden />}
        {state === 'late' && <Clock size={12} aria-hidden />}
        {state === 'present' ? 'Here' : state === 'absent' ? 'Absent' : 'Late'}
      </span>
    </button>
  );
}
