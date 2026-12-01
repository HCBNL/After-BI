/**
 * The office's view of the registers — and the one place a sent one can be put
 * right.
 *
 * WHY THIS SCREEN HAD TO EXIST
 *
 * Because the whole attendance design rests on a promise it could not keep
 * without it. Sending a register is one-way for the teacher, enforced in the
 * security rules, and the justification for that is not "records are sacred" —
 * it is "a teacher must not be able to quietly rewrite last Tuesday after a
 * parent complains". That argument only holds if there is *some* way to fix a
 * genuine mistake, done openly, by somebody senior.
 *
 * Without this screen the rules granted a super administrator a power no
 * button could reach, and a child wrongly marked absent carried it onto their
 * report card for ever. A record nobody can correct is not more truthful for
 * being frozen.
 *
 * WHAT MAKES THE CORRECTION SAFE
 *
 *   • Only a super administrator. Not an ordinary administrator: this is the
 *     one attendance action that changes what a report card says about a
 *     child, so it sits with the role that already holds record locking.
 *   • Every amendment writes an audit entry naming who was added and who was
 *     removed, and bumps a `corrections` counter printed on this screen. The
 *     office can see that a day has been touched, and by whom.
 *   • The teacher's original figures stay on screen while the amendment is
 *     being made, so the person changing it can see what they are changing.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { CalendarCheck, History, Lock, Save, ShieldAlert } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Select,
  StatTile,
  useToast,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { correctRegister, getRegister, listStudents } from '@/lib/db';
import { formatLongDate, todayISO } from '@/lib/format';
import { cn } from '@/lib/cn';
import { classLabel } from '@/lib/classLabel';

export default function AdminRegister() {
  const t = useT();
  const { user } = useAuth();
  const { classes } = useSchool();
  const toast = useToast();

  const [classId, setClassId] = useState('');
  const [date, setDate] = useState(todayISO());

  const active = classes.find((c) => c.id === classId) ?? classes[0] ?? null;
  const canAmend = user?.role === 'superadmin';

  const [draft, setDraft] = useState<Set<string> | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data, loading, reload } = useAsync(
    async () => {
      if (!active) return null;
      const [students, register] = await Promise.all([
        listStudents({ classId: active.id }),
        getRegister(active.id, date),
      ]);
      /* Tagged, for the same reason `TeacherRegister` is: `useAsync` keeps the
       * last result while the next loads, and showing one class's register
       * under another class's name is how a correction lands on the wrong
       * child. */
      return { classId: active.id, date, students, register };
    },
    [active?.id, date],
    { handleError: true },
  );

  const current = data && active && data.classId === active.id && data.date === date ? data : null;
  const settling = Boolean(active) && !current;

  const roll = useMemo(
    () =>
      [...(current?.students ?? [])].sort(
        (a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName),
      ),
    [current],
  );

  const register = current?.register ?? null;
  const absent = draft ?? new Set(register?.absent ?? []);
  const dirty = draft !== null;

  const toggle = (id: string) => {
    if (!canAmend || !register) return;
    const next = new Set(absent);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setDraft(next);
  };

  const amend = async () => {
    if (!register || !user || !active) return;
    setBusy(true);
    try {
      await correctRegister(
        active.id,
        date,
        { absent: [...absent], late: register.late },
        user,
        `${classLabel(active)} · ${formatLongDate(date)}`,
      );
      setDraft(null);
      setConfirming(false);
      reload();
      toast.success(t('Register amended'), t('The change is in the activity log against your name.'));
    } catch (err) {
      toast.error(t('Could not amend it'), err instanceof Error ? err.message : 'Please try again.');
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  if (!classes.length) {
    return (
      <>
        <PageHeader title={t('Registers')} />
        <EmptyState
          icon={<CalendarCheck size={22} />}
          title={t('No classes yet')}
          description={t('Add classes first. Registers appear here once teachers start marking them.')}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title={t('Registers')} />

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Field label={t('Class')}>
          <Select
            value={active?.id ?? ''}
            onChange={(e) => {
              setClassId(e.target.value);
              setDraft(null);
            }}
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{classLabel(c)}</option>
            ))}
          </Select>
        </Field>
        <Field label={t('Day')}>
          <Input
            type="date"
            value={date}
            max={todayISO()}
            onChange={(e) => {
              setDate(e.target.value);
              setDraft(null);
            }}
          />
        </Field>
      </div>

      {settling || (loading && !data) ? (
        <Loading label={t('Opening the register')} variant="table" />
      ) : !register ? (
        <EmptyState
          icon={<CalendarCheck size={22} />}
          title={t('No register for that day')}
          description={`${classLabel(active)} was not marked on ${formatLongDate(date)}. A day nobody marked is not a day anybody was absent — it simply does not count towards attendance.`}
        />
      ) : (
        <div className="space-y-5">
          <Card>
            <div className="gs-tiles grid gap-3 sm:grid-cols-4">
              <StatTile label={t('On the roll')} value={String(register.roll)} />
              <StatTile label={t('Present')} value={String(register.roll - absent.size)} tone="good" />
              <StatTile label={t('Absent')} value={String(absent.size)} tone={absent.size ? 'warning' : undefined} />
              <StatTile label={t('Late')} value={String(register.late.length)} />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
              <Badge tone={register.submitted ? 'good' : 'neutral'}>
                <Lock size={11} className="mr-1 inline" aria-hidden />
                {register.submitted ? 'Sent' : 'Not sent'}
              </Badge>
              {Boolean(register.corrections) && (
                <Badge tone="warning">
                  <History size={11} className="mr-1 inline" aria-hidden />
                  {t('Amended')} {register.corrections} {t('time')}{register.corrections === 1 ? '' : 's'}
                </Badge>
              )}
              <span className="text-[12.5px] text-muted">
                {formatLongDate(date)}
                {register.submitted && (register.markedByName || register.markedAt)
                  ? ` · marked by ${register.markedByName || 'a teacher'}${register.markedAt ? ` at ${new Date(register.markedAt).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}` : ''}`
                  : ''}
              </span>
            </div>
          </Card>

          {!canAmend ? (
            <Alert tone="info" title={t('This register is read-only')}>
              {t('A register cannot be changed once the teacher has sent it. If a child here is wrong, a super administrator can amend it — every amendment is recorded against their name.')}
            </Alert>
          ) : (
            <Alert tone="warning" title={t('You can amend this')}>
              {t('Tap a child to move them between present and absent. It changes what their report card says, so it is written to the activity log against your name and counted on the register itself.')}
            </Alert>
          )}

          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {roll.map((student) => {
              const away = absent.has(student.id);
              const late = register.late.includes(student.id);
              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => toggle(student.id)}
                  disabled={!canAmend}
                  aria-pressed={away}
                  className={cn(
                    'tap flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors',
                    !canAmend && 'cursor-default',
                    away
                      ? 'border-[#b3261e]/45 bg-[#b3261e]/[0.06] dark:border-red-400/40 dark:bg-red-500/10'
                      : 'border-hairline surface-card',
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
                      'shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-bold',
                      away ? 'bg-[#b3261e] text-white' : late ? 'bg-gold-500 text-[#3a2600]' : 'text-muted',
                    )}
                  >
                    {away ? 'Absent' : late ? 'Late' : 'Here'}
                  </span>
                </button>
              );
            })}
          </div>

          {canAmend && dirty && (
            <div className="sticky bottom-4 flex flex-wrap gap-2 rounded-2xl border border-hairline surface-card p-3 shadow-pop">
              <Button icon={<Save size={16} />} onClick={() => setConfirming(true)}>
                {t('Save the amendment')}
              </Button>
              <Button variant="ghost" onClick={() => setDraft(null)}>
                {t('Discard')}
              </Button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => void amend()}
        title={t('Amend this register?')}
        confirmLabel={t('Amend it')}
        tone="danger"
        loading={busy}
        message={`This changes ${classLabel(active)}'s attendance for ${formatLongDate(date)} and therefore what the report cards say. It is recorded in the activity log against your name, and the register will show that it has been amended.`}
      />

      {!canAmend && (
        <p className="mt-6 flex items-start gap-2 text-[12.5px] leading-relaxed text-muted">
          <ShieldAlert size={14} className="mt-0.5 shrink-0" aria-hidden />
          {t('Only a super administrator can amend a sent register.')}
        </p>
      )}
    </>
  );
}
