import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Copy } from 'lucide-react';
import { formatCurrency, formatDollars, type HistoricalDonor, type buildMultiYearOverview } from '../donations';
import { cellClass, chartTick, compactDollars, headRowClass, quietButtonClass, tooltipStyle } from '../theme';
import { FilterChip, Panel, ShowMore, StatStrip } from '../ui';

const PAGE_SIZE = 50;
type StatusFilter = 'all' | 'lapsed' | 'active';

export interface PastDonorRow {
  donor: HistoricalDonor;
  /** Giving in the reporting year, from the uploaded gifts when there are any. */
  yearAmount: number;
  gaveLastYear: boolean;
}

interface PastDonorsProps {
  overview: NonNullable<ReturnType<typeof buildMultiYearOverview>>;
  rows: PastDonorRow[];
  year: number;
  yearIsComplete: boolean;
  onCopy: (text: string, message: string) => void;
}

const matches = (row: PastDonorRow, filter: StatusFilter) =>
  filter === 'all' || (filter === 'active' ? row.yearAmount > 0 : row.gaveLastYear && row.yearAmount === 0);

const PastDonors = ({ overview, rows, year, yearIsComplete, onCopy }: PastDonorsProps) => {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [shown, setShown] = useState(PAGE_SIZE);
  const visible = rows.filter(row => matches(row, filter));
  const yet = yearIsComplete ? '' : ' yet';
  const amountIn = (row: PastDonorRow, y: number) => (y === year ? row.yearAmount : row.donor.yearlyAmounts[y] ?? 0);
  const totalFor = (row: PastDonorRow) => overview.years.reduce((sum, y) => sum + amountIn(row, y), 0);

  const copyList = () => {
    const lines = visible.map(row => [
      row.donor.name, row.donor.email, row.donor.phone, ...overview.years.map(y => formatCurrency(amountIn(row, y))), formatCurrency(totalFor(row)),
    ].join('\t'));
    onCopy([['Donor', 'Email', 'Phone', ...overview.years, 'Total'].join('\t'), ...lines].join('\n'), `${visible.length} past donors copied. Paste into a spreadsheet.`);
  };

  return (
    <div className="space-y-5">
      <StatStrip
        stats={[
          { label: 'Current donors matched', value: String(overview.matchedCount), note: `${overview.matchRate.toFixed(0)}% of ${year} donors` },
          { label: 'Upgraded', value: String(overview.upgradedCount), note: `Gave more than in ${overview.prevYear}` },
          { label: 'Re-engaged', value: String(overview.reengagedCount), note: `Back after skipping ${overview.prevYear}` },
          { label: 'Consistent', value: String(overview.consistentCount), note: `Same as ${overview.prevYear}` },
          { label: 'Downgraded', value: String(overview.downgradedCount), note: `Below their ${overview.prevYear} total${yet && ' so far'}` },
        ]}
      />

      <Panel
        title="Raised each year"
        description={(
          <>
            {formatDollars(overview.currentYearTotal)} in {year}{yearIsComplete ? '' : ' so far'}, against {formatDollars(overview.prevYearTotal)} in all of {overview.prevYear}
            {overview.yoyDeltaPct !== null && ` (${overview.yoyDeltaPct >= 0 ? '+' : ''}${overview.yoyDeltaPct.toFixed(0)}%)`}. Earlier years count only the people in your past donor list.
          </>
        )}
      >
        <div className="h-64 px-3 pb-3" role="img" aria-label="Dollars raised each year. The table below lists each donor's yearly giving.">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 800, height: 244 }}>
            <BarChart data={overview.chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e3ebee" />
              <XAxis
                dataKey="year"
                tickLine={false}
                axisLine={{ stroke: '#a3c0cd' }}
                tick={chartTick}
                tickFormatter={(label: string) => (label === String(year) && !yearIsComplete ? `${label} so far` : label)}
              />
              <YAxis tickLine={false} axisLine={false} tick={chartTick} tickFormatter={compactDollars} width={52} />
              <Tooltip cursor={{ fill: '#eef4f5' }} contentStyle={tooltipStyle} itemStyle={{ color: '#12303c' }} formatter={(value: unknown) => [formatCurrency(Number(value)), 'Raised']} />
              <Bar dataKey="amount" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                {overview.chartData.map(point => <Cell key={point.year} fill={point.isCurrentYear ? 'var(--color-tide)' : 'var(--color-tide-past)'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel
        title="Past donor list"
        action={(
          <button type="button" onClick={copyList} disabled={visible.length === 0} className={`${quietButtonClass} print:hidden`}>
            <Copy className="size-4" aria-hidden="true" /> Copy list
          </button>
        )}
      >
        <div className="flex flex-wrap gap-2 px-5 pb-4 print:hidden">
          {([
            ['all', 'Everyone'],
            ['lapsed', `Gave in ${year - 1}, not${yet} in ${year}`],
            ['active', `Gave in ${year}`],
          ] as const).map(([id, label]) => (
            <FilterChip
              key={id}
              active={filter === id}
              onClick={() => { setFilter(id); setShown(PAGE_SIZE); }}
              label={label}
              count={rows.filter(row => matches(row, id)).length}
            />
          ))}
        </div>
        <div className="relative overflow-x-auto -outline-offset-2" tabIndex={0} role="region" aria-label="Past donor table">
          <table className="w-full text-sm">
            <caption className="sr-only">Past donors and their giving each year</caption>
            <thead className={headRowClass}>
              <tr className="text-right">
                <th scope="col" className={`${cellClass} text-left`}>Donor</th>
                <th scope="col" className={`${cellClass} text-left whitespace-nowrap`}>First gift</th>
                {overview.years.map(y => <th key={y} scope="col" className={cellClass}>{y}</th>)}
                <th scope="col" className={cellClass}>Total</th>
                <th scope="col" className={`${cellClass} text-left`}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.slice(0, shown).map((row, index) => (
                <tr key={`${row.donor.id}-${index}`} className="text-right hover:bg-mist">
                  <td className={`${cellClass} min-w-52 text-left`}>
                    <div className="text-[0.9375rem] font-semibold">{row.donor.name}</div>
                    <div className="text-muted">{row.donor.email || row.donor.city}</div>
                    {row.donor.notes && <div className="mt-0.5 line-clamp-2 max-w-sm text-muted italic">{row.donor.notes}</div>}
                  </td>
                  <td className={`${cellClass} text-left whitespace-nowrap`}>{row.donor.firstGift || '—'}</td>
                  {overview.years.map(y => {
                    const amount = amountIn(row, y);
                    return <td key={y} className={`${cellClass} ${amount > 0 ? '' : 'text-muted'}`}>{amount > 0 ? formatCurrency(amount) : '—'}</td>;
                  })}
                  <td className={`${cellClass} font-semibold`}>{formatCurrency(totalFor(row))}</td>
                  <td className={`${cellClass} text-left whitespace-nowrap ${row.yearAmount > 0 ? 'font-semibold text-good' : row.gaveLastYear ? 'font-semibold text-warn' : 'text-muted'}`}>
                    {row.yearAmount > 0 ? `Gave in ${year}` : `Not given in ${year}`}
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr><td colSpan={overview.years.length + 4} className="px-5 py-10 text-center text-muted">No past donors in this group.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {visible.length > 0 && <ShowMore shown={shown} total={visible.length} step={PAGE_SIZE} noun="past donors" onMore={() => setShown(shown + PAGE_SIZE)} />}
      </Panel>
    </div>
  );
};

export default PastDonors;
