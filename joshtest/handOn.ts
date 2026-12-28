// Before someone is deleted, the stories they share are moved, with their photos, to another person in them.
import type { Person } from '../src/types/models'
import { contentUrl, listFiles, uploadFile } from './files'
import { heir, storiesOn, type Story } from './stories'

interface Family { persons: Person[], savePerson(p: Person): Promise<unknown> }

export async function handOn(owner: Person, family: Family) {
  const moving = storiesOn(owner).flatMap(story => { const to = heir(story, owner.id, family.persons); return to ? [{ story, to: to.id }] : [] })
  if (!moving.length) return
  const files = await listFiles(owner.id)
  // A photo used on several pages is copied once for each new keeper.
  const copies = new Map<string, string>()
  const copy = async (to: string, id?: string) => {
    const file = files.find(f => f.id === id)
    if (!id || !file) return id
    const key = to + '/' + id
    if (!copies.has(key)) {
      const blob = await (await fetch(await contentUrl(owner.id, id))).blob()
      copies.set(key, (await uploadFile(to, new File([blob], file.filename, { type: file.content_type }), file.date ?? '', file.comment)).id)
    }
    return copies.get(key)
  }
  for (const { story, to } of moving) {
    const kept: Story = { ...story, with: story.with?.filter(id => id !== to && id !== owner.id), pages: [] }
    if (story.photo) kept.photo = await copy(to, story.photo)
    for (const page of story.pages) kept.pages.push(page.photo ? { ...page, photo: await copy(to, page.photo) } : page)
    const p = family.persons.find(x => x.id === to)!
    await family.savePerson({ ...p, stories: [...storiesOn(p).filter(s => s.id !== kept.id), kept] })
  }
}
