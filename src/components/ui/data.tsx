import { useMemo, useState, type ReactNode } from 'react';
import { useT } from '@/lib/i18n';
import { Loading } from '@/components/brand/Loader';
import { Search, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Input, EmptyState, Select } from './primitives';
import { SectionMenu } from './SectionMenu';

/* ------------------------------------------------------------------ Table */

export interface Column<T> {
  key: string;
  header: ReactNode;
  /** cell renderer */
  cell: (row: T, index: number) => ReactNode;
  /** enables sorting on this column */
  sortValue?: (row: T) => string | number;
  align?: 'left' | 'center' | 'right';
  width?: string;
  /** hide below sm */
  hideOnMobile?: boolean;
  sticky?: boolean;
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  onRowClick,
  loading,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
  emptyIcon,
  dense,
  className,
  footer,
}: {
  rows: T[];
  columns: Column<T>[];
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: ReactNode;
  dense?: boolean;
  className?: string;
  footer?: ReactNode;
}) {
  const t = useT();
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((c) => c.key === sort.key);
    if (!column?.sortValue) return rows;
    const getValue = column.sortValue;
    return [...rows].sort((a, b) => {
      const av = getValue(a);
      const bv = getValue(b);
      const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
      return sort.dir === 'asc' ? cmp : -cmp;
    });
  }, [rows, columns, sort]);

  const toggleSort = (key: string) => {
    setSort((current) => {
      if (current?.key !== key) return { key, dir: 'asc' };
      if (current.dir === 'asc') return { key, dir: 'desc' };
      return null;
    });
  };

  const pad = dense ? 'px-3 py-2' : 'px-4 py-3';

  return (
    <div className={cn('surface-card overflow-hidden rounded-2xl border border-hairline shadow-card', className)}>
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-hairline surface-sunken">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  style={col.width ? { width: col.width } : undefined}
                  className={cn(
                    pad,
                    'text-[11px] font-bold uppercase tracking-wide text-muted',
                    col.align === 'right' && 'text-right',
                    col.align === 'center' && 'text-center',
                    !col.align && 'text-left',
                    col.hideOnMobile && 'hidden sm:table-cell',
                    col.sticky && 'sticky left-0 z-10 surface-sunken',
                  )}
                >
                  {col.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className={cn(
                        'inline-flex items-center gap-1 transition-colors hover:text-primary',
                        col.align === 'right' && 'flex-row-reverse',
                      )}
                    >
                      {col.header}
                      {sort?.key === col.key ? (
                        sort.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                      ) : (
                        <ArrowUpDown size={12} className="opacity-40" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={columns.length}>
                  <Loading compact label={t('Loading')} />
                </td>
              </tr>
            )}

            {!loading &&
              sorted.map((row, index) => (
                <tr
                  key={getRowId(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(
                    'border-b border-hairline last:border-0 transition-colors',
                    onRowClick && 'cursor-pointer hover:bg-[var(--surface-sunken)]',
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        pad,
                        'text-secondary align-middle',
                        col.align === 'right' && 'text-right',
                        col.align === 'center' && 'text-center',
                        col.hideOnMobile && 'hidden sm:table-cell',
                        col.sticky && 'sticky left-0 z-10 surface-card',
                      )}
                    >
                      {col.cell(row, index)}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {!loading && sorted.length === 0 && (
        <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} />
      )}

      {footer && <div className="border-t border-hairline surface-sunken px-4 py-3">{footer}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------- Tabs */

/*
 * A screen's sections are picked from one dropdown, never a row of tabs (the
 * Contoric rule: every choice is its own dropdown). The name and props stay,
 * so every screen that used the old strip keeps working. Labels are
 * translated here, for every caller at once, as the strip did.
 */

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  icon?: ReactNode;
}

export function Tabs({
  items,
  active,
  onChange,
  className,
}: {
  items: TabItem[];
  active: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  const t = useT();
  return (
    <SectionMenu
      items={items.map((item) => ({ ...item, label: t(item.label) }))}
      active={active}
      onChange={onChange}
      label={t('Section')}
      className={className}
    />
  );
}

/* ------------------------------------------------------ SegmentedControl */

/*
 * One choice out of a few (a period, a view). It used to be a row of pills;
 * it is now the same custom dropdown as every other choice, so a page's
 * choices sit side by side looking alike.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
  label,
}: {
  options: { value: T; label: string; icon?: ReactNode }[];
  value: T;
  onChange: (next: T) => void;
  /** Kept for old callers; the dropdown has one size. */
  size?: 'sm' | 'md';
  className?: string;
  label?: string;
}) {
  const t = useT();
  return (
    <Select
      value={value}
      onChange={(e: { target: { value: string } }) => onChange(e.target.value as T)}
      className={cn('w-auto min-w-[9.5rem]', className)}
      aria-label={label}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {t(option.label)}
        </option>
      ))}
    </Select>
  );
}

/* ------------------------------------------------------------ SearchInput */

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <Input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      leading={<Search size={16} />}
      className={className}
      aria-label={placeholder}
    />
  );
}

