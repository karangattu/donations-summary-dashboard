import Papa from 'papaparse';
import {
  ProjectionsError,
  findIndividualContributions,
  hasMonthHeader,
  readExcelSheets,
  readPdfProjections,
  type MonthlyProjections,
} from './budgetProjections';

export type DonationRow = Record<string, string | undefined>;
export type DonorFilter = 'all' | 'major' | 'mid' | 'core' | 'entry' | 'repeat';
export type HistoricalStatusFilter = 'all' | 'matched' | 'upgraded' | 're-engaged' | 'downgraded' | 'consistent' | 'new';
export type ThresholdKey = 'major' | 'mid' | 'core';
export type TimelineMode = 'all' | 'month' | 'range';

export interface LevelThresholds {
  major: number;
  mid: number;
  core: number;
}

export interface ParsedDonation {
  amount: number;
  date: string;
  dateSortValue: number;
  donorKey: string;
  donorName: string;
  city: string;
  state: string;
  notes: string;
}

export interface HistoricalDonor {
  id: string;
  name: string;
  normalizedName: string;
  firstGift: string;
  yearlyAmounts: Record<number, number>;
  notes: string;
  email: string;
  normalizedEmail: string;
  city: string;
  address: string;
  phone: string;
  totalHistoricalAmount: number;
}

export type HistoricalTrendStatus = 'upgraded' | 'consistent' | 'downgraded' | 're-engaged' | 'new';

export interface DonorTrendInfo {
  status: HistoricalTrendStatus;
  statusLabel: string;
  isMatched: boolean;
  historicalDonor: HistoricalDonor | null;
  yearlyGiving: Array<{ year: number; amount: number }>;
  lifetimeTotal: number;
  deltaVsPrevYear: number | null;
  deltaPctVsPrevYear: number | null;
  previousYearAmount: number;
}

export interface DonorSummary {
  key: string;
  name: string;
  city: string;
  state: string;
  giftCount: number;
  totalAmount: number;
  averageGift: number;
  largestGift: number;
  firstGift: string;
  lastGift: string;
  lastGiftSortValue: number;
  segment: Exclude<DonorFilter, 'all' | 'repeat'>;
  notes: string;
  trend: DonorTrendInfo;
}

export interface MultiYearTrendPoint {
  year: string;
  amount: number;
  donorCount: number;
  isCurrentYear?: boolean;
}

export interface SheetSummaryColumn {
  label: string;
  totalDonors: number;
  totalGifts: number;
  medianDonation: number;
  totalAmount: number;
  giftsUnder50: number;
  gifts50to100: number;
  gifts100to500: number;
  giftsOver500: number;
  sortValue: number;
}

export interface MonthOption {
  value: string;
  label: string;
  sortValue: number;
}

export interface DonorMonthlyActivity {
  donorKey: string;
  donorName: string;
  city: string;
  state: string;
  months: Set<string>;
  totalAmount: number;
  giftCount: number;
  largestGift: number;
  yearTotal: number;
  yearGiftCount: number;
  yearLargestGift: number;
  yearMonths: Set<string>;
  firstMonthKey: string | null;
  lastMonthKey: string | null;
  firstSortValue: number;
  lastSortValue: number;
}

export interface MonthInsight {
  key: string;
  label: string;
  shortLabel: string;
  sortValue: number;
  monthIndex: number;
  giftCount: number;
  totalAmount: number;
  averageGift: number;
  medianGift: number;
  largestGift: number;
  donorCount: number;
  newDonors: number;
  returningDonors: number;
  retentionRate: number | null;
  prevTotal: number | null;
  amountDelta: number | null;
  amountDeltaPct: number | null;
  donorDelta: number | null;
  hasData: boolean;
  projectedAmount: number | null;
  varianceAmount: number | null;
  variancePct: number | null;
  targetAchievedPct: number | null;
}

export interface InsightCallout {
  id: string;
  title: string;
  value: string;
  subtitle: string;
  /** Set when the insight is about one donor, so the UI can link to them. */
  donorKey?: string;
}

export interface LapsedDonor {
  donorKey: string;
  name: string;
  city: string;
  state: string;
  lastMonthLabel: string;
  monthsSince: number;
  yearTotal: number;
  segment: DonorSummary['segment'];
}

export interface DonationInsights {
  monthInsights: MonthInsight[];
  callouts: InsightCallout[];
  lapsedDonors: LapsedDonor[];
  targetYear: number;
  activeMonthCount: number;
  totalNewDonors: number;
  totalReturningDonors: number;
  overallRetention: number | null;
  hasProjections: boolean;
  ytdActual: number;
  ytdProjected: number;
  ytdPeriodLabel: string;
  ytdLastMonth: number;
  totalBudget: number;
  ytdVariance: number;
  ytdVariancePct: number | null;
}

export const donorFilters: Array<{ id: DonorFilter; label: string }> = [
  { id: 'all', label: 'All donors' },
  { id: 'major', label: 'Major donors' },
  { id: 'mid', label: 'Mid-level' },
  { id: 'core', label: 'Core donors' },
  { id: 'entry', label: 'Entry donors' },
  { id: 'repeat', label: 'Repeat donors' },
];

export const giftLevels = [
  { label: 'Under $50', min: 0, max: 50 },
  { label: '$50-$99', min: 50, max: 100 },
  { label: '$100-$249', min: 100, max: 250 },
  { label: '$250-$499', min: 250, max: 500 },
  { label: '$500-$999', min: 500, max: 1000 },
  { label: '$1,000+', min: 1000, max: Infinity },
];

export const defaultLevelThresholds: LevelThresholds = {
  major: 1000,
  mid: 250,
  core: 100,
};

export const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const parseDonationFile = (file: File) => {
  return new Promise<DonationRow[]>((resolve, reject) => {
    Papa.parse<DonationRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        resolve(results.data);
      },
      error: (error) => {
        reject(error);
      },
    });
  });
};

export const extractHistoricalYears = (rows: DonationRow[]): number[] => {
  const yearSet = new Set<number>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      const trimmed = key.trim();
      if (/^(19\d\d|20\d\d)$/.test(trimmed)) {
        yearSet.add(Number(trimmed));
      }
    }
  }
  return Array.from(yearSet).sort((a, b) => a - b);
};

