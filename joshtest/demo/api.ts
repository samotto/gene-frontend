// Runs /joshtest/, /sam/test/ and /josh/test/ on the fictional family with no server at all. Every request
// the app would send to the Gene API is answered here from the browser's own
// storage, so nothing typed into the test family can reach a real one.
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import http from '../../src/api/http'
import type { DataResponse } from '../../src/types/models'
import { storiesOn } from '../stories'
import { buildFamily, demoAccount } from './family'
import { addNews, demoPhotos } from './stories'
import { keyWorks, links } from './links'
import { storage, filesDb } from '../mode'

const KEY = storage + ':test-family:v3'
const SEEDED = KEY + ':photos'
const NEWS = KEY + ':news'
type Collection = 'persons' | 'events' | 'locations'

function load(): DataResponse {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved) {
      const family = JSON.parse(saved)
      if (!localStorage.getItem(NEWS)) { addNews(family); localStorage.setItem(KEY, JSON.stringify(family)); localStorage.setItem(NEWS, '1') }
      return family
    }
    localStorage.setItem(NEWS, '1')
  } catch { /* storage unavailable or corrupt: start fresh */ }
  return buildFamily()
}
let family = load()
// An answer to a texted question arrives from another tab.
addEventListener('storage', e => { if (e.key === KEY && e.newValue) family = load() })
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(family)) } catch { /* keep working in memory */ }
}
interface Stored { id: string, personId: string, filename: string, content_type: string, size: number, date: string | null, comment: string, blob: Blob, created: number }
// Falls back to memory when the browser has no IndexedDB (private windows on some phones).
const memory = new Map<string, Stored>()
let opened: Promise<IDBDatabase | null> | undefined
const db = () => opened ??= new Promise<IDBDatabase | null>(done => {
  try {
    const request = indexedDB.open(filesDb, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('files', { keyPath: 'id' })
    request.onsuccess = () => done(request.result)
    request.onerror = request.onblocked = () => done(null)
  } catch { done(null) }
})
const run = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) => {
  const base = await db()
  if (!base) return undefined
  return new Promise<T | undefined>(done => {
    try { const request = work(base.transaction('files', mode).objectStore('files')); request.onsuccess = () => done(request.result); request.onerror = () => done(undefined) } catch { done(undefined) }
  })
}
let seeding: Promise<void> | undefined
// The stories come with photos, put in once so that deleting one sticks.
async function seed() {
  try { if (localStorage.getItem(SEEDED)) return } catch { /* no storage: seed every visit */ }
  const dot = family.persons.find(p => p.nickname === 'Dot')
  if (!dot) return
  await Promise.all(demoPhotos.map(async ({ id, filename, url, comment }, i) => {
    const blob = await (await fetch(url)).blob()
    await put({ id, personId: dot.id, filename, content_type: 'image/jpeg', size: blob.size, date: null, comment, blob, created: i })
  }))
  try { localStorage.setItem(SEEDED, '1') } catch { /* seeded again next time */ }
}
const all = async () => {
  await (seeding ??= seed().catch(() => {}))
  return (await run<Stored[]>('readonly', s => s.getAll())) ?? [...memory.values()]
}
const put = async (item: Stored) => { memory.set(item.id, item); await run('readwrite', s => s.put(item)) }
const drop = async (id: string) => { memory.delete(id); await run('readwrite', s => s.delete(id)) }

export function resetTestFamily() {
  try { localStorage.removeItem(KEY); localStorage.removeItem(SEEDED); localStorage.removeItem(KEY + ':links') } catch { /* nothing stored */ }
  memory.clear()
  void run('readwrite', s => s.clear())
  family = buildFamily()
  seeding = undefined
}

