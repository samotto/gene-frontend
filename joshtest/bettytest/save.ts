// Saving from the simple page to the family. It adds stories and pictures, and can correct or take back
// only what it added itself. Everything goes in under the signed-in account, named as told by whoever uses the page.
import { isAxiosError } from 'axios'
import http from '../../src/api/http'
import { fetchAllData, savePerson } from '../../src/api/data'
import type { DataResponse, Person } from '../../src/types/models'
import { deleteFile, updateFile, uploadFile } from '../files'
import { storiesOn, type Story } from '../stories'

/** Files this page added, the only ones it may delete. */
const ours = new Set<string>()
const allowed = [/^post \/auth\/login$/, /^put \/family\/person$/, /^post \/family\/person\/[^/]+\/attachments$/, /^put \/family\/person\/[^/]+\/attachments\/[^/]+$/]
http.interceptors.request.use(config => {
  const method = (config.method ?? 'get').toLowerCase(), ask = method + ' ' + config.url
  const own = /^delete \/family\/person\/[^/]+\/attachments\/([^/]+)$/.exec(ask)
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
  return { stories: stories.length ? stories : undefined }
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
  await changeStories(owner, list => {
    const old = list.find(s => s.id === id)
    const next: Story = { ...old, id, title: story.title, by: story.by, date: old?.date ?? new Date().toISOString(), text: (work.text ?? '').trim(), with: story.with.length ? story.with : undefined, photos: photo ? [photo] : undefined }
    return old ? list.map(s => s.id === id ? next : s) : [...list, next]
  })
  // The story moved to someone else, so take it off the first person, now that it is safe on the second.
  const from = work.kept?.owner
  work.kept = { owner }
  note()
  if (from && from !== owner) await changeStories(from, list => list.filter(s => s.id !== id))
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
  await stampFile(owner, work.photo!.file!, by)
  for (const old of [...gone, ...(work.stale ?? [])]) if (old.file) await stampFile(old.owner, old.file).catch(() => {})
  await tidy(work)
  note()
}
