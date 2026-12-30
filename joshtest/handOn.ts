// Before someone is deleted, the stories they share are moved, with their photos, to another person in them.
import type { Person } from '../src/types/models'
import { contentUrl, listFiles, uploadFile } from './files'
import { heir, storiesOn, type Story } from './stories'

interface Family { persons: Person[], saveStory(owner: string, id: string, story: Story | null, creating?: boolean): Promise<unknown> }

export async function handOn(owner: Person, family: Family) {
  const moving = storiesOn(owner).flatMap(story => { const to = heir(story, owner.id, family.persons); return to ? [{ story, to: to.id }] : [] })
  if (!moving.length) return
  const files = await listFiles(owner.id)
  // A photo used in several stories is copied once for each new keeper.
  const copies = new Map<string, string>()
  const copy = async (to: string, id: string) => {
    const file = files.find(f => f.id === id)
    if (!file) throw new Error('Missing story photo')
    const key = to + '/' + id
    if (!copies.has(key)) {
      const response = await fetch(await contentUrl(owner.id, id))
      if (!response.ok) throw new Error('Could not copy story photo')
      const blob = await response.blob()
      copies.set(key, (await uploadFile(to, new File([blob], file.filename, { type: file.content_type }), file.date ?? '', file.comment)).id)
    }
    return copies.get(key)!
  }
  for (const { story, to } of moving) {
    const kept: Story = { ...story, with: story.with?.filter(id => id !== to && id !== owner.id) }
    if (story.photos) { kept.photos = []; for (const id of story.photos) kept.photos.push(await copy(to, id)) }
    const p = family.persons.find(x => x.id === to)!
    if (storiesOn(p).some(s => s.id === kept.id)) throw new Error('Story already exists on the destination')
    await family.saveStory(to, kept.id, kept, true)
    await family.saveStory(owner.id, story.id, null)
  }
}
