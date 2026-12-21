import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { DonorTrendInfo } from './donations';
import { quietButtonClass } from './theme';

export const Panel = ({ title, description, action, children, className = '' }: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <section className={`min-w-0 rounded-lg border border-line bg-white ${className}`}>
    <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3">
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        {description && <p className="mt-0.5 max-w-[68ch] text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

/** A row of headline figures sharing one surface. */
export const StatStrip = ({ stats }: { stats: Array<{ label: string; value: string; note?: string }> }) => (
  <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
    {stats.map(stat => (
      <div key={stat.label} className="bg-white px-5 py-4 last:odd:col-span-2 sm:last:odd:col-span-1">
        <dt className="text-sm text-muted">{stat.label}</dt>
        <dd className="mt-0.5 text-xl font-bold sm:text-2xl">{stat.value}</dd>
        {stat.note && <dd className="text-sm text-muted">{stat.note}</dd>}
      </div>
    ))}
  </dl>
);

export const Legend = ({ items }: { items: Array<{ label: string; swatch: string }> }) => (
  <ul className="flex flex-wrap gap-x-5 gap-y-1 px-5 text-sm text-muted">
    {items.map(item => (
      <li key={item.label} className="flex items-center gap-2">
        <span className={item.swatch} aria-hidden="true" />
        {item.label}
      </li>
    ))}
  </ul>
);

/** Pill-shaped filter. The count sits inside so people can see what they will get. */
export const FilterChip = ({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold ${
      active ? 'border-tide bg-tide text-white' : 'border-line bg-white text-ink hover:border-tide'
    }`}
  >
    {label} <span className={`font-normal ${active ? 'text-white' : 'text-muted'}`}>({count})</span>
  </button>
);

export interface Sort<Key extends string> {
  key: Key;
  descending: boolean;
}

export const SortHeader = <Key extends string>({ label, column, sort, onSort, numeric = false }: {
  label: string;
  column: Key;
  sort: Sort<Key>;
  onSort: (sort: Sort<Key>) => void;
  numeric?: boolean;
}) => {
  const active = sort.key === column;
  const Icon = active && !sort.descending ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : 'none'}
      className={`px-3 py-2 font-semibold first:pl-5 last:pr-5 ${numeric ? 'text-right' : 'text-left'}`}
    >
      <button
        type="button"
        // Numbers and dates are most useful largest or newest first; names from A.
        onClick={() => onSort({ key: column, descending: active ? !sort.descending : numeric })}
        className={`group inline-flex min-h-8 items-center gap-1 hover:text-tide-dark ${numeric ? 'flex-row-reverse' : ''}`}
      >
        {label}
        <Icon className={`size-3.5 ${active ? '' : 'opacity-0 group-hover:opacity-50'}`} aria-hidden="true" />
      </button>
    </th>
  );
};

export const ShowMore = ({ shown, total, step, noun, onMore }: { shown: number; total: number; step: number; noun: string; onMore: () => void }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-muted">
    <span>Showing {Math.min(shown, total)} of {total} {noun}</span>
    {shown < total && (
      <button type="button" onClick={onMore} className={`${quietButtonClass} print:hidden`}>
        Show {Math.min(step, total - shown)} more
      </button>
    )}
  </div>
);

const trendTone: Record<DonorTrendInfo['status'], string> = {
  upgraded: 'text-good',
  're-engaged': 'text-good',
  downgraded: 'text-bad',
  consistent: 'text-ink',
  new: 'text-tide-dark',
};

/** Trend in words, with a small bar for each year's giving. */
export const DonorTrend = ({ trend }: { trend: DonorTrendInfo }) => {
  const max = Math.max(...trend.yearlyGiving.map(year => year.amount), 1);
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-7 items-end gap-0.5" aria-hidden="true">
        {trend.yearlyGiving.map((year, index) => (
          <span
            key={year.year}
            className={`w-2 rounded-t-[2px] ${index === trend.yearlyGiving.length - 1 ? 'bg-tide' : 'bg-tide-past'}`}
            style={{ height: year.amount > 0 ? `${Math.max(12, (year.amount / max) * 100)}%` : '1px' }}
          />
        ))}
      </div>
      <span className={`text-sm font-semibold ${trendTone[trend.status]}`}>{trend.statusLabel}</span>
    </div>
  );
};

export const EmptyPrompt = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
  <div className="rounded-lg border border-dashed border-tide-past bg-white px-6 py-10">
    <h2 className="text-lg font-bold">{title}</h2>
    <p className="mt-1 max-w-[60ch] text-muted">{children}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
