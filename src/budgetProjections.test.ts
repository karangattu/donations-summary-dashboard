import { describe, it, expect } from 'vitest'
import { findIndividualContributions, projectionsFromPage, wordsToGrid, type PageWord } from './budgetProjections'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const amounts = ['1,000', '2,000', '3,000', '0', '5,000', '6,000', '7,000', '8,000', '9,000', '10,000', '11,000', '12,000']
const expected = Object.fromEntries(amounts.map((a, i) => [i, Number(a.replace(',', ''))]))

const budget = (row = amounts, total = '74,000') => [
  ['Example Org'],
  ['v.12.15.25', ...months, 'Total'],
  ['DONATED REVENUE'],
  ['4004 Contribution - Restricted Funds', ...months.map(() => '50'), '600'],
  ['4010 Indiv/business contribution', ...row, total],
  ['4020 Corporate contributions', ...months.map(() => '70'), '840'],
  ['Total 4000 Contributions', ...months.map(() => '99'), '1,188'],
]

// Lays the grid out like the printed budget: centered headings, right-aligned amounts.
const toWords = (grid: string[][]): PageWord[] =>
  grid.flatMap((row, r) => row.flatMap((cell, c): PageWord[] => {
    if (!cell) return []
    const y = { y0: r * 20, y1: r * 20 + 10 }
    if (c === 0) {
      let x = 0
      return cell.split(' ').map(text => {
        const word = { text, x0: x, x1: x + text.length * 5, ...y }
        x = word.x1 + 4
        return word
      })
    }
    const right = 240 + c * 50
    const x1 = months.includes(cell) || cell === 'Total' ? right - 15 : right
    return [{ text: cell, x0: x1 - cell.length * 5, x1, ...y }]
  }))

describe('findIndividualContributions', () => {
  it('uses only the individual/business row', () => {
    expect(findIndividualContributions(budget())).toEqual({ projections: expected, total: 74000 })
  })

  it('maps by month heading for fiscal years that do not start in January', () => {
    const fiscal = [...months.slice(6), ...months.slice(0, 6)]
    const result = findIndividualContributions([['', ...fiscal], ['Individual contributions', ...fiscal.map((_, i) => String(i))]])
    expect(result?.projections[6]).toBe(0)
    expect(result?.projections[0]).toBe(6)
  })

  it('returns null when the row is missing', () => {
    expect(findIndividualContributions(budget().filter(r => !r[0].includes('Indiv')))).toBeNull()
  })

  it('rejects an unreadable amount instead of skipping the month', () => {
    expect(() => findIndividualContributions(budget(['1,0O0', ...amounts.slice(1)]))).toThrow(/jan amount/)
  })
})

describe('projectionsFromPage', () => {
  it('rebuilds the table from word positions', () => {
    expect(projectionsFromPage(toWords(budget()), true)).toEqual(expected)
  })

  it('keeps later months in their own column when a cell is blank', () => {
    const grid = wordsToGrid(toWords(budget(['1,000', '', ...amounts.slice(2)])))
    expect(grid[4].slice(1, 4)).toEqual(['1,000', '', '3,000'])
  })

  it('rejects months that do not add up to the total', () => {
    expect(() => projectionsFromPage(toWords(budget(['7,000', ...amounts.slice(1)])), true)).toThrow(/could not be confirmed/)
  })

  it('requires a total only when the amounts came from OCR', () => {
    expect(() => projectionsFromPage(toWords(budget(amounts, '')), true)).toThrow(/could not be confirmed/)
    expect(projectionsFromPage(toWords(budget(amounts, '')), false)).toEqual(expected)
  })
})
