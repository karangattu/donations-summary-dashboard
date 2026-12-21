import { useCallback, useMemo, useState } from 'react';
import { ProjectionsError, type MonthlyProjections } from './budgetProjections';
import {
  buildDonationInsights,
  buildGoogleSheetsTsv,
  buildMultiYearOverview,
  buildSheetSummaryColumns,
  defaultLevelThresholds,
  filterDonationsByTimeline,
  formatCurrency,
  getAvailableMonthOptions,
  getDonorLevelRange,
  getGiftYear,
  getGiftYears,
  getMedian,
  giftLevels,
  normalizeDonation,
  parseDonationFile,
  parseHistoricalDonorFile,
  parseProjectionsFile,
  summarizeDonors,
  type DonationRow,
  type HistoricalDonor,
  type LevelThresholds,
  type ThresholdKey,
  type TimelineMode,
} from './donations';
import { ExportMenu, FileButton, FileRow, NoticeBar, Sidebar, type Notice } from './Shell';
import { useView, viewLabel, type View } from './navigation';
import { inputClass } from './theme';
import { EmptyPrompt, StatStrip } from './ui';
import Donors from './views/Donors';
import Gifts from './views/Gifts';
import Months from './views/Months';
import Overview from './views/Overview';
import PastDonors, { type PastDonorRow } from './views/PastDonors';

const BUDGET_TYPES = '.pdf,.xlsx,.xlsm,.xls,.csv';
const primaryButtonClass = 'inline-flex h-11 items-center rounded-md bg-tide px-5 font-semibold text-white hover:bg-tide-dark';
const secondaryButtonClass = 'inline-flex h-11 items-center rounded-md border border-tide bg-white px-5 font-semibold text-tide-dark hover:bg-tide-wash';

