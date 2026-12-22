import { Fragment, useMemo, useState } from 'react';
import { ChevronRight, Copy, Search } from 'lucide-react';
import {
  donorFilters,
  formatCurrency,
  getDonorLevelRange,
  getSegmentLabel,
  type DonorFilter,
  type DonorSummary,
  type HistoricalStatusFilter,
  type LevelThresholds,
  type ThresholdKey,
} from '../donations';
import { cellClass, headRowClass, inputClass, linkButtonClass, quietButtonClass } from '../theme';
import { DonorTrend, FilterChip, Panel, ShowMore, SortHeader, type Sort } from '../ui';

const PAGE_SIZE = 50;
type SortKey = 'name' | 'total' | 'gifts' | 'average' | 'latest';

const sortValue: Record<SortKey, (donor: DonorSummary) => string | number> = {
  name: donor => donor.name.toLowerCase(),
  total: donor => donor.totalAmount,
  gifts: donor => donor.giftCount,
  average: donor => donor.averageGift,
  // Undated gifts carry a sentinel that would otherwise sort as the newest.
  latest: donor => (donor.lastGiftSortValue === Number.MAX_SAFE_INTEGER ? 0 : donor.lastGiftSortValue),
};

const matchesLevel = (donor: DonorSummary, filter: DonorFilter) =>
  filter === 'all' || (filter === 'repeat' ? donor.giftCount > 1 : donor.segment === filter);

const matchesTrend = (donor: DonorSummary, filter: HistoricalStatusFilter) =>
  filter === 'all' || (filter === 'matched' ? donor.trend.isMatched : donor.trend.status === filter);

/** A few donors in a long list should not read as 0%. */
const formatShare = (percent: number) => (percent > 0 && percent < 1 ? '<1%' : `${percent.toFixed(0)}%`);

interface DonorsProps {
  donors: DonorSummary[];
  hasPastDonors: boolean;
  year: number;
  thresholds: LevelThresholds;
  onThresholdChange: (key: ThresholdKey, value: string) => void;
  /** Set when another page links to one donor. Remount with a new key to apply it. */
  focusDonor: DonorSummary | null;
  onCopy: (text: string, message: string) => void;
}

