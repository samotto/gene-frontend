// What's been added lately. Gene doesn't send when anything was added, so the app writes it down itself:
// `added` on a new person or event, and `files_added` on a person for their photos and documents (file id to stamp).
import { computed, reactive, ref, watch } from 'vue'
import { useDataStore } from '../src/stores/data'
import type { Event, Person } from '../src/types/models'
import { calledOf, isGeneral, offNews } from './eventTypes'
import { isImage, listFiles, type FileItem } from './files'
import { markRead, unread } from './stories'

export interface Stamp { by?: string, at: string }
const DAY = 864e5
/** The name on the signed-in account, set once the family has loaded. */
export const adder = ref('')
const now = (): Stamp => ({ ...(adder.value ? { by: adder.value } : {}), at: new Date().toISOString() })
/** Spread into a person or event being created. What you add in this browser isn't news to you here. */
export function stamp(id: string): { added: Stamp } {
  markRead(id)
  return { added: now() }
}
const isStamp = (x: unknown): x is Stamp => !!x && typeof x === 'object' && typeof (x as Stamp).at === 'string'
export const addedOn = (item: Person | Event) => isStamp(item.added) ? item.added : undefined
export const filesAdded = (p: Person): Record<string, Stamp> => {
  const kept = p.files_added
  return kept && typeof kept === 'object' && !Array.isArray(kept) ? Object.fromEntries(Object.entries(kept).filter((e): e is [string, Stamp] => isStamp(e[1]))) : {}
}
/** Writes down who added these files and when. The files are already safe by then, so a failure only means they aren't announced. */
export async function noteFiles(personId: string, ids: string[]) {
  const data = useDataStore(), p = data.persons.find(x => x.id === personId)
  if (!p || !ids.length) return
  ids.forEach(markRead)
  const old = Date.now() - 90 * DAY
  const kept = Object.entries(filesAdded(p)).filter(([, s]) => Date.parse(s.at) > old)
  const mark = now()
  await data.savePerson({ ...p, files_added: Object.fromEntries([...kept, ...ids.map(id => [id, mark] as [string, Stamp])]) }).catch(() => {})
}

export type Kind = 'photos' | 'papers' | 'events' | 'people'
interface Item { id: string, kind: Kind, stamp: Stamp, person: Person, event?: Event, file?: FileItem }
/** Things of one kind that one person added on one day, about the same relative. */
export interface Group { key: string, kind: Kind, person: Person, items: Item[], by?: string, at: string }

const dayOf = (at: string) => new Date(at).toDateString()
function group(items: Item[]): Group[] {
  const groups = new Map<string, Group>()
  const people = new Set(items.filter(i => i.kind === 'people').map(i => i.id + dayOf(i.stamp.at)))
  for (const item of items) {
    const { kind, stamp: s, person, event } = item, day = dayOf(s.at)
    // Someone's first events come with them, so they aren't listed twice.
    if (event && [event.pId, event.oId].some(id => id && people.has(id + day))) continue
    const key = [kind, s.by, day, kind === 'people' ? '' : person.id].join('|')
    const g = groups.get(key)
    if (!g) groups.set(key, { key, kind, person, items: [item], by: s.by, at: s.at })
    else { g.items.push(item); if (s.at > g.at) g.at = s.at }
  }
  return [...groups.values()].sort((a, b) => b.at.localeCompare(a.at))
}

/** Everything but stories, from the last 30 days: what this reader hasn't seen, and what they have. */
export function useAdded() {
  const data = useDataStore()
  const recent = (s?: Stamp): s is Stamp => !!s && Date.parse(s.at) > Date.now() - 30 * DAY
  // Only people with something recent are asked for their files, which also drops any deleted since.
  const files = reactive<Record<string, FileItem[]>>({})
  const wanted = computed(() => data.persons.map(p => [p.id, Object.entries(filesAdded(p)).filter(([, s]) => recent(s)).map(([id]) => id)] as const).filter(([, ids]) => ids.length))
  watch(() => JSON.stringify(wanted.value), () => {
    for (const [id] of wanted.value) listFiles(id).then(list => { files[id] = list }).catch(() => {})
  }, { immediate: true })
  const items = computed<Item[]>(() => {
    const find = new Map(data.persons.map(p => [p.id, p]))
    const out: Item[] = []
    for (const person of data.persons) {
      const s = addedOn(person)
      if (recent(s)) out.push({ id: person.id, kind: 'people', stamp: s, person })
      for (const [id, mark] of Object.entries(filesAdded(person))) {
        const file = recent(mark) ? files[person.id]?.find(f => f.id === id) : undefined
        if (file) out.push({ id, kind: isImage(file) ? 'photos' : 'papers', stamp: mark, person, file })
      }
    }
    for (const event of data.events) {
      const s = addedOn(event), person = find.get(event.pId ?? '')
      if (recent(s) && person && !offNews(event)) out.push({ id: event.id, kind: 'events', stamp: s, person, event })
    }
    return out
  })
  // Opening the page counts as seeing these, but they stay at the top of it until it is closed.
  const showing = ref(new Set<string>())
  const isFresh = (i: Item) => showing.value.has(i.id) || unread(i.id, i.stamp.at)
  const fresh = computed(() => group(items.value.filter(isFresh)))
  const earlier = computed(() => group(items.value.filter(i => !isFresh(i))))
  function show() {
    const ids = items.value.filter(isFresh).map(i => i.id)
    showing.value = new Set(ids)
    ids.forEach(markRead)
  }
  const hide = () => { showing.value = new Set() }
  return { fresh, earlier, show, hide }
}

const nouns: Record<string, string> = { Enlist: 'enlistment', Drafted: 'draft', Employment: 'job', 'Started School': 'first day of school', 'Bar or Bat Mitzvah': 'Bar or Bat Mitzvah' }
/** One line for a group, such as "12 photos of Betty". */
export function describe({ kind, person, items }: Group, call: (p: Person) => string, people: Person[]): string {
  const n = items.length, who = call(person)
  if (kind === 'photos') return (n === 1 ? 'A photo of ' : n + ' photos of ') + who
  if (kind === 'papers') return (n === 1 ? 'A document about ' : n + ' documents about ') + who
  if (kind === 'people') return n === 1 ? who + ' is now on the tree' : n + ' new people on the tree'
  if (n > 1) return n + ' events in ' + who + '’s life'
  const e = items[0].event!, partner = people.find(p => p.id === e.oId), other = partner && call(partner), type = e.type || 'Event'
  // A tradition or a family's own type keeps its capitals; a general one reads as an ordinary word.
  const called = calledOf(e) || type, noun = nouns[called] ?? (isGeneral(called) ? called.toLowerCase() : called)
  if ((type === 'Marriage' || type === 'Engagement') && other) return who + ' and ' + other + '’s ' + (called === 'Marriage' ? 'wedding' : noun)
  if (type === 'Adopted By') return who + '’s adoption' + (other ? ' by ' + other : '')
  return who + '’s ' + noun
}
