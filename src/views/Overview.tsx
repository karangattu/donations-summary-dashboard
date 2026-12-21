import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MonthlyProjections } from '../budgetProjections';
import { formatCurrency, formatDollars, getSegmentLabel, monthNames, type DonationInsights } from '../donations';
import { chartTick, compactDollars, linkButtonClass, tooltipStyle } from '../theme';
import { Legend, Panel, StatStrip } from '../ui';

interface OverviewProps {
  insights: DonationInsights;
  budget: MonthlyProjections;
  summary: { donors: number; gifts: number; median: number; repeatDonors: number };
  lapsedFromLastYear: number | null;
  undatedGifts: number;
  onOpenDonor: (key: string) => void;
  uploadBudget: React.ReactNode;
}

const FOLLOW_UPS_SHOWN = 6;

const Overview = ({ insights, budget, summary, lapsedFromLastYear, undatedGifts, onOpenDonor, uploadBudget }: OverviewProps) => {
  const [showAllFollowUps, setShowAllFollowUps] = useState(false);
  const year = insights.targetYear;
  const followUps = showAllFollowUps ? insights.lapsedDonors : insights.lapsedDonors.slice(0, FOLLOW_UPS_SHOWN);

  return (
    <div className="space-y-5">
      <BudgetSummary insights={insights} uploadBudget={uploadBudget} />

      <StatStrip
        stats={[
          { label: 'Donors', value: summary.donors.toLocaleString() },
          { label: 'Gifts', value: summary.gifts.toLocaleString() },
          { label: 'Median gift', value: formatCurrency(summary.median) },
          {
            label: 'Gave more than once',
            value: summary.repeatDonors.toLocaleString(),
            note: `${summary.donors > 0 ? Math.round((summary.repeatDonors / summary.donors) * 100) : 0}% of donors`,
          },
        ]}
      />
      {undatedGifts > 0 && (
        <p className="text-sm text-warn">
          {undatedGifts} gift{undatedGifts === 1 ? ' has' : 's have'} no readable date, so {undatedGifts === 1 ? 'it is' : 'they are'} left out of the {year} totals. Find them in Gifts.
        </p>
      )}

      <Panel title="Raised each month">
        <MonthlyGivingChart insights={insights} budget={budget} />
      </Panel>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel
          title="Worth a follow-up"
          description={`Donors who gave earlier in ${year} but not in the two months before the latest gift.`}
        >
          {lapsedFromLastYear !== null && lapsedFromLastYear > 0 && (
            <p className="mx-5 mb-3 rounded-md bg-warn-wash px-3 py-2 text-sm text-warn">
              <a href="#past" className="font-semibold underline underline-offset-4">
                {lapsedFromLastYear} past donor{lapsedFromLastYear === 1 ? '' : 's'}
              </a>{' '}
              gave in {year - 1} but not yet in {year}.
            </p>
          )}
          {followUps.length === 0 ? (
            <p className="border-t border-line px-5 py-4 text-muted">No one right now. Every {year} donor gave recently.</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {followUps.map(donor => (
                <li key={donor.donorKey} className="flex items-baseline justify-between gap-4 px-5 py-2.5">
                  <div className="min-w-0">
                    <button type="button" onClick={() => onOpenDonor(donor.donorKey)} className={`${linkButtonClass} text-left`}>
                      {donor.name}
                    </button>
                    <div className="text-sm text-muted">Last gift {donor.lastMonthLabel}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-semibold">{formatCurrency(donor.yearTotal)}</div>
                    <div className="text-sm text-muted">{getSegmentLabel(donor.segment)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {insights.lapsedDonors.length > FOLLOW_UPS_SHOWN && (
            <div className="border-t border-line px-5 py-3 print:hidden">
              <button type="button" onClick={() => setShowAllFollowUps(!showAllFollowUps)} className={linkButtonClass}>
                {showAllFollowUps ? 'Show fewer' : `Show all ${insights.lapsedDonors.length}`}
              </button>
            </div>
          )}
        </Panel>

        <Panel title="What stands out" description={`Highlights from ${year}.`}>
          <ul className="divide-y divide-line border-t border-line">
            {insights.callouts.map(callout => (
              <li key={callout.id} data-testid={callout.id} className="flex items-baseline justify-between gap-4 px-5 py-2.5">
                <div className="min-w-0">
                  <div className="font-semibold">{callout.title}</div>
                  <div className="text-sm text-muted">
                    {callout.donorKey ? (
                      <button
                        type="button"
                        onClick={() => onOpenDonor(callout.donorKey!)}
                        className="text-left underline decoration-tide-past underline-offset-4 hover:text-tide-dark"
                      >
                        {callout.subtitle}
                      </button>
                    ) : callout.subtitle}
                  </div>
                </div>
                <div className="shrink-0 font-bold">{callout.value}</div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
};

const BudgetSummary = ({ insights, uploadBudget }: { insights: DonationInsights; uploadBudget: React.ReactNode }) => {
  const { targetYear, ytdActual, ytdProjected, totalBudget, ytdVariance } = insights;

  if (!insights.hasProjections) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-5 rounded-lg border border-line bg-white p-6">
        <div>
          <h2 className="text-3xl font-bold sm:text-4xl">{formatDollars(ytdActual)} raised in {targetYear}</h2>
          <p className="mt-2 text-muted">Add your budget to see whether that is ahead of plan.</p>
        </div>
        <div className="print:hidden">{uploadBudget}</div>
      </section>
    );
  }

  const ahead = ytdVariance >= 0;
  const through = monthNames[insights.ytdLastMonth];
  const scale = Math.max(ytdActual, totalBudget, 1);
  const position = (amount: number) => `${Math.min(100, (amount / scale) * 100)}%`;

  return (
    <section aria-label="Budget progress" className="rounded-lg border border-line bg-white p-6">
      <h2 className="text-3xl font-bold sm:text-4xl">
        <span className={ahead ? 'text-good' : 'text-bad'}>
          {Math.round(ytdVariance) === 0 ? 'On budget' : `${formatDollars(Math.abs(ytdVariance))} ${ahead ? 'ahead of' : 'behind'} budget`}
        </span>{' '}
        through {through}
      </h2>

      <div className="relative mt-7 mb-6" aria-hidden="true">
        <div className="h-5 overflow-hidden rounded-sm bg-mist ring-1 ring-line ring-inset">
          <div className="h-full bg-tide" style={{ width: position(ytdActual) }} />
        </div>
        <span className="absolute -top-2 -bottom-2 w-[3px] -translate-x-1/2 bg-rust ring-2 ring-white" style={{ left: position(ytdProjected) }} />
        <span className="absolute -top-2 -bottom-2 w-[3px] -translate-x-full bg-ink ring-2 ring-white" style={{ left: position(totalBudget) }} />
      </div>

      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
        <Figure swatch="h-3 w-3 rounded-[2px] bg-tide" label="Raised so far" value={formatCurrency(ytdActual)} />
        <Figure
          swatch="h-4 w-[3px] bg-rust"
          label={`Budget for ${insights.ytdPeriodLabel}`}
          value={formatCurrency(ytdProjected)}
          note={ytdProjected > 0 ? `${Math.round((ytdActual / ytdProjected) * 100)}% reached` : undefined}
        />
        <Figure
          swatch="h-4 w-[3px] bg-ink"
          label="Total budget"
          value={formatCurrency(totalBudget)}
          note={totalBudget > 0 ? `${Math.round((ytdActual / totalBudget) * 100)}% reached` : undefined}
        />
      </dl>
      <p className="mt-5 text-sm text-muted">
        Raised includes every {targetYear} gift in your donation files. If those files hold gifts your budget line does not cover, such as corporate gifts or dues, this comparison will look too high.
      </p>
    </section>
  );
};

const Figure = ({ swatch, label, value, note }: { swatch: string; label: string; value: string; note?: string }) => (
  <div>
    <dt className="flex items-center gap-2 text-sm text-muted"><span className={swatch} aria-hidden="true" />{label}</dt>
    <dd className="mt-0.5 text-xl font-bold">{value}</dd>
    {note && <dd className="text-sm text-muted">{note}</dd>}
  </div>
);

/** A line across the month's bar, slightly wider than the bar at any screen size. */
const BudgetMark = ({ x, y, width, value }: { x?: number; y?: number; width?: number; value?: unknown }) =>
  x === undefined || y === undefined || width === undefined || value === null || value === undefined ? null : (
    <g>
      <rect x={x - 2} y={y - 3.5} width={width + 4} height={7} fill="white" />
      <rect x={x - 2} y={y - 1.5} width={width + 4} height={3} fill="var(--color-rust)" />
    </g>
  );

const MonthlyGivingChart = ({ insights, budget }: { insights: DonationInsights; budget: MonthlyProjections }) => {
  const monthCount = insights.hasProjections ? 12 : insights.monthInsights.length;
  const data = Array.from({ length: monthCount }, (_, index) => ({
    month: monthNames[index].slice(0, 3),
    raised: index <= insights.ytdLastMonth ? insights.monthInsights[index]?.totalAmount ?? 0 : null,
    budget: budget[index] ?? null,
  }));

  return (
    <>
      {insights.hasProjections && (
        <Legend items={[{ label: 'Raised', swatch: 'h-3 w-3 rounded-[2px] bg-tide' }, { label: 'Budget', swatch: 'h-[3px] w-5 bg-rust' }]} />
      )}
      <div
        className="h-72 px-3 pt-3 pb-3"
        role="img"
        aria-label={`Dollars raised each month of ${insights.targetYear}. The By month page has the same figures as a table.`}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 800, height: 264 }}>
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#e3ebee" />
            <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: '#a3c0cd' }} tick={chartTick} interval="preserveStartEnd" />
            {/* A second, hidden axis lets the budget marks sit on top of the bars instead of beside them. */}
            <XAxis xAxisId="budget" dataKey="month" hide />
            <YAxis tickLine={false} axisLine={false} tick={chartTick} tickFormatter={compactDollars} width={52} />
            <Tooltip
              cursor={{ fill: '#eef4f5' }}
              contentStyle={tooltipStyle}
              itemStyle={{ color: '#12303c' }}
              formatter={(value: unknown, name: unknown) => [formatCurrency(Number(value)), String(name)]}
            />
            <Bar dataKey="raised" name="Raised" fill="var(--color-tide)" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            {insights.hasProjections && (
              <Bar xAxisId="budget" dataKey="budget" name="Budget" fill="var(--color-rust)" maxBarSize={24} shape={<BudgetMark />} isAnimationActive={false} />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
};

export default Overview;
