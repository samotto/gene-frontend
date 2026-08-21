import type { Event, Person } from '../types/models'

function dedupePeople(input: Person[]): Person[] {
  const map = new Map<string, Person>()
  input.forEach((person) => {
    map.set(person.id, person)
  })
  return Array.from(map.values())
}

function peopleByIds(persons: Person[], ids: Array<string | undefined>): Person[] {
  const idSet = new Set(ids.filter((id): id is string => Boolean(id)))
  return dedupePeople(persons.filter((person) => idSet.has(person.id)))
}

export function createFamilyUtils(persons: Person[], events: Event[]) {
  const getPerson = (aPersonId: string): Person | undefined => {
    return persons.find((person) => person.id === aPersonId)
  }

  const getParents = (aPersonId: string, _day?: string): Person[] => {
    const selected = getPerson(aPersonId)
    if (!selected) {
      return []
    }
    return peopleByIds(persons, [selected.dadId, selected.momId])
  }

  const getChildren = (aPersonId: string, _day?: string, includeStepChildren = false): Person[] => {
    const children = dedupePeople(
      persons.filter((person) => person.dadId === aPersonId || person.momId === aPersonId),
    )

    if (!includeStepChildren) {
      return children
    }

    return dedupePeople([...children, ...getStepChildren(aPersonId, _day)])
  }

  const getGrandChildren = (aPersonId: string, _day?: string): Person[] => {
    const children = getChildren(aPersonId, _day, true)
    const childIds = new Set(children.map((person) => person.id))
    return dedupePeople(
      persons.filter((person) => childIds.has(person.dadId ?? '') || childIds.has(person.momId ?? '')),
    )
  }

  const getGrandParents = (aPersonId: string, day?: string): Person[] => {
    const parents = getParents(aPersonId, day)
    const grandParentIds = parents.flatMap((parent) => [parent.dadId, parent.momId])
    return peopleByIds(persons, grandParentIds)
  }

  const getSiblings = (aPersonId: string, day?: string): Person[] => {
    const selected = getPerson(aPersonId)
    if (!selected) {
      return []
    }
    const parentIds = new Set([selected.dadId, selected.momId].filter((id): id is string => Boolean(id)))
    if (parentIds.size === 0) {
      return []
    }
    return dedupePeople(
      persons.filter((person) => {
        if (person.id === aPersonId) {
          return false
        }
        return parentIds.has(person.dadId ?? '') || parentIds.has(person.momId ?? '')
      }),
    )
  }

  const getUnclesAunts = (aPersonId: string, day?: string): Person[] => {
    const parents = getParents(aPersonId, day)
    const siblingsOfParents = parents.flatMap((parent) => getSiblings(parent.id, day))
    const spousesOfSiblingsOfParents = siblingsOfParents.flatMap((sibling) => getSpouses(sibling.id, day))
    return dedupePeople([...siblingsOfParents, ...spousesOfSiblingsOfParents])
  }

  const getSpouses = (aPersonId: string, _day?: string): Person[] => {
    const spouseIds = events
      .filter((event) => event.type === 'Marriage' && (event.pId === aPersonId || event.oId === aPersonId))
      .map((event) => (event.pId === aPersonId ? event.oId : event.pId))
      .filter((id): id is string => Boolean(id) && id !== aPersonId)

    return peopleByIds(persons, spouseIds)
  }

  const getNephewsNieces = (aPersonId: string, day?: string): Person[] => {
    const siblings = getSiblings(aPersonId, day)
    const broSisInLaws = getBroSisInLaws(aPersonId, day)
    const relevantParents = dedupePeople([...siblings, ...broSisInLaws])
    const parentIds = new Set(relevantParents.map((person) => person.id))
    const childrenOfRelevantParents = persons.filter(
      (person) => parentIds.has(person.dadId ?? '') || parentIds.has(person.momId ?? ''),
    )
    const ownChildrenIds = new Set(getChildren(aPersonId, day, true).map((person) => person.id))
    return dedupePeople(childrenOfRelevantParents.filter((person) => !ownChildrenIds.has(person.id)))
  }

  const getCousins = (aPersonId: string, day?: string): Person[] => {
    const unclesAunts = getUnclesAunts(aPersonId, day)
    const parentIds = new Set(unclesAunts.map((person) => person.id))
    return dedupePeople(
      persons.filter((person) => parentIds.has(person.dadId ?? '') || parentIds.has(person.momId ?? '')),
    )
  }

  const getStepChildren = (aPersonId: string, day?: string): Person[] => {
    const spouses = getSpouses(aPersonId, day)
    const spouseIds = new Set(spouses.map((person) => person.id))
    return dedupePeople(
      persons.filter((person) => {
        const hasSpouseAsParent = spouseIds.has(person.dadId ?? '') || spouseIds.has(person.momId ?? '')
        if (!hasSpouseAsParent) {
          return false
        }
        return person.dadId !== aPersonId && person.momId !== aPersonId
      }),
    )
  }

  const getParentInLaws = (aPersonId: string, day?: string): Person[] => {
    const spouses = getSpouses(aPersonId, day)
    const inLawIds = spouses.flatMap((spouse) => [spouse.dadId, spouse.momId])
    return peopleByIds(persons, inLawIds)
  }

  const getBroSisInLaws = (aPersonId: string, day?: string): Person[] => {
    const siblings = getSiblings(aPersonId, day)
    const siblingsSpouses = siblings.flatMap((sibling) => getSpouses(sibling.id, day))
    const spouses = getSpouses(aPersonId, day)
    const siblingsOfSpouses = spouses.flatMap((spouse) => getSiblings(spouse.id, day))
    const spousesOfSiblingsOfSpouses = siblingsOfSpouses.flatMap((sibling) => getSpouses(sibling.id, day))
    return dedupePeople(
      [...siblingsSpouses, ...siblingsOfSpouses, ...spousesOfSiblingsOfSpouses].filter(
        (person) => person.id !== aPersonId,
      ),
    )
  }

  const getSonDaughterInLaws = (aPersonId: string, day?: string): Person[] => {
    const children = getChildren(aPersonId, day, true)
    const childrenSpouses = children.flatMap((child) => getSpouses(child.id, day))
    return dedupePeople(childrenSpouses)
  }

  return {
    getPerson,
    getParents,
    getChildren,
    getGrandChildren,
    getGrandParents,
    getUnclesAunts,
    getSpouses,
    getNephewsNieces,
    getCousins,
    getStepChildren,
    getParentInLaws,
    getBroSisInLaws,
    getSonDaughterInLaws,
    getSiblings,
  }
}
