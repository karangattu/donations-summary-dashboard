# Donor dashboard

Donor dashboard totals your donation files. It compares giving with budget. Budget means the amount you plan to raise each month. You add donation CSV files, a budget file, and an optional past donor list. The app reads every file in your browser. It sends no file to a server.

![Overview page with made up data](docs/screenshots/overview.png)

![By month page with made up data](docs/screenshots/by-month.png)

The names and amounts in the screenshots are made up.

## Files you add

Add one or more donation CSV files. Each row needs a gift date and a gift amount. Add a budget as a PDF, an Excel file, or a CSV file. A budget CSV file has months in rows or in columns. Month names, short names, and numbers from 1 to 12 all work. For a budget PDF or Excel file, the app reads the monthly amounts from the `Indiv/business contribution` row.

The app uses the amounts only if the months add up to the row total. Excel works best. Save an older `.xls` file as `.xlsx` first. Scanned budget PDFs go through OCR (text reading from scanned pages). OCR takes a few seconds in your browser. An optional past donor list is a CSV file with a name column and one column for each year.