const App = () => {
  const view = useView();
  const [data, setData] = useState<DonationRow[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pastDonors, setPastDonors] = useState<HistoricalDonor[]>([]);
  const [pastFileName, setPastFileName] = useState<string | null>(null);
  const [budget, setBudget] = useState<MonthlyProjections>({});
  const [budgetFileName, setBudgetFileName] = useState<string | null>(null);
  const [isReadingBudget, setIsReadingBudget] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [chosenYear, setChosenYear] = useState<number | null>(null);
  const [thresholds, setThresholds] = useState<LevelThresholds>(defaultLevelThresholds);
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('all');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [focus, setFocus] = useState<{ key: string; visit: number } | null>(null);

  const showError = (text: string) => setNotice({ text, isError: true });
  const dismissNotice = useCallback(() => setNotice(null), []);

  const loadDonations = async (files: File[]) => {
    try {
      const rows = (await Promise.all(files.map(parseDonationFile))).flat();
      if (!rows.some(row => !Number.isNaN(normalizeDonation(row).amount))) {
        showError('No gifts found. The file needs a "Donation Amount" or "Transaction Amount Subtotal" column.');
        return;
      }
      setData(rows);
      setFileName(files.length === 1 ? files[0].name : `${files.length} CSV files`);
      setChosenYear(null);
    } catch (error) {
      console.error('Failed to parse donation CSV', error);
      showError('Those donation files could not be read. Check that they are CSV files.');
    }
  };

  const loadPastDonors = async ([file]: File[]) => {
    try {
      const donors = await parseHistoricalDonorFile(file);
      if (donors.length === 0) {
        showError('No donors found. The file needs a "Name" column and one column per year, such as 2024.');
        return;
      }
      setPastDonors(donors);
      setPastFileName(file.name);
    } catch (error) {
      console.error('Failed to parse historical donor CSV', error);
      showError('That past donor list could not be read. Check that it is a CSV file.');
    }
  };

  const loadBudget = async ([file]: File[]) => {
    setIsReadingBudget(true);
    try {
      const parsed = await parseProjectionsFile(file);
      if (Object.keys(parsed).length === 0) {
        showError('No monthly budget amounts were found in that file.');
        return;
      }
      setBudget(parsed);
      setBudgetFileName(file.name);
    } catch (error) {
      console.error('Failed to parse budget file', error);
      showError(error instanceof ProjectionsError ? error.message : 'Unable to read the budget file.');
    } finally {
      setIsReadingBudget(false);
    }
  };

  const copy = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice({ text: message, isError: false });
    } catch (error) {
      console.error('Clipboard write failed', error);
      showError('Your browser blocked copying. Allow clipboard access for this page and try again.');
    }
  };

  const gifts = useMemo(() => data.map(normalizeDonation).filter(gift => !Number.isNaN(gift.amount)), [data]);
  const skippedRows = data.length - gifts.length;
  const giftYears = useMemo(() => getGiftYears(gifts), [gifts]);
  const currentYear = new Date().getFullYear();
  // Default to the latest year with gifts, so last year's files still work in January.
  const year = chosenYear ?? giftYears.find(y => y <= currentYear) ?? giftYears[0] ?? currentYear;
  const yearIsComplete = year < currentYear;

  const yearGifts = useMemo(() => gifts.filter(gift => getGiftYear(gift) === year), [gifts, year]);
  const yearTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const gift of yearGifts) totals.set(gift.donorKey, (totals.get(gift.donorKey) ?? 0) + gift.amount);
    return totals;
  }, [yearGifts]);
  const yearDonors = useMemo(
    () => summarizeDonors(yearGifts, thresholds, pastDonors, year, yearTotals),
    [yearGifts, thresholds, pastDonors, year, yearTotals]
  );
  const insights = useMemo(() => {
    const known = new Set(yearDonors.filter(donor => donor.trend.isMatched).map(donor => donor.key));
    return buildDonationInsights(gifts, thresholds, budget, year, known);
  }, [gifts, thresholds, budget, year, yearDonors]);
  const multiYear = useMemo(() => buildMultiYearOverview(pastDonors, yearDonors, year), [pastDonors, yearDonors, year]);

  const pastDonorRows = useMemo((): PastDonorRow[] => {
    const given = new Map<string, number>();
    for (const donor of yearDonors) {
      const id = donor.trend.historicalDonor?.id;
      if (id) given.set(id, (given.get(id) ?? 0) + donor.totalAmount);
    }
    return pastDonors.map(donor => ({
      donor,
      yearAmount: given.get(donor.id) ?? donor.yearlyAmounts[year] ?? 0,
      gaveLastYear: (donor.yearlyAmounts[year - 1] ?? 0) > 0,
    }));
  }, [pastDonors, yearDonors, year]);

  // Period filter: applies to the Donors and Gifts pages.
  const months = useMemo(() => getAvailableMonthOptions(gifts), [gifts]);
  const month = months.some(option => option.value === selectedMonth) ? selectedMonth : months[0]?.value ?? '';
  const periodGifts = useMemo(
    () => filterDonationsByTimeline(gifts, timelineMode, month, startDate, endDate),
    [gifts, timelineMode, month, startDate, endDate]
  );
  const periodDonors = useMemo(
    () => summarizeDonors(periodGifts, thresholds, pastDonors, year, yearTotals),
    [periodGifts, thresholds, pastDonors, year, yearTotals]
  );

  const updateThreshold = (key: ThresholdKey, value: string) => {
    setThresholds(current => ({ ...current, [key]: Math.max(0, Number(value) || 0) }));
  };

  const openDonor = (key: string) => {
    setTimelineMode('all');
    setFocus({ key, visit: (focus?.visit ?? 0) + 1 });
    window.location.hash = 'donors';
  };

  const copySummary = () => {
    const amounts = yearGifts.map(gift => gift.amount);
    const lines = [
      `Donation summary for ${year}`,
      '',
      `Raised: ${formatCurrency(amounts.reduce((sum, amount) => sum + amount, 0))}`,
      ...(insights?.hasProjections
        ? [
            `Budget for ${insights.ytdPeriodLabel}: ${formatCurrency(insights.ytdProjected)}`,
            `Total budget: ${formatCurrency(insights.totalBudget)}`,
          ]
        : []),
      `Donors: ${yearDonors.length}`,
      `Gave more than once: ${yearDonors.filter(donor => donor.giftCount > 1).length}`,
      `Median gift: ${formatCurrency(getMedian(amounts))}`,
      '',
      'Donor levels:',
      ...(['major', 'mid', 'core', 'entry'] as const).map(level =>
        `${getDonorLevelRange(level, thresholds)}: ${yearDonors.filter(donor => donor.segment === level).length} donors`),
      '',
      'Gift sizes:',
      ...giftLevels.map(level => {
        const inLevel = amounts.filter(amount => amount >= level.min && amount < level.max);
        return `${level.label}: ${inLevel.length} gifts, ${formatCurrency(inLevel.reduce((sum, amount) => sum + amount, 0))}`;
      }),
    ];
    copy(lines.join('\n'), 'Summary copied. Paste it into an email or document.');
  };

  const donationFiles = { accept: '.csv', multiple: true, onFiles: loadDonations };
  const pastFiles = { accept: '.csv', onFiles: loadPastDonors };
  const budgetFiles = { accept: BUDGET_TYPES, busy: isReadingBudget, onFiles: loadBudget };

  const hasGifts = gifts.length > 0;
  const hasAnything = hasGifts || pastDonors.length > 0;
  const showsPeriod = hasGifts && (view === 'donors' || view === 'gifts');

  const needsDonations = (
    <EmptyPrompt title="Add your donation files" action={<FileButton label="Choose donation files" className={primaryButtonClass} {...donationFiles} />}>
      This page fills in once you add one or more donation CSV files.
    </EmptyPrompt>
  );

  const pages: Record<View, React.ReactNode> = {
    overview: insights ? (
      <Overview
        insights={insights}
        budget={budget}
        summary={{
          donors: yearDonors.length,
          gifts: yearGifts.length,
          median: getMedian(yearGifts.map(gift => gift.amount)),
          repeatDonors: yearDonors.filter(donor => donor.giftCount > 1).length,
        }}
        lapsedFromLastYear={pastDonors.length > 0 ? pastDonorRows.filter(row => row.gaveLastYear && row.yearAmount === 0).length : null}
        undatedGifts={gifts.filter(gift => getGiftYear(gift) === null).length}
        onOpenDonor={openDonor}
        uploadBudget={<FileButton label={isReadingBudget ? 'Reading budget…' : 'Add your budget'} className={secondaryButtonClass} {...budgetFiles} />}
      />
    ) : needsDonations,
    months: insights ? <Months insights={insights} hasPastDonors={pastDonors.length > 0} /> : needsDonations,
    donors: hasGifts ? (
      <Donors
        key={focus?.visit ?? 0}
        donors={periodDonors}
        hasPastDonors={pastDonors.length > 0}
        year={year}
        thresholds={thresholds}
        onThresholdChange={updateThreshold}
        focusDonor={periodDonors.find(donor => donor.key === focus?.key) ?? null}
        onCopy={copy}
      />
    ) : needsDonations,
    gifts: hasGifts ? <Gifts gifts={periodGifts} onCopy={copy} /> : needsDonations,
    past: multiYear ? (
      <PastDonors overview={multiYear} rows={pastDonorRows} year={year} yearIsComplete={yearIsComplete} onCopy={copy} />
    ) : (
      <EmptyPrompt title="Add your past donor list" action={<FileButton label="Choose past donor list" className={primaryButtonClass} {...pastFiles} />}>
        See who gave last year but not this year, who increased their giving, and how each year compares. Use a CSV with a Name column and one column per year.
      </EmptyPrompt>
    ),
  };

  return (
    <div className="min-h-screen md:flex">
      {hasAnything && <Sidebar
        view={view}
        files={(
          <>
            <FileRow
              title="Donations"
              fileName={fileName}
              note={skippedRows > 0 ? `${skippedRows} row${skippedRows === 1 ? '' : 's'} skipped: no readable amount` : undefined}
              {...donationFiles}
            />
            <FileRow
              title="Budget"
              fileName={budgetFileName}
              onRemove={() => { setBudget({}); setBudgetFileName(null); }}
              {...budgetFiles}
            />
            <FileRow
              title="Past donors"
              fileName={pastFileName}
              onRemove={() => { setPastDonors([]); setPastFileName(null); }}
              {...pastFiles}
            />
          </>
        )}
      />}

      <main className="min-w-0 flex-1 px-4 pt-6 pb-28 md:px-8 md:pt-8 md:pb-12 print:p-0">
        <div className="mx-auto max-w-6xl">
          {hasAnything ? (
            <>
              <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-bold">
                  {viewLabel(view)}
                  {hasGifts && !showsPeriod && view !== 'past' && <span className="font-normal text-muted"> {year}</span>}
                </h1>
                <div className="flex items-center gap-2">
                  {giftYears.length > 1 && (
                    <label className="flex items-center gap-2 text-sm text-muted print:hidden">
                      Year
                      <select value={year} onChange={event => setChosenYear(Number(event.target.value))} className={inputClass}>
                        {giftYears.map(y => <option key={y} value={y}>{y}</option>)}
                      </select>
                    </label>
                  )}
                  {hasGifts && (
                    <ExportMenu
                      items={[
                        { label: 'Copy summary', hint: `${year} totals as plain text`, onSelect: copySummary },
                        {
                          label: 'Copy for Google Sheets',
                          hint: `${year} month by month, ready to paste`,
                          onSelect: () => copy(buildGoogleSheetsTsv(buildSheetSummaryColumns(yearGifts, year), year), 'Monthly summary copied. Paste it into Google Sheets.'),
                        },
                        // Wait for the menu to close so it is not in the printout.
                        { label: 'Print or save as PDF', hint: 'The page you are looking at', onSelect: () => setTimeout(() => window.print()) },
                      ]}
                    />
                  )}
                </div>
              </header>

              {showsPeriod && (
                <div className="mb-5 space-y-4">
                  <div className="flex flex-wrap items-end gap-3 print:hidden">
                    <label className="flex flex-col gap-1 text-sm text-muted">
                      Period
                      <select value={timelineMode} onChange={event => setTimelineMode(event.target.value as TimelineMode)} className={`${inputClass} w-40`}>
                        <option value="all">All dates</option>
                        <option value="month">One month</option>
                        <option value="range">Date range</option>
                      </select>
                    </label>
                    {timelineMode === 'month' && (
                      <label className="flex flex-col gap-1 text-sm text-muted">
                        Month
                        <select value={month} onChange={event => setSelectedMonth(event.target.value)} className={`${inputClass} w-48`}>
                          {months.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                      </label>
                    )}
                    {timelineMode === 'range' && (
                      <>
                        <label className="flex flex-col gap-1 text-sm text-muted">
                          Start date
                          <input type="date" value={startDate} onChange={event => setStartDate(event.target.value)} className={inputClass} />
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-muted">
                          End date
                          <input type="date" value={endDate} onChange={event => setEndDate(event.target.value)} className={inputClass} />
                        </label>
                      </>
                    )}
                  </div>
                  <StatStrip
                    stats={[
                      { label: 'Total amount', value: formatCurrency(periodGifts.reduce((sum, gift) => sum + gift.amount, 0)) },
                      { label: 'Total donors', value: periodDonors.length.toLocaleString() },
                      { label: 'Total gifts', value: periodGifts.length.toLocaleString() },
                      { label: 'Median gift', value: formatCurrency(getMedian(periodGifts.map(gift => gift.amount))) },
                    ]}
                  />
                </div>
              )}

              {pages[view]}
            </>
          ) : (
            <Welcome
              donations={<FileButton label="Choose donation files" className={primaryButtonClass} {...donationFiles} />}
              budget={<FileButton label={isReadingBudget ? 'Reading budget…' : budgetFileName ? 'Change budget' : 'Choose budget'} className={secondaryButtonClass} {...budgetFiles} />}
              past={<FileButton label="Choose past donor list" className={secondaryButtonClass} {...pastFiles} />}
              budgetFileName={budgetFileName}
            />
          )}
        </div>
      </main>

      <NoticeBar notice={notice} onDismiss={dismissNotice} />
    </div>
  );
};