export const normalizeMatchKey = (value: string): string => {
  return value.toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
};

export const parseHistoricalDonorRow = (row: DonationRow, detectedYears: number[]): HistoricalDonor | null => {
  const name = getFieldValue(row, ['Name', 'Donor Name', 'Donor', 'Full Name']);
  if (!name) return null;

  const rawEmail = getFieldValue(row, ['Email', 'Email Address', 'E-mail']);
  const isNa = (val: string) => !val || ['na', 'n/a', 'none', 'null', 'unknown'].includes(val.toLowerCase());
  const normalizedEmail = isNa(rawEmail) ? '' : rawEmail.trim().toLowerCase();

  const normalizedName = normalizeMatchKey(name);
  const firstGift = getFieldValue(row, ['First gift', 'First Gift', 'First gift date', 'First Gift Date', 'First Gift Year']);
  const rawNotes = getFieldValue(row, ['Notes about the donor', 'Notes', 'Notes/Interactions', 'Comments']);
  const rawCity = getFieldValue(row, ['City']);
  const rawAddress = getFieldValue(row, ['Address', 'Street Address']);
  const rawPhone = getFieldValue(row, ['Phone', 'Phone Number']);

  const yearlyAmounts: Record<number, number> = {};
  let totalHistoricalAmount = 0;

  for (const year of detectedYears) {
    const rawVal = row[String(year)] ?? row[`${year}`] ?? '';
    const parsed = parseCurrency(rawVal);
    const amount = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
    yearlyAmounts[year] = amount;
    totalHistoricalAmount += amount;
  }

  return {
    id: `${normalizedEmail || normalizedName}`,
    name,
    normalizedName,
    firstGift: isNa(firstGift) ? '' : firstGift,
    yearlyAmounts,
    notes: isNa(rawNotes) ? '' : rawNotes,
    email: normalizedEmail ? rawEmail : '',
    normalizedEmail,
    city: isNa(rawCity) ? '' : rawCity,
    address: isNa(rawAddress) ? '' : rawAddress,
    phone: isNa(rawPhone) ? '' : rawPhone,
    totalHistoricalAmount,
  };
};

export const parseHistoricalDonorFile = (file: File) => {
  return new Promise<HistoricalDonor[]>((resolve, reject) => {
    Papa.parse<DonationRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = results.data;
        const detectedYears = extractHistoricalYears(rows);
        const donors: HistoricalDonor[] = [];
        for (const row of rows) {
          const donor = parseHistoricalDonorRow(row, detectedYears);
          if (donor) {
            donors.push(donor);
          }
        }
        resolve(donors);
      },
      error: (error) => {
        reject(error);
      },
    });
  });
};

export const matchMonthIndex = (str: string): number | null => {
  if (!str) return null;
  const clean = str.trim().toLowerCase().replace(/[^a-z0-9]/g, ' ');
  const tokens = clean.split(/\s+/).filter(Boolean);

  const monthMap: Record<string, number> = {
    jan: 0, january: 0,
    feb: 1, february: 1,
    mar: 2, march: 2,
    apr: 3, april: 3,
    may: 4,
    jun: 5, june: 5,
    jul: 6, july: 6,
    aug: 7, august: 7,
    sep: 8, sept: 8, september: 8,
    oct: 9, october: 9,
    nov: 10, november: 10,
    dec: 11, december: 11,
  };

  for (const token of tokens) {
    if (token in monthMap) return monthMap[token];
  }

  for (const token of tokens) {
    const num = Number(token);
    if (!Number.isNaN(num) && num >= 1 && num <= 12) {
      return num - 1;
    }
  }

  return null;
};

export const projectionsFromRows = (rows: DonationRow[]): MonthlyProjections => {
  const projections: MonthlyProjections = {};
  if (rows.length === 0) {
    return projections;
  }

  const headers = Object.keys(rows[0] ?? {});
  const horizontalHeaders: Array<{ header: string; monthIndex: number }> = [];
  for (const h of headers) {
    const mIdx = matchMonthIndex(h);
    if (mIdx !== null) {
      horizontalHeaders.push({ header: h, monthIndex: mIdx });
    }
  }

  if (horizontalHeaders.length >= 3) {
    const firstRow = rows[0];
    for (const { header, monthIndex } of horizontalHeaders) {
      const val = parseCurrency(firstRow[header] ?? '');
      if (!Number.isNaN(val)) {
        projections[monthIndex] = val;
      }
    }
    return projections;
  }

  for (const row of rows) {
    const monthVal = getFieldValue(row, ['Month', 'Period', 'Date', 'Month Name', 'Month/Year', 'Time']);
    const amountVal = getFieldValue(row, [
      'Projected', 'Projected Amount', 'Target', 'Goal', 'Budget', 'Forecast',
      'Projection', 'Amount', 'Target Amount', 'Projected Goal', 'Total'
    ]);

    let mIdx = matchMonthIndex(monthVal);
    if (mIdx === null) {
      for (const key of Object.keys(row)) {
        mIdx = matchMonthIndex(row[key] ?? '');
        if (mIdx !== null) break;
      }
    }

    if (mIdx !== null) {
      let amount = parseCurrency(amountVal);
      if (Number.isNaN(amount)) {
        for (const key of Object.keys(row)) {
          const parsed = parseCurrency(row[key] ?? '');
          if (!Number.isNaN(parsed) && parsed > 0) {
            amount = parsed;
            break;
          }
        }
      }
      if (!Number.isNaN(amount)) {
        projections[mIdx] = amount;
      }
    }
  }

  return projections;
};

export const parseProjectionsCsv = (file: File) => {
  return new Promise<MonthlyProjections>((resolve, reject) => {
    Papa.parse<DonationRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        resolve(projectionsFromRows(results.data));
      },
      error: (error) => {
        reject(error);
      },
    });
  });
};

export const parseProjectionsExcel = async (file: File): Promise<MonthlyProjections> => {
  const sheets = await readExcelSheets(file);
  for (const sheet of sheets) {
    const budget = findIndividualContributions(sheet);
    if (budget) return budget.projections;
  }

  // Not a full budget: accept the same simple month/amount tables as the CSV upload.
  for (const [headers, ...rows] of sheets) {
    if (!headers) continue;
    const isSimpleTable = headers.some(h => /^(month|period|date)/i.test(h)) || (hasMonthHeader(headers) && rows.length === 1);
    if (!isSimpleTable) continue;
    const projections = projectionsFromRows(
      rows.map(row => Object.fromEntries(headers.map((header, i) => [header, row[i] ?? ''])))
    );
    if (Object.keys(projections).length > 0) return projections;
  }
  throw new ProjectionsError('No "Indiv/business contribution" row with monthly columns was found in this workbook.');
};

