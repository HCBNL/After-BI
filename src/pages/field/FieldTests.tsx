/**
 * Demo test paper: a sample Basic Science test, printed the way a teacher
 * gets it from GetSchool, with its marking scheme.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Download, Eye } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, useToast } from '@/components/ui';
import { Hint } from '@/components/ui/Hint';
import { DEMO_SCHOOL, demoQuestionSet, openPdfTab, publicDataUrl } from '@/lib/demo/data';
import { saveFile } from '@/lib/download';

async function paperPdf(scheme: boolean) {
  const [{ buildQuestionPdf, questionPdfFilename }, logo] = await Promise.all([
    import('@/lib/questionsPdf'),
    publicDataUrl('/demo/crest.png'),
  ]);
  const set = demoQuestionSet();
  return { doc: buildQuestionPdf({ set, school: DEMO_SCHOOL, logoDataUrl: logo, scheme }), filename: questionPdfFilename(set, scheme) };
}

export default function FieldTests() {
  const t = useT();
  const toast = useToast();
  const set = useMemo(() => demoQuestionSet(), []);
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (scheme: boolean, mode: 'open' | 'save') => {
    setBusy(`${scheme}-${mode}`);
    const show = mode === 'open' ? openPdfTab() : null;
    try {
      const { doc, filename } = await paperPdf(scheme);
      if (show) show(doc);
      else await saveFile(filename, doc.output('blob'));
    } catch (err) {
      toast.error(t('Could not make the PDF'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const objectives = set.questions.filter((q) => q.kind === 'objective');
  const theory = set.questions.filter((q) => q.kind === 'theory');

  return (
    <>
      <PageHeader
        title={t('Test papers')}
        actions={
          <Hint label={t('About test papers')}>
            {t('Teachers set questions (or let GetSchool AI draft them), and GetSchool prints the paper and a separate marking scheme. This one is a sample.')}
          </Hint>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <Card>
          <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-muted">{DEMO_SCHOOL.name}</p>
          <h2 className="mt-1 text-[18px] font-bold text-primary">
            {set.examTitle}: {set.subjectName}
          </h2>
          <p className="text-[13px] text-muted">{t('Junior Secondary ·')} {set.duration}</p>
          <h3 className="mt-5 text-[13px] font-bold uppercase tracking-[0.08em] text-secondary">{t('Section A: Objectives')}</h3>
          <ol className="mt-2 space-y-3">
            {objectives.map((q, i) =>
              q.kind === 'objective' ? (
                <li key={i} className="text-[14px] text-primary">
                  <span className="font-semibold">{i + 1}.</span> {q.text}
                  <span className="mt-1 grid grid-cols-2 gap-x-4 text-[13px] text-secondary sm:grid-cols-4">
                    {q.options.map((o, j) => (
                      <span key={j}>
                        {String.fromCharCode(65 + j)}. {o}
                      </span>
                    ))}
                  </span>
                </li>
              ) : null,
            )}
          </ol>
          <h3 className="mt-6 text-[13px] font-bold uppercase tracking-[0.08em] text-secondary">{t('Section B: Theory')}</h3>
          <ol className="mt-2 space-y-2">
            {theory.map((q, i) => (
              <li key={i} className="text-[14px] text-primary">
                <span className="font-semibold">{i + 1}.</span> {q.text}
              </li>
            ))}
          </ol>
        </Card>
        <Card className="space-y-3 lg:sticky lg:top-6">
          <p className="text-[14px] font-bold text-primary">{t('Question paper')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" icon={<Eye size={15} />} loading={busy === 'false-open'} onClick={() => void run(false, 'open')}>
              {t('Preview')}
            </Button>
            <Button size="sm" icon={<Download size={15} />} loading={busy === 'false-save'} onClick={() => void run(false, 'save')}>
              {t('Download')}
            </Button>
          </div>
          <p className="pt-2 text-[14px] font-bold text-primary">{t('Marking scheme')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" icon={<Eye size={15} />} loading={busy === 'true-open'} onClick={() => void run(true, 'open')}>
              {t('Preview')}
            </Button>
            <Button size="sm" icon={<Download size={15} />} loading={busy === 'true-save'} onClick={() => void run(true, 'save')}>
              {t('Download')}
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
