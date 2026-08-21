import http from './http'
import type { DataResponse, Event, Location, Person } from '../types/models'

export async function fetchAllData(): Promise<DataResponse> {
  const { data } = await http.get<DataResponse>('/family')
  return data
}

export async function savePerson(person: Person, version: number, creating: boolean): Promise<number> {
  const { data } = await http.request<{ version: number }>({ method: creating ? 'POST' : 'PUT', url: '/family/person', data: { person, version } })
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

export async function deleteObject(collection: 'person' | 'event' | 'location', id: string, version: number): Promise<Record<string, number>> {
  const { data } = await http.delete<{ versions: Record<string, number> }>(`/family/${collection}/${id}`, { params: { version } })
  return data.versions
}