export const parseProjectionsFile = async (file: File): Promise<MonthlyProjections> => {
  if (/\.pdf$/i.test(file.name)) return readPdfProjections(file);
  if (/\.xls[xm]$/i.test(file.name)) return parseProjectionsExcel(file);
  if (/\.xls$/i.test(file.name)) {
    throw new ProjectionsError('Older .xls files are not supported. Please save the workbook as .xlsx and upload it again.');
  }
  return parseProjectionsCsv(file);
};

export const getFieldValue = (row: DonationRow, fieldNames: string[]) => {
  for (const fieldName of fieldNames) {
    const value = row[fieldName]?.trim();
    if (value) return value;
  }

  return '';
};

export const parseCurrency = (value: string) => {
  if (!value) return Number.NaN;
  return Number(value.replace(/[$,]/g, ''));
};

export const getDateSortValue = (date: string) => {
  const timestamp = Date.parse(date);
  return Number.isNaN(timestamp) ? Number.MAX_SAFE_INTEGER : timestamp;
};

export const formatDollars = (amount: number) =>
  `${amount < 0 ? '-' : ''}$${Math.abs(Math.round(amount)).toLocaleString('en-US')}`;

export const formatCurrency = (amount: number) => {
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  return `${isNegative ? '-' : ''}$${absAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const getMedian = (amounts: number[]) => {
  if (amounts.length === 0) return 0;

  const sortedAmounts = [...amounts].sort((a, b) => a - b);
  const middle = Math.floor(sortedAmounts.length / 2);
  return sortedAmounts.length % 2 !== 0
    ? sortedAmounts[middle]
    : (sortedAmounts[middle - 1] + sortedAmounts[middle]) / 2;
};

export const getMonthBucket = (date: string) => {
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) {
    return { key: 'unknown', label: 'Unknown Date', sortValue: Number.MAX_SAFE_INTEGER };
  }

  const year = parsedDate.getFullYear();
  const month = parsedDate.getMonth();
  return {
    key: `${year}-${String(month + 1).padStart(2, '0')}`,
    label: `${monthNames[month]} ${year}`,
    sortValue: new Date(year, month, 1).getTime(),
  };
};

export const getDateInputSortValue = (dateValue: string, endOfDay = false) => {
  if (!dateValue) return null;

  const [year, month, day] = dateValue.split('-').map(Number);
  if (!year || !month || !day) return null;

  const parsedDate = endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day);
  const sortValue = parsedDate.getTime();

  return Number.isNaN(sortValue) ? null : sortValue;
};

export const getAvailableMonthOptions = (donations: ParsedDonation[]): MonthOption[] => {
  const months = donations.reduce((acc, donation) => {
    const monthBucket = getMonthBucket(donation.date);
    if (monthBucket.key === 'unknown') return acc;

    acc[monthBucket.key] = {
      value: monthBucket.key,
      label: monthBucket.label,
      sortValue: monthBucket.sortValue,
    };
    return acc;
  }, {} as Record<string, MonthOption>);

  return Object.values(months).sort((a, b) => b.sortValue - a.sortValue);
};

export const filterDonationsByTimeline = (
  donations: ParsedDonation[],
  timelineMode: TimelineMode,
  selectedMonth: string,
  startDate: string,
  endDate: string,
) => {
  if (timelineMode === 'all') return donations;

  if (timelineMode === 'month') {
    if (!selectedMonth) return donations;
    return donations.filter((donation) => getMonthBucket(donation.date).key === selectedMonth);
  }

  const startSortValue = getDateInputSortValue(startDate);
  const endSortValue = getDateInputSortValue(endDate, true);

  if (startSortValue === null && endSortValue === null) return donations;

  return donations.filter((donation) => {
    if (donation.dateSortValue === Number.MAX_SAFE_INTEGER) return false;
    if (startSortValue !== null && donation.dateSortValue < startSortValue) return false;
    if (endSortValue !== null && donation.dateSortValue > endSortValue) return false;
    return true;
  });
};

export const getGiftYear = (donation: ParsedDonation): number | null =>
  donation.dateSortValue === Number.MAX_SAFE_INTEGER ? null : new Date(donation.dateSortValue).getFullYear();

/** Years that have dated gifts, newest first. */
export const getGiftYears = (donations: ParsedDonation[]): number[] =>
  [...new Set(donations.map(getGiftYear).filter(year => year !== null))].sort((x, y) => y - x);

/** A finished year covers all twelve months; the current year stops at this month. */
export const getLastMonthIndex = (year: number): number => {
  const now = new Date();
  return year === now.getFullYear() ? now.getMonth() : 11;
};

export const getYearToDateMonthBuckets = (year: number, lastMonth: number) => {
  return Array.from({ length: lastMonth + 1 }, (_, month) => ({
    key: `${year}-${String(month + 1).padStart(2, '0')}`,
    label: `${monthNames[month]} ${year}`,
    sortValue: new Date(year, month, 1).getTime(),
  }));
};

export const summarizeSheetColumn = (label: string, donations: ParsedDonation[], sortValue: number): SheetSummaryColumn => {
  const donorIds = new Set(donations.map(donation => donation.donorKey).filter(Boolean));
  const amounts = donations.map(donation => donation.amount);

  return {
    label,
    totalDonors: donorIds.size,
    totalGifts: donations.length,
    medianDonation: getMedian(amounts),
    totalAmount: amounts.reduce((sum, amount) => sum + amount, 0),
    giftsUnder50: donations.filter(donation => donation.amount <= 50).length,
    gifts50to100: donations.filter(donation => donation.amount > 50 && donation.amount <= 100).length,
    gifts100to500: donations.filter(donation => donation.amount > 100 && donation.amount <= 500).length,
    giftsOver500: donations.filter(donation => donation.amount > 500).length,
    sortValue,
  };
};

export const buildSheetSummaryColumns = (donations: ParsedDonation[], targetYear: number) => {
  const lastMonth = getLastMonthIndex(targetYear);
  const unknownDateDonations: ParsedDonation[] = [];
  const monthGroups = donations.reduce((acc, donation) => {
    const monthBucket = getMonthBucket(donation.date);
    if (monthBucket.key === 'unknown' || monthBucket.sortValue === Number.MAX_SAFE_INTEGER) {
      unknownDateDonations.push(donation);
      return acc;
    }

    const donationYear = new Date(donation.date).getFullYear();
    if (donationYear !== targetYear) {
      return acc;
    }

    if (!acc[monthBucket.key]) {
      acc[monthBucket.key] = {
        label: monthBucket.label,
        sortValue: monthBucket.sortValue,
        donations: [],
      };
    }

    acc[monthBucket.key].donations.push(donation);
    return acc;
  }, {} as Record<string, { label: string; sortValue: number; donations: ParsedDonation[] }>);

  const monthColumns = getYearToDateMonthBuckets(targetYear, lastMonth)
    .map(bucket => {
      const group = monthGroups[bucket.key];
      return summarizeSheetColumn(bucket.label, group?.donations ?? [], bucket.sortValue);
    })
    .sort((a, b) => a.sortValue - b.sortValue);
  const unknownDateColumn = unknownDateDonations.length > 0
    ? [summarizeSheetColumn('Unknown Date', unknownDateDonations, Number.MAX_SAFE_INTEGER)]
    : [];

  return [
    ...monthColumns,
    ...unknownDateColumn,
    summarizeSheetColumn('All', donations, Number.MAX_SAFE_INTEGER + 1),
  ];
};

export const parseMonthKey = (key: string): { year: number; month: number } | null => {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) - 1 };
};

export const computeLongestStreak = (monthKeys: Set<string>): number => {
  if (monthKeys.size === 0) return 0;
  const sorted = Array.from(monthKeys).sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = parseMonthKey(sorted[i - 1]);
    const curr = parseMonthKey(sorted[i]);
    if (!prev || !curr) {
      current = 1;
      continue;
    }
    const isConsecutive =
      (curr.year === prev.year && curr.month === prev.month + 1) ||
      (curr.year === prev.year + 1 && prev.month === 11 && curr.month === 0);
    if (isConsecutive) {
      current += 1;
      best = Math.max(best, current);
    } else {
      current = 1;
    }
  }
  return best;
};

export const monthsBetween = (startKey: string, endKey: string): number => {
  const start = parseMonthKey(startKey);
  const end = parseMonthKey(endKey);
  if (!start || !end) return 0;
  return (end.year - start.year) * 12 + (end.month - start.month);
};

export const buildDonorActivityMap = (donations: ParsedDonation[], targetYear: number) => {
  const map = new Map<string, DonorMonthlyActivity>();
  for (const donation of donations) {
    const bucket = getMonthBucket(donation.date);
    if (bucket.key === 'unknown') continue;
    const donationYear = new Date(donation.date).getFullYear();
    let activity = map.get(donation.donorKey);
    if (!activity) {
      activity = {
        donorKey: donation.donorKey,
        donorName: donation.donorName,
        city: donation.city,
        state: donation.state,
        months: new Set<string>(),
        totalAmount: 0,
        giftCount: 0,
        largestGift: 0,
        yearTotal: 0,
        yearGiftCount: 0,
        yearLargestGift: 0,
        yearMonths: new Set<string>(),
        firstMonthKey: bucket.key,
        lastMonthKey: bucket.key,
        firstSortValue: bucket.sortValue,
        lastSortValue: bucket.sortValue,
      };
      map.set(donation.donorKey, activity);
    }
    activity.months.add(bucket.key);
    activity.totalAmount += donation.amount;
    activity.giftCount += 1;
    activity.largestGift = Math.max(activity.largestGift, donation.amount);
    if (bucket.sortValue < activity.firstSortValue) {
      activity.firstMonthKey = bucket.key;
      activity.firstSortValue = bucket.sortValue;
    }
    if (bucket.sortValue > activity.lastSortValue) {
      activity.lastMonthKey = bucket.key;
      activity.lastSortValue = bucket.sortValue;
    }
    if (donationYear === targetYear) {
      activity.yearTotal += donation.amount;
      activity.yearGiftCount += 1;
      activity.yearLargestGift = Math.max(activity.yearLargestGift, donation.amount);
      activity.yearMonths.add(bucket.key);
    }
  }
  return map;
};

export const buildMonthInsights = (
  donations: ParsedDonation[],
  activityMap: Map<string, DonorMonthlyActivity>,
  targetYear: number,
  lastMonthIndex: number,
  projections: MonthlyProjections,
  knownDonors: ReadonlySet<string>,
): MonthInsight[] => {
  const yearBuckets = getYearToDateMonthBuckets(targetYear, lastMonthIndex);
  const byMonth = new Map<string, ParsedDonation[]>();
  for (const donation of donations) {
    const bucket = getMonthBucket(donation.date);
    if (bucket.key === 'unknown') continue;
    if (new Date(donation.date).getFullYear() !== targetYear) continue;
    let arr = byMonth.get(bucket.key);
    if (!arr) {
      arr = [];
      byMonth.set(bucket.key, arr);
    }
    arr.push(donation);
  }

  let prevTotal: number | null = null;
  let prevDonorCount: number | null = null;

  return yearBuckets.map(bucket => {
    const monthIndex = new Date(bucket.sortValue).getMonth();
    const monthDonations = byMonth.get(bucket.key) ?? [];
    const monthDonorKeys = new Set(monthDonations.map(d => d.donorKey));
    const total = monthDonations.reduce((sum, d) => sum + d.amount, 0);
    const amounts = monthDonations.map(d => d.amount);

    let newDonors = 0;
    for (const key of monthDonorKeys) {
      const activity = activityMap.get(key);
      if (!knownDonors.has(key) && (!activity || activity.firstMonthKey === bucket.key)) newDonors += 1;
    }
    const returningDonors = monthDonorKeys.size - newDonors;

    let retentionRate: number | null = null;
    let priorDonorCount = 0;
    for (const activity of activityMap.values()) {
      if (activity.firstSortValue < bucket.sortValue) priorDonorCount += 1;
    }
    if (priorDonorCount > 0) {
      let retained = 0;
      for (const key of monthDonorKeys) {
        const activity = activityMap.get(key);
        if (activity && activity.firstSortValue < bucket.sortValue) retained += 1;
      }
      retentionRate = (retained / priorDonorCount) * 100;
    }

    const donorCount = monthDonorKeys.size;
    const amountDelta = prevTotal === null ? null : total - prevTotal;
    const amountDeltaPct = prevTotal === null || prevTotal === 0 ? null : ((total - prevTotal) / prevTotal) * 100;
    const donorDelta = prevDonorCount === null ? null : donorCount - prevDonorCount;

    const projectedAmount = projections[monthIndex] !== undefined ? projections[monthIndex] : null;
    const varianceAmount = projectedAmount !== null ? total - projectedAmount : null;
    const variancePct = projectedAmount !== null && projectedAmount > 0 ? ((total - projectedAmount) / projectedAmount) * 100 : null;
    const targetAchievedPct = projectedAmount !== null && projectedAmount > 0 ? (total / projectedAmount) * 100 : null;

    const insight: MonthInsight = {
      key: bucket.key,
      label: bucket.label,
      shortLabel: bucket.label.replace(` ${targetYear}`, ''),
      sortValue: bucket.sortValue,
      monthIndex,
      giftCount: monthDonations.length,
      totalAmount: total,
      averageGift: monthDonations.length > 0 ? total / monthDonations.length : 0,
      medianGift: getMedian(amounts),
      largestGift: amounts.length > 0 ? Math.max(...amounts) : 0,
      donorCount,
      newDonors,
      returningDonors,
      retentionRate,
      prevTotal,
      amountDelta,
      amountDeltaPct,
      donorDelta,
      hasData: monthDonations.length > 0,
      projectedAmount,
      varianceAmount,
      variancePct,
      targetAchievedPct,
    };

    prevTotal = total;
    prevDonorCount = donorCount;
    return insight;
  });
};

export const buildInsightCallouts = (
  monthInsights: MonthInsight[],
  activityMap: Map<string, DonorMonthlyActivity>,
): InsightCallout[] => {
  const callouts: InsightCallout[] = [];
  const activeInsights = monthInsights.filter(m => m.hasData);
  if (activeInsights.length === 0) return callouts;

  const peak = [...activeInsights].sort((a, b) => b.totalAmount - a.totalAmount)[0];
  callouts.push({
    id: 'peak-month',
    title: 'Peak giving month',
    value: formatCurrency(peak.totalAmount),
    subtitle: `${peak.shortLabel} led the year (${peak.giftCount} gift${peak.giftCount !== 1 ? 's' : ''} from ${peak.donorCount} donor${peak.donorCount !== 1 ? 's' : ''})`,
  });

  const growthCandidates = activeInsights
    .filter(m => m.amountDeltaPct !== null && m.amountDeltaPct > 0 && (m.prevTotal ?? 0) > 0)
    .sort((a, b) => (b.amountDeltaPct ?? 0) - (a.amountDeltaPct ?? 0));
  if (growthCandidates.length > 0) {
    const g = growthCandidates[0];
    callouts.push({
      id: 'strongest-growth',
      title: 'Strongest month-over-month growth',
      value: `+${(g.amountDeltaPct ?? 0).toFixed(0)}%`,
      subtitle: `${g.shortLabel} jumped from ${formatCurrency(g.prevTotal ?? 0)} to ${formatCurrency(g.totalAmount)}`,
    });
  }

  const declineCandidates = activeInsights
    .filter(m => m.amountDeltaPct !== null && m.amountDeltaPct < 0 && (m.prevTotal ?? 0) > 0)
    .sort((a, b) => (a.amountDeltaPct ?? 0) - (b.amountDeltaPct ?? 0));
  if (declineCandidates.length > 0) {
    const d = declineCandidates[0];
    callouts.push({
      id: 'biggest-decline',
      title: 'Largest month-over-month drop',
      value: `${(d.amountDeltaPct ?? 0).toFixed(0)}%`,
      subtitle: `${d.shortLabel} fell from ${formatCurrency(d.prevTotal ?? 0)} to ${formatCurrency(d.totalAmount)}`,
    });
  }

  const yearDonors = [...activityMap.values()]
    .filter(a => a.yearGiftCount > 0)
    .sort((a, b) => b.yearTotal - a.yearTotal);
  if (yearDonors.length > 0) {
    const top = yearDonors[0];
    callouts.push({
      id: 'top-donor',
      title: 'Top donor this year',
      value: formatCurrency(top.yearTotal),
      donorKey: top.donorKey,
      subtitle: `${top.donorName} across ${top.yearGiftCount} gift${top.yearGiftCount !== 1 ? 's' : ''} in ${top.yearMonths.size} month${top.yearMonths.size !== 1 ? 's' : ''}`,
    });
  }

  if (yearDonors.length > 0) {
    const biggest = [...yearDonors].sort((a, b) => b.yearLargestGift - a.yearLargestGift)[0];
    callouts.push({
      id: 'big-gift',
      title: 'Largest single gift',
      value: formatCurrency(biggest.yearLargestGift),
      donorKey: biggest.donorKey,
      subtitle: `${biggest.donorName}, who gave ${formatCurrency(biggest.yearTotal)} in total`,
    });
  }

  // With few donors the top ten are nearly everyone, so the share says nothing.
  if (yearDonors.length >= 20) {
    const total = yearDonors.reduce((sum, donor) => sum + donor.yearTotal, 0);
    const topTen = yearDonors.slice(0, 10).reduce((sum, donor) => sum + donor.yearTotal, 0);
    callouts.push({
      id: 'top-ten-share',
      title: 'Share from the top 10 donors',
      value: `${((topTen / total) * 100).toFixed(0)}%`,
      subtitle: `${formatCurrency(topTen)} of ${formatCurrency(total)}`,
    });
  }

  let bestStreak = 0;
  let bestStreakDonor: DonorMonthlyActivity | null = null;
  for (const activity of activityMap.values()) {
    if (activity.yearMonths.size === 0) continue;
    const streak = computeLongestStreak(activity.yearMonths);
    if (streak > bestStreak || (streak === bestStreak && bestStreakDonor && activity.yearTotal > bestStreakDonor.yearTotal)) {
      bestStreak = streak;
      bestStreakDonor = activity;
    }
  }
  if (bestStreakDonor && bestStreak >= 2) {
    callouts.push({
      id: 'longest-streak',
      title: 'Longest giving streak',
      value: `${bestStreak} months`,
      donorKey: bestStreakDonor.donorKey,
      subtitle: `${bestStreakDonor.donorName} gave in ${bestStreak} consecutive months`,
    });
  }

  const totalNewDonors = activeInsights.reduce((sum, m) => sum + m.newDonors, 0);
  const bestNewMonth = [...activeInsights].sort((a, b) => b.newDonors - a.newDonors)[0];
  if (totalNewDonors > 0) {
    callouts.push({
      id: 'new-donors',
      title: 'New donors',
      value: String(totalNewDonors),
      subtitle:
        bestNewMonth.newDonors > 0
          ? `${bestNewMonth.shortLabel} brought in ${bestNewMonth.newDonors} first-time donor${bestNewMonth.newDonors !== 1 ? 's' : ''}`
          : `${totalNewDonors} first-time donor${totalNewDonors !== 1 ? 's' : ''} this year`,
    });
  }

  return callouts;
};

export const buildLapsedDonors = (
  activityMap: Map<string, DonorMonthlyActivity>,
  monthInsights: MonthInsight[],
  targetYear: number,
  thresholds: LevelThresholds,
): LapsedDonor[] => {
  const activeInsights = monthInsights.filter(m => m.hasData);
  if (activeInsights.length === 0) return [];
  const latestActiveKey = [...activeInsights].sort((a, b) => b.sortValue - a.sortValue)[0].key;

  const lapsed: LapsedDonor[] = [];
  for (const activity of activityMap.values()) {
    if (activity.yearGiftCount === 0) continue;
    if (!activity.lastMonthKey) continue;
    const lastParsed = parseMonthKey(activity.lastMonthKey);
    if (!lastParsed || lastParsed.year !== targetYear) continue;
    const gap = monthsBetween(activity.lastMonthKey, latestActiveKey);
    if (gap >= 2) {
      lapsed.push({
        donorKey: activity.donorKey,
        name: activity.donorName,
        city: activity.city,
        state: activity.state,
        lastMonthLabel: `${monthNames[lastParsed.month]} ${targetYear}`,
        monthsSince: gap,
        yearTotal: activity.yearTotal,
        segment: getDonorSegment(activity.yearTotal, thresholds),
      });
    }
  }
  return lapsed.sort((a, b) => b.yearTotal - a.yearTotal);
};

export const buildDonationInsights = (
  donations: ParsedDonation[],
  thresholds: LevelThresholds,
  projections: MonthlyProjections,
  targetYear: number,
  /** Donors found in the past donor list. They count as returning, not new. */
  knownDonors: ReadonlySet<string> = new Set(),
): DonationInsights | null => {
  const lastMonthIndex = getLastMonthIndex(targetYear);

  const activityMap = buildDonorActivityMap(donations, targetYear);
  const monthInsights = buildMonthInsights(donations, activityMap, targetYear, lastMonthIndex, projections, knownDonors);
  const activeMonthCount = monthInsights.filter(m => m.hasData).length;
  if (activeMonthCount === 0) return null;

  const callouts = buildInsightCallouts(monthInsights, activityMap);
  const lapsedDonors = buildLapsedDonors(activityMap, monthInsights, targetYear, thresholds);

  const activeInsights = monthInsights.filter(m => m.hasData);
  const totalNewDonors = activeInsights.reduce((sum, m) => sum + m.newDonors, 0);
  const totalReturningDonors = activeInsights.reduce((sum, m) => sum + m.returningDonors, 0);

  const latestActive = [...activeInsights].sort((a, b) => a.sortValue - b.sortValue).slice(-1)[0];
  const overallRetention = latestActive?.retentionRate ?? null;

  const hasProjections = Object.keys(projections).length > 0;
  const ytdActual = activeInsights.reduce((sum, m) => sum + m.totalAmount, 0);
  // Budget through the latest month with donations, including any earlier months that had none.
  const ytdMonths = monthInsights.filter(m => m.monthIndex <= (latestActive?.monthIndex ?? -1));
  const ytdProjected = ytdMonths.reduce((sum, m) => sum + (m.projectedAmount ?? 0), 0);
  const ytdPeriodLabel = [...new Set([ytdMonths[0], ytdMonths.at(-1)].map(m => m?.shortLabel.slice(0, 3)))].join('–');
  const totalBudget = Object.values(projections).reduce((sum, amount) => sum + amount, 0);
  const ytdVariance = ytdActual - ytdProjected;
  const ytdVariancePct = ytdProjected > 0 ? ((ytdActual - ytdProjected) / ytdProjected) * 100 : null;

  return {
    monthInsights,
    callouts,
    lapsedDonors,
    targetYear,
    activeMonthCount,
    totalNewDonors,
    totalReturningDonors,
    overallRetention,
    hasProjections,
    ytdActual,
    ytdProjected,
    ytdPeriodLabel,
    ytdLastMonth: latestActive?.monthIndex ?? -1,
    totalBudget,
    ytdVariance,
    ytdVariancePct,
  };
};

export const buildGoogleSheetsTsv = (columns: SheetSummaryColumn[], year: number) => {
  const templateMonthColumns = getYearToDateMonthBuckets(year, getLastMonthIndex(year)).map(bucket => ({
    ...bucket,
    column: columns.find(summaryColumn => summaryColumn.label === bucket.label) ??
      summarizeSheetColumn(bucket.label, [], bucket.sortValue),
  }));
  const valueColumns = templateMonthColumns.map(month => month.column);
  const monthLabels = templateMonthColumns.map(month => month.label);
  const countCell = (value: number) => `'${value}`;
  const rows = [
    ['', '', ...monthLabels],
    ['', 'Total donors this month', ...valueColumns.map(column => countCell(column.totalDonors))],
    ['Donations', 'Median donation amount', ...valueColumns.map(column => formatCurrency(column.medianDonation))],
    ['', 'Gifts $50 and under', ...valueColumns.map(column => countCell(column.giftsUnder50))],
    ['', 'Gifts $50 - $100', ...valueColumns.map(column => countCell(column.gifts50to100))],
    ['', 'Gifts $100 - $500', ...valueColumns.map(column => countCell(column.gifts100to500))],
    ['', 'Gifts over $500', ...valueColumns.map(column => countCell(column.giftsOver500))],
  ];

  return rows.map(row => row.join('\t')).join('\n');
};

