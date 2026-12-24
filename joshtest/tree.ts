import type { Person, Event } from '../src/types/models'

export interface Folder {
  person: Person
  label: string
  level: number
  x: number
  side: 'blood' | 'water' | 'focus'
}

export interface Roster {
  key: string
  title: string
  level: number
  side: 'blood' | 'water'
  /** True when everyone listed has the same relationship, so the label needn't be repeated. */
  uniform: boolean
  people: Folder[]
}

// Solo view keeps the focus person's own household as cards: grandparents to
// grandchildren, siblings, partners and co-parents. Everyone else is filed
// into a list beside the generation they belong to.
const DIRECT_BLOOD = ['', 'U', 'UU', 'D', 'DD', 'UD']
const DIRECT_MARRIAGE = ['M', 'DU']
function rosterFor(folder: Folder): [key: string, title: string, level: number] {
  const label = folder.label
  if (folder.side === 'blood') {
    if (/aunt/i.test(label)) return ['aunts', 'Aunts & uncles', -1]
    if (label === 'Cousin') return ['cousins', 'Cousins', 0]
    if (/niece/i.test(label)) return ['nieces', 'Nieces & nephews', 1]
    return folder.level < 0 ? ['earlier', 'Earlier generations', -2] : ['later', 'Later generations', 2]
  }
  if (label === 'Parent-in-law' || label === 'Stepparent') return ['parents-in-law', 'Parents-in-law', -1]
  if (label === 'Sibling-in-law') return ['siblings-in-law', 'Siblings-in-law', 0]
  if (label === 'Child-in-law' || label === 'Stepchild' || label === 'Step-grandchild') return ['children-in-law', 'Children-in-law', 1]
  return folder.level < 0 ? ['marriage-up', 'More by marriage', -2] : ['marriage-down', 'More by marriage', 2]
}

interface Path {
  level: number
  distance: number
  steps: string
}

function relation({ steps, level }: Path, blood: boolean) {
  if (!steps) return 'In focus'
  if (!blood) {
    const labels: Record<string, string> = {
      M: 'Spouse', MU: 'Parent-in-law', MD: 'Stepchild', UM: 'Stepparent',
      DM: 'Child-in-law', DU: 'Co-parent', UDM: 'Sibling-in-law', MUD: 'Sibling-in-law',
      MUDM: 'Sibling-in-law', MUDD: 'Niece / nephew', UDMD: 'Niece / nephew',
      UUDM: 'Aunt / uncle', MDD: 'Step-grandchild',
    }
    return labels[steps] ?? 'By marriage'
  }
  const up = steps.lastIndexOf('U') + 1
  const down = steps.length - up
  if (!up || !down) {
    const n = Math.abs(level)
    if (n === 1) return up ? 'Parent' : 'Child'
    const base = up ? 'grandparent' : 'grandchild'
    if (n === 2) return up ? 'Grandparent' : 'Grandchild'
    return (n === 3 ? 'Great-' : (n - 2) + '× great-') + base
  }
  if (up === 1 && down === 1) return 'Sibling'
  if (up === 1) return down === 2 ? 'Niece / nephew' : down === 3 ? 'Grandniece / nephew' : 'Relative'
  if (down === 1) return up === 2 ? 'Aunt / uncle' : up === 3 ? 'Great-aunt / uncle' : 'Relative'
  return 'Cousin'
}

