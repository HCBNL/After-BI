/**
 * `/demo` — booking a walkthrough, on its own URL.
 *
 * The same reasoning as `/create`: a modal cannot be linked to, advertised, or
 * offered as a sitelink under a search result. A proprietor who searches
 * "getschool" and sees "Book a demo" stacked under the main result expects that
 * link to open a booking form, not the front page with something floating over
 * it.
 *
 * One component, two mounts. The home page keeps its modal for somebody already
 * reading; this is the address that can be printed on a flyer.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Seo } from '@/components/Seo';
import { BookDemo } from '@/components/marketing/BookDemo';
import { BRAND } from '@/lib/seo';
import { useBootDone } from '@/lib/boot';
import { useT } from '@/lib/i18n';

export default function BookDemoPage() {
  useBootDone();
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);

  const t = useT();

  return (
    <>
      <Seo
        title={t('Book a demo')}
        description={t("See GetSchool on your own school's data. Half an hour, no charge, no card.")}
        path="/demo"
        icon="/icon.svg"
        siteName={BRAND}
      />

      <main className="grid min-h-dvh place-items-center bg-white px-4">
        <h1 className="sr-only">{t('Book a demo of {brand}', { brand: BRAND })}</h1>
        <p className="max-w-md text-center text-[14px] leading-relaxed text-[#161618]/45">
          {t('Half an hour, on a call, with your own school in front of you.')}
        </p>
      </main>

      <BookDemo
        open={open}
        onClose={() => {
          setOpen(false);
          // Somebody who backs out of the form has questions, and the home page
          // is where the answers are. `replace` keeps Back pointing at wherever
          // they came from rather than at a form they have dismissed.
          navigate('/', { replace: true });
        }}
      />
    </>
  );
}
