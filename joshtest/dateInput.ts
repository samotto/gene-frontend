import { monthOf } from './timeline'

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const pad = (n: string) => n.padStart(2, '0')

export function dateChoices(input: string): string[] {
  const text = input.trim().toLowerCase().replace(/(\d)(?:st|nd|rd|th)\b/g, '$1')
    .replace(/[.,/\s-]+/g, ' ').trim()
  if (!text) return input.trim() ? [] : ['']
  const results = new Set<string>()
  function add(year: string, month?: string, day?: string) {
    const value = [year, month && pad(month), day && pad(day)].filter(Boolean).join('-')
    if (monthOf(value) !== undefined) results.add(value)
  }
  const parts = text.split(' ')
  const named = parts.findIndex(p => /^[a-z]{3,9}$/.test(p))
  if (named !== -1) {
    const month = months.findIndex(m => m.toLowerCase().startsWith(parts[named]))
    const numbers = parts.filter((_, i) => i !== named)
    const year = numbers.find(n => /^\d{4}$/.test(n))
    const rest = numbers.filter(n => n !== year)
    if (month >= 0 && year && rest.length <= 1 && (!rest.length || /^\d{1,2}$/.test(rest[0]))) add(year, String(month + 1), rest[0])
  } else if (/^\d{8}$/.test(text)) {
    const a = text.slice(0, 2), b = text.slice(2, 4), y = text.slice(4)
    add(y, a, b)
    add(y, b, a)
    if (!results.size) add(text.slice(0, 4), text.slice(4, 6), text.slice(6))
  } else if (/^\d{6}$/.test(text)) {
    if (+text.slice(0, 4) >= 1000) add(text.slice(0, 4), text.slice(4))
    if (!results.size) add(text.slice(2), text.slice(0, 2))
  } else if (/^\d{4}(?: \d{1,2}){0,2}$/.test(text)) {
    add(parts[0], parts[1], parts[2])
  } else if (/^\d{1,2}(?: \d{1,2})? \d{4}$/.test(text)) {
    const y = parts[parts.length - 1]
    add(y, parts[0], parts.length === 3 ? parts[1] : undefined)
    if (parts.length === 3) add(y, parts[1], parts[0])
  }
  return [...results]
}

export function parseDate(text: string): string | null {
  const choices = dateChoices(text)
  return choices.length === 1 ? choices[0] : null
}

export function dateLabel(iso: string) {
  const [year, month, day] = iso.split('-')
  return month ? months[+month - 1] + (day ? ' ' + Number(day) + ',' : '') + ' ' + year : year
}
