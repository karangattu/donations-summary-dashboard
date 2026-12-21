import { useMemo, useState } from 'react';
import { Copy } from 'lucide-react';
import { formatCurrency, giftLevels, type ParsedDonation } from '../donations';
import { cellClass, headRowClass, quietButtonClass } from '../theme';
import { Panel, ShowMore, SortHeader, type Sort } from '../ui';

const PAGE_SIZE = 100;
type SortKey = 'date' | 'donor' | 'amount';

const sortValue: Record<SortKey, (gift: ParsedDonation) => string | number> = {
  date: gift => gift.dateSortValue,
  donor: gift => gift.donorName.toLowerCase(),
  amount: gift => gift.amount,
};

const Gifts = ({ gifts, onCopy }: { gifts: ParsedDonation[]; onCopy: (text: string, message: string) => void }) => {
  const [sort, setSort] = useState<Sort<SortKey>>({ key: 'date', descending: true });
  const [shown, setShown] = useState(PAGE_SIZE);

  const sorted = useMemo(() => {
    const value = sortValue[sort.key];
    return [...gifts].sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      const order = x < y ? -1 : x > y ? 1 : a.amount - b.amount;
      return sort.descending ? -order : order;
    });
  }, [gifts, sort]);

  const sizes = giftLevels.map(level => {
    const group = gifts.filter(gift => gift.amount >= level.min && gift.amount < level.max);
    return { label: level.label, count: group.length, amount: group.reduce((sum, gift) => sum + gift.amount, 0) };
  });
  const largestCount = Math.max(...sizes.map(size => size.count), 1);

  const copyGifts = () => {
    const rows = sorted.map(gift => [gift.date, gift.donorName, formatCurrency(gift.amount), gift.city, gift.state].join('\t'));
    onCopy(['Date\tDonor\tAmount\tCity\tState', ...rows].join('\n'), `${sorted.length} gifts copied. Paste into a spreadsheet.`);
  };

  return (
    <div className="space-y-5">
      <Panel title="Gift sizes" description="How many gifts fall in each range, and what they add up to.">
        <table className="w-full text-sm">
          <caption className="sr-only">Gifts by size</caption>
          <thead className={headRowClass}>
            <tr>
              <th scope="col" className={`${cellClass} w-28 text-left`}>Size</th>
              <th scope="col" className={`${cellClass} text-left`}>Gifts</th>
              <th scope="col" className={`${cellClass} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {sizes.map(size => (
              <tr key={size.label}>
                <th scope="row" className={`${cellClass} text-left font-semibold whitespace-nowrap`}>{size.label}</th>
                <td className={cellClass}>
                  <div className="flex items-center gap-2">
                    <span className="h-4 rounded-r-[4px] bg-tide" style={{ width: `${(size.count / largestCount) * 80}%` }} aria-hidden="true" />
                    {size.count}
                  </div>
                </td>
                <td className={`${cellClass} text-right`}>{formatCurrency(size.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <Panel
        title="All gifts"
        action={(
          <button type="button" onClick={copyGifts} disabled={sorted.length === 0} className={`${quietButtonClass} print:hidden`}>
            <Copy className="size-4" aria-hidden="true" /> Copy gifts
          </button>
        )}
      >
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Gifts in the selected period</caption>
            <thead className={headRowClass}>
              <tr>
                <SortHeader label="Date" column="date" sort={sort} onSort={setSort} />
                <SortHeader label="Donor" column="donor" sort={sort} onSort={setSort} />
                <SortHeader label="Amount" column="amount" sort={sort} onSort={setSort} numeric />
                <th scope="col" className={`${cellClass} text-left`}>City</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sorted.slice(0, shown).map((gift, index) => (
                <tr key={`${gift.donorKey}-${gift.date}-${gift.amount}-${index}`} className="hover:bg-mist">
                  <td className={`${cellClass} whitespace-nowrap`}>{gift.date}</td>
                  <td className={`${cellClass} min-w-32`}>
                    <div className="font-semibold">{gift.donorName}</div>
                    {gift.notes && <div className="max-w-md text-muted italic">{gift.notes}</div>}
                  </td>
                  <td className={`${cellClass} text-right font-semibold`}>{formatCurrency(gift.amount)}</td>
                  <td className={`${cellClass} text-muted`}>{[gift.city, gift.state].filter(Boolean).join(', ') || '—'}</td>
                </tr>
              ))}
              {sorted.length === 0 && (
                <tr><td colSpan={4} className="px-5 py-10 text-center text-muted">No gifts in this period. Try a wider date range.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {sorted.length > 0 && <ShowMore shown={shown} total={sorted.length} step={PAGE_SIZE} noun="gifts" onMore={() => setShown(shown + PAGE_SIZE)} />}
      </Panel>
    </div>
  );
};

export default Gifts;
