/**
 * Report cards — any child's card, as a PDF, for the family that cannot or
 * will not use the portal or email.
 *
 * Two ways to a child, because the office meets both situations:
 *
 *   by class     "send JSS 2's cards to the parents who asked" — the class in
 *                broadsheet order, every child's card one tap away.
 *   by search    a parent on the phone about one child — type the surname or
 *                the admission number, whatever the class.
 *
 * WHAT IT COSTS, AT 20,000 PUPILS
 *
 * A class is two bounded queries — the roll and its report cards, around
 * forty documents each. A search is a page of at most twelve pupils from the
 * server-side name index (`listStudentsPage`) plus one read per pupil for
 * their card. Nothing on this screen reads the whole school, so it costs the
 * same at every size.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Search } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, Card, EmptyState, Input } from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { ClassPicker, type ClassFilter } from '@/components/ClassPicker';
import { TermPicker } from '@/components/TermPicker';
import { ReportCardActions } from '@/components/ReportCardActions';
import { useAsync, useDebounced } from '@/hooks/useAsync';
import { useSchool } from '@/context/SchoolContext';
import { getResult, listClassReportCards, listStudentsPage } from '@/lib/db';
import { ordinal } from '@/lib/grading';
import { classLabelFor } from '@/lib/classLabel';
import { isHeld, isLive } from '@/lib/release';
import { broadsheetName, sortForBroadsheet } from '@/lib/rosterOrder';
import type { Student, TermResult } from '@/types';

/* `pending` is a card that is published but still being held — see `lib/release.ts`. */
const STATUS_TONE = {
  published: 'good',
  pending: 'warning',
  approved: 'info',
  draft: 'warning',
} as const;

interface Row {
  student: Student;
  result: TermResult | null;
}

export default function AdminReportCards() {
  const t = useT();
  const { terms, currentTerm, classes } = useSchool();
  const [termId, setTermId] = useState(currentTerm?.id ?? terms.at(-1)?.id ?? '');
  const [filter, setFilter] = useState<ClassFilter>({});
  const [search, setSearch] = useState('');
  const needle = useDebounced(search.trim(), 300);
  const classId = filter.classId ?? '';

  /* ------------------------------------------------------------ one class */
  const byClass = useAsync(
    async () => {
      if (!termId || !classId) return null;
      const { students, results } = await listClassReportCards(termId, classId);
      const cards = new Map(results.map((r) => [r.studentId, r]));
      return sortForBroadsheet(students).map((student) => ({ student, result: cards.get(student.id) ?? null }));
    },
    [termId, classId],
    { key: `${termId}|${classId}`, label: t('The class') },
  );

  /* --------------------------------------------------- the whole school */
  const schoolWide = !classId && needle.length >= 2;
  const bySearch = useAsync(
    async () => {
      if (!termId || !schoolWide) return null;
      const page = await listStudentsPage({ search: needle, limit: 12 });
      const cards = await Promise.all(page.items.map((s) => getResult(s.id, termId).catch(() => null)));
      return page.items.map((student, i) => ({ student, result: cards[i] }));
    },
    [termId, needle, schoolWide],
    { key: `${termId}|${needle}|${schoolWide}`, label: t('The search') },
  );

  const rows: Row[] = useMemo(() => {
    if (classId) {
      const all = byClass.data ?? [];
      if (!needle) return all;
      const q = needle.toLowerCase();
      return all.filter(
        ({ student }) =>
          broadsheetName(student).toLowerCase().includes(q) || student.admissionNo.toLowerCase().includes(q),
      );
    }
    return bySearch.data ?? [];
  }, [classId, byClass.data, bySearch.data, needle]);

  const loading = classId ? !byClass.data : schoolWide ? !bySearch.data : false;
  const all = classId ? byClass.data ?? [] : [];
  const compiled = all.filter((r) => r.result).length;
  /* Out, which includes a held card whose hour has passed. */
  const published = all.filter((r) => isLive(r.result)).length;

  return (
    <>
      <PageHeader
        title={t('Report cards')}
        description={t('Any child\'s report card as a PDF — to send on WhatsApp, print, or hand over — for families who do not use the portal or email.')}
      />

      <Card className="mb-4">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)] md:items-end">
          <TermPicker terms={terms} value={termId} onChange={setTermId} label={t('Term')} />
          <ClassPicker classes={classes} value={filter} onChange={setFilter} allowAll allLabel="Any class" />
          <div>
            <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">
              {classId ? 'Find in this class' : 'Find a pupil'}
            </span>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={classId ? 'Name or admission no.' : 'Surname or admission no.'}
              leading={<Search size={16} aria-hidden />}
              aria-label={t('Find a pupil')}
            />
          </div>
        </div>
        {classId && byClass.data && (
          <p className="mt-3 text-[12.5px] text-muted">
            {all.length} {t('pupil')}{all.length === 1 ? '' : 's'} · {compiled} {t('card')}{compiled === 1 ? '' : 's'} {t('compiled ·')}{' '}
            {published} {t('published')}
          </p>
        )}
      </Card>

      {!classId && !schoolWide ? (
        <Card>
          <EmptyState
            icon={<FileText size={22} />}
            title={t('Choose a class, or find a pupil')}
            description={t('Pick a class to see every child in it, or type a surname or admission number to find one child anywhere in the school.')}
          />
        </Card>
      ) : loading ? (
        <Loading label={classId ? 'Fetching the class' : 'Searching'} />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            title={classId ? (needle ? 'Nobody in this class matches that' : 'Nobody on this class’s roll') : 'No pupil found'}
            description={
              classId
                ? undefined
                : 'Search matches the start of the surname (“Okaf” finds Okafor), or a full admission number.'
            }
          />
        </Card>
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-[var(--border-hairline)]">
            {rows.map(({ student, result }) => (
              <li key={student.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/portal/admin/students/${student.id}`}
                    className="block truncate text-[14.5px] font-semibold text-primary hover:underline"
                  >
                    {broadsheetName(student)}
                  </Link>
                  <p className="truncate text-[12.5px] text-muted">
                    {student.admissionNo}
                    {!classId && ` · ${classLabelFor(student.className, classes)}`}
                    {result && ` · average ${result.average.toFixed(1)}% · ${ordinal(result.position)} of ${result.classSize}`}
                  </p>
                </div>
                {result ? (
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    {/*
                      The same words as the broadsheet and the student
                      record: "held" for a card that is published but still
                      inside its hold, because `pending` is a word about the
                      database and "held" is the thing that is true.
                    */}
                    <Badge tone={isLive(result) ? 'good' : STATUS_TONE[result.status]}>
                      {isHeld(result) ? 'held' : isLive(result) ? 'published' : result.status}
                    </Badge>
                    <ReportCardActions result={result} student={student} compact />
                  </div>
                ) : (
                  <span className="text-[12.5px] text-muted">{t('No card compiled for this term')}</span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