export const getDonorSegment = (amount: number, thresholds: LevelThresholds): DonorSummary['segment'] => {
  if (amount >= thresholds.major) return 'major';
  if (amount >= thresholds.mid) return 'mid';
  if (amount >= thresholds.core) return 'core';
  return 'entry';
};

export const getSegmentLabel = (segment: DonorSummary['segment']) => {
  if (segment === 'major') return 'Major';
  if (segment === 'mid') return 'Mid-level';
  if (segment === 'core') return 'Core';
  return 'Entry';
};

export const formatThreshold = (amount: number) => {
  return '$' + amount.toLocaleString(undefined, { maximumFractionDigits: 0 });
};

export const getDonorLevelRange = (filter: DonorFilter, thresholds: LevelThresholds) => {
  if (filter === 'major') return `${formatThreshold(thresholds.major)}+ total`;
  if (filter === 'mid') return `${formatThreshold(thresholds.mid)}-${formatThreshold(Math.max(thresholds.mid, thresholds.major - 1))} total`;
  if (filter === 'core') return `${formatThreshold(thresholds.core)}-${formatThreshold(Math.max(thresholds.core, thresholds.mid - 1))} total`;
  if (filter === 'entry') return `< ${formatThreshold(thresholds.core)} total`;
  if (filter === 'repeat') return '2+ gifts';
  return 'All selected totals';
};

