# Donor dashboard

Donor dashboard totals your donation files. It compares giving with budget. Budget means the amount you plan to raise each month. You add donation CSV files, a budget file, and an optional past donor list. The app reads every file in your browser. It sends no file to a server.

![Overview page with made up data](docs/screenshots/overview.png)

![By month page with made up data](docs/screenshots/by-month.png)

The names and amounts in the screenshots are made up.

## Pages

Overview shows whether giving meets budget. It lists donors for a follow-up. By month shows each month against budget, with new and returning donors. Donors lists every donor by giving level. Gifts lists every gift.

Past donors shows year totals. It shows donors who gave last year but not this year. Reports use the latest year in your files. A Year menu appears when your files cover more than one year.

## Run it on your computer

1. Run `npm install`.
2. Run `npm run dev`.
3. Open the address that Vite prints. The path ends with `/donations-summary-dashboard/`.

## Files you add

Add one or more donation CSV files. Each row needs a gift date and a gift amount. Add a budget as a PDF, an Excel file, or a CSV file. A budget CSV file has months in rows or in columns. Month names, short names, and numbers from 1 to 12 all work. For a budget PDF or Excel file, the app reads the monthly amounts from the `Indiv/business contribution` row.

The app uses the amounts only if the months add up to the row total. Excel works best. Save an older `.xls` file as `.xlsx` first. Scanned budget PDFs go through OCR (text reading from scanned pages). OCR takes a few seconds in your browser. An optional past donor list is a CSV file with a name column and one column for each year.
