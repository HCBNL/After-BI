/**
 * A walkthrough video, by link only: a YouTube or Vimeo page, or an .mp4
 * hosted anywhere. Nothing is uploaded from here, so the site stores and
 * serves no video of its own.
 */

import { useT } from '@/lib/i18n';
import { Input } from '@/components/ui';

export function VideoPicker({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (url: string) => void;
}) {
  const t = useT();
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-secondary">{label}</p>
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value.trim())}
        placeholder={t('Paste a YouTube, Vimeo or .mp4 link')}
        className="mt-2 font-mono text-[12.5px]"
      />
      {hint && <p className="mt-1.5 text-[12px] leading-snug text-muted">{hint}</p>}
    </div>
  );
}
