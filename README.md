# Donor Dashboard

A React application for processing and summarizing donation files entirely in the browser.

## Getting Started

```bash
npm install
npm run dev
npm run build
npm test
```

## Pages

| Page | What it answers |
|---|---|
| Overview | Are we on budget, who needs a follow-up, and what stands out |
| By month | Each month's giving against budget, and new or returning donors |
| Donors | Every donor by giving level, with search, sorting, trends and history |
| Gifts | Gift sizes and every individual gift |
| Past donors | Yearly totals, and who gave last year but not this year |

Reports cover the latest year in your files. When the files span several years, a **Year** menu appears.

Colors, type and other design tokens are in `src/index.css`.

## Budget

The **Budget** upload accepts an annual budget as PDF or Excel (`.xlsx`, `.xlsm`), or a simple CSV.

### Annual budget (PDF or Excel)

The app finds the row of month headings (`Jan` to `Dec`), then uses the monthly amounts from the
`Indiv/business contribution` row. Other rows, such as corporate contributions and grants, are ignored.

- PDFs without selectable text (scans, "Print to PDF") are read with OCR in the browser, which takes a few seconds.
  The amounts are only used if the months add up to the row's `Total` column.
- Excel is the most reliable option when you have it. Simple month/amount tables, laid out like the CSV examples below, also work.
- Older `.xls` files must be saved as `.xlsx` first.

### CSV

CSV files can be in either vertical or horizontal format.

#### Option 1: Vertical (Recommended)

```csv
Month,Projected Amount
January,$10,000.00
February,$12,000.00
March,$15,000.00
April,$10,000.00
May,$12,000.00
June,$15,000.00
July,$10,000.00
August,$10,000.00
September,$12,000.00
October,$15,000.00
November,$18,000.00
December,$25,000.00
```

*Month column accepts full names (`January`), short names (`Jan`), or numbers (`1`-`12`).*

#### Option 2: Horizontal

```csv
Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec
$10000,$12000,$15000,$10000,$12000,$15000,$10000,$10000,$12000,$15000,$18000,$25000
```