export const normalizeDonation = (row: DonationRow): ParsedDonation => {
  const firstName = getFieldValue(row, ['First Name']);
  const lastName = getFieldValue(row, ['Last Name']);
  const email = getFieldValue(row, ['Email']);
  const donorId = getFieldValue(row, ['Contact ID', 'Donor']);
  const donorName = `${firstName} ${lastName}`.trim() || donorId || email || 'Unknown';
  const donorKey = donorId || email || donorName;
  const date = getFieldValue(row, ['Transaction Date', 'Donation Date']) || 'Unknown Date';
  const amount = parseCurrency(getFieldValue(row, ['Transaction Amount Subtotal', 'Donation Amount']));
  const notes = getFieldValue(row, ['Notes/Interactions', 'Notes', 'Interactions']);

  return {
    amount,
    date,
    dateSortValue: getDateSortValue(date),
    donorKey,
    donorName,
    city: getFieldValue(row, ['City']),
    state: getFieldValue(row, ['St', 'ST', 'State']),
    notes,
  };
};

export const buildHistoricalIndices = (historicalDonors: HistoricalDonor[]) => {
  const emailMap = new Map<string, HistoricalDonor>();
  const nameMap = new Map<string, HistoricalDonor>();

  for (const donor of historicalDonors) {
    if (donor.normalizedEmail) {
      emailMap.set(donor.normalizedEmail, donor);
    }
    if (donor.normalizedName) {
      nameMap.set(donor.normalizedName, donor);
    }
  }

  return { emailMap, nameMap };
};

