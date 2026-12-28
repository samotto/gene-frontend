// Saving from the simple page to the family. It adds stories and pictures, and can correct or take back
// only what it added itself. Everything goes in under the signed-in account, named as told by whoever uses the page.
import { isAxiosError } from 'axios'
import http from '../../src/api/http'
import { deleteObject, fetchAllData, saveEvent, savePerson } from '../../src/api/data'
import type { DataResponse, Person } from '../../src/types/models'
import { deleteFile, updateFile, uploadFile } from '../files'
import { storiesOn, type Story } from '../stories'
import type { Plan } from './join'

/** Files, people and events this page added, the only ones it may delete. */
const ours = new Set<string>()
let limited = false
export function setLimited(value: boolean) { limited = value }
const allowed = [/^post \/auth\/(login|logout)$/, /^post \/links\/(open|claim)$/, /^put \/family\/person$/, /^post \/family\/(person|event)$/, /^post \/family\/person\/[^/]+\/attachments$/, /^put \/family\/person\/[^/]+\/attachments\/[^/]+$/]
http.interceptors.request.use(config => {
  const method = (config.method ?? 'get').toLowerCase(), ask = method + ' ' + config.url
  const own = /^delete \/family\/person\/[^/]+\/attachments\/([^/]+)$/.exec(ask)
    ?? /^delete \/family\/(?:person|event)\/([^/]+)$/.exec(ask)
  if (/^(post|put|delete) \/family\/person\/[^/]+\/stories(?:\/[^/]+)?$/.test(ask)) return config
  if (method !== 'get' && !allowed.some(a => a.test(ask)) && !(own && ours.has(own[1]))) throw new Error('This page can’t do that')
  return config
})

/** Changes extra fields on one person, starting from the newest copy of them so that nobody else's work is undone. */
async function changePerson(ownerId: string, change: (owner: Person) => Partial<Person>) {
  for (let tries = 0; ; tries++) {
    const data = await fetchAllData(), owner = data.persons.find(p => p.id === ownerId)
    if (!owner) throw new Error('That person is gone')
    try { return void await savePerson({ ...owner, ...change(owner) }, data.versions.persons, false) } catch (err) {
      // Someone else saved in between: read again and retry.
      if (!isAxiosError(err) || err.response?.status !== 409 || tries >= 4) throw err
    }
  }
}

const changeStories = (ownerId: string, change: (stories: Story[]) => Story[]) => changePerson(ownerId, owner => {
  const stories = change(storiesOn(owner))
  return { stories }
})
/** Who added a picture and when, kept on the person as `files_added`, so the family's New page can show it. */
const stampFile = (ownerId: string, file: string, by?: string) => changePerson(ownerId, owner => {
  const { [file]: old, ...rest } = (owner.files_added && typeof owner.files_added === 'object' ? owner.files_added : {}) as Record<string, { by: string, at: string }>
  return { files_added: by ? { ...rest, [file]: old ?? { by, at: new Date().toISOString() } } : rest }
})

export interface Kept { owner: string, file?: string }
export interface Work { sid?: string, img?: string, text?: string, kept?: Kept, photo?: Kept, stale?: Kept[] }

async function sendPicture(work: Work, owner: string, filename: string, comment: string) {
  if (work.photo?.owner === owner) return work.photo.file!
  const blob = await (await fetch(work.img!)).blob()
  const item = await uploadFile(owner, new File([blob], filename, { type: 'image/jpeg' }), '', comment)
  if (work.photo) (work.stale ??= []).push(work.photo)
  work.photo = { owner, file: item.id }
  return item.id
}
/** Takes back pictures this page added and then replaced. If that fails, an extra copy stays, which harms nothing. */
async function tidy(work: Work) {
  for (const { owner, file } of work.stale ?? []) {
    if (!file) continue
    ours.add(file)
    await deleteFile(owner, file).catch(() => {})
  }
  work.stale = []
}

