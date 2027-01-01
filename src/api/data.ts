import http from './http'
import type { DataResponse, Event, Location, Person } from '../types/models'

import type { Story } from '../../joshtest/stories'

export async function writeStory(owner: string, id: string, story: Story | null, creating: boolean, version?: number) {
  const url = '/family/person/' + owner + '/stories' + (creating ? '' : '/' + id)
  const { data } = await http.request<{ version: number, story: Story | null }>({
    url, method: creating ? 'POST' : story ? 'PUT' : 'DELETE', params: { version },
    data: story ? { ...story, event: story.event ?? null, by: story.by ?? '', by_id: story.by_id ?? null, quiet: !!story.quiet, photos: story.photos ?? [], with: story.with ?? [] } : undefined
  })
  return data
}

export async function fetchAllData(): Promise<DataResponse> {
  const { data } = await http.get<DataResponse>('/family')
  return data
}

export async function savePerson(person: Person, version: number, creating: boolean): Promise<number> {
  const profile = { ...person }
  delete profile.stories
  const { data } = await http.request<{ version: number }>({ method: creating ? 'POST' : 'PUT', url: '/family/person', data: { person: profile, version } })
  return data.version
}

export async function saveEvent(event: Event, version: number, creating: boolean): Promise<number> {
  const { data } = await http.request<{ version: number }>({ method: creating ? 'POST' : 'PUT', url: '/family/event', data: { event, version } })
  return data.version
}

export async function saveLocation(location: Location, version: number, creating: boolean): Promise<number> {
  const { data } = await http.request<{ version: number }>({ method: creating ? 'POST' : 'PUT', url: '/family/location', data: { location, version } })
  return data.version
}

export async function deleteObject(collection: 'person' | 'event' | 'location', id: string, version: number, confirmStories = false): Promise<Record<string, number>> {
  const { data } = await http.delete<{ versions: Record<string, number> }>(`/family/${collection}/${id}`, { params: { version, ...(confirmStories ? { confirm_story_delete: true } : {}) } })
  return data.versions
}