export const findHistoricalMatch = (
  donor: { name: string; key: string },
  emailMap: Map<string, HistoricalDonor>,
  nameMap: Map<string, HistoricalDonor>,
): HistoricalDonor | null => {
  if (donor.key && donor.key.includes('@')) {
    const emailKey = donor.key.trim().toLowerCase();
    const match = emailMap.get(emailKey);
    if (match) return match;
  }

  const nameKey = normalizeMatchKey(donor.name);
  if (nameKey) {
    const match = nameMap.get(nameKey);
    if (match) return match;
  }

  if (donor.key && donor.key !== donor.name) {
    const secondaryKey = normalizeMatchKey(donor.key);
    if (secondaryKey) {
      const match = nameMap.get(secondaryKey);
      if (match) return match;
    }
  }

  return null;
};

export const computeDonorTrend = (
  totalAmount: number,
  historicalMatch: HistoricalDonor | null,
  allYears: number[],
  targetYear: number,
): DonorTrendInfo => {
  const prevYear = targetYear - 1;
  const currentAmount = totalAmount;
  const prevAmount = historicalMatch?.yearlyAmounts[prevYear] ?? 0;

  const yearlyGiving: Array<{ year: number; amount: number }> = allYears.map((year) => {
    if (year === targetYear) {
      return { year, amount: currentAmount };
    }
    return { year, amount: historicalMatch?.yearlyAmounts[year] ?? 0 };
  });

  const lifetimeTotal = yearlyGiving.reduce((sum, item) => sum + item.amount, 0);

  if (!historicalMatch) {
    return {
      status: 'new',
      statusLabel: currentAmount > 0 ? `New in ${targetYear}` : 'Not in past donors',
      isMatched: false,
      historicalDonor: null,
      yearlyGiving,
      lifetimeTotal,
      deltaVsPrevYear: null,
      deltaPctVsPrevYear: null,
      previousYearAmount: 0,
    };
  }

  const delta = currentAmount - prevAmount;
  const deltaPct = prevAmount > 0 ? ((currentAmount - prevAmount) / prevAmount) * 100 : null;

  let status: HistoricalTrendStatus = 'consistent';
  let statusLabel = 'Consistent';

  if (prevAmount === 0 && currentAmount > 0) {
    status = 're-engaged';
    statusLabel = 'Re-engaged';
  } else if (currentAmount > prevAmount) {
    status = 'upgraded';
    statusLabel = deltaPct !== null ? `Upgraded (+${deltaPct.toFixed(0)}%)` : 'Upgraded';
  } else if (currentAmount < prevAmount) {
    status = 'downgraded';
    statusLabel = deltaPct !== null ? `Downgraded (${deltaPct.toFixed(0)}%)` : 'Downgraded';
  } else if (currentAmount === prevAmount && currentAmount > 0) {
    status = 'consistent';
    statusLabel = 'Consistent';
  } else {
    status = 'consistent';
    statusLabel = 'Active';
  }

  return {
    status,
    statusLabel,
    isMatched: true,
    historicalDonor: historicalMatch,
    yearlyGiving,
    lifetimeTotal,
    deltaVsPrevYear: delta,
    deltaPctVsPrevYear: deltaPct,
    previousYearAmount: prevAmount,
  };
};

