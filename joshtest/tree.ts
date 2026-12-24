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
  order: number
  /** True when everyone listed has the same relationship, so the label needn't be repeated. */
  uniform: boolean
  people: Folder[]
}

// Solo view keeps the focus person's own household as cards: grandparents to
// grandchildren, siblings, partners and co-parents. The next ring out (aunts,
// uncles, first cousins, nieces, nephews and the nearest in-laws) is listed
// beside the tree. Anyone further away is left to the full tree.
const DIRECT_BLOOD = ['', 'U', 'UU', 'D', 'DD', 'UD']
const DIRECT_MARRIAGE = ['M', 'DU']
const ROSTERS: Record<string, [title: string, order: number]> = {
  aunts: ['Aunts & uncles', 1], 'parents-in-law': ['Parents-in-law', 2], cousins: ['Cousins', 3],
  'siblings-in-law': ['Siblings-in-law', 4], nieces: ['Nieces & nephews', 5], 'children-in-law': ['Children-in-law', 6],
}
const BY_MARRIAGE: Record<string, string> = { MU: 'parents-in-law', UM: 'parents-in-law', UUDM: 'aunts', MUD: 'siblings-in-law', UDM: 'siblings-in-law',
  MUDM: 'siblings-in-law', MUDD: 'nieces', UDMD: 'nieces', DM: 'children-in-law', MD: 'children-in-law' }
