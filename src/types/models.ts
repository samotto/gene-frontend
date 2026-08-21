export interface Person {
  id: string
  first_name?: string
  last_name?: string
  middle_name?: string
  nickname?: string
  pic?: string
  attachments?: string[]
  Attachments?: string[]
  note?: string
  dob?: string
  dod?: string
  dadId?: string
  momId?: string
  [key: string]: unknown
}

export interface Event {
  id: string
  type?: string
  category?: string
  date?: string
  attachments?: string[]
  Attachments?: string[]
  pId?: string
  oId?: string
  locId?: string
  note?: string
  [key: string]: unknown
}

export interface Location {
  id: string
  name?: string
  address1?: string
  address2?: string
  city?: string
  state?: string
  zip?: string
  [key: string]: unknown
}

export interface Versions {
  persons: number
  events: number
  locations: number
}

export interface DataResponse {
  persons: Person[]
  events: Event[]
  locations: Location[]
  versions: Versions
}