export const summarizeDonors = (
  donations: ParsedDonation[],
  thresholds: LevelThresholds,
  historicalDonors: HistoricalDonor[],
  targetYear: number,
  /** Each donor's giving in targetYear. Trends compare whole years, so a period filter must not change them. */
  yearTotals: Map<string, number>,
) => {
  const { emailMap, nameMap } = buildHistoricalIndices(historicalDonors);

  const historicalYears = new Set<number>();
  for (const h of historicalDonors) {
    for (const y of Object.keys(h.yearlyAmounts)) {
      historicalYears.add(Number(y));
    }
  }
  historicalYears.add(targetYear);
  const allYears = Array.from(historicalYears).sort((a, b) => a - b);

  const donors = donations.reduce((acc, donation) => {
    const existing = acc[donation.donorKey] ?? {
      key: donation.donorKey,
      name: donation.donorName,
      city: donation.city,
      state: donation.state,
      giftCount: 0,
      totalAmount: 0,
      averageGift: 0,
      largestGift: 0,
      firstGift: donation.date,
      lastGift: donation.date,
      firstGiftSortValue: donation.dateSortValue,
      lastGiftSortValue: donation.dateSortValue,
      segment: 'entry' as DonorSummary['segment'],
      notesList: [] as string[],
    };

    existing.giftCount += 1;
    existing.totalAmount += donation.amount;
    existing.largestGift = Math.max(existing.largestGift, donation.amount);

    if (donation.dateSortValue < existing.firstGiftSortValue) {
      existing.firstGift = donation.date;
      existing.firstGiftSortValue = donation.dateSortValue;
    }

    if (donation.dateSortValue >= existing.lastGiftSortValue) {
      existing.lastGift = donation.date;
      existing.lastGiftSortValue = donation.dateSortValue;
    }

    existing.city ||= donation.city;
    existing.state ||= donation.state;
    if (donation.notes) {
      const trimmedNote = donation.notes.trim();
      if (trimmedNote && !existing.notesList.includes(trimmedNote)) {
        existing.notesList.push(trimmedNote);
      }
    }
    acc[donation.donorKey] = existing;
    return acc;
  }, {} as Record<string, Omit<DonorSummary, 'trend' | 'notes'> & { firstGiftSortValue: number; notesList: string[] }>);

  return Object.values(donors).map((donor) => {
    const match = findHistoricalMatch(donor, emailMap, nameMap);
    const trend = computeDonorTrend(yearTotals.get(donor.key) ?? 0, match, allYears, targetYear);

    const notesArray = [...donor.notesList];
    if (match?.notes && !notesArray.includes(match.notes)) {
      notesArray.push(`[Historical: ${match.notes}]`);
    }

    return {
      key: donor.key,
      name: donor.name,
      city: donor.city || match?.city || '',
      state: donor.state,
      giftCount: donor.giftCount,
      totalAmount: donor.totalAmount,
      averageGift: donor.totalAmount / donor.giftCount,
      largestGift: donor.largestGift,
      firstGift: match?.firstGift ? `${match.firstGift} (Hist.) · ${donor.firstGift}` : donor.firstGift,
      lastGift: donor.lastGift,
      lastGiftSortValue: donor.lastGiftSortValue,
      segment: getDonorSegment(donor.totalAmount, thresholds),
      notes: notesArray.join('; '),
      trend,
    };
  }).sort((a, b) => b.totalAmount - a.totalAmount || b.giftCount - a.giftCount);
};

