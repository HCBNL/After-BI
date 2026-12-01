/**
 * Your child's report card. No gate in front of it.
 *
 * This page used to be a paywall: a twelve-digit scratch card bought at the
 * bursary, typed here, redeemed once, and only then did the sheet appear. That
 * whole apparatus is gone — the school subscribes to GetSchool and every parent
 * of every child on the roll reads the full report the moment it is published.
 *
 * What is left is what a parent actually came for: pick the child, pick the
 * term, read the sheet, and take a PDF away if they want one.
 *
 * IT USED TO BE TWO FILES
 *
 * `ParentResults` and `StudentResults`, and they differed by a child switcher
 * and little else. A child signing in on the family account gets both now,
 * which costs nothing: the switcher only draws when there is more than one
 * child to switch between, so a family with one child sees exactly what the
 * student page used to show them.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Download, ExternalLink, FileBarChart } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Button,
  Card,
  EmptyState,
  useToast,
} from '@/components/ui';
import { TermPicker } from '@/components/TermPicker';
import { Loading } from '@/components/brand/Loader';
import { ChildSwitcher } from '@/components/ChildSwitcher';
import { ReportCardView } from '@/components/ReportCardView';
import { useChildren } from '@/hooks/useChildren';
import { useAsync } from '@/hooks/useAsync';
import { qk } from '@/lib/queryCache';
import { loadCards } from '@/lib/sealed';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { Hint } from '@/components/ui/Hint';

export default function FamilyResults() {
  const t = useT();
  const { terms, settings, currentTerm } = useSchool();
  const { user } = useAuth();
  const toast = useToast();
  const { children, selected, selectedId, select, loading: loadingChildren } = useChildren();

  const [termId, setTermId] = useState('');
  const [downloading, setDownloading] = useState(false);

  /*
   * Every card this family may read, fetched once.
   *
   * Which terms to offer is decided by which cards actually came back, not by
   * a flag on the term — publishing is per class, so a term is "out" for this
   * child only when this child's class has been published. Fetching all of
   * them together also means switching term is instant rather than a round
   * trip, and a term is a handful of documents.
   */
  const termKey = terms.map((t) => t.id).join('|');
  /*
   * `key` on the child, because the buttons on this screen act on `result`.
   *
   * `selected` comes from an already-loaded array and changes synchronously
   * when a parent taps the child switcher; `data` took a round trip to catch
   * up. In between, Download built one child's marks headed with the other
   * child's name and admission number. A disclosure, not a glitch.
   */
  const { data, loading, error } = useAsync(
    async () => {
      if (!selectedId || !terms.length || !user) return null;
      /*
       * A FINISHED TERM IS NOT FETCHED TWICE.
       *
       * This used to be `resultsForStudent`, which opened one document read
       * per term on every single visit — nine reads for a school in its third
       * year, none of which could return anything different from last time.
       * `loadCards` answers every sealed term off the device and asks the
       * network only about the term still in progress. See `src/lib/sealed.ts`.
       */
      return {
        entries: await loadCards({
          studentId: selectedId,
          terms,
          currentTermId: (currentTerm?.id ?? ''),
          uid: user.id,
          school: settings,
        }),
      };
    },
    [selectedId, termKey, currentTerm?.id, user?.id],
    { cache: qk.familyResults(selectedId ?? '', termKey), handleError: true, label: t('The report card') },
  );

  const publishedTerms = useMemo(() => (data?.entries ?? []).map((entry) => entry.term), [data]);


  // The newest published term, until the parent picks another — and back to it
  // if they switch to a child whose chosen term is not published.
  const activeTermId =
    termId && publishedTerms.some((t) => t.id === termId) ? termId : (publishedTerms.at(-1)?.id ?? '');

  const entry = useMemo(
    () => data?.entries.find((e) => e.term.id === activeTermId) ?? null,
    [data, activeTermId],
  );
  const result = entry?.result ?? null;

  /*
   * Whether this card came off the device rather than the network.
   *
   * Said out loud on the sheet, because a parent who understands that a past
   * term is a saved copy stops expecting it to change — and stops ringing the
   * office when last term's figures do not move.
   */
  const sealed = entry?.sealed ?? false;


  const handleDownload = async (openInTab = false) => {
    if (!result || !selected) return;
    setDownloading(true);
    try {
      // jsPDF is heavy — fetched only when a parent actually asks for the file.
      const { downloadReportCard, openReportCard } = await import('@/lib/reportCard');
      const input = {
        result,
        student: selected,
        // The live school, so the sheet carries their crest, colours and address.
        school: settings,
      };

      if (openInTab) {
        await openReportCard(input);
        return;
      }
      const outcome = await downloadReportCard(input);
      if (outcome.status === 'saved') toast.success(t('Report card downloaded'));
      else if (outcome.status === 'declined') toast.info(t('Download cancelled'));
      else toast.warning(t('Saved to your browser instead'), outcome.reason);
    } catch (error) {
      toast.error(t('Could not build the PDF'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const hasResult = Boolean(result);

  return (
    <>
      <PageHeader
        title={t('Results')}
        actions={
          hasResult && (
            <>
              {/*
                This always built a PDF and opened it in a tab — it was only
                ever labelled Print. Nobody here has a printer; what a parent
                does with a report card is save it or send it on.
              */}
              <Button
                variant="outline"
                icon={<ExternalLink size={16} />}
                onClick={() => void handleDownload(true)}
                loading={downloading}
              >
                {t('Open PDF')}
              </Button>
              <Button
                icon={<Download size={16} />}
                onClick={() => void handleDownload(false)}
                loading={downloading}
              >
                {t('Download')}
              </Button>
            </>
          )
        }
      />

      {/* ------------------------------------------------- child and term */}
      <div className="mb-5 space-y-3">
        {children.length > 1 && (
          <ChildSwitcher
            children={children}
            selectedId={selectedId}
            onSelect={select}
            loading={loadingChildren}
          />
        )}

        {/*
          Session, then term — never a row of buttons.

          This was a segmented control listing every published term the family
          could read. Three terms a year means nine buttons by year three and
          eighteen by year six, all of them one word apart, on a phone. See the
          note at the top of `TermPicker.tsx`.
        */}
        {publishedTerms.length > 1 && (
          <TermPicker terms={publishedTerms} value={activeTermId} onChange={setTermId} />
        )}
      </div>

      {/* ------------------------------------------------------ the sheet */}
      {error ? (
        <EmptyState
          icon={<FileBarChart size={22} />}
          title={t('Could not open the report card')}
          description={
            error instanceof Error
              ? error.message
              : 'Check your connection and try again in a moment.'
          }
        />
      ) : /* `!data` covers the switch as well as the first load: with a `key`
            set, a result belonging to the previous child is not returned at
            all, so there is nothing to accidentally render. */
      loading || loadingChildren || !data ? (
        <Card>
          <div className="space-y-3">
            <Loading label={t('Fetching the report card')} variant="text" />
          </div>
        </Card>
      ) : publishedTerms.length === 0 ? (
        <EmptyState
          icon={<FileBarChart size={22} />}
          title={t('No results have been published yet')}
          description={t('When the school publishes a term\'s results they show up here straight away. There is nothing to buy and no code to enter.')}
        />
      ) : !selected ? (
        <EmptyState
          icon={<FileBarChart size={22} />}
          title={t('No child is linked to this account')}
          description={t('Ask the school office to link your children to your sign-in.')}
        />
      ) : !hasResult ? (
        <EmptyState
          icon={<FileBarChart size={22} />}
          title={`Nothing published for ${selected.firstName} this term`}
          description={t('The school has not released this term\'s report card yet. You will be notified when they do.')}
        />
      ) : (
        <>
          {/*
            Said once, above the sheet, and only for a term that has ended.
            It is the difference between "this is out of date" and "this is
            final", and a parent cannot tell which unless somebody says so.
          */}
          {sealed && (
            <p className="mb-3 flex items-center gap-1.5 text-[13px] font-bold text-primary">
              {entry?.term.name} {t('is closed · final copy')}
              <Hint label={t('About the final copy')}>
                {t('Saved to your device. It does not change, and opening it costs nothing. The school office can export the day-by-day records behind it.')}
              </Hint>
            </p>
          )}
          <ReportCardView result={result!} student={selected} />
        </>
      )}
    </>
  );
}
