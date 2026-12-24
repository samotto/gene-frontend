import { ref } from 'vue'
import { isAxiosError } from 'axios'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import { name } from './names'

export type Link = 'parent' | 'child' | 'spouse'
export type Slot = 'dadId' | 'momId'
export const otherSlot = (slot: Slot): Slot => slot === 'dadId' ? 'momId' : 'dadId'

// Every change made by dragging on the tree goes through here, so each one
// can be undone and a failed save never leaves the tree half-updated.
export function useEdits() {
  const data = useDataStore()
  const history = ref<{ label: string, revert: () => Promise<void> }[]>([])
  const busy = ref(false)
  const message = ref('')

  const find = (id?: string) => data.persons.find(p => p.id === id)
  const freeSlots = (child: Person): Slot[] => (['dadId', 'momId'] as const).filter(slot => !find(child[slot]))
  // People carry no gender, so read a parent's role from the children they already have.
  function roleOf(parent: Person): Slot | null {
    if (data.persons.some(p => p.dadId === parent.id)) return 'dadId'
    if (data.persons.some(p => p.momId === parent.id)) return 'momId'
    return null
  }
  const spouses = (person: Person) => data.events
    .filter(e => e.type === 'Marriage' && (e.pId === person.id || e.oId === person.id))
    .map(e => find(e.pId === person.id ? e.oId : e.pId))
    .filter((p): p is Person => !!p)
  function descendsFrom(person: Person, ancestor: Person) {
    const seen = new Set<string>()
    const stack = [person]
    for (let current = stack.pop(); current; current = stack.pop()) {
      if (current.id === ancestor.id) return true
      if (seen.has(current.id)) continue
      seen.add(current.id)
      for (const slot of ['dadId', 'momId'] as const) {
        const parent = find(current[slot])
        if (parent) stack.push(parent)
      }
    }
    return false
  }

  /** Why `from` can't take this link, or '' when it can. `to` is null for a brand-new person. */
  function blocked(kind: Link, from: Person, to: Person | null): string {
    if (to?.id === from.id) return 'Pick a different person'
    if (kind === 'spouse') return to && spouses(from).some(s => s.id === to.id) ? 'Already married' : ''
    const [parent, child] = kind === 'child' ? [from, to] : [to, from]
    if (!child) return ''
    const free = freeSlots(child)
    if (parent && (child.dadId === parent.id || child.momId === parent.id)) return 'Already connected'
    if (!free.length) return name(child) + ' already has two parents'
    if (!parent) return ''
    if (descendsFrom(parent, child)) return name(parent) + ' descends from ' + name(child)
    const role = roleOf(parent)
    if (role && !free.includes(role)) return name(child) + ' already has a ' + (role === 'dadId' ? 'father' : 'mother')
    return ''
  }

  async function run(label: string, action: () => Promise<() => Promise<void>>) {
    if (busy.value) return false
    busy.value = true
    message.value = ''
    try {
      history.value.push({ label, revert: await action() })
      return true
    } catch (err) {
      message.value = failure(err)
      return false
    } finally {
      busy.value = false
    }
  }
  function failure(err: unknown) {
    const status = isAxiosError(err) && err.response?.status
    if (status === 409) return 'The tree changed somewhere else. Refresh the page, then try again.'
    if (status === 403) return 'This account can’t edit the tree.'
    return 'Couldn’t save that change. Nothing was added.'
  }

  const linkChild = (parent: Person, child: Person, slot: Slot) =>
    run(name(child) + ' → child of ' + name(parent), async () => {
      const before = child[slot] ?? ''
      await data.savePerson({ ...child, [slot]: parent.id })
      return async () => {
        const now = find(child.id)
        if (now) await data.savePerson({ ...now, [slot]: before })
      }
    })

  const marry = (a: Person, b: Person) =>
    run('Marriage of ' + name(a) + ' and ' + name(b), async () => {
      const event = { id: crypto.randomUUID(), type: 'Marriage', pId: a.id, oId: b.id }
      await data.saveEvent(event)
      return () => data.deleteEvent(event.id)
    })

  function create(kind: Link, anchor: Person, form: { first: string, last: string, slot: Slot, co: Person | null }) {
    const person: Person = { id: crypto.randomUUID(), first_name: form.first.trim(), last_name: form.last.trim() }
    return run('Added ' + name(person), async () => {
      if (kind === 'child') {
        person[form.slot] = anchor.id
        if (form.co) person[otherSlot(form.slot)] = form.co.id
      }
      await data.savePerson(person)
      let eventId = ''
      try {
        if (kind === 'parent') await data.savePerson({ ...anchor, [form.slot]: person.id })
        if (kind === 'spouse') {
          eventId = crypto.randomUUID()
          await data.saveEvent({ id: eventId, type: 'Marriage', pId: anchor.id, oId: person.id })
        }
      } catch (err) {
        // Don't leave an unconnected person behind: they wouldn't show on the tree.
        await data.deletePerson(person.id).catch(() => {})
        throw err
      }
      return async () => {
        if (eventId) await data.deleteEvent(eventId)
        await data.deletePerson(person.id)
      }
    })
  }

  async function undo() {
    const last = history.value[history.value.length - 1]
    if (!last || busy.value) return
    busy.value = true
    message.value = ''
    try {
      await last.revert()
      history.value.pop()
    } catch (err) {
      message.value = failure(err)
    } finally {
      busy.value = false
    }
  }

  return { history, busy, message, freeSlots, roleOf, spouses, blocked, linkChild, marry, create, undo }
}