// A blood path goes up to a common ancestor and then down. Going up *after*
// descending would wrongly move spouses and the other parent of a child to the left.
export function layout(people: Person[], events: Event[], focus: Person, solo = false) {
  const records = new Map(people.map(p => [p.id, p]))
  const neighbors = new Map(people.map(p => [p.id, [] as { id: string, step: string }[]]))
  const marriages: [string, string, string][] = []
  const pair = (a: string, b: string) => [a, b].sort().join('/')
  const year = (date?: string) => date?.slice(0, 4) ?? ''
  const divorced = new Map(events.filter(e => e.type === 'Divorce' && e.pId && e.oId).map(e => [pair(e.pId!, e.oId!), year(e.date)]))
  const adopted = new Set(events.filter(e => e.type === 'Adopted By' && e.pId && e.oId).map(e => e.pId + '/' + e.oId))
  const adoptees = new Set(events.filter(e => e.type === 'Adopted By' && e.pId).map(e => e.pId!))
  for (const child of people) {
    for (const parent of new Set([child.dadId, child.momId])) {
      if (!parent || !records.has(parent) || parent === child.id) continue
      neighbors.get(child.id)!.push({ id: parent, step: 'U' })
      neighbors.get(parent)!.push({ id: child.id, step: 'D' })
    }
  }
  for (const event of events) {
    const { type, pId, oId } = event
    if (type !== 'Marriage' || !pId || !oId || pId === oId || !records.has(pId) || !records.has(oId)) continue
    neighbors.get(pId)!.push({ id: oId, step: 'M' })
    neighbors.get(oId)!.push({ id: pId, step: 'M' })
    marriages.push([pId, oId, year(event.date)])
  }

  function walk(bloodOnly: boolean) {
    const paths = new Map<string, Path>()
    const queue = [{ id: focus.id, level: 0, distance: 0, steps: '' }]
    const climbing = new Set<string>()
    for (const current of queue) {
      const canClimb = bloodOnly && !current.steps.includes('D')
      // A person reached first via a shorter collateral path may also be an ancestor.
      if (paths.has(current.id) && (!canClimb || climbing.has(current.id))) continue
      if (canClimb) climbing.add(current.id)
      if (!paths.has(current.id)) paths.set(current.id, current)
      for (const { id, step } of neighbors.get(current.id) ?? []) {
        if (bloodOnly && (step === 'M' || (step === 'U' && !canClimb))) continue
        queue.push({ id, level: current.level + (step === 'U' ? -1 : step === 'D' ? 1 : 0),
          distance: current.distance + 1, steps: current.steps + step })
      }
    }
    return paths
  }
  const blood = walk(true)
  const all = walk(false)
  const folders: Folder[] = []
  const rows = new Map<number, Folder[]>()
  const rosters = new Map<string, Roster>()
  for (const [id, path] of all) {
    const route = blood.get(id) ?? path
    const folder: Folder = { person: records.get(id)!, level: route.level, x: 0,
      label: relation(route, blood.has(id)), side: id === focus.id ? 'focus' : blood.has(id) ? 'blood' : 'water' }
    if (solo && !(blood.has(id) ? DIRECT_BLOOD.includes(route.steps) : DIRECT_MARRIAGE.includes(path.steps))) {
      const [key, title, level] = rosterFor(folder)
      const roster = rosters.get(key) ?? { key, title, level, side: folder.side as 'blood' | 'water', uniform: true, people: [] }
      roster.uniform &&= !roster.people.length || roster.people[0].label === folder.label
      roster.people.push(folder)
      rosters.set(key, roster)
      continue
    }
    const row = rows.get(route.level) ?? []
    row.push(folder)
    rows.set(route.level, row)
    folders.push(folder)
  }

  // Order each wing from the center out. Keep members of the same branch
  // together, with a larger gutter before more distant relatives. Blood stays
  // left and marriage right, always; within a side a married couple sits
  // together, current partners first and former ones after.
  const mates = new Map<string, { id: string, ended: boolean }[]>()
  for (const [a, b] of marriages) {
    for (const [one, two] of [[a, b], [b, a]]) mates.set(one, [...mates.get(one) ?? [], { id: two, ended: divorced.has(pair(a, b)) }])
  }
  const exOfFocus = (f: Folder) => +divorced.has(pair(focus.id, f.person.id))
  for (const [level, row] of rows) {
    const here = new Map(row.map(f => [f.person.id, f]))
    const placed = new Set<Folder>()
    for (const side of ['blood', 'water'] as const) {
      const route = (f: Folder) => (side === 'blood' ? blood : all).get(f.person.id)!
      const wing = row.filter(f => f.side === side)
        .sort((a, b) => route(a).distance - route(b).distance || exOfFocus(a) - exOfFocus(b))
      let x = level === 0 ? 1.16 : .58
      let wasClose = true
      const place = (folder: Folder) => {
        placed.add(folder)
        folder.x = side === 'blood' ? -x : x
        x += 1
      }
      const seat = (folder: Folder) => {
        if (placed.has(folder)) return
        const path = route(folder)
        const close = side === 'blood'
          ? path.distance === Math.abs(level) || path.steps === 'UD'
          : path.steps === 'M' || path.steps === 'MD'
        if (!close && wasClose) x += .4
        wasClose = close
        place(folder)
        // Their own partners come first, then those partners' other partners.
        const queue = [folder]
        for (let current = queue.shift(); current; current = queue.shift()) {
          const partners = (mates.get(current.person.id) ?? [])
            .map(mate => ({ folder: here.get(mate.id), ended: mate.ended }))
            .filter((mate): mate is { folder: Folder, ended: boolean } => !!mate.folder && mate.folder.side === side && !placed.has(mate.folder))
            .sort((a, b) => +a.ended - +b.ended)
          for (const mate of partners) { place(mate.folder); queue.push(mate.folder) }
        }
      }
      for (const folder of wing) seat(folder)
    }
  }
  const byId = new Map(folders.map(f => [f.person.id, f]))
  const edges: { from: Folder, to: Folder, marriage: boolean, lane: number, ended: boolean, adoptive: boolean, year: string, endYear: string }[] = []
  // Give each household its own curved rail. Siblings share a rail, but
  // overlapping paths to unrelated children shouldn't read as one line.
  const households = new Map<number, Map<string, number>>()
  for (const to of folders) {
    const parents = [...new Set([to.person.dadId, to.person.momId])]
      .filter((id): id is string => !!id && byId.has(id)).sort()
    if (!parents.length) continue
    const key = parents.join('/')
    const rails = households.get(to.level) ?? new Map<string, number>()
    households.set(to.level, rails)
    if (!rails.has(key)) rails.set(key, rails.size)
    for (const id of parents) {
      const from = byId.get(id)!
      if (from.level !== to.level) edges.push({ from, to, marriage: false, lane: rails.get(key)!, ended: false, adoptive: adopted.has(to.person.id + '/' + id), year: '', endYear: '' })
    }
  }
  for (const edge of edges) {
    const count = households.get(edge.to.level)!.size
    edge.lane = count === 1 ? 0 : edge.lane / (count - 1) - .5
  }
  for (const [a, b, wed] of marriages) {
    const left = byId.get(a), right = byId.get(b)
    if (!left || !right || left.level !== right.level) continue
    const [from, to] = left.x < right.x ? [left, right] : [right, left]
    if (!edges.some(e => e.marriage && e.from === from && e.to === to)) edges.push({ from, to, marriage: true, lane: 0, ended: divorced.has(pair(a, b)), adoptive: false, year: wed, endYear: divorced.get(pair(a, b)) ?? '' })
  }
  // Lists are pinned to the screen edges, ordered from the oldest generation down.
  const lists = [...rosters.values()].sort((a, b) => a.level - b.level)
  const levels = [...rows.keys()].sort((a, b) => a - b)
  const parents = new Set(edges.filter(edge => !edge.marriage).map(edge => edge.from.person.id))
  // People with no recorded link to anyone on this tree.
  const loose = people.filter(p => !all.has(p.id))
  return { folders, edges, levels, parents, adoptees, lists, loose }
}
