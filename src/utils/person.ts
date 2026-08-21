import type { Person } from '../types/models'

function normalizeNamePart(value?: string): string {
  return value?.trim() ?? ''
}

export function formatPersonListName(person: Person): string {
  const last = normalizeNamePart(person.last_name)
  const first = normalizeNamePart(person.first_name)
  const middle = normalizeNamePart(person.middle_name)
  const nickname = normalizeNamePart(person.nickname)
  const givenNames = [first, middle].filter(Boolean).join(' ')
  const baseName = [last, givenNames].filter(Boolean).join(', ')
  const nicknamePart = nickname ? ` \"${nickname}\"` : ''

  return `${baseName}${nicknamePart}`.trim() || '(Unnamed Person)'
}

export function comparePeopleByListName(left: Person, right: Person): number {
  const collator = new Intl.Collator(undefined, { sensitivity: 'base' })
  const leftParts = [left.last_name, left.first_name, left.middle_name].map(normalizeNamePart)
  const rightParts = [right.last_name, right.first_name, right.middle_name].map(normalizeNamePart)

  for (let index = 0; index < leftParts.length; index += 1) {
    const result = collator.compare(leftParts[index], rightParts[index])
    if (result !== 0) {
      return result
    }
  }

  return collator.compare(normalizeNamePart(left.nickname), normalizeNamePart(right.nickname))
}
