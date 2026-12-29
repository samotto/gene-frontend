import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Story } from '../../joshtest/stories'
import { writeStory, deleteObject, fetchAllData, saveEvent as saveEventApi, saveLocation as saveLocationApi, savePerson as savePersonApi } from '../api/data'
import type { Event, Location, Person, Versions } from '../types/models'

const defaultVersions: Versions = {
  persons: 1,
  events: 1,
  locations: 1,
}

export const useDataStore = defineStore('data', () => {
  const persons = ref<Person[]>([])
  const events = ref<Event[]>([])
  const locations = ref<Location[]>([])
  const versions = ref<Versions>(defaultVersions)
  const selectedPersonId = ref<string | null>(null)
  const isLoading = ref(false)

  async function loadAllData(): Promise<void> {
    isLoading.value = true
    try {
      const payload = await fetchAllData()
      persons.value = payload.persons
      events.value = payload.events
      locations.value = payload.locations
      versions.value = payload.versions
      if (!selectedPersonId.value && persons.value.length > 0) {
        selectedPersonId.value = persons.value[0].id
      }
    } finally {
      isLoading.value = false
    }
  }

  function setSelectedPersonId(id: string | null): void {
    selectedPersonId.value = id
  }

  async function savePerson(person: Person): Promise<Person> {
    const existingIndex = persons.value.findIndex((item) => item.id === person.id)
    const nextVersion = await savePersonApi(person, versions.value.persons, existingIndex < 0)
    if (existingIndex >= 0) {
      const updated = [...persons.value]
      updated[existingIndex] = { ...updated[existingIndex], ...person }
      persons.value = updated
    } else {
      persons.value = [...persons.value, { ...person }]
    }
    versions.value = { ...versions.value, persons: nextVersion }
    return person
  }

  async function saveStory(owner: string, id: string, story: Story | null, creating = false) {
    const result = await writeStory(owner, id, story, creating, versions.value.persons)
    const person = persons.value.find(p => p.id === owner)
    if (person) {
      const stories = Array.isArray(person.stories) ? person.stories.filter(s => s.id !== id) : []
      person.stories = result.story ? [...stories, result.story] : stories
    }
    versions.value = { ...versions.value, persons: result.version }
  }

  async function deletePerson(id: string, confirmStories = false): Promise<void> {
    const nextVersions = await deleteObject('person', id, versions.value.persons, confirmStories)
    persons.value = persons.value
      .filter((item) => item.id !== id)
      .map((item) => {
        if (item.dadId !== id && item.momId !== id) {
          return item
        }

        return {
          ...item,
          dadId: item.dadId === id ? '' : item.dadId,
          momId: item.momId === id ? '' : item.momId,
        }
      })

    const originalEventCount = events.value.length
    const nextEvents = events.value
      .filter((event) => event.pId !== id)
      .map((event) => {
        if (event.oId !== id) {
          return event
        }

        return {
          ...event,
          oId: '',
        }
      })

    if (nextEvents.length !== originalEventCount || nextEvents.some((event, index) => event !== events.value[index])) {
      events.value = nextEvents
    }

    if (selectedPersonId.value === id) {
      selectedPersonId.value = persons.value[0]?.id ?? null
    }
    versions.value = { ...versions.value, ...nextVersions }
  }

  async function saveEvent(event: Event): Promise<Event> {
    const existingIndex = events.value.findIndex((item) => item.id === event.id)
    const nextVersion = await saveEventApi(event, versions.value.events, existingIndex < 0)
    if (existingIndex >= 0) {
      const updated = [...events.value]
      updated[existingIndex] = { ...updated[existingIndex], ...event }
      events.value = updated
    } else {
      events.value = [...events.value, { ...event }]
    }
    versions.value = { ...versions.value, events: nextVersion }
    return event
  }

  async function deleteEvent(id: string): Promise<void> {
    const nextVersions = await deleteObject('event', id, versions.value.events)
    events.value = events.value.filter((item) => item.id !== id)
    versions.value = { ...versions.value, ...nextVersions }
  }

  async function saveLocation(location: Location): Promise<Location> {
    const existingIndex = locations.value.findIndex((item) => item.id === location.id)
    const nextVersion = await saveLocationApi(location, versions.value.locations, existingIndex < 0)
    if (existingIndex >= 0) {
      const updated = [...locations.value]
      updated[existingIndex] = { ...updated[existingIndex], ...location }
      locations.value = updated
    } else {
      locations.value = [...locations.value, { ...location }]
    }
    versions.value = { ...versions.value, locations: nextVersion }
    return location
  }

  async function deleteLocation(id: string): Promise<void> {
    const nextVersions = await deleteObject('location', id, versions.value.locations)
    locations.value = locations.value.filter((item) => item.id !== id)

    const nextEvents = events.value.map((event) => {
      if (event.locId !== id) {
        return event
      }

      return {
        ...event,
        locId: '',
      }
    })

    if (nextEvents.some((event, index) => event !== events.value[index])) {
      events.value = nextEvents
    }

    versions.value = { ...versions.value, ...nextVersions }
  }

  return {
    persons,
    events,
    locations,
    versions,
    selectedPersonId,
    isLoading,
    loadAllData,
    setSelectedPersonId,
    savePerson,
    saveStory,
    deletePerson,
    saveEvent,
    deleteEvent,
    saveLocation,
    deleteLocation,
  }
})
