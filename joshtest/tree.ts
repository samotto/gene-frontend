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

export interface Path {
  level: number
  distance: number
  steps: string
}

export function relation({ steps, level }: Path, blood: boolean) {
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

  // Seating. The selected person is the centre; their father's family spreads to the
  // left and their mother's to the right. Brothers and sisters sit just left of them and
  // partners just right, with a partner's own family beyond. Every other row lines up
  // with the row nearer the centre: children under their parents, parents over their
  // children. A married couple sits together, current partners before former ones.
  // Space between neighbours shows how close they are: siblings and couples touch,
  // other blood relatives get a small gap, unrelated families a wide one.
  const mates = new Map<string, { id: string, ended: boolean }[]>()
  for (const [a, b] of marriages) {
    for (const [one, two] of [[a, b], [b, a]]) mates.set(one, [...mates.get(one) ?? [], { id: two, ended: divorced.has(pair(a, b)) }])
  }
  // Two people with a child together sit together too, married or not.
  for (const child of people) {
    const a = child.dadId, b = child.momId
    if (!a || !b || a === b || !records.has(a) || !records.has(b) || (mates.get(a) ?? []).some(mate => mate.id === b)) continue
    for (const [one, two] of [[a, b], [b, a]]) mates.set(one, [...mates.get(one) ?? [], { id: two, ended: false }])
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
  const married = (a: Person, b: Person) => (mates.get(a.id) ?? []).some(mate => mate.id === b.id)
  const close = (a: Person, b: Person) => sharesParent(a, b) || sharesPartner(a, b) || married(a, b)
  const gapBetween = (before: Folder[], after: Folder[]) => before.some(a => after.some(b => close(a.person, b.person))) ? 0
    : before.some(a => after.some(b => kin(a.person, b.person))) ? .35 : .85

  // Which part of the family each person belongs to, as a position from left to right:
  // -2 father's side, -1 brothers and sisters, 0 the selected person and their descendants,
  // 1 partners and their families, 2 mother's side. People who married in take the part
  // of whoever they are attached to.
  const part = new Map<string, number>()
  const fathers = focus.dadId && records.has(focus.dadId) ? line(focus.dadId) : new Set<string>()
  const mothers = focus.momId && records.has(focus.momId) ? line(focus.momId) : new Set<string>()
  const shares = (mine: Set<string>, theirs: Set<string>) => { for (const id of theirs) if (mine.has(id)) return true; return false }
  for (const id of blood.keys()) {
    const theirs = line(id)
    const viaDad = shares(fathers, theirs), viaMom = shares(mothers, theirs)
    part.set(id, id === focus.id || theirs.has(focus.id) ? 0 : viaDad && viaMom ? -1 : viaDad ? -2 : viaMom ? 2 : -1)
  }
  // The parents themselves always take their own sides, even when the two families are related.
  if (focus.dadId && part.has(focus.dadId)) part.set(focus.dadId, -2)
  if (focus.momId && part.has(focus.momId) && focus.momId !== focus.dadId) part.set(focus.momId, 2)
  for (const [id, path] of [...all].sort((p, q) => p[1].distance - q[1].distance)) {
    if (part.has(id)) continue
    const via = (neighbors.get(id) ?? []).map(n => n.id).filter(n => part.has(n) && all.get(n)!.distance < path.distance)
      .sort((p, q) => all.get(p)!.distance - all.get(q)!.distance)[0]
    const from = via === undefined ? 1 : part.get(via)!
    part.set(id, via === focus.id || (from === 0 && path.steps.startsWith('M')) ? 1 : from)
  }
  const partOf = (f: Folder) => part.get(f.person.id) ?? 1
  const exOfFocus = (f: Folder) => +divorced.has(pair(focus.id, f.person.id))

  const seated = new Map<string, Folder>()
  const order = [...rows.keys()].sort((p, q) => Math.abs(p) - Math.abs(q) || p - q)
  for (const level of order) {
    const row = rows.get(level)!
    const here = new Map(row.map(f => [f.person.id, f]))
    // Where this person's parents (rows below the centre) or children (rows above it) already sit.
    const own = new Map<Folder, number>()
    for (const f of row) {
      if (f.side === 'focus') { own.set(f, 0); continue }
      const ids = level > 0 ? [f.person.dadId, f.person.momId]
        : level < 0 ? people.filter(p => p.dadId === f.person.id || p.momId === f.person.id).map(p => p.id) : []
      const list = ids.map(id => id && seated.get(id)).filter((s): s is Folder => !!s && Math.abs(s.level - level) === 1)
      if (list.length) own.set(f, list.reduce((sum, s) => sum + s.x, 0) / list.length)
    }
    // Someone with nobody to line up with stays beside a brother or sister who has.
    const aim = (f: Folder) => own.get(f) ?? (level === 0 ? undefined : row.map(s => sharesParent(s.person, f.person) ? own.get(s) : undefined).find(v => v !== undefined))
    const distance = (f: Folder) => (blood.get(f.person.id) ?? all.get(f.person.id)!).distance
    // Left to right: by where they line up, then by part of the family, nearest the centre innermost.
    const key = (f: Folder) => level === 0 ? partOf(f) * 1e3 : aim(f) ?? Math.sign(partOf(f) || 1) * 1e6
    const inward = (f: Folder) => (partOf(f) < 0 ? -1 : 1) * (distance(f) + exOfFocus(f) / 2)
    const sorted = [...row].sort((a, b) => key(a) - key(b) || partOf(a) - partOf(b) || inward(a) - inward(b))
    // Each couple or household is built around its member nearest the selected person.
    const nearest = [...row].sort((a, b) => +(a.side === 'water') - +(b.side === 'water') || distance(a) - distance(b))
    // Couples are kept together: a partner sits on the outer side, unless they belong further in.
    const seats: Folder[] = [], groupOf = new Map<Folder, number>(), taken = new Set<Folder>()
    let groups = 0
    const partners = (f: Folder) => (mates.get(f.person.id) ?? [])
      .map(mate => ({ folder: here.get(mate.id), ended: mate.ended }))
      .filter((mate): mate is { folder: Folder, ended: boolean } => !!mate.folder && !taken.has(mate.folder) && mate.folder.side !== 'focus')
      .sort((a, b) => +a.ended - +b.ended)
    const gather = (f: Folder, group: number): Folder[] => {
      taken.add(f)
      groupOf.set(f, group)
      const before: Folder[] = [], after: Folder[] = []
      for (const mate of partners(f)) {
        if (taken.has(mate.folder)) continue
        const outerLeft = partOf(mate.folder) !== partOf(f) ? partOf(mate.folder) < partOf(f) : partOf(f) < 0
        const set = gather(mate.folder, group)
        if (outerLeft) before.unshift(...set); else after.push(...set)
      }
      return [...before, f, ...after]
    }
    const households = new Map<Folder, Folder[]>()
    for (const f of nearest) if (!taken.has(f)) households.set(f, gather(f, groups++))
    for (const f of sorted) if (households.has(f)) seats.push(...households.get(f)!)
    // Room each card needs from the one before it.
    const room = seats.map((f, i) => {
      if (!i) return 0
      const prev = seats[i - 1]
      const wide = f.side === 'focus' || prev.side === 'focus' ? .16 : 0
      if (groupOf.get(prev) === groupOf.get(f)) return 1 + wide
      return 1 + wide + gapBetween(seats.filter(g => groupOf.get(g) === groupOf.get(prev)), seats.filter(g => groupOf.get(g) === groupOf.get(f)))
    })
    // Brothers and sisters (with their partners) line up as one set, centred on where
    // they belong: under their parents, or over their children.
    const lead = new Map<number, Folder>()
    for (const f of households.keys()) lead.set(groupOf.get(f)!, f)
    const want: (number | undefined)[] = seats.map(() => undefined)
    for (let start = 0; start < seats.length;) {
      const target = aim(lead.get(groupOf.get(seats[start])!)!)
      let end = start
      while (end + 1 < seats.length && (groupOf.get(seats[end + 1]) === groupOf.get(seats[end])
        || (target !== undefined && aim(lead.get(groupOf.get(seats[end + 1])!)!) === target))) end++
      if (target !== undefined) {
        // Offsets follow the room each card needs, so nobody is squeezed.
        const offset: number[] = []
        for (let i = start; i <= end; i++) offset[i] = i === start ? 0 : offset[i - 1] + room[i]
        const agree: number[] = []
        for (let i = start; i <= end; i++) if (Math.abs((own.get(seats[i]) ?? Infinity) - target) < 1.5) agree.push(i)
        if (!agree.length) agree.push(start)
        const middle = agree.reduce((sum, i) => sum + offset[i], 0) / agree.length
        for (let i = start; i <= end; i++) want[i] = target + offset[i] - middle
      }
      start = end + 1
    }
    // The selected person's own line is seated first, exactly where it lines up: their
    // children under them, their parents over them. Everyone else in the row then takes
    // the nearest free seat working outward, so a crowded branch never shoves the direct
    // line aside.
    const direct = (f: Folder) => f.side === 'focus' || (level > 0 ? lineage.get(f.person.id)?.has(focus.id) ?? line(f.person.id).has(focus.id) : line(focus.id).has(f.person.id))
    const known = seats.map((_, i) => i).filter(i => want[i] !== undefined)
    let core = known.filter(i => direct(seats[i]))
    if (!core.length && known.length) core = [known.reduce((best, i) => Math.abs(want[i]!) < Math.abs(want[best]!) ? i : best)]
    const first = core.length ? Math.min(...core) : 0, last = core.length ? Math.max(...core) : 0
    const xs: number[] = []
    xs[first] = want[first] ?? 0
    for (let i = first + 1; i <= last; i++) xs[i] = Math.max(want[i] ?? -Infinity, xs[i - 1] + room[i])
    // Each side beyond them settles halfway between "as far in as it can go" and "as far
    // out as it gets pushed", but never closer than the cards in between allow.
    const settle = (from: number, to: number, step: 1 | -1) => {
      const ids: number[] = []
      for (let i = from; step > 0 ? i <= to : i >= to; i += step) ids.push(i)
      if (!ids.length) return
      const gap = (n: number) => step > 0 ? room[ids[n]] : room[ids[n - 1]]
      const aimAt = (n: number) => want[ids[n]] === undefined ? undefined : step * want[ids[n]]!
      const edge = step * xs[from - step]
      const packed: number[] = [], near: number[] = [], far: number[] = []
      ids.forEach((_, n) => { packed[n] = (n ? packed[n - 1] : edge) + (n ? gap(n) : step > 0 ? room[ids[0]] : room[from + 1]) })
      ids.forEach((_, n) => { near[n] = Math.max(aimAt(n) ?? -Infinity, n ? near[n - 1] + gap(n) : -Infinity) })
      for (let n = ids.length - 1; n >= 0; n--) far[n] = Math.min(aimAt(n) ?? Infinity, n < ids.length - 1 ? far[n + 1] - gap(n + 1) : Infinity)
      ids.forEach((i, n) => {
        const lo = near[n], hi = far[n]
        const middle = Number.isFinite(lo) && Number.isFinite(hi) ? (lo + hi) / 2 : Number.isFinite(lo) ? lo : Number.isFinite(hi) ? hi : packed[n]
        xs[i] = step * Math.max(middle, packed[n])
      })
    }
    settle(last + 1, seats.length - 1, 1)
    settle(first - 1, 0, -1)
    seats.forEach((f, i) => { f.x = xs[i] })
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
