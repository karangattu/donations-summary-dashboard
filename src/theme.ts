/** Class names and chart settings shared across pages. */

export const inputClass =
  'h-10 rounded-md border border-line bg-white px-3 text-sm text-ink placeholder:text-muted hover:border-tide-past';

export const quietButtonClass =
  'inline-flex h-10 items-center gap-2 rounded-md border border-line bg-white px-3.5 text-sm font-semibold text-ink hover:border-tide hover:text-tide-dark disabled:opacity-50';

export const linkButtonClass = 'font-semibold text-tide-dark underline decoration-tide-past underline-offset-4 hover:decoration-tide';

export const chartTick = { fill: '#4a6470', fontSize: 12 };

export const tooltipStyle = { borderRadius: 6, border: '1px solid #d3dfe3', color: '#12303c', fontSize: 13 };

export const compactDollars = (value: number) =>
  value >= 1000 ? `$${Number((value / 1000).toFixed(1))}K` : `$${value.toLocaleString('en-US')}`;

export const headRowClass = 'border-y border-line bg-mist text-muted';

export const cellClass = 'px-3 py-2.5 first:pl-5 last:pr-5';
