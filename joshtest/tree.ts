import type { Person, Event } from '../src/types/models'
import { createFamilyUtils } from '../src/utils/family'

export interface Folder {
  key: string
  label: string
  people: Person[]
  level: number
  x: number
}

export const generations = ['Grandparents', 'Parents', 'Current', 'Children', 'Grandchildren']

// Horizontal positions are in card pitches, relative to the person in focus.
// Group a crowded branch into one folder instead of pushing the focus off-center.
export function layout(people: Person[], events: Event[], focus: Person, extended: boolean) {
  const family = createFamilyUtils(people, events)
  const id = focus.id
  const folders: Folder[] = []
  const used = new Set<string>()
  function put(level: number, x: number, label: string, group: Person[]) {
    const members = group.filter(p => !used.has(p.id))
    if (!members.length) return
    members.forEach(p => used.add(p.id))
    folders.push({ key: members.length === 1 ? members[0].id : level + ':' + label + ':' + x,
      level, x, label, people: members })
  }
  function spread(level: number, group: Person[], one: string, many: string, max: number) {
    if (group.length > max) return put(level, 0, many, group)
    group.forEach((person, i) => put(level, i - (group.length - 1) / 2, one, [person]))
  }
  function branch(level: number, x: number, group: Person[], one: string, many: string) {
    put(level, x, group.length === 1 ? one : many, group)
  }

  put(2, 0, 'In focus', [focus])
  const parents = family.getParents(id)
  const spouses = family.getSpouses(id)
  const children = family.getChildren(id, undefined, true)
  const childrenInLaw = extended ? family.getSonDaughterInLaws(id) : []
  spread(1, parents, 'Parent', 'Parents', 2)
  parents.forEach((parent, i) => {
    const grandparents = family.getParents(parent.id)
    const center = parents.length === 1 ? 0 : i === 0 ? -1.07 : 1.07
    grandparents.forEach((p, j) => put(0, center + (j - (grandparents.length - 1) / 2) * .96, 'Grandparent', [p]))
  })
  branch(2, 1.12, spouses, 'Spouse', 'Spouses')
  // Leave a slot for spouses of children between children and the outer branch.
  spread(3, children, 'Child', 'Children', childrenInLaw.length ? 1 : 2)
  spread(4, family.getGrandChildren(id), 'Grandchild', 'Grandchildren', 4)
  if (extended) {
    const siblings = family.getSiblings(id)
    branch(2, -1.12, siblings, 'Sibling', 'Siblings')
    branch(2, -2.12, family.getCousins(id), 'Cousin', 'Cousins')
    branch(2, 2.12, family.getBroSisInLaws(id), 'Sibling-in-law', 'Siblings-in-law')
    branch(1, -1.73, family.getUnclesAunts(id), 'Aunt / uncle', 'Aunts & uncles')
    branch(1, 1.73, family.getParentInLaws(id), 'Parent-in-law', 'Parents-in-law')
    const nieces = family.getNephewsNieces(id)
    const blood = nieces.filter(p => siblings.some(s => s.id === p.momId || s.id === p.dadId))
    branch(3, children.length === 2 ? -1.56 : -1.12, blood, 'Niece / nephew', 'Nieces & nephews')
    branch(3, 1.12, childrenInLaw, 'Child-in-law', 'Children-in-law')
    branch(3, 2.12, nieces.filter(p => !blood.includes(p)), 'Niece / nephew', 'Nieces & nephews')
  }
  return folders
}

export function links(folders: Folder[], events: Event[]) {
  const edges: { from: Folder, to: Folder, marriage: boolean }[] = []
  const byPerson = new Map<string, Folder>()
  folders.forEach(folder => folder.people.forEach(p => byPerson.set(p.id, folder)))
  function join(from: Folder, to: Folder, marriage = false) {
    if (!edges.some(e => e.from === from && e.to === to)) edges.push({ from, to, marriage })
  }
  for (const child of folders) {
    for (const member of child.people) {
      for (const id of [member.dadId, member.momId]) {
        const parent = id && byPerson.get(id)
        if (!parent || parent.level !== child.level - 1) continue
        // A group spanning several households is a shortcut, not a shared parent.
        // When the other parent has a direct branch, use that branch instead.
        const other = byPerson.get((id === member.momId ? member.dadId : member.momId) ?? '')
        if (parent.people.length > 1 && other?.level === parent.level &&
          Math.abs(other.x - child.x) < Math.abs(parent.x - child.x)) continue
        join(parent, child)
      }
    }
  }
  for (const event of events) {
    if (event.type !== 'Marriage') continue
    const a = event.pId && byPerson.get(event.pId)
    const b = event.oId && byPerson.get(event.oId)
    // Only draw neighboring pairs; never route a line through another person.
    if (!a || !b || a === b || a.level !== b.level || Math.abs(a.x - b.x) > 1.2) continue
    if ((a.people.length > 1 || b.people.length > 1) && a.x !== 0 && b.x !== 0) continue
    if (a.x < b.x) join(a, b, true)
    else join(b, a, true)
  }
  return edges
}
