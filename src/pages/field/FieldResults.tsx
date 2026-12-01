/**
 * Demo results: one sample class, its broadsheet, and each pupil's report card.
 *
 * The cards are made by the real report card builder from the sample marks in
 * `demo/data.ts`, dated today, with the sample crest and an illustrated photo.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Download, Eye } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, Button, Card, SegmentedControl, useToast } from '@/components/ui';
import { Hint } from '@/components/ui/Hint';
import { DEMO_CLASS, DEMO_SCHOOL, DEMO_SUBJECTS, demoResults, openPdfTab, publicDataUrl } from '@/lib/demo/data';
import { saveFile } from '@/lib/download';
import { DEMO_VERIFY_URL } from '@/lib/verifyLinks';
import { ordinal } from '@/lib/grading';
import { cn } from '@/lib/cn';

async function cardPdf(index: number) {
  const [{ buildReportCard, reportCardFilename }, logo, photo, QRCode] = await Promise.all([
    import('@/lib/reportCard'),
    publicDataUrl('/demo/crest.png'),
    publicDataUrl('/demo/student.jpg'),
    import('qrcode').then((m) => m.default),
  ]);
  const { results, students } = demoResults();
  const qr = await QRCode.toDataURL(DEMO_VERIFY_URL, { margin: 1, width: 256 }).catch(() => undefined);
  const doc = buildReportCard({
    result: results[index],
    student: { ...students[index], photoURL: photo },
    school: DEMO_SCHOOL,
    logoDataUrl: logo,
    qrDataUrl: qr,
  });
  return { doc, filename: reportCardFilename(results[index]) };
}

export default function FieldResults() {
  const t = useT();
  const toast = useToast();
  const { results } = useMemo(() => demoResults(), []);
  const [view, setView] = useState<'cards' | 'broadsheet'>('cards');
  const [busy, setBusy] = useState<string | null>(null);
  const ranked = useMemo(() => [...results].map((r, i) => ({ r, i })).sort((a, b) => a.r.position - b.r.position), [results]);

  const run = async (index: number, mode: 'open' | 'save') => {
    setBusy(`${mode}-${index}`);
    const show = mode === 'open' ? openPdfTab() : null;
    try {
      const { doc, filename } = await cardPdf(index);
      if (show) show(doc);
      else await saveFile(filename, doc.output('blob'));
    } catch (err) {
      toast.error(t('Could not make the report card'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title={t('Report cards')}
        actions={
          <Hint label={t('About this sample')}>
            {DEMO_SCHOOL.name} {t('is a sample school. The marks are made up, but positions, averages and grades are worked out exactly as GetSchool does for a real class. Every download carries today&rsquo;s date and the current term.')}
          </Hint>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={view}
          onChange={(v) => setView(v as 'cards' | 'broadsheet')}
          options={[
            { value: 'cards', label: t('Report cards') },
            { value: 'broadsheet', label: t('Class broadsheet') },
          ]}
        />
        <p className="text-[13px] text-muted">
          {DEMO_SCHOOL.name} · {DEMO_CLASS} · {results[0].termName}, {results[0].sessionName}
        </p>
      </div>

      {view === 'cards' ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {ranked.map(({ r, i }) => (
            <Card key={r.id} className="flex flex-col p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <img src="/demo/student.jpg" alt="" className="h-14 w-11 shrink-0 rounded-lg object-cover ring-1 ring-black/10" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold text-primary">{r.studentName}</p>
                  <p className="text-[12.5px] text-muted">{r.admissionNo}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge tone={r.position <= 3 ? 'good' : 'neutral'}>{ordinal(r.position)} {t('of')} {r.classSize}</Badge>
                    <Badge tone="info">{r.average}%</Badge>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-[12.5px] text-secondary">
                Best: <span className="font-semibold text-primary">{r.bestSubject}</span>
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" icon={<Eye size={15} />} loading={busy === `open-${i}`} onClick={() => void run(i, 'open')}>
                  {t('Preview')}
                </Button>
                <Button size="sm" icon={<Download size={15} />} loading={busy === `save-${i}`} onClick={() => void run(i, 'save')}>
                  {t('Download')}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-night text-left text-white">
                  <th className="sticky left-0 bg-night px-3 py-2.5 font-bold">{t('Student')}</th>
                  {DEMO_SUBJECTS.map((s) => (
                    <th key={s} className="px-2 py-2.5 text-center font-semibold" title={s}>
                      {s.split(' ')[0].slice(0, 7)}
                    </th>
                  ))}
                  <th className="px-2 py-2.5 text-center font-bold">{t('Total')}</th>
                  <th className="px-2 py-2.5 text-center font-bold">{t('Avg')}</th>
                  <th className="px-3 py-2.5 text-center font-bold">{t('Pos')}</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map(({ r }, row) => (
                  <tr key={r.id} className={cn(row % 2 && 'bg-[var(--surface-sunken)]')}>
                    <td className="sticky left-0 whitespace-nowrap bg-inherit px-3 py-2 font-semibold text-primary surface-card">{r.studentName}</td>
                    {r.subjects.map((line) => (
                      <td key={line.subjectId} className={cn('px-2 py-2 text-center tabular', line.total < 50 ? 'text-status-critical' : 'text-primary')}>
                        {line.total}
                      </td>
                    ))}
                    <td className="px-2 py-2 text-center font-bold tabular">{r.totalScore}</td>
                    <td className="px-2 py-2 text-center tabular">{r.average}</td>
                    <td className="px-3 py-2 text-center font-bold text-brand-700 dark:text-brand-400">{ordinal(r.position)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
