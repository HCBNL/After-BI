/**
 * Getting one child's report card out of the school by hand.
 *
 * Two things, and deliberately only two:
 *
 *   Preview   the PDF in a new tab, to look at it.
 *   PDF       save the same file the family would download from the portal —
 *             the same crest, layout and verification code, built from one
 *             design in `src/lib/reportCard.ts` rather than a second one for
 *             the office.
 *
 * WHY DOWNLOADING NO LONGER ASKS PERMISSION
 *
 * It used to. Saving a PDF of an unpublished card put up a dialog saying
 * "This report card is not published yet … Send it anyway?", with a button
 * reading **Send anyway**, and a head teacher who only wanted to look at the
 * sheet before deciding whether to publish it was told they were about to
 * send something to a parent.
 *
 * The confusion was in the code, not the wording. One function gated every
 * action behind the same question, and the question was about sending. But
 * downloading is not sending: the file goes to the office's own computer, and
 * checking a card before releasing it is exactly the review the hold on
 * publishing exists to encourage. Nobody should be warned off doing it.
 *
 * So there is no gate. The list already marks a draft as a draft; that is the
 * right place for that fact, and a row of badges is not an interruption.
 *
 * WHY WHATSAPP IS GONE
 *
 * There was a third button here, in WhatsApp's green, which built the PDF,
 * looked up the guardian's number and opened a chat with a message ready. It
 * could never actually attach the file — no web page may put a file into
 * WhatsApp — so on a computer it saved the PDF and left the office to drag it
 * into the chat themselves. That is the same two steps as saving the PDF and
 * sending it, wrapped in a flow that implied it would do more. It also meant
 * the office's most prominent button on this screen was the one that sent a
 * child's results to a phone number the school might have recorded wrongly.
 *
 * Saving the file and sending it is what the office was doing anyway. The
 * button is removed rather than fixed, because there was nothing to fix.
 */

import { useT } from '@/lib/i18n';
import { useState } from 'react';
import { Download, Eye } from 'lucide-react';
import { Button, IconButton, Spinner, useToast } from '@/components/ui';
import { useSchool } from '@/context/SchoolContext';
import { cn } from '@/lib/cn';
import type { Student, TermResult } from '@/types';

type Pending = 'pdf' | 'open' | null;

export function ReportCardActions({
  result,
  student,
  compact = false,
  className,
}: {
  result: TermResult;
  student: Student | null;
  /** Icon-only on small screens, for a row in a list. */
  compact?: boolean;
  className?: string;
}) {
  const t = useT();
  const { settings } = useSchool();
  const toast = useToast();
  const [busy, setBusy] = useState<Pending>(null);

  const run = async (what: Exclude<Pending, null>) => {
    setBusy(what);
    try {
      /*
       * The PDF engine is a large dependency and most visits never ask for
       * it, so it is fetched the first time somebody does rather than
       * shipped with the screen.
       */
      const card = await import('@/lib/reportCard');
      if (what === 'open') {
        await card.openReportCard({ result, student, school: settings });
        return;
      }
      const outcome = await card.downloadReportCard({ result, student, school: settings });
      if (outcome.status === 'saved') {
        toast.success(t('Report card saved'), `${result.studentName} · ${result.termName}`);
      } else if (outcome.status === 'declined') {
        toast.info(t('Download cancelled'));
      } else {
        toast.warning(t('Could not save it here'), outcome.reason);
      }
    } catch (error) {
      toast.error(t('Could not build the PDF'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={cn('flex shrink-0 items-center gap-2', className)}>
      <IconButton
        label={`Preview ${result.studentName}'s report card`}
        onClick={() => void run('open')}
        disabled={busy !== null}
      >
        {busy === 'open' ? <Spinner size={15} /> : <Eye size={17} />}
      </IconButton>

      <Button
        size="sm"
        variant="outline"
        icon={<Download size={15} />}
        loading={busy === 'pdf'}
        disabled={busy !== null}
        onClick={() => void run('pdf')}
        aria-label={`Save ${result.studentName}'s report card as PDF`}
      >
        {/* The word is dropped on a narrow screen, where the row is tight. */}
        {compact ? <span className="hidden sm:inline">PDF</span> : 'PDF'}
      </Button>
    </div>
  );
}
