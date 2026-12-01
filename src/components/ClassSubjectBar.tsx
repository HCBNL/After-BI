/**
 * Class and subject, as two dropdowns on one line.
 *
 * WHY THIS EXISTS ALONGSIDE `ClassPicker`
 *
 * `ClassPicker` lays classes out as tiles, and for choosing where to go that is
 * the right shape — a head teacher scanning the whole school wants to see the
 * whole school. But on the score sheet the picker is not the screen. The marks
 * are the screen, and a teacher who takes three classes for two subjects was
 * losing half a phone to a field of chips before reaching a single mark. In the
 * demo school that is eight subject tiles wrapping to three rows above the
 * table they came to fill in.
 *
 * Two dropdowns cost two lines whatever the school's size, which is the whole
 * point: a school with fourteen classes and twenty subjects gets the same
 * compact header as a school with three and eight.
 *
 * THE SHARED `Select`, NOT A NATIVE ONE
 *
 * This used to hold two bare `<select>` elements, and the argument for them
 * was the phone: a native select opens the operating system's own picker,
 * which is bigger and faster under a thumb. That argument was sound and it
 * was only ever half the story, because the same element on a laptop opens a
 * list the browser draws — as wide as its longest option, over the top of the
 * page, in the system font, with no dark mode. A school with eighteen
 * subjects got a full-height white column hanging off the right of the screen.
 *
 * `Select` in `components/ui/primitives.tsx` draws the open list itself:
 * under the field, the width of the field, capped and scrolling inside
 * itself, in the app's own colours. It keeps the keyboard and screen-reader
 * behaviour the native element gave for free, and the rows are sized for a
 * thumb. Every dropdown in the product now comes from there, which is the
 * point — two of them side by side here must not look like two different
 * controls.
 */

import { useT } from '@/lib/i18n';
import { Select } from '@/components/ui';
import type { SchoolClass, Subject } from '@/types';
import { classLabel } from '@/lib/classLabel';
import { cn } from '@/lib/cn';

export function ClassSubjectBar({
  classes,
  classId,
  onClassChange,
  subjects,
  subjectId,
  onSubjectChange,
  className,
}: {
  classes: SchoolClass[];
  classId: string;
  onClassChange: (id: string) => void;
  /** Omit to show the class dropdown on its own. */
  subjects?: Subject[];
  subjectId?: string;
  onSubjectChange?: (id: string) => void;
  className?: string;
}) {
  const t = useT();
  const showSubjects = Boolean(subjects && onSubjectChange);

  /* Only what differs from the shared field: this bar sets its labels bold. */
  const field = 'text-[14px] font-bold';

  return (
    /*
     * Side by side from the smallest phone up.
     *
     * Two half-width selects at 320px is about 140px each, which comfortably
     * holds "Grade 4" and truncates "Christian Religious Studies" — and a
     * truncated label in a closed dropdown costs nothing, because opening it
     * shows the full name. Stacking them would spend a second line to avoid a
     * problem that is not one.
     */
    <div className={cn('grid grid-cols-2 gap-2.5', !showSubjects && 'grid-cols-1', className)}>
      <label className="min-w-0">
        <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">
          {t('Class')}
        </span>
        <Select
          value={classId}
          onChange={(e) => onClassChange(e.target.value)}
          className={field}
          aria-label={t('Class')}
        >
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {classLabel(cls)}
            </option>
          ))}
        </Select>
      </label>

      {showSubjects && (
        <label className="min-w-0">
          <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">
            {t('Subject')}
          </span>
          <Select
            value={subjectId ?? ''}
            onChange={(e) => onSubjectChange!(e.target.value)}
            className={field}
            aria-label={t('Subject')}
          >
            {subjects!.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </Select>
        </label>
      )}
    </div>
  );
}