const Donors = ({ donors, hasPastDonors, year, thresholds, onThresholdChange, focusDonor, onCopy }: DonorsProps) => {
  const [level, setLevel] = useState<DonorFilter>('all');
  const [trend, setTrend] = useState<HistoricalStatusFilter>('all');
  const [search, setSearch] = useState(focusDonor?.name ?? '');
  const [expandedKey, setExpandedKey] = useState<string | null>(focusDonor?.key ?? null);
  const [sort, setSort] = useState<Sort<SortKey>>({ key: 'total', descending: true });
  const [shown, setShown] = useState(PAGE_SIZE);

  const totalAmount = donors.reduce((sum, donor) => sum + donor.totalAmount, 0);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const value = sortValue[sort.key];
    return donors
      .filter(donor => matchesLevel(donor, level) && matchesTrend(donor, trend))
      .filter(donor => !query || [donor.name, donor.key, donor.city, donor.trend.historicalDonor?.email, donor.notes]
        .some(text => text?.toLowerCase().includes(query)))
      .sort((a, b) => {
        const [x, y] = [value(a), value(b)];
        const order = x < y ? -1 : x > y ? 1 : 0;
        return sort.descending ? -order : order;
      });
  }, [donors, level, trend, search, sort]);

  const hasFilters = level !== 'all' || trend !== 'all' || search.trim() !== '';
  const clearFilters = () => {
    setLevel('all');
    setTrend('all');
    setSearch('');
  };

  const copyList = () => {
    const rows = visible.map(donor => [
      donor.name, donor.trend.historicalDonor?.email ?? '', formatCurrency(donor.totalAmount), donor.giftCount, donor.lastGift, donor.city, donor.state,
    ].join('\t'));
    onCopy(['Donor\tEmail\tTotal\tGifts\tLatest gift\tCity\tState', ...rows].join('\n'), `${visible.length} donors copied. Paste into a spreadsheet.`);
  };

  const trendFilters: Array<{ id: HistoricalStatusFilter; label: string }> = [
    { id: 'all', label: 'Everyone' },
    { id: 'upgraded', label: 'Upgraded' },
    { id: 're-engaged', label: 'Re-engaged' },
    { id: 'consistent', label: 'Consistent' },
    { id: 'downgraded', label: 'Downgraded' },
    { id: 'new', label: `New in ${year}` },
  ];
  const columnCount = hasPastDonors ? 7 : 6;

  return (
    <div className="space-y-5">
      <Panel title="Giving levels" description="Bars compare each level's share of donors with its share of dollars. Choose one to filter the list.">
        <div className="grid grid-cols-2 gap-px border-t border-line bg-line lg:grid-cols-6">
          {donorFilters.map(filter => {
            const group = donors.filter(donor => matchesLevel(donor, filter.id));
            const amount = group.reduce((sum, donor) => sum + donor.totalAmount, 0);
            const shares = [
              { noun: 'donors', percent: donors.length > 0 ? (group.length / donors.length) * 100 : 0, color: 'bg-muted' },
              { noun: 'dollars', percent: totalAmount > 0 ? (amount / totalAmount) * 100 : 0, color: 'bg-tide' },
            ];
            const active = level === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={active}
                onClick={() => { setLevel(filter.id); setShown(PAGE_SIZE); }}
                className={`px-5 py-3 text-left -outline-offset-2 ${active ? 'bg-tide-wash shadow-[inset_0_3px_0_var(--color-tide)]' : 'bg-white hover:bg-mist'}`}
              >
                <span className="block font-semibold">{filter.label}</span>
                <span className="block text-sm text-muted">{filter.id === 'all' ? 'Every level' : getDonorLevelRange(filter.id, thresholds)}</span>
                <span className="mt-1 block text-2xl font-bold">{group.length}</span>
                {shares.map(({ noun, percent, color }) => (
                  <span key={noun} className="mt-1.5 block">
                    <span className="block h-1.5 rounded-full bg-line"><span className={`block h-full rounded-full ${color}`} style={{ width: `${percent}%` }} /></span>
                    <span className="mt-1 block text-sm text-muted">{formatShare(percent)} of {noun}</span>
                  </span>
                ))}
              </button>
            );
          })}
        </div>
        <details className="border-t border-line px-5 py-3 print:hidden">
          <summary className="w-fit cursor-pointer text-sm font-semibold text-tide-dark">Change the level amounts</summary>
          <div className="mt-3 flex flex-wrap gap-4 pb-1">
            {([['major', 'Major minimum'], ['mid', 'Mid-level minimum'], ['core', 'Core minimum']] as const).map(([key, label]) => (
              <label key={key} className="flex flex-col gap-1 text-sm text-muted">
                {label}
                <input type="number" min="0" step="25" value={thresholds[key]} onChange={event => onThresholdChange(key, event.target.value)} className={`${inputClass} w-36`} />
              </label>
            ))}
          </div>
        </details>
      </Panel>

      <Panel
        title="Donor list"
        description="Select a name for giving history and contact details."
        action={(
          <button type="button" onClick={copyList} disabled={visible.length === 0} className={`${quietButtonClass} print:hidden`}>
            <Copy className="size-4" aria-hidden="true" /> Copy list
          </button>
        )}
      >
        <div className="space-y-3 px-5 pb-4 print:hidden">
          <label className="relative block max-w-md">
            <span className="sr-only">Search donors</span>
            <Search className="absolute top-3 left-3 size-4 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={event => { setSearch(event.target.value); setShown(PAGE_SIZE); }}
              placeholder="Search name, email, ID, city or notes"
              className={`${inputClass} w-full pl-9`}
            />
          </label>
          {hasPastDonors && (
            <div role="group" aria-label={`Compared with ${year - 1}`} className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-sm text-muted">Compared with {year - 1}:</span>
              {trendFilters.map(filter => (
                <FilterChip
                  key={filter.id}
                  active={trend === filter.id}
                  onClick={() => { setTrend(filter.id); setShown(PAGE_SIZE); }}
                  label={filter.label}
                  count={donors.filter(donor => matchesTrend(donor, filter.id)).length}
                />
              ))}
            </div>
          )}
        </div>

        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Donors in the selected period</caption>
            <thead className={headRowClass}>
              <tr>
                <SortHeader label="Donor" column="name" sort={sort} onSort={setSort} />
                <SortHeader label="Total" column="total" sort={sort} onSort={setSort} numeric />
                <SortHeader label="Gifts" column="gifts" sort={sort} onSort={setSort} numeric />
                <SortHeader label="Average" column="average" sort={sort} onSort={setSort} numeric />
                <SortHeader label="Latest gift" column="latest" sort={sort} onSort={setSort} numeric />
                <th scope="col" className={`${cellClass} text-left`}>Level</th>
                {hasPastDonors && <th scope="col" className={`${cellClass} text-left`}>Trend by year</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.slice(0, shown).map(donor => {
                const expanded = expandedKey === donor.key;
                const place = [donor.city, donor.state].filter(Boolean).join(', ');
                return (
                  <Fragment key={donor.key}>
                    <tr className={expanded ? 'bg-tide-wash' : 'hover:bg-mist'}>
                      <td className={`${cellClass} min-w-52`}>
                        <button
                          type="button"
                          onClick={() => setExpandedKey(expanded ? null : donor.key)}
                          aria-expanded={expanded}
                          className="-ml-1 flex min-h-7 items-center gap-1 text-left text-[0.9375rem] font-semibold hover:text-tide-dark"
                        >
                          <ChevronRight className={`size-4 shrink-0 text-muted transition-transform ${expanded ? 'rotate-90' : ''} print:hidden`} aria-hidden="true" />
                          {donor.name}
                        </button>
                        <div className="pl-4 text-muted print:pl-0">{[donor.key !== donor.name && donor.key, place].filter(Boolean).join(' · ')}</div>
                        {donor.notes && <div className="mt-0.5 line-clamp-2 max-w-sm pl-4 text-muted italic">{donor.notes}</div>}
                      </td>
                      <td className={`${cellClass} text-right font-semibold`}>{formatCurrency(donor.totalAmount)}</td>
                      <td className={`${cellClass} text-right`}>{donor.giftCount}</td>
                      <td className={`${cellClass} text-right`}>{formatCurrency(donor.averageGift)}</td>
                      <td className={`${cellClass} text-right whitespace-nowrap`}>{donor.lastGift}</td>
                      <td className={`${cellClass} whitespace-nowrap`}>{getSegmentLabel(donor.segment)}</td>
                      {hasPastDonors && <td className={`${cellClass} whitespace-nowrap`}><DonorTrend trend={donor.trend} /></td>}
                    </tr>
                    {expanded && (
                      <tr>
                        <td colSpan={columnCount} className="bg-mist px-5 py-4"><DonorDetail donor={donor} year={year} /></td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={columnCount} className="px-5 py-10 text-center text-muted">
                    <p>No donors match the current filters.</p>
                    {hasFilters && <button type="button" onClick={clearFilters} className={`${linkButtonClass} mt-2`}>Clear filters</button>}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {visible.length > 0 && <ShowMore shown={shown} total={visible.length} step={PAGE_SIZE} noun="donors" onMore={() => setShown(shown + PAGE_SIZE)} />}
      </Panel>
    </div>
  );
};

const DonorDetail = ({ donor, year }: { donor: DonorSummary; year: number }) => {
  const past = donor.trend.historicalDonor;
  const facts: Array<[string, React.ReactNode]> = [
    ['Lifetime total', formatCurrency(donor.trend.lifetimeTotal)],
    ['Largest gift', formatCurrency(donor.largestGift)],
    ['First gift', donor.firstGift],
    ['Email', past?.email && <a href={`mailto:${past.email}`} className={linkButtonClass}>{past.email}</a>],
    ['Phone', past?.phone],
    ['Address', [past?.address, past?.city].filter(Boolean).join(', ')],
    ['Notes', donor.notes],
  ];

  return (
    <div className="sticky left-5 max-w-[calc(100vw-4.5rem)] space-y-4">
      <h3 className="text-base font-bold">Giving history for {donor.name}</h3>
      <dl className="flex flex-wrap gap-x-8 gap-y-2">
        {donor.trend.yearlyGiving.map(({ year: y, amount }) => (
          <div key={y}>
            <dt className="text-muted">{y}{y === year ? ' so far' : ''}</dt>
            <dd className={amount > 0 ? 'font-semibold' : 'text-muted'}>{formatCurrency(amount)}</dd>
          </div>
        ))}
      </dl>
      <dl className="grid gap-x-8 gap-y-2 border-t border-line pt-3 sm:grid-cols-2 lg:grid-cols-3">
        {facts.filter(([, value]) => value).map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted">{label}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {!donor.trend.isMatched && <p className="text-muted">Not found in the past donor list, so only uploaded gifts are shown.</p>}
    </div>
  );
};

export default Donors;