/** donorSummaries must cover exactly targetYear. */
export const buildMultiYearOverview = (
  historicalDonors: HistoricalDonor[],
  donorSummaries: DonorSummary[],
  targetYear: number,
) => {
  if (historicalDonors.length === 0) return null;

  const yearSet = new Set<number>();
  for (const h of historicalDonors) {
    for (const y of Object.keys(h.yearlyAmounts)) {
      yearSet.add(Number(y));
    }
  }
  yearSet.add(targetYear);
  const years = Array.from(yearSet).sort((a, b) => a - b);

  const chartData: MultiYearTrendPoint[] = years.map((year) => {
    if (year === targetYear) {
      const currentYearTotal = donorSummaries.reduce((sum, d) => sum + d.totalAmount, 0);
      return {
        year: String(year),
        amount: currentYearTotal,
        donorCount: donorSummaries.length,
        isCurrentYear: true,
      };
    }

    let yearAmount = 0;
    let yearDonors = 0;
    for (const h of historicalDonors) {
      const amt = h.yearlyAmounts[year] ?? 0;
      if (amt > 0) {
        yearAmount += amt;
        yearDonors += 1;
      }
    }

    return {
      year: String(year),
      amount: yearAmount,
      donorCount: yearDonors,
      isCurrentYear: false,
    };
  });

  const matchedCount = donorSummaries.filter(d => d.trend.isMatched).length;
  const upgradedCount = donorSummaries.filter(d => d.trend.status === 'upgraded').length;
  const reengagedCount = donorSummaries.filter(d => d.trend.status === 're-engaged').length;
  const downgradedCount = donorSummaries.filter(d => d.trend.status === 'downgraded').length;
  const consistentCount = donorSummaries.filter(d => d.trend.status === 'consistent').length;
  const newCount = donorSummaries.filter(d => d.trend.status === 'new').length;

  const prevYear = targetYear - 1;
  const prevYearTotal = chartData.find(d => d.year === String(prevYear))?.amount ?? 0;
  const currentYearTotal = chartData.find(d => d.year === String(targetYear))?.amount ?? 0;
  const yoyDeltaPct = prevYearTotal > 0 ? ((currentYearTotal - prevYearTotal) / prevYearTotal) * 100 : null;

  return {
    chartData,
    years,
    totalHistoricalDonors: historicalDonors.length,
    matchedCount,
    matchRate: donorSummaries.length > 0 ? (matchedCount / donorSummaries.length) * 100 : 0,
    upgradedCount,
    reengagedCount,
    downgradedCount,
    consistentCount,
    newCount,
    prevYear,
    prevYearTotal,
    currentYearTotal,
    yoyDeltaPct,
  };
};
