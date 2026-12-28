// Stories: short picture books about one or more people. A story is kept once, on the person it
// was written from, as an extra field like their memories, and shows for everyone named in it.
import { reactive } from 'vue'
import type { Person } from '../src/types/models'
import { storage } from './mode'

export interface StoryPage { text: string, more?: string, photo?: string }
/** `title` is the words after "The story of". Photos are ids in the owner's files. `quiet` keeps it off the top of Details.
 * `event` is the timeline event it goes with. */
export interface Story { id: string, title: string, by?: string, date?: string, with?: string[], photo?: string, pages: StoryPage[], quiet?: boolean, event?: string }
export interface Told { story: Story, owner: Person }

/** Timeline rows without an event of their own (a birth or death date on the person) are named like this. */
export const bornKey = (id: string) => 'born:' + id
export const diedKey = (id: string) => 'died:' + id
/** Which event each of someone's files goes with, kept on the person as an extra field: file id to event. */
export const fileEvents = (p: Person): Record<string, string> => {
  const kept = p.file_events
  return kept && typeof kept === 'object' && !Array.isArray(kept) ? Object.fromEntries(Object.entries(kept).filter((e): e is [string, string] => typeof e[1] === 'string')) : {}
}

export const heading = (story: Pick<Story, 'title'>) => 'The story of ' + story.title
export const cleanTitle = (text: string) => text.trim().replace(/\s+/g, ' ').replace(/^the story of\s+/i, '')

export function storiesOn(owner: Person): Story[] {
  const kept = owner.stories
  return Array.isArray(kept) ? kept.filter((s): s is Story => !!s && typeof s === 'object' && typeof (s as Story).id === 'string'
    && typeof (s as Story).title === 'string' && Array.isArray((s as Story).pages)) : []
}
/** Everything told about someone, newest first, wherever it was written. */
export const toldAbout = (id: string, persons: Person[]): Told[] => persons
  .flatMap(owner => storiesOn(owner).filter(s => owner.id === id || s.with?.includes(id)).map(story => ({ story, owner })))
  .filter((t, i, all) => all.findIndex(o => o.story.id === t.story.id) === i)
  .sort((a, b) => (b.story.date ?? '').localeCompare(a.story.date ?? ''))

/** Who keeps a story if the person it's kept with is deleted: the first other person in it. */
export const heir = (story: Story, owner: string, persons: Person[]) => persons.find(p => p.id === story.with?.find(id => id !== owner && persons.some(o => o.id === id)))

// Which stories have been opened in this browser.
const KEY = storage + ':stories-read'
const read = new Set<string>((() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { return [] } })())
export function markRead(id: string) {
  read.add(id)
  try { localStorage.setItem(KEY, JSON.stringify([...read])) } catch { /* only a convenience */ }
}
const last = new Map<string, string>()
/** One story to offer on Details: at random, unread ones first, and not the same one twice running. */
export function pickHook(personId: string, told: Told[]): string {
  const all = told.filter(t => !t.story.quiet).map(t => t.story.id)
  const others = all.filter(id => id !== last.get(personId))
  const unread = others.filter(id => !read.has(id))
  const from = unread.length ? unread : others.length ? others : all
  const id = from[Math.floor(Math.random() * from.length)] ?? ''
  if (id) last.set(personId, id)
  return id
}

/** Photos that have been deleted or won't load, so their pages are set as plain words. */
export const missing = reactive(new Set<string>())
