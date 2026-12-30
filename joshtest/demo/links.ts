// The made-up family's version of the link routes in ../links.ts, so asking and answering can be tried from end to end.
import type { Person } from '../../src/types/models'
import type { NewLink, SentLink } from '../links'
import { name } from '../names'
import { storiesOn, type Story } from '../stories'

type Kept = SentLink & { token: string, asked_by: string, key?: string }
interface Family { people: () => Person[], savePerson: (p: Person) => void, addPhoto: (personId: string, photo: File) => Promise<string>, askedBy: string }

const shortName = (p: Person) => p.nickname || p.first_name
/** Whether a simple page's key still works. Turning the account off removes its link, and the key with it. */
export const keyWorks = (store: string, header: string) => { try { return (JSON.parse(localStorage.getItem(store) ?? '[]') as Kept[]).some(l => l.key && header === 'Bearer ' + l.key) } catch { return false } }

/** Returns [data, status], or undefined when the address isn't one of these. */
export async function links(key: string, method: string, path: string, data: unknown, family: Family): Promise<[unknown, number] | undefined> {
  if (!/^\/links(\/|$)/.test(path)) return undefined
  let all: Kept[] = []
  try { all = JSON.parse(localStorage.getItem(key) ?? '[]') } catch { /* none yet */ }
  const save = () => { try { localStorage.setItem(key, JSON.stringify(all)) } catch { /* only for this visit */ } }
  const show = ({ token: _t, asked_by: _a, key: _k, ...link }: Kept) => link
  const form = data instanceof FormData ? data : undefined
  const body = form ? { token: String(form.get('token')) } : typeof data === 'string' && data ? JSON.parse(data) : data ?? {}
  if (path === '/links' && method === 'get') return [all.map(show), 200]
  if (path === '/links' && method === 'post') {
    const token = [...crypto.getRandomValues(new Uint8Array(32))].map(n => n.toString(16).padStart(2, '0')).join('')
    const link: Kept = { ...body as NewLink, id: crypto.randomUUID(), create_time: new Date().toISOString(), status: 'waiting', token, asked_by: family.askedBy }
    all.push(link)
    save()
    return [{ ...show(link), token }, 201]
  }
  if (method === 'delete') {
    all = all.filter(l => '/links/' + l.id !== path)
    save()
    return [null, 204]
  }
  // From here on, whoever holds the link. A used, cancelled or invented one all get the same answer.
  const link = all.find(l => l.token === (body as { token: string }).token && l.status === 'waiting')
  const person = family.people().find(p => p.id === link?.person_id)
  if (link && person && link.scope === 'simple') {
    if (path === '/links/open') return [{ name: shortName(person) }, 200]
    if (path === '/links/claim') { link.status = 'joined'; link.key = crypto.randomUUID(); save(); return [{ key: link.key, person_id: person.id }, 200] }
  }
  if (link && person && link.scope === 'full') {
    if (path === '/links/open') return [{ name: shortName(person) }, 200]
    if (path === '/links/join') { link.status = 'joined'; save(); return [{ message: 'Verify your email to finish joining' }, 201] }
  }
  if (!link || !person || link.scope !== 'answer') return [{ detail: 'This link isn’t open' }, 404]
  if (path === '/links/open') return [{ question: link.question ?? '', title: link.title ?? '', asked_by: link.asked_by.split(' ')[0] }, 200]
  if (path === '/links/decline') { link.status = 'declined'; save(); return [null, 204] }
  if (path === '/links/answer' && form) {
    const photo = form.get('photos'), text = String(form.get('text') ?? '').trim()
    if (!text) return [{ detail: 'Nothing was written' }, 422]
    const photos = photo instanceof File ? [await family.addPhoto(person.id, photo)] : []
    const story: Story = { id: crypto.randomUUID(), title: link.title ?? '', by: name(person), date: new Date().toISOString(), text, asked: { by: link.asked_by, question: link.question ?? '' },
      ...(link.with_ids?.length ? { with: link.with_ids } : {}), ...(photos.length ? { photos } : {}) }
    family.savePerson({ ...person, stories: [...storiesOn(person), story] })
    link.status = 'answered'
    save()
    return [null, 204]
  }
  return undefined
}
