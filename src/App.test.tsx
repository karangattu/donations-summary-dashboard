import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import App from './App'
import Papa from 'papaparse'

type DonationRow = Record<string, string>
const parseMeta: Papa.ParseMeta = {
  delimiter: ',',
  linebreak: '\n',
  aborted: false,
  truncated: false,
  cursor: 0
}

vi.mock('papaparse', () => ({
  default: {
    parse: vi.fn()
  }
}))

const readExcelFile = vi.hoisted(() => vi.fn())
vi.mock('read-excel-file/browser', () => ({ default: readExcelFile }))

const goTo = (page: 'overview' | 'months' | 'donors' | 'gifts' | 'past') => act(() => {
  window.location.hash = page
  window.dispatchEvent(new HashChangeEvent('hashchange'))
})
const dashboardReady = () => screen.findByRole('navigation', { name: 'Pages' })
const table = (name: RegExp) => screen.getByRole('table', { name })

describe('Donor dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.location.hash = ''
  })

  it('renders initial upload state correctly', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: /See who is giving/ })).toBeInTheDocument()
  })

  it('updates state after a successful file upload', async () => {
    render(<App />)
    const file = new File(['test'], 'test.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((_file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (config.complete) {
        config.complete({
          data: [
            { 'Contact ID': '1', 'Transaction Date': '4/1/2026', 'Transaction Amount Subtotal': '$100.00' },
            { 'Contact ID': '2', 'Transaction Date': '4/2/2026', 'Transaction Amount Subtotal': '$25.00' }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      }
    })

    fireEvent.change(input, { target: { files: [file] } })

    await waitFor(() => {
       expect(screen.getByRole('heading', { name: /\$125 raised in/ })).toBeInTheDocument()
       expect(screen.getByLabelText('Change donations')).toBeInTheDocument()
    })
  })

  it('aggregates donations from multiple monthly CSV files into one year view', async () => {
    render(<App />)
    const marchFile = new File(['march'], 'march.csv', { type: 'text/csv' })
    const aprilFile = new File(['april'], 'april.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      config.complete({
        data: file.name === 'march.csv'
          ? [
              { 'Contact ID': '1', 'Transaction Date': '3/1/2026', 'Transaction Amount Subtotal': '$100.00', 'First Name': 'A', 'Last Name': 'Donor' },
              { 'Contact ID': '2', 'Transaction Date': '3/2/2026', 'Transaction Amount Subtotal': '$25.00', 'First Name': 'B', 'Last Name': 'Donor' }
            ]
          : [
              { 'Contact ID': '1', 'Transaction Date': '4/1/2026', 'Transaction Amount Subtotal': '$50.00', 'First Name': 'A', 'Last Name': 'Donor' }
            ],
        errors: [], meta: parseMeta
      }, undefined)
    })

    fireEvent.change(input, { target: { files: [marchFile, aprilFile] } })

    await dashboardReady()
    goTo('donors')
    await waitFor(() => {
      expect(screen.getAllByText('$175.00').length).toBeGreaterThan(0)
      expect(within(screen.getByText('Total gifts').parentElement!).getByText('3')).toBeInTheDocument()
      expect(within(screen.getByText('Total donors').parentElement!).getByText('2')).toBeInTheDocument()
      expect(table(/Donors in the selected period/)).toBeInTheDocument()
    })
  })

  it('shows year-to-date months in the visible giving trend when months have no gifts', async () => {
    render(<App />)
    const marchFile = new File(['march'], 'march.csv', { type: 'text/csv' })
    const mayFile = new File(['may'], 'may.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')
    const currentYear = new Date().getFullYear()
    const currentMonth = new Date().getMonth()
    const currentMonthName = [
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
      'December'
    ][currentMonth]

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      config.complete({
        data: file.name === 'march.csv'
          ? [
              { 'Contact ID': '1', 'Transaction Date': `3/1/${currentYear}`, 'Transaction Amount Subtotal': '$100.00', 'First Name': 'A', 'Last Name': 'Donor' }
            ]
          : [
              { 'Contact ID': '2', 'Transaction Date': `${currentMonth + 1}/1/${currentYear}`, 'Transaction Amount Subtotal': '$50.00', 'First Name': 'B', 'Last Name': 'Donor' }
            ],
        errors: [], meta: parseMeta
      }, undefined)
    })

    fireEvent.change(input, { target: { files: [marchFile, mayFile] } })

    await dashboardReady()
    goTo('months')
    await waitFor(() => {
      const monthTable = table(/Giving for each month/)
      expect(within(monthTable).getByText('January')).toBeInTheDocument()
      expect(within(monthTable).getByText(currentMonthName)).toBeInTheDocument()
    })
  })

  it('supports donor exports with Donation Amount fields and ignored numbered columns', async () => {
    render(<App />)
    const donorExport = new File(['donors'], '2026_Donors___Sheet1_anonymized.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((_file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      config.complete({
        data: [
          { Donor: 'A1', 'Donation Date': '1/2/2026', 'Donation Amount': '$100.00', 'First Name': 'Ada', 'Last Name': 'One', _1: '', _82: '' },
          { Donor: 'B2', 'Donation Date': 'TBA', 'Donation Amount': '$25.00', 'First Name': 'Ben', 'Last Name': 'Two', _1: '', _82: '' },
          { Donor: 'A1', 'Donation Date': '4/7/2026', 'Donation Amount': '$50.00', 'First Name': 'Ada', 'Last Name': 'One', _1: '', _82: '' }
        ],
        errors: [], meta: parseMeta
      }, undefined)
    })

    fireEvent.change(input, { target: { files: [donorExport] } })

    await dashboardReady()
    goTo('donors')
    await waitFor(() => {
      expect(screen.getAllByText('$175.00').length).toBeGreaterThan(0)
      expect(within(screen.getByText('Total gifts').parentElement!).getByText('3')).toBeInTheDocument()
      expect(within(screen.getByText('Total donors').parentElement!).getByText('2')).toBeInTheDocument()
      expect(screen.getAllByText('Ada One').length).toBeGreaterThan(0)
    })
  })

  it('lets users filter the donor table by level and repeat donors', async () => {
    render(<App />)
    const donorExport = new File(['donors'], 'donors.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((_file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      config.complete({
        data: [
          { Donor: 'M1', 'Donation Date': '1/2/2026', 'Donation Amount': '$1,200.00', 'First Name': 'Major', 'Last Name': 'One', City: 'San Jose' },
          { Donor: 'D2', 'Donation Date': '2/2/2026', 'Donation Amount': '$300.00', 'First Name': 'Mid', 'Last Name': 'Two', City: 'Oakland' },
          { Donor: 'D3', 'Donation Date': '3/2/2026', 'Donation Amount': '$150.00', 'First Name': 'Core', 'Last Name': 'Three', City: 'Palo Alto' },
          { Donor: 'D4', 'Donation Date': '4/2/2026', 'Donation Amount': '$25.00', 'First Name': 'Entry', 'Last Name': 'Four', City: 'Campbell' },
          { Donor: 'D4', 'Donation Date': '5/2/2026', 'Donation Amount': '$25.00', 'First Name': 'Entry', 'Last Name': 'Four', City: 'Campbell' }
        ],
        errors: [], meta: parseMeta
      }, undefined)
    })

    fireEvent.change(input, { target: { files: [donorExport] } })

    await dashboardReady()
    goTo('donors')
    await waitFor(() => {
      expect(screen.getAllByText('Major One').length).toBeGreaterThan(0)
      expect(screen.getAllByText('Entry Four').length).toBeGreaterThan(0)
    })

    const majorLevel = screen.getByRole('button', { name: /Major donors/i })
    expect(majorLevel).toHaveTextContent('25% of donors')
    expect(majorLevel).toHaveTextContent('71% of dollars')

    fireEvent.click(screen.getByRole('button', { name: /Major donors/i }))

    await waitFor(() => {
      const donorTable = table(/Donors in the selected period/)
      expect(within(donorTable).getAllByText('Major One').length).toBeGreaterThan(0)
      expect(within(donorTable).queryByText('Entry Four')).not.toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Repeat donors/i }))

    await waitFor(() => {
      const donorTable = table(/Donors in the selected period/)
      expect(within(donorTable).getByText('Entry Four')).toBeInTheDocument()
      expect(within(donorTable).queryByText('Major One')).not.toBeInTheDocument()
    })
  })

  it('lets users change donor level thresholds dynamically', async () => {
    render(<App />)
    const donorExport = new File(['donors'], 'donors.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((_file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      config.complete({
        data: [
          { Donor: 'M1', 'Donation Date': '1/2/2026', 'Donation Amount': '$1,200.00', 'First Name': 'Major', 'Last Name': 'One' },
          { Donor: 'D2', 'Donation Date': '2/2/2026', 'Donation Amount': '$300.00', 'First Name': 'Mid', 'Last Name': 'Two' }
        ],
        errors: [], meta: parseMeta
      }, undefined)
    })

    fireEvent.change(input, { target: { files: [donorExport] } })

    await dashboardReady()
    goTo('donors')
    await waitFor(() => {
      expect(screen.getAllByText('Major One').length).toBeGreaterThan(0)
      expect(screen.getByLabelText('Major minimum')).toHaveValue(1000)
    })

    fireEvent.change(screen.getByLabelText('Major minimum'), { target: { value: '1500' } })
    fireEvent.click(screen.getByRole('button', { name: /Major donors/i }))

    await waitFor(() => {
      expect(screen.getByText('No donors match the current filters.')).toBeInTheDocument()
      const donorTable = table(/Donors in the selected period/)
      expect(within(donorTable).queryByText('Major One')).not.toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Mid-level/i }))

    await waitFor(() => {
      const donorTable = table(/Donors in the selected period/)
      expect(within(donorTable).getByText('Major One')).toBeInTheDocument()
      expect(within(donorTable).getByText('Mid Two')).toBeInTheDocument()
    })
  })

  it('updates dashboard data when users select a month or date range', async () => {
    render(<App />)
    const donorExport = new File(['donors'], 'timeline.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')
    const currentYear = new Date().getFullYear()

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((_file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      config.complete({
        data: [
          { Donor: 'J1', 'Donation Date': `1/5/${currentYear}`, 'Donation Amount': '$100.00', 'First Name': 'January', 'Last Name': 'Donor' },
          { Donor: 'F1', 'Donation Date': `2/10/${currentYear}`, 'Donation Amount': '$200.00', 'First Name': 'February', 'Last Name': 'Donor' },
          { Donor: 'M1', 'Donation Date': `3/5/${currentYear}`, 'Donation Amount': '$300.00', 'First Name': 'March', 'Last Name': 'Start' },
          { Donor: 'M2', 'Donation Date': `3/20/${currentYear}`, 'Donation Amount': '$400.00', 'First Name': 'March', 'Last Name': 'End' }
        ],
        errors: [], meta: parseMeta
      }, undefined)
    })

    fireEvent.change(input, { target: { files: [donorExport] } })

    await dashboardReady()
    goTo('donors')
    await waitFor(() => {
      expect(screen.getAllByText('$1,000.00').length).toBeGreaterThan(0)
      expect(screen.getAllByText('January Donor').length).toBeGreaterThan(0)
      expect(screen.getAllByText('March End').length).toBeGreaterThan(0)
    })

    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'month' } })
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: `${currentYear}-02` } })

    await waitFor(() => {
      expect(screen.getAllByText('$200.00').length).toBeGreaterThan(0)
      expect(within(screen.getByText('Total gifts').parentElement!).getByText('1')).toBeInTheDocument()
      expect(screen.getAllByText('February Donor').length).toBeGreaterThan(0)
      const donorTable = table(/Donors in the selected period/)
      expect(within(donorTable).queryByText('January Donor')).not.toBeInTheDocument()
      expect(within(donorTable).queryByText('March Start')).not.toBeInTheDocument()
    })
    // The same period applies on the Gifts page.
    goTo('gifts')
    expect(within(table(/Gifts in the selected period/)).queryByText('January Donor')).not.toBeInTheDocument()
    expect(within(table(/Gifts in the selected period/)).queryByText('March Start')).not.toBeInTheDocument()
    goTo('donors')

    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'range' } })
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: `${currentYear}-03-01` } })
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: `${currentYear}-03-10` } })

    await waitFor(() => {
      expect(screen.getAllByText('$300.00').length).toBeGreaterThan(0)
      expect(within(screen.getByText('Total gifts').parentElement!).getByText('1')).toBeInTheDocument()
      expect(screen.getAllByText('March Start').length).toBeGreaterThan(0)
      const donorTable = table(/Donors in the selected period/)
      expect(within(donorTable).queryByText('February Donor')).not.toBeInTheDocument()
      expect(within(donorTable).queryByText('March End')).not.toBeInTheDocument()
    })
    // The same period applies on the Gifts page.
    goTo('gifts')
    expect(within(table(/Gifts in the selected period/)).queryByText('February Donor')).not.toBeInTheDocument()
    expect(within(table(/Gifts in the selected period/)).queryByText('March End')).not.toBeInTheDocument()
    goTo('donors')
  })

  it('lists every gift on the Gifts page and filters by month', async () => {
    render(<App />)
    const donorExport = new File(['donors'], 'records.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')
    const currentYear = new Date().getFullYear()

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((_file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      config.complete({
        data: [
          { Donor: 'J1', 'Donation Date': `1/5/${currentYear}`, 'Donation Amount': '$100.00', 'First Name': 'January', 'Last Name': 'Donor', City: 'Austin', St: 'TX' },
          { Donor: 'F1', 'Donation Date': `2/10/${currentYear}`, 'Donation Amount': '$200.00', 'First Name': 'February', 'Last Name': 'Donor', City: 'Dallas', St: 'TX' },
          { Donor: 'M1', 'Donation Date': `3/5/${currentYear}`, 'Donation Amount': '$300.00', 'First Name': 'March', 'Last Name': 'Start', City: 'Houston', St: 'TX' },
          { Donor: 'M2', 'Donation Date': `3/20/${currentYear}`, 'Donation Amount': '$400.00', 'First Name': 'March', 'Last Name': 'End', City: 'Austin', St: 'TX' }
        ],
        errors: [], meta: parseMeta
      }, undefined)
    })

    fireEvent.change(input, { target: { files: [donorExport] } })

    await dashboardReady()
    goTo('gifts')
    await waitFor(() => {
      expect(screen.getByText('Showing 4 of 4 gifts')).toBeInTheDocument()
      const recordsTable = table(/Gifts in the selected period/)
      expect(within(recordsTable).getByText('January Donor')).toBeInTheDocument()
      expect(within(recordsTable).getByText('February Donor')).toBeInTheDocument()
      expect(within(recordsTable).getByText('March Start')).toBeInTheDocument()
      expect(within(recordsTable).getByText('March End')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'month' } })
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: `${currentYear}-03` } })

    await waitFor(() => {
      expect(screen.getByText('Showing 2 of 2 gifts')).toBeInTheDocument()
      const recordsTable = table(/Gifts in the selected period/)
      expect(within(recordsTable).getByText('March Start')).toBeInTheDocument()
      expect(within(recordsTable).getByText('March End')).toBeInTheDocument()
      expect(within(recordsTable).queryByText('January Donor')).not.toBeInTheDocument()
      expect(within(recordsTable).queryByText('February Donor')).not.toBeInTheDocument()
    })
  })

  it('copies a Google Sheets friendly monthly TSV summary', async () => {
    const writeText = vi.fn()
    Object.assign(navigator, {
      clipboard: { writeText }
    })

    render(<App />)
    const donorExport = new File(['donors'], 'donors.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')
    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth()
    const donationRows = currentMonth === 0
      ? [
          { Donor: 'D1', 'Donation Date': `1/2/${currentYear}`, 'Donation Amount': '$100.00', 'First Name': 'One', 'Last Name': 'Donor' },
          { Donor: 'D2', 'Donation Date': `1/3/${currentYear}`, 'Donation Amount': '$50.00', 'First Name': 'Two', 'Last Name': 'Donor' }
        ]
      : [
          { Donor: 'D1', 'Donation Date': `1/2/${currentYear}`, 'Donation Amount': '$100.00', 'First Name': 'One', 'Last Name': 'Donor' },
          { Donor: 'D2', 'Donation Date': `${currentMonth + 1}/3/${currentYear}`, 'Donation Amount': '$50.00', 'First Name': 'Two', 'Last Name': 'Donor' }
        ]

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((_file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      config.complete({
        data: donationRows,
        errors: [], meta: parseMeta
      }, undefined)
    })

    fireEvent.change(input, { target: { files: [donorExport] } })

    await waitFor(() => {
      expect(screen.getByText('Copy for Google Sheets')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText('Copy for Google Sheets'))

    const copiedText = writeText.mock.calls[0][0] as string
    const rows = copiedText.split('\n')
    const monthNames = [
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
      'December'
    ]
    const expectedMonths = monthNames.slice(0, currentMonth + 1).map(month => `${month} ${currentYear}`)
    const donationColumnCount = 2 + expectedMonths.length
    const currentMonthIndex = currentMonth + 2

    expect(rows[0]).toBe(['', '', ...expectedMonths].join('\t'))
    expect(rows.find(row => row.includes('Total donors this month'))?.split('\t')).toHaveLength(donationColumnCount)
    expect(rows.find(row => row.includes('Median donation amount'))?.split('\t')).toHaveLength(donationColumnCount)

    const donorRow = rows.find(row => row.includes('Total donors this month'))?.split('\t')
    const medianRow = rows.find(row => row.includes('Median donation amount'))?.split('\t')
    const under50Row = rows.find(row => row.includes('Gifts $50 and under'))?.split('\t')
    expect(donorRow?.[0]).toBe('')
    expect(medianRow?.[0]).toBe('Donations')
    expect(donorRow?.[2]).toBe(currentMonth === 0 ? "'2" : "'1")
    expect(donorRow?.[currentMonthIndex]).toBe(currentMonth === 0 ? "'2" : "'1")
    expect(medianRow?.[2]).toBe(currentMonth === 0 ? '$75.00' : '$100.00')
    expect(under50Row?.[2]).toBe(currentMonth === 0 ? "'1" : "'0")
  })

  it('makes unknown donation dates explicit in the copied monthly TSV summary', async () => {
    const writeText = vi.fn()
    Object.assign(navigator, {
      clipboard: { writeText }
    })

    render(<App />)
    const donorExport = new File(['donors'], 'donors.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')
    const currentYear = new Date().getFullYear()
    const currentMonth = new Date().getMonth()
    const monthNames = [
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
      'December'
    ]
    const expectedMonths = monthNames.slice(0, currentMonth + 1).map(month => `${month} ${currentYear}`)

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((_file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      config.complete({
        data: [
          { Donor: 'D1', 'Donation Date': `1/2/${currentYear}`, 'Donation Amount': '$100.00', 'First Name': 'One', 'Last Name': 'Donor' },
          { Donor: 'D2', 'Donation Date': 'TBA', 'Donation Amount': '$50.00', 'First Name': 'Two', 'Last Name': 'Donor' }
        ],
        errors: [], meta: parseMeta
      }, undefined)
    })

    fireEvent.change(input, { target: { files: [donorExport] } })

    await waitFor(() => {
      expect(screen.getByText('Copy for Google Sheets')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText('Copy for Google Sheets'))

    const copiedText = writeText.mock.calls[0][0] as string
    const rows = copiedText.split('\n')

    expect(rows[0]).toBe(['', '', ...expectedMonths].join('\t'))

    const donorRow = rows.find(row => row.includes('Total donors this month'))?.split('\t')
    const medianRow = rows.find(row => row.includes('Median donation amount'))?.split('\t')
    const under50Row = rows.find(row => row.includes('Gifts $50 and under'))?.split('\t')

    // Only the January in-year donation is included; the TBA/unknown date donation is excluded.
    expect(donorRow?.[2]).toBe("'1")
    expect(medianRow?.[2]).toBe('$100.00')
    expect(under50Row?.[2]).toBe("'0")
    // No Unknown Date or All columns in the new format
    expect(rows[0].split('\t')).not.toContain('Unknown Date')
    expect(rows[0].split('\t')).not.toContain('All')
  })

  it('parses and displays Notes/Interactions under the donor name', async () => {
    render(<App />)
    const file = new File(['test'], 'test.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((_file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (config.complete) {
        config.complete({
          data: [
            { 'Contact ID': '1', 'Transaction Date': '4/1/2026', 'Transaction Amount Subtotal': '$100.00', 'First Name': 'John', 'Last Name': 'Doe', 'Notes/Interactions': 'Interested in major giving' },
            { 'Contact ID': '2', 'Transaction Date': '4/2/2026', 'Transaction Amount Subtotal': '$25.00', 'First Name': 'Jane', 'Last Name': 'Smith', 'Notes/Interactions': '' }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      }
    })

    fireEvent.change(input, { target: { files: [file] } })

    await dashboardReady()
    goTo('donors')

    const donorTable = table(/Donors in the selected period/)
    expect(within(donorTable).getByText('John Doe')).toBeInTheDocument()
    expect(within(donorTable).getByText('Interested in major giving')).toBeInTheDocument()

    goTo('gifts')

    const recordsTable = table(/Gifts in the selected period/)
    expect(within(recordsTable).getByText('John Doe')).toBeInTheDocument()
    expect(within(recordsTable).getByText('Interested in major giving')).toBeInTheDocument()
  })

  const uploadInsightsData = async (rows: DonationRow[]) => {
    render(<App />)
    const file = new File(['test'], 'insights.csv', { type: 'text/csv' })
    const input = screen.getByLabelText('Choose donation files')

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((_file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return
      config.complete({ data: rows, errors: [], meta: parseMeta }, undefined)
    })

    fireEvent.change(input, { target: { files: [file] } })
    await waitFor(() => expect(screen.getByText('What stands out')).toBeInTheDocument())
    return screen.getByRole('main')
  }

  it('shows highlights on the overview', async () => {
    const currentYear = new Date().getFullYear()
    const section = await uploadInsightsData([
      { Donor: 'A', 'Donation Date': `1/5/${currentYear}`, 'Donation Amount': '$100.00', 'First Name': 'Alpha', 'Last Name': 'One' },
      { Donor: 'B', 'Donation Date': `2/5/${currentYear}`, 'Donation Amount': '$300.00', 'First Name': 'Beta', 'Last Name': 'Two' },
      { Donor: 'A', 'Donation Date': `3/5/${currentYear}`, 'Donation Amount': '$500.00', 'First Name': 'Alpha', 'Last Name': 'One' }
    ])

    expect(within(section).getByText('Peak giving month')).toBeInTheDocument()
    expect(within(section).getByText('New donors')).toBeInTheDocument()
    expect(within(section).getByText('Strongest month-over-month growth')).toBeInTheDocument()
  })

  it('counts new vs returning donors and computes month-over-month growth', async () => {
    const currentYear = new Date().getFullYear()
    const section = await uploadInsightsData([
      { Donor: 'A', 'Donation Date': `1/5/${currentYear}`, 'Donation Amount': '$100.00', 'First Name': 'Alpha', 'Last Name': 'One' },
      { Donor: 'B', 'Donation Date': `2/5/${currentYear}`, 'Donation Amount': '$300.00', 'First Name': 'Beta', 'Last Name': 'Two' },
      { Donor: 'A', 'Donation Date': `3/5/${currentYear}`, 'Donation Amount': '$500.00', 'First Name': 'Alpha', 'Last Name': 'One' }
    ])

    const newDonorsCard = within(section).getByTestId('new-donors')
    expect(within(newDonorsCard).getByText('2')).toBeInTheDocument()

    const growthCard = within(section).getByTestId('strongest-growth')
    expect(within(growthCard).getByText('+200%')).toBeInTheDocument()

    goTo('months')
    const rows = within(table(/Giving for each month/)).getAllByRole('row')
    const februaryRow = rows.find(row => within(row).queryByText('February'))
    expect(februaryRow).toBeTruthy()
    expect(within(februaryRow!).getByText('+200%')).toBeInTheDocument()
  })

  it('highlights the top donor and links to their history', async () => {
    const currentYear = new Date().getFullYear()
    const section = await uploadInsightsData([
      { Donor: 'A', 'Donation Date': `1/5/${currentYear}`, 'Donation Amount': '$600.00', 'First Name': 'Alpha', 'Last Name': 'One' },
      { Donor: 'B', 'Donation Date': `2/5/${currentYear}`, 'Donation Amount': '$100.00', 'First Name': 'Beta', 'Last Name': 'Two' }
    ])

    const topDonorCallout = within(section).getByTestId('top-donor')
    expect(within(topDonorCallout).getByText('Top donor this year')).toBeInTheDocument()
    expect(within(topDonorCallout).getByText('$600.00')).toBeInTheDocument()

    fireEvent.click(within(topDonorCallout).getByRole('button'))
    goTo('donors')
    expect(screen.getByRole('heading', { name: 'Giving history for Alpha One' })).toBeInTheDocument()
  })

  it('detects the longest consecutive-month giving streak', async () => {
    const currentYear = new Date().getFullYear()
    const section = await uploadInsightsData([
      { Donor: 'S', 'Donation Date': `1/5/${currentYear}`, 'Donation Amount': '$50.00', 'First Name': 'Steady', 'Last Name': 'Giver' },
      { Donor: 'S', 'Donation Date': `2/5/${currentYear}`, 'Donation Amount': '$50.00', 'First Name': 'Steady', 'Last Name': 'Giver' },
      { Donor: 'S', 'Donation Date': `3/5/${currentYear}`, 'Donation Amount': '$50.00', 'First Name': 'Steady', 'Last Name': 'Giver' }
    ])

    const streakCallout = within(section).getByTestId('longest-streak')
    expect(within(streakCallout).getByText('Longest giving streak')).toBeInTheDocument()
    expect(within(streakCallout).getByText('3 months')).toBeInTheDocument()

    expect(within(streakCallout).getByText(/Steady Giver/)).toBeInTheDocument()
  })

  it('flags lapsed donors who gave earlier but not in the last two months', async () => {
    const currentMonth = new Date().getMonth()
    if (currentMonth < 2) return
    const currentYear = new Date().getFullYear()
    const recentMonth = currentMonth + 1

    const section = await uploadInsightsData([
      { Donor: 'L1', 'Donation Date': `1/5/${currentYear}`, 'Donation Amount': '$50.00', 'First Name': 'Lapsed', 'Last Name': 'Donor' },
      { Donor: 'R1', 'Donation Date': `${recentMonth}/5/${currentYear}`, 'Donation Amount': '$100.00', 'First Name': 'Recent', 'Last Name': 'Donor' }
    ])

    expect(within(section).getByText('Worth a follow-up')).toBeInTheDocument()
    expect(within(section).getAllByText('Lapsed Donor').length).toBeGreaterThan(0)
  })

  it('matches current year donors with historical master list by name and email, and displays multi-year trend', async () => {
    render(<App />)
    const currentYear = new Date().getFullYear()

    const currentFile = new File(['current'], 'current.csv', { type: 'text/csv' })
    const historicalFile = new File(['historical'], 'Major donor master list skeleton.csv', { type: 'text/csv' })

    const uploadCurrentInput = screen.getAllByLabelText('Choose donation files')[0]
    const uploadHistoricalInput = screen.getAllByLabelText('Choose past donor list')[0]

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      if (file.name === 'current.csv') {
        config.complete({
          data: [
            { Donor: 'M1', 'Donation Date': `4/1/${currentYear}`, 'Donation Amount': '$15,000.00', 'First Name': 'Mickey', 'Last Name': 'Mouse', Email: 'mickey@disney.com' },
            { Donor: 'D2', 'Donation Date': `4/2/${currentYear}`, 'Donation Amount': '$500.00', 'First Name': 'Donald', 'Last Name': 'Duck', Email: 'donald@disney.com' }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      } else {
        config.complete({
          data: [
            {
              Name: 'Mickey Mouse',
              'First gift': '2025',
              '2022': '$0.00',
              '2023': '$0.00',
              '2024': '$0.00',
              '2025': '$12,912.50',
              'Notes about the donor': 'VIP Major Donor',
              Email: 'mickey@disney.com',
              City: 'San Francisco',
              Address: '4th King St',
              Phone: '555-0100'
            }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      }
    })

    fireEvent.change(uploadCurrentInput, { target: { files: [currentFile] } })
    fireEvent.change(uploadHistoricalInput, { target: { files: [historicalFile] } })

    await waitFor(() => {
      expect(screen.getByLabelText('Change past donors')).toBeInTheDocument()
    })
    goTo('past')
    expect(within(screen.getByText('Current donors matched').parentElement!).getByText('1')).toBeInTheDocument()
    expect(screen.getByText(`50% of ${currentYear} donors`)).toBeInTheDocument()
    expect(screen.getByText('Raised each year')).toBeInTheDocument()
    goTo('donors')

    const donorTable = table(/Donors in the selected period/)
    expect(within(donorTable).getByText('Mickey Mouse')).toBeInTheDocument()
    expect(within(donorTable).getByText('Upgraded (+16%)')).toBeInTheDocument()
    expect(within(donorTable).getByText(`New in ${currentYear}`)).toBeInTheDocument()
  })

  it('expands donor row to reveal full multi-year history, historical notes, and contact info', async () => {
    render(<App />)
    const currentYear = new Date().getFullYear()

    const currentFile = new File(['current'], 'current.csv', { type: 'text/csv' })
    const historicalFile = new File(['historical'], 'master.csv', { type: 'text/csv' })

    const uploadCurrentInput = screen.getAllByLabelText('Choose donation files')[0]
    const uploadHistoricalInput = screen.getAllByLabelText('Choose past donor list')[0]

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      if (file.name === 'current.csv') {
        config.complete({
          data: [
            { Donor: 'M1', 'Donation Date': `4/1/${currentYear}`, 'Donation Amount': '$15,000.00', 'First Name': 'Mickey', 'Last Name': 'Mouse', Email: 'mickey@disney.com' }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      } else {
        config.complete({
          data: [
            {
              Name: 'Mickey Mouse',
              'First gift': '2025',
              '2022': '$0.00',
              '2023': '$0.00',
              '2024': '$0.00',
              '2025': '$12,912.50',
              'Notes about the donor': 'Founding supporter',
              Email: 'mickey@disney.com',
              City: 'San Francisco',
              Address: '4th King St',
              Phone: '555-0100'
            }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      }
    })

    fireEvent.change(uploadCurrentInput, { target: { files: [currentFile] } })
    fireEvent.change(uploadHistoricalInput, { target: { files: [historicalFile] } })

    await waitFor(() => {
      expect(screen.getByLabelText('Change past donors')).toBeInTheDocument()
    })
    goTo('donors')

    const toggleButton = screen.getByRole('button', { name: 'Mickey Mouse' })
    fireEvent.click(toggleButton)

    await waitFor(() => {
      expect(screen.getByText('Giving history for Mickey Mouse')).toBeInTheDocument()
    })

    expect(screen.getAllByText(/Founding supporter/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('mickey@disney.com').length).toBeGreaterThan(0)
    expect(screen.getByText('555-0100')).toBeInTheDocument()
    expect(screen.getByText(/4th King St, San Francisco/)).toBeInTheDocument()
    expect(screen.getAllByText('$12,912.50').length).toBeGreaterThan(0)
  })

  it('allows filtering by trend and finding past donors who have not given', async () => {
    render(<App />)
    const currentYear = new Date().getFullYear()

    const currentFile = new File(['current'], 'current.csv', { type: 'text/csv' })
    const historicalFile = new File(['historical'], 'master.csv', { type: 'text/csv' })

    const uploadCurrentInput = screen.getAllByLabelText('Choose donation files')[0]
    const uploadHistoricalInput = screen.getAllByLabelText('Choose past donor list')[0]

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      if (file.name === 'current.csv') {
        config.complete({
          data: [
            { Donor: 'M1', 'Donation Date': `4/1/${currentYear}`, 'Donation Amount': '$15,000.00', 'First Name': 'Mickey', 'Last Name': 'Mouse', Email: 'mickey@disney.com' },
            { Donor: 'D2', 'Donation Date': `4/2/${currentYear}`, 'Donation Amount': '$500.00', 'First Name': 'Donald', 'Last Name': 'Duck', Email: 'donald@disney.com' }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      } else {
        config.complete({
          data: [
            {
              Name: 'Mickey Mouse',
              'First gift': '2025',
              '2025': '$12,000.00',
              Email: 'mickey@disney.com'
            },
            {
              Name: 'Goofy Dog',
              'First gift': '2023',
              '2023': '$1,000.00',
              Email: 'goofy@disney.com'
            }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      }
    })

    fireEvent.change(uploadCurrentInput, { target: { files: [currentFile] } })
    fireEvent.change(uploadHistoricalInput, { target: { files: [historicalFile] } })

    await waitFor(() => {
      expect(screen.getByLabelText('Change past donors')).toBeInTheDocument()
    })
    goTo('donors')

    fireEvent.click(screen.getByRole('button', { name: /Upgraded/i }))

    await waitFor(() => {
      const donorTable = table(/Donors in the selected period/)
      expect(within(donorTable).getByText('Mickey Mouse')).toBeInTheDocument()
      expect(within(donorTable).queryByText('Donald Duck')).not.toBeInTheDocument()
    })

    goTo('past')

    await waitFor(() => {
      expect(screen.getByText('Goofy Dog')).toBeInTheDocument()
      expect(screen.getByText(`Not given in ${currentYear}`)).toBeInTheDocument()
    })
  })

  it('uploads vertical monthly projections CSV and displays actual vs projected variances in MoM breakdown', async () => {
    render(<App />)
    const currentYear = new Date().getFullYear()

    const currentFile = new File(['current'], 'current.csv', { type: 'text/csv' })
    const projectionsFile = new File(['projections'], 'projections_2026.csv', { type: 'text/csv' })

    const uploadCurrentInput = screen.getAllByLabelText('Choose donation files')[0]
    const uploadProjectionsInput = screen.getAllByLabelText('Choose budget')[0]

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      if (file.name === 'current.csv') {
        config.complete({
          data: [
            { Donor: 'D1', 'Donation Date': `1/15/${currentYear}`, 'Donation Amount': '$15,000.00', 'First Name': 'Alice', 'Last Name': 'Smith' },
            { Donor: 'D2', 'Donation Date': `2/10/${currentYear}`, 'Donation Amount': '$8,000.00', 'First Name': 'Bob', 'Last Name': 'Jones' }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      } else {
        config.complete({
          data: [
            { Month: 'January', 'Projected Amount': '$10,000.00' },
            { Month: 'February', 'Projected Amount': '$10,000.00' }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      }
    })

    fireEvent.change(uploadCurrentInput, { target: { files: [currentFile] } })
    fireEvent.change(uploadProjectionsInput, { target: { files: [projectionsFile] } })

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '$3,000 ahead of budget through February' })).toBeInTheDocument()
      expect(screen.getByText('projections_2026.csv')).toBeInTheDocument()
    })
    goTo('months')
    expect(screen.getByRole('columnheader', { name: 'vs budget' })).toBeInTheDocument()

    // January: 15,000 vs 10,000 projected = +$5,000 (+50%)
    expect(screen.getByText('+$5,000.00 (+50%)')).toBeInTheDocument()

    // February: 8,000 vs 10,000 projected = -$2,000 (-20%)
    expect(screen.getByText('-$2,000.00 (-20%)')).toBeInTheDocument()
  })

  it('uploads horizontal format projections and allows clearing projections', async () => {
    render(<App />)
    const currentYear = new Date().getFullYear()

    const currentFile = new File(['current'], 'current.csv', { type: 'text/csv' })
    const projectionsFile = new File(['projections'], 'horizontal_budget.csv', { type: 'text/csv' })

    const uploadCurrentInput = screen.getAllByLabelText('Choose donation files')[0]
    const uploadProjectionsInput = screen.getAllByLabelText('Choose budget')[0]

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((file: File, config: Papa.ParseConfig<DonationRow>) => {
      if (!config.complete) return

      if (file.name === 'current.csv') {
        config.complete({
          data: [
            { Donor: 'D1', 'Donation Date': `1/15/${currentYear}`, 'Donation Amount': '$12,000.00', 'First Name': 'Alice', 'Last Name': 'Smith' }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      } else {
        config.complete({
          data: [
            { Jan: '$10,000', Feb: '$12,000', Mar: '$15,000', Apr: '$10,000' }
          ],
          errors: [], meta: parseMeta
        }, undefined)
      }
    })

    fireEvent.change(uploadCurrentInput, { target: { files: [currentFile] } })
    fireEvent.change(uploadProjectionsInput, { target: { files: [projectionsFile] } })

    await screen.findByText('horizontal_budget.csv')
    goTo('months')
    // Once for January and once in the total row.
    expect(screen.getAllByText('+$2,000.00 (+20%)')).toHaveLength(2)

    const clearButton = screen.getByLabelText('Remove budget file')
    fireEvent.click(clearButton)

    await waitFor(() => {
      expect(screen.queryByText('horizontal_budget.csv')).not.toBeInTheDocument()
      expect(screen.queryByText('vs budget')).not.toBeInTheDocument()
    })
  })

  it('reads individual contributions from an Excel budget and keeps them if a later upload fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<App />)
    const currentYear = new Date().getFullYear()

    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((_file: File, config: Papa.ParseConfig<DonationRow>) => {
      config.complete?.({
        data: [{ Donor: 'D1', 'Donation Date': `1/15/${currentYear}`, 'Donation Amount': '$12,000.00', 'First Name': 'Alice', 'Last Name': 'Smith' }],
        errors: [], meta: parseMeta
      }, undefined)
    })
    readExcelFile.mockResolvedValue([
      { sheet: 'Notes', data: [['Draft']] },
      { sheet: 'Budget', data: [
        [null, new Date(Date.UTC(currentYear, 0, 1)), 'Feb', 'Mar', 'Total'],
        ['4004 Contribution - Restricted Funds', 1, 1, 1, 3],
        ['4010 Indiv/business contribution', 10000, 2000, 3000, 15000],
      ] },
    ])

    const upload = (name: string) =>
      fireEvent.change(screen.getAllByLabelText(/budget$/i)[0], { target: { files: [new File(['x'], name)] } })

    fireEvent.change(screen.getAllByLabelText('Choose donation files')[0], { target: { files: [new File(['x'], 'current.csv')] } })
    upload('budget.xlsx')
    await waitFor(() => {
      expect(screen.getByText('budget.xlsx')).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: '$2,000 ahead of budget through January' })).toBeInTheDocument()
    })

    upload('old-budget.xls')
    expect(await screen.findByRole('alert')).toHaveTextContent(/save the workbook as .xlsx/)
    expect(screen.getByText('budget.xlsx')).toBeInTheDocument()
  })

  it('shows the total budget and counts months without gifts in the year-to-date budget', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 21) })
    try {
      render(<App />)
      const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
      PapaMock.mockImplementation((file: File, config: Papa.ParseConfig<DonationRow>) => {
        config.complete?.({
          data: file.name === 'current.csv'
            ? [
                { Donor: 'D1', 'Donation Date': '1/15/2026', 'Donation Amount': '$1,000.00' },
                { Donor: 'D2', 'Donation Date': '3/10/2026', 'Donation Amount': '$5,000.00' }
              ]
            : [{ Jan: '1000', Feb: '2000', Mar: '3000', Dec: '6000' }],
          errors: [], meta: parseMeta
        }, undefined)
      })

      const donations = screen.getByLabelText('Choose donation files')
      const budget = screen.getByLabelText('Choose budget')
      fireEvent.change(donations, { target: { files: [new File(['x'], 'current.csv')] } })
      fireEvent.change(budget, { target: { files: [new File(['x'], 'budget.csv')] } })

      // February had no gifts but its $2,000 still counts; December is only in the total.
      expect(await screen.findByRole('heading', { name: 'On budget through March' })).toBeInTheDocument()
      const progress = screen.getByRole('region', { name: 'Budget progress' })
      expect(progress).toHaveTextContent('Budget for Jan–Mar$6,000.00')
      expect(progress).toHaveTextContent('Total budget$12,000.0050% reached')
      // December has a budget but no gifts yet, so it is not reported as a shortfall.
      goTo('months')
      const december = within(table(/Giving for each month/)).getByRole('row', { name: /December/ })
      expect(december).toHaveTextContent('No gifts yet')
      expect(december).not.toHaveTextContent('-$6,000.00')
    } finally {
      vi.useRealTimers()
    }
  })

  const upload = async (files: Array<[label: string, name: string]>, rows: Record<string, DonationRow[]>) => {
    const PapaMock = vi.mocked(Papa.parse as unknown as (file: File, config: Papa.ParseConfig<DonationRow>) => void)
    PapaMock.mockImplementation((file: File, config: Papa.ParseConfig<DonationRow>) => {
      config.complete?.({ data: rows[file.name], errors: [], meta: parseMeta }, undefined)
    })
    render(<App />)
    for (const [label, name] of files) {
      fireEvent.change(screen.getByLabelText(label), { target: { files: [new File(['x'], name)] } })
    }
    await dashboardReady()
  }
  const gift = (donor: string, date: string, amount: string): DonationRow =>
    ({ Donor: donor, 'First Name': donor, 'Donation Date': date, 'Donation Amount': amount })

  it('says how many donors are listed and shows the rest on request', async () => {
    const year = new Date().getFullYear()
    await upload([['Choose donation files', 'gifts.csv']], {
      'gifts.csv': Array.from({ length: 60 }, (_, i) => gift(`Donor${i}`, `1/2/${year}`, '$10.00')),
    })
    goTo('donors')
    expect(screen.getByText('Showing 50 of 60 donors')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show 10 more' }))
    expect(screen.getByText('Showing 60 of 60 donors')).toBeInTheDocument()
  })

  it('reports the latest year in the files, and lets users switch years', async () => {
    const year = new Date().getFullYear()
    await upload([['Choose donation files', 'gifts.csv']], {
      'gifts.csv': [gift('Ada', `12/5/${year - 1}`, '$300.00'), gift('Ben', `3/5/${year - 2}`, '$70.00')],
    })
    expect(await screen.findByRole('heading', { name: `$300 raised in ${year - 1}` })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Year'), { target: { value: String(year - 2) } })
    expect(screen.getByRole('heading', { name: `$70 raised in ${year - 2}` })).toBeInTheDocument()
  })

  it('compares whole years for trends even when one month is selected', async () => {
    const year = new Date().getFullYear() - 1
    await upload([['Choose donation files', 'gifts.csv'], ['Choose past donor list', 'past.csv']], {
      'gifts.csv': [gift('Ada', `1/5/${year}`, '$100.00'), gift('Ada', `2/5/${year}`, '$200.00')],
      'past.csv': [{ Name: 'Ada', [String(year - 1)]: '$200.00' }],
    })
    await screen.findByLabelText('Change past donors')
    goTo('donors')
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'month' } })
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: `${year}-01` } })
    const row = within(table(/Donors in the selected period/)).getByRole('row', { name: /Ada/ })
    expect(row).toHaveTextContent('$100.00')
    expect(row).toHaveTextContent('Upgraded (+50%)')
  })

  it('does not count donors from the past donor list as new', async () => {
    const year = new Date().getFullYear()
    await upload([['Choose donation files', 'gifts.csv'], ['Choose past donor list', 'past.csv']], {
      'gifts.csv': [gift('Ada', `1/5/${year}`, '$100.00'), gift('Ben', `1/6/${year}`, '$50.00')],
      'past.csv': [{ Name: 'Ada', [String(year - 1)]: '$200.00' }, { Name: 'Cy', [String(year - 1)]: '$40.00' }],
    })
    await screen.findByLabelText('Change past donors')
    expect(within(screen.getByTestId('new-donors')).getByText('1')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '1 past donor' })).toBeInTheDocument()
  })

  it('keeps the current data and explains the problem when a file has no gifts', async () => {
    await upload([['Choose donation files', 'gifts.csv']], {
      'gifts.csv': [gift('Ada', `1/5/${new Date().getFullYear()}`, '$100.00')],
      'wrong.csv': [{ Something: 'else' }],
    })
    fireEvent.change(screen.getByLabelText('Change donations'), { target: { files: [new File(['x'], 'wrong.csv')] } })
    expect(await screen.findByRole('alert')).toHaveTextContent(/No gifts found/)
    expect(screen.getByText('gifts.csv')).toBeInTheDocument()
  })
})
