/**
 * `/create` — the wizard on a page of its own, for paid traffic.
 *
 * WHY THIS EXISTS ALONGSIDE THE MODAL RATHER THAN INSTEAD OF IT
 *
 * The modal is right where it is. Somebody reading the home page who decides
 * to sign up should not lose the page they were reading — a modal keeps their
 * place and costs them nothing if they change their mind.
 *
 * But a modal cannot be advertised. An ad needs a URL, and a URL that opens the
 * home page and then pops something over it has three problems: the visitor
 * pays for the whole marketing page to load before they can act, Meta's crawler
 * scrapes the home page's title and image rather than anything about signing
 * up, and the moment of arrival — the most valuable second in a paid click —
 * is spent on a page the visitor did not ask for.
 *
 * So: one wizard component, two mounts. The modal stays for people already
 * reading; this page is what an advert points at. Both post to the same
 * endpoint and write the same record, so the two cannot drift.
 *
 * WHAT MAKES THIS AN AD LANDING PAGE RATHER THAN A ROUTE
 *
 *   - **It opens answering.** No hero, no scroll, no second click. The first
 *     question is on screen when the page paints.
 *   - **Its own title, description and share image**, so a link posted to
 *     WhatsApp or scraped by Meta previews as "Create your school on
 *     GetSchool" and not as the home page.
 *   - **`noindex`.** A landing page competing with the home page for the same
 *     searches splits the ranking of both. Paid traffic does not need to be
 *     indexed, and this page has no content worth indexing.
 *   - **Campaign parameters survive.** `utm_*` and Meta's `fbclid` are read off
 *     the URL and travel with the enquiry, so the office can tell which advert
 *     produced which school without a tracking pixel.
 */

import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Seo } from '@/components/Seo';
import { CreateSchoolWizard } from '@/components/marketing/CreateSchoolWizard';
import { BRAND } from '@/lib/seo';
import { useBootDone } from '@/lib/boot';
import { useT } from '@/lib/i18n';

export default function CreateSchoolPage() {
  const t = useT();
  useBootDone();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  /*
   * Open on arrival, and stay open.
   *
   * `useState(true)` rather than an effect: an effect would paint the empty
   * page for one frame first, and on a slow phone one frame is a flash of
   * nothing that reads as a broken link — on the click somebody paid for.
   */
  const [open, setOpen] = useState(true);

  /*
   * Where the campaign came from, carried into the enquiry.
   *
   * Read once on mount and held on the window, because the wizard posts after
   * several steps and a visitor who edits the URL in between should not change
   * which advert they are attributed to.
   */
  useEffect(() => {
    const campaign = {
      source: params.get('utm_source') ?? undefined,
      medium: params.get('utm_medium') ?? undefined,
      campaign: params.get('utm_campaign') ?? undefined,
      content: params.get('utm_content') ?? undefined,
      // Meta's own click id, present on every ad click even without utm tags.
      fbclid: params.get('fbclid') ?? undefined,
    };
    const named = Object.values(campaign).some(Boolean);
    if (named) {
      (window as unknown as { __gsCampaign?: typeof campaign }).__gsCampaign = campaign;
    }
    // Deliberately once. See the note above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <Seo
        title={`${t('Create your school')} · ${BRAND}`}
        description={t('Set up your school on GetSchool in a few minutes. Registers, marks, report cards and parents, in one place.')}
        path="/create"
        /*
         * INDEXED, reversing an earlier call in this file.
         *
         * It was `noindex` on the reasoning that an ad landing page competing
         * with the home page splits the ranking of both. That was too cautious:
         * it does not compete, because it answers a different question.
         * Somebody searching "getschool" wants the home page; somebody who has
         * already decided wants this, and "Create your school" is one of the
         * links that should sit under the main result.
         *
         * A page a crawler is told to ignore can never be offered as a
         * sitelink, so the instruction was quietly costing the thing it was
         * meant to protect.
         */
      />

      {/*
        A quiet backdrop, not a marketing page.
        
        The wizard is a white card on a dim overlay, so what sits behind it is
        seen only at the edges. Anything richer would be loading images the
        visitor never looks at, on a connection an advert is paying for.
      */}
      <main className="grid min-h-dvh place-items-center bg-white px-4">
        <h1 className="sr-only">{t('Create your school on')} {BRAND}</h1>
        <p className="max-w-md text-center text-[14px] leading-relaxed text-[#161618]/45">
          {t('Setting up takes a few minutes. Nothing is charged and no card is asked for.')}
        </p>
      </main>

      <CreateSchoolWizard
        open={open}
        onClose={() => {
          setOpen(false);
          /*
           * Closing sends them to the home page rather than leaving them on a
           * near-empty screen. A visitor who backs out of the form has not
           * left — they have questions, and the home page is where the answers
           * are. `replace` keeps the browser Back button pointing at the advert
           * rather than at a form they have already dismissed.
           */
          navigate('/', { replace: true });
        }}
      />
    </>
  );
}