export function installTestFamily() {
  http.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const reply = (data: unknown, status = 200): AxiosResponse => ({ data, status, statusText: '', headers: {}, config })
    const fail = (status: number, detail: unknown): never => {
      throw new AxiosError('Request failed with status code ' + status, 'ERR_BAD_REQUEST', config, null, reply({ detail }, status))
    }
    const method = (config.method ?? 'get').toLowerCase()
    const path = (config.url ?? '').split('?')[0]
    const signed = config.headers?.Authorization
    if (signed && !keyWorks(KEY + ':links', String(signed))) fail(401, 'This device was turned off')
    if (path === '/users/me') return reply(demoAccount)
    if (path === '/auth/logout') return reply({ message: 'Logged out' })
    if (path === '/family' && method === 'get') return reply(family)

    const storyRoute = path.match(/^\/family\/person\/([^/]+)\/stories(?:\/([^/]+))?$/)
    if (storyRoute && ['post', 'put', 'delete'].includes(method)) {
      const owner = family.persons.find(p => p.id === storyRoute[1]) ?? fail(404, 'Person not found')
      const version = config.params?.version
      if (version !== undefined && version !== family.versions.persons) fail(409, 'Family changed')
      const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data
      const id = storyRoute[2] ?? body?.id
      const stories = storiesOn(owner), old = stories.find(s => s.id === id)
      if (method === 'post' && old) fail(409, 'Already added')
      if (method !== 'post' && !old) fail(404, 'Story not found')
      if (method !== 'delete' && body.id !== id) fail(422, 'Mismatched story')
      const story = method === 'delete' ? null : { ...old, ...body, date: old?.date ?? body.date ?? new Date().toISOString() }
      const next = stories.filter(s => s.id !== id)
      if (story) next.push(story)
      family = { ...family, persons: family.persons.map(p => p === owner ? { ...p, stories: next } : p),
        versions: { ...family.versions, persons: family.versions.persons + 1 } }
      save()
      return reply({ version: family.versions.persons, story }, method === 'post' ? 201 : 200)
    }

    const edit = path.match(/^\/family\/(person|event|location)$/)
    if (edit && (method === 'post' || method === 'put')) {
      const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data
      const name = (edit[1] + 's') as Collection
      const item = body[edit[1]]
      if (family.versions[name] !== body.version) fail(409, { message: 'The ' + name + ' collection has changed', version: family.versions[name] })
      const index = family[name].findIndex(current => current.id === item.id)
      if (method === 'post' ? index >= 0 : index < 0) fail(method === 'post' ? 409 : 404, 'Object mismatch')
      if (name === 'persons') {
        delete item.stories
        if (index >= 0) item.stories = family.persons[index].stories
      }
      if (name === 'persons' && method === 'post' && body.child_id) {
        const child = family.persons.find(p => p.id === body.child_id)
        const slot = body.slot as 'dadId' | 'momId'
        if (!child || !['dadId', 'momId'].includes(slot) || child[slot]) fail(409, 'Parent slot unavailable')
        family = { ...family, persons: family.persons.map(p => p === child ? { ...p, [slot]: item.id } : p) }
      }
      family = { ...family, [name]: method === 'post' ? [...family[name], item] : family[name].map((current, i) => i === index ? item : current),
        versions: { ...family.versions, [name]: body.version + 1 } }
      save()
      return reply({ item, version: body.version + 1 }, method === 'post' ? 201 : 200)
    }
    const remove = path.match(/^\/family\/(person|event|location)\/([^/]+)$/)
    if (remove && method === 'delete') {
      const name = (remove[1] + 's') as Collection, target = remove[2]
      if (family.versions[name] !== Number(config.params?.version)) fail(409, 'The ' + name + ' collection has changed')
      if (!family[name].some(item => item.id === target)) fail(404, 'Object not found')
      if (name === 'persons' && !config.params?.confirm_story_delete && storiesOn(family.persons.find(p => p.id === target)!).length) fail(409, 'Confirm deletion of stories')
      const next = { ...family, [name]: family[name].filter(item => item.id !== target), versions: { ...family.versions } }
      next.versions[name]++
      // Same clean-up of references as the real API.
      if (name === 'persons') {
        next.persons = next.persons.map(p => ({ ...p, dadId: p.dadId === target ? '' : p.dadId ?? '', momId: p.momId === target ? '' : p.momId ?? '' }))
        next.events = next.events.filter(e => e.pId !== target).map(e => ({ ...e, oId: e.oId === target ? '' : e.oId ?? '' }))
        next.versions.events++
      } else if (name === 'locations') {
        next.events = next.events.map(e => ({ ...e, locId: e.locId === target ? '' : e.locId ?? '' }))
        next.versions.events++
      }
      family = next
      save()
      return reply({ message: remove[1] + ' deleted', versions: family.versions })
    }
    // Files stay in this browser too (IndexedDB), with the same rules as the real API.
    const files = path.match(/^\/family\/person\/([^/]+)\/attachments(?:\/([^/]+))?(\/content)?$/)
    if (files) {
      const [, personId, fileId, content] = files
      if (!family.persons.some(p => p.id === personId)) fail(404, 'Person not found')
      const strip = ({ blob: _blob, personId: _p, ...item }: Stored) => item
      if (!fileId && method === 'get') return reply((await all()).filter(f => f.personId === personId).sort((a, b) => a.created - b.created).map(strip))
      if (!fileId && method === 'post') {
        const body = config.data as FormData, file = body.get('file') as File
        if (file.size > 20 * 1024 * 1024) fail(413, 'File exceeds 20 MB')
        if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'].includes(file.type)) fail(415, 'Choose a JPEG, PNG, GIF, WebP or PDF file')
        const item: Stored = { id: crypto.randomUUID(), personId, filename: file.name.slice(0, 255), content_type: file.type, size: file.size,
          date: (body.get('attachment_date') as string) || null, comment: (body.get('comment') as string) ?? '', blob: file, created: Date.now() }
        await put(item)
        return reply(strip(item), 201)
      }
      const item = (await all()).find(f => f.id === fileId && f.personId === personId) ?? fail(404, 'Attachment not found')
      if (content && method === 'get') return reply(item.blob)
      if (method === 'put') {
        const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data
        const next = { ...item, date: body.date ?? null, comment: body.comment ?? '' }
        await put(next)
        return reply(strip(next))
      }
      if (method === 'delete') { await drop(item.id); return reply(null, 204) }
    }
    const answer = await links(KEY + ':links', method, path, config.data, {
      people: () => family.persons,
      savePerson: p => {
        family = { ...family, persons: family.persons.map(x => x.id === p.id ? p : x), versions: { ...family.versions, persons: family.versions.persons + 1 } }
        save()
      },
      addPhoto: async (personId, blob) => {
        const id = crypto.randomUUID()
        await put({ id, personId, filename: blob.name, content_type: blob.type, size: blob.size, date: null, comment: '', blob, created: Date.now() })
        return id
      },
      askedBy: demoAccount.name,
    })
    if (answer) return answer[1] < 400 ? reply(...answer) : fail(answer[1], (answer[0] as { detail: string }).detail)
    return fail(403, 'Not available in the test family')
  }
}
