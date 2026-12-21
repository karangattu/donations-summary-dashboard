import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCurrency, type DonationInsights } from '../donations';
import { cellClass, chartTick, headRowClass, tooltipStyle } from '../theme';
import { Legend, Panel } from '../ui';

const signed = (value: number, text: string) => `${value > 0 ? '+' : ''}${text}`;
const tone = (value: number | null) => (value === null || Math.round(value) === 0 ? '' : value > 0 ? 'text-good' : 'text-bad');

const Months = ({ insights, hasPastDonors }: { insights: DonationInsights; hasPastDonors: boolean }) => {
  const { hasProjections, monthInsights, ytdLastMonth } = insights;
  const chartData = monthInsights.map(m => ({
    month: m.shortLabel.slice(0, 3),
    returning: m.returningDonors,
    first: m.newDonors,
  }));

  return (
    <div className="space-y-5">
      <Panel
        title="Month by month"
        description={hasProjections ? 'What came in, how it compares with your budget, and who gave.' : 'What came in and who gave.'}
      >
        <div className="relative overflow-x-auto -outline-offset-2" tabIndex={0} role="region" aria-label="Month by month table">
          <table className="w-full text-sm whitespace-nowrap">
            <caption className="sr-only">Giving for each month of {insights.targetYear}</caption>
            <thead className={headRowClass}>
              <tr className="text-right">
                <th scope="col" className={`${cellClass} sticky left-0 bg-mist text-left`}>Month</th>
                <th scope="col" className={cellClass}>Raised</th>
                {hasProjections && <th scope="col" className={cellClass}>Budget</th>}
                {hasProjections && <th scope="col" className={cellClass}>vs budget</th>}
                <th scope="col" className={cellClass}>vs last month</th>
                <th scope="col" className={cellClass}>Gifts</th>
                <th scope="col" className={cellClass}>Median gift</th>
                <th scope="col" className={cellClass}>Donors</th>
                <th scope="col" className={cellClass}>New</th>
                <th scope="col" className={cellClass}>Returning</th>
                <th scope="col" className={cellClass}>Retention</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {monthInsights.map(m => {
                // Months after the latest gift have not happened yet as far as the data goes, so no shortfall is shown.
                const pending = m.monthIndex > ytdLastMonth;
                return (
                  <tr key={m.key} className={`text-right ${pending ? 'text-muted' : ''}`}>
                    <th scope="row" className={`${cellClass} sticky left-0 bg-white text-left font-semibold`}>{m.shortLabel}</th>
                    <td className={`${cellClass} font-semibold`}>{pending ? 'No gifts yet' : formatCurrency(m.totalAmount)}</td>
                    {hasProjections && <td className={cellClass}>{m.projectedAmount === null ? '—' : formatCurrency(m.projectedAmount)}</td>}
                    {hasProjections && (
                      <td className={`${cellClass} font-semibold ${pending ? '' : tone(m.varianceAmount)}`}>
                        {pending || m.varianceAmount === null
                          ? '—'
                          : `${signed(m.varianceAmount, formatCurrency(m.varianceAmount))}${m.variancePct === null ? '' : ` (${signed(m.variancePct, `${m.variancePct.toFixed(0)}%`)})`}`}
                      </td>
                    )}
                    <td className={`${cellClass} ${pending ? '' : tone(m.amountDeltaPct)}`}>
                      {pending || m.amountDeltaPct === null ? '—' : signed(m.amountDeltaPct, `${m.amountDeltaPct.toFixed(0)}%`)}
                    </td>
                    <td className={cellClass}>{pending ? '—' : m.giftCount}</td>
                    <td className={cellClass}>{m.hasData ? formatCurrency(m.medianGift) : '—'}</td>
                    <td className={cellClass}>{pending ? '—' : m.donorCount}</td>
                    <td className={cellClass}>{pending ? '—' : m.newDonors}</td>
                    <td className={cellClass}>{pending ? '—' : m.returningDonors}</td>
                    <td className={cellClass}>{pending || m.retentionRate === null ? '—' : `${m.retentionRate.toFixed(0)}%`}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-line font-bold">
              <tr className="text-right">
                <th scope="row" className={`${cellClass} sticky left-0 bg-white text-left`}>{insights.ytdPeriodLabel}</th>
                <td className={cellClass}>{formatCurrency(insights.ytdActual)}</td>
                {hasProjections && <td className={cellClass}>{formatCurrency(insights.ytdProjected)}</td>}
                {hasProjections && (
                  <td className={`${cellClass} ${tone(insights.ytdVariance)}`}>
                    {signed(insights.ytdVariance, formatCurrency(insights.ytdVariance))}
                    {insights.ytdVariancePct !== null && ` (${signed(insights.ytdVariancePct, `${insights.ytdVariancePct.toFixed(0)}%`)})`}
                  </td>
                )}
                <td colSpan={7} />
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-sm text-muted">
          New: first gift in your files{hasPastDonors && ', and not in your past donor list'}. Returning: everyone else. Retention: the share of all earlier donors who gave again that month.
        </p>
      </Panel>

      <Panel title="New and returning donors">
        <Legend items={[{ label: 'Returning', swatch: 'h-3 w-3 rounded-[2px] bg-tide' }, { label: 'New', swatch: 'h-3 w-3 rounded-[2px] bg-rust' }]} />
        <div className="h-64 px-3 py-3" role="img" aria-label="New and returning donors each month. The table above has the same figures.">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 800, height: 232 }}>
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e3ebee" />
              <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: '#a3c0cd' }} tick={chartTick} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={chartTick} width={40} />
              <Tooltip cursor={{ fill: '#eef4f5' }} contentStyle={tooltipStyle} itemStyle={{ color: '#12303c' }} />
              <Bar dataKey="returning" name="Returning" stackId="donors" fill="var(--color-tide)" stroke="white" strokeWidth={1} maxBarSize={24} isAnimationActive={false} />
              <Bar dataKey="first" name="New" stackId="donors" fill="var(--color-rust)" stroke="white" strokeWidth={1} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </div>
  );
};

export default Months;
