/**
 * My cards — the staff ID card and the business card on one screen, with a
 * switch between them. `?view=business` opens the business card.
 */

import { useT } from '@/lib/i18n';
import { useSearchParams } from 'react-router-dom';
import { Select } from '@/components/ui';
import FieldIdCard from './FieldIdCard';
import FieldCard from './FieldCard';
import { useBootDone } from '@/lib/boot';

type View = 'id' | 'business';

export default function FieldCards() {
  const t = useT();
  useBootDone();
  const [params, setParams] = useSearchParams();
  const view: View = params.get('view') === 'business' ? 'business' : 'id';
  return (
    <div className="space-y-4">
      {/* One picker, not a switch row (the Contoric rule). */}
      <div className="max-w-xs">
        <Select value={view} onChange={(e) => setParams(e.target.value === 'business' ? { view: 'business' } : {}, { replace: true })} aria-label={t('Card')}>
          <option value="id">{t('ID card')}</option>
          <option value="business">{t('Business card')}</option>
        </Select>
      </div>
      {view === 'id' ? <FieldIdCard /> : <FieldCard />}
    </div>
  );
}