export async function saveStory(work: Work, owner: string, story: { title: string, by: string, with: string[] }, note: () => void): Promise<DataResponse> {
  const id = work.sid ??= crypto.randomUUID()
  note()
  const photo = work.img ? await sendPicture(work, owner, story.title.slice(0, 80) + '.jpg', '') : undefined
  note()
  if (limited) {
    const body = { id, title: story.title, text: (work.text ?? '').trim(), with: story.with, photos: photo ? [photo] : [] }
    const route = '/family/person/' + owner + '/stories'
    if (work.kept?.owner === owner) await http.put(route + '/' + id, body)
    else await http.post(route, body)
  } else await changeStories(owner, list => {
    const old = list.find(s => s.id === id)
    const next: Story = { ...old, id, title: story.title, by: story.by, date: old?.date ?? new Date().toISOString(), text: (work.text ?? '').trim(), with: story.with.length ? story.with : undefined, photos: photo ? [photo] : undefined }
    return old ? list.map(s => s.id === id ? next : s) : [...list, next]
  })
  // The story moved to someone else, so take it off the first person, now that it is safe on the second.
  const from = work.kept?.owner
  work.kept = { owner }
  note()
  if (limited && from && from !== owner) await http.delete(`/family/person/${from}/stories/${id}`)
  else if (from && from !== owner) await changeStories(from, list => list.filter(s => s.id !== id))
  await tidy(work)
  note()
  return fetchAllData()
}

export async function savePicture(work: Work, owner: string, filename: string, comment: string, by: string, note: () => void) {
  const gone = work.stale ?? []
  if (work.photo?.owner === owner) await updateFile(owner, work.photo.file!, '', comment)
  else await sendPicture(work, owner, filename, comment)
  work.kept = { ...work.photo! }
  note()
  if (!limited) await stampFile(owner, work.photo!.file!, by)
  if (!limited) for (const old of [...gone, ...(work.stale ?? [])]) if (old.file) await stampFile(old.owner, old.file).catch(() => {})
  await tidy(work)
  note()
}

export interface Added { pid?: string, eid?: string, did?: string, placed?: boolean }
const conflict = (err: unknown) => isAxiosError(err) && err.response?.status === 409
/** Adds a new person and their link to the family. The ids are kept before anything is sent, so trying again after a
 * lost connection picks up where it stopped and never adds anyone twice. */
export async function addPerson(work: Added, by: string, make: (id: string, people: Person[]) => Plan, note: () => void): Promise<DataResponse> {
  const id = work.pid ??= crypto.randomUUID(), eid = work.eid ??= crypto.randomUUID(), did = work.did ??= crypto.randomUUID()
  note()
  const added = { by, at: new Date().toISOString() }
  for (let tries = 0; ; tries++) {
    const data = await fetchAllData(), { person, event, death, parentOf, placed } = make(id, data.persons)
    try {
      let version = data.versions.persons
      if (limited && parentOf && !data.persons.some(p => p.id === id)) await http.post("/family/person", { person: { ...person, id }, child_id: parentOf.id, slot: parentOf.slot })
      else if (!data.persons.some(p => p.id === id)) version = await savePerson({ ...person, id, added }, version, true)
      const child = parentOf && data.persons.find(p => p.id === parentOf.id)
      if (!limited && child && child[parentOf.slot] !== id) await savePerson({ ...child, [parentOf.slot]: id }, version, false)
      let events = data.versions.events
      for (const [key, e] of [[eid, event], [did, death]] as const) if (e && !data.events.some(x => x.id === key)) events = await saveEvent({ ...e, id: key, added }, events, true)
      work.placed = placed
      note()
      return await fetchAllData()
    } catch (err) {
      // Someone else saved in between: read again and carry on with what is missing.
      if (!conflict(err) || tries >= 4) throw err
    }
  }
}
/** Takes back someone this page has just added, unless anybody has added to them since. False means they were left alone. */
export async function removePerson(work: Added): Promise<DataResponse | false> {
  for (let tries = 0; ; tries++) {
    const data = await fetchAllData(), p = data.persons.find(x => x.id === work.pid)
    if (p) {
      const used = storiesOn(p).length || p.photo_id || p.files_added || data.persons.some(x => storiesOn(x).some(s => s.with?.includes(p.id)))
        || data.events.some(e => e.id !== work.eid && e.id !== work.did && (e.pId === p.id || e.oId === p.id))
        || data.persons.filter(x => x.dadId === p.id || x.momId === p.id).length > 1
      if (used) return false
    }
    try {
      const event = data.events.find(e => e.id === work.eid || e.id === work.did)
      if (event) { ours.add(event.id); await deleteObject('event', event.id, data.versions.events); continue }
      if (p) { ours.add(p.id); await deleteObject('person', p.id, data.versions.persons) }
      work.pid = work.eid = work.did = work.placed = undefined
      return await fetchAllData()
    } catch (err) { if (!conflict(err) || tries >= 6) throw err }
  }
}