function rosterFor(steps: string, blood: boolean): string | null {
  if (!blood) return BY_MARRIAGE[steps] ?? null
  const up = steps.lastIndexOf('U') + 1, down = steps.length - up
  return up === 2 && down === 1 ? 'aunts' : up === 2 && down === 2 ? 'cousins' : up === 1 && down === 2 ? 'nieces' : null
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
  let hidden = 0
  for (const [id, path] of all) {
    const route = blood.get(id) ?? path
    const folder: Folder = { person: records.get(id)!, level: route.level, x: 0,
      label: relation(route, blood.has(id)), side: id === focus.id ? 'focus' : blood.has(id) ? 'blood' : 'water' }
    if (solo && !(blood.has(id) ? DIRECT_BLOOD.includes(route.steps) : DIRECT_MARRIAGE.includes(path.steps))) {
      const key = rosterFor(route.steps, blood.has(id))
      if (!key) { hidden++; continue }
      const roster = rosters.get(key) ?? { key, title: ROSTERS[key][0], order: ROSTERS[key][1], uniform: true, people: [] }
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

  // Order each wing from the center out. Blood stays left and marriage right,
  // always; within a side a married couple sits together, current partners
  // first and former ones after. Space between neighbours shows how close they
  // are: siblings touch, other blood relatives get a small gap, and families
  // with no blood between them get a wide one.
  const mates = new Map<string, { id: string, ended: boolean }[]>()
  for (const [a, b] of marriages) {
    for (const [one, two] of [[a, b], [b, a]]) mates.set(one, [...mates.get(one) ?? [], { id: two, ended: divorced.has(pair(a, b)) }])
  }
  const lineage = new Map<string, Set<string>>()
  const line = (id: string): Set<string> => {
    let known = lineage.get(id)
    if (known) return known
    known = new Set([id])
    lineage.set(id, known)
    const person = records.get(id)
    for (const parent of [person?.dadId, person?.momId]) if (parent && records.has(parent)) for (const ancestor of line(parent)) known.add(ancestor)
    return known
  }
  const sharesParent = (a: Person, b: Person) => (!!a.dadId && a.dadId === b.dadId) || (!!a.momId && a.momId === b.momId)
  const kin = (a: Person, b: Person) => { const mine = line(a.id); for (const id of line(b.id)) if (mine.has(id)) return true; return false }
  // Two people who each married the same person (a spouse and a former spouse) belong to one household.
  const sharesPartner = (a: Person, b: Person) => (mates.get(a.id) ?? []).some(one => (mates.get(b.id) ?? []).some(two => one.id === two.id))
  const gapAfter = (group: Folder[], next: Folder) => !group.length || group.some(g => sharesParent(g.person, next.person) || sharesPartner(g.person, next.person)) ? 0
    : group.some(g => kin(g.person, next.person)) ? .35 : .85
  const exOfFocus = (f: Folder) => +divorced.has(pair(focus.id, f.person.id))
  // Rows are seated from the selected person's row outward, so each row can line up with
  // the one before it: children sit under their parents and parents over their children.
  // A row only drifts from that when the seats are already taken (or the blood-left,
  // marriage-right rule says otherwise).
  const seated = new Map<string, Folder>()
  const order = [...rows.keys()].sort((p, q) => Math.abs(p) - Math.abs(q) || p - q)
  for (const level of order) {
    const row = rows.get(level)!
    const here = new Map(row.map(f => [f.person.id, f]))
    const placed = new Set<Folder>()
    for (const side of ['blood', 'water'] as const) {
      const route = (f: Folder) => (side === 'blood' ? blood : all).get(f.person.id)!
      // Where this person's parents (rows below the centre) or children (rows above it) already sit, on this side.
      const anchors = (f: Folder) => {
        const ids = level > 0 ? [f.person.dadId, f.person.momId]
          : level < 0 ? people.filter(p => p.dadId === f.person.id || p.momId === f.person.id).map(p => p.id) : []
        return ids.map(id => id && seated.get(id)).filter((s): s is Folder => !!s && Math.abs(s.level - level) === 1 && (s.side === side || s.side === 'focus'))
      }
      const own = new Map<Folder, number>()
      for (const f of row) {
        const list = f.side === side ? anchors(f) : []
        if (list.length) own.set(f, list.reduce((sum, s) => sum + Math.abs(s.x), 0) / list.length)
      }
      // Someone with nobody to line up with stays beside a brother or sister who has.
      const aim = (f: Folder) => own.get(f) ?? row.map(s => s.side === side && sharesParent(s.person, f.person) ? own.get(s) : undefined).find(v => v !== undefined)
      const wing = row.filter(f => f.side === side)
        .sort((a, b) => (aim(a) ?? Infinity) - (aim(b) ?? Infinity) || route(a).distance - route(b).distance || exOfFocus(a) - exOfFocus(b))
      let x = level === 0 ? 1.16 : .58
      let group: Folder[] = []
      const place = (folder: Folder) => {
        placed.add(folder)
        folder.x = side === 'blood' ? -x : x
        x += 1
      }
      const partnersOf = (folder: Folder) => (mates.get(folder.person.id) ?? [])
        .map(mate => ({ folder: here.get(mate.id), ended: mate.ended }))
        .filter((mate): mate is { folder: Folder, ended: boolean } => !!mate.folder && mate.folder.side === side && !placed.has(mate.folder))
        .sort((a, b) => +a.ended - +b.ended)
      let run: number | undefined
      const seat = (folder: Folder) => {
        if (placed.has(folder)) return
        x += gapAfter(group, folder)
        // The first of a set of brothers and sisters starts far enough out that the set is centred on its anchor.
        const target = aim(folder)
        if (target !== undefined && target !== run) {
          const set = new Set<Folder>()
          for (const f of wing) if (!placed.has(f) && aim(f) === target) { set.add(f); for (const mate of partnersOf(f)) set.add(mate.folder) }
          x = Math.max(x, target - (set.size - 1) / 2)
        }
        run = target
        group = [folder]
        place(folder)
        // Their own partners come first, then those partners' other partners.
        const queue = [folder]
        for (let current = queue.shift(); current; current = queue.shift()) {
          for (const mate of partnersOf(current)) { place(mate.folder); queue.push(mate.folder); group.push(mate.folder) }
        }
      }
      for (const folder of wing) seat(folder)
    }
    for (const f of row) seated.set(f.person.id, f)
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
  // Long marriage lines run under a row of cards. Where two of them would cover the same
  // stretch they are stacked on separate tracks, nearest-first, so each can be followed.
  const tracks = new Map<number, number>()
  const long = edges.filter(e => e.marriage && e.to.x - e.from.x >= 1.4).sort((a, b) => a.from.x - b.from.x || a.to.x - b.to.x)
  const ends = new Map<number, number[]>()
  for (const edge of long) {
    const used = ends.get(edge.from.level) ?? []
    ends.set(edge.from.level, used)
    let track = used.findIndex(end => end < edge.from.x)
    if (track < 0) track = used.length
    used[track] = edge.to.x
    edge.lane = track
    tracks.set(edge.from.level, used.length)
  }
  // Lists are pinned to the screen edges, ordered from the oldest generation down.
  const lists = [...rosters.values()].sort((a, b) => a.order - b.order)
  const levels = [...rows.keys()].sort((a, b) => a - b)
  const parents = new Set(edges.filter(edge => !edge.marriage).map(edge => edge.from.person.id))
  // People with no recorded link to anyone on this tree.
  const loose = people.filter(p => !all.has(p.id))
  return { folders, edges, levels, parents, adoptees, lists, loose, hidden, tracks }
}