const Welcome = ({ donations, budget, past, budgetFileName }: {
  donations: React.ReactNode;
  budget: React.ReactNode;
  past: React.ReactNode;
  budgetFileName: string | null;
}) => (
  <div className="mx-auto max-w-3xl pt-2 md:pt-12">
    <p className="font-bold text-tide-dark">Donor dashboard</p>
    <h1 className="mt-2 text-3xl font-bold sm:text-4xl">See who is giving, and whether you are on budget</h1>
    <p className="mt-3 max-w-[60ch] text-lg text-muted">Start with your donation files. You can add the other two at any time.</p>
    <ul className="mt-8 divide-y divide-line rounded-lg border border-line bg-white">
      {[
        { title: 'Donation files', text: 'One or more CSV exports. Shows totals, trends, and every donor and gift.', action: donations },
        { title: 'Budget (optional)', text: budgetFileName ? `Added: ${budgetFileName}` : 'PDF, Excel or CSV. Shows how far ahead of or behind plan you are.', action: budget },
        { title: 'Past donor list (optional)', text: 'A CSV with a column for each year. Shows who has stopped giving and who gives more.', action: past },
      ].map(item => (
        <li key={item.title} className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="min-w-0 basis-80 grow">
            <h2 className="font-bold">{item.title}</h2>
            <p className="text-muted">{item.text}</p>
          </div>
          {item.action}
        </li>
      ))}
    </ul>
    <p className="mt-4 text-sm text-muted">Everything is read inside this browser. Your donor data is never sent anywhere.</p>
  </div>
);

export default App;
