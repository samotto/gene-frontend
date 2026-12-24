import { ref } from 'vue'
import { isAxiosError } from 'axios'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import { name } from './names'

export type Link = 'parent' | 'child' | 'spouse' | 'sibling'
export type Slot = 'dadId' | 'momId'
export const SLOTS = ['dadId', 'momId'] as const
export const otherSlot = (slot: Slot): Slot => slot === 'dadId' ? 'momId' : 'dadId'

/** Everything the add/connect form can say about one new relationship. */
export interface LinkForm {
  first: string, last: string, born: string, died: string
  /** Parent slot being filled (parent and child links). */
  slot: Slot
  /** The child's other parent, when adding a child. */
  co: Person | null
  adopted: boolean, adoptedOn: string
  wedOn: string, divorced: boolean, divorcedOn: string
  /** Which of the anchor's parents a sibling shares. */
  share: Slot[]
}

// Every change made by dragging on the tree goes through here, so each one
// can be undone and a failed save never leaves the tree half-updated.
export function useEdits() {
  const data = useDataStore()
  const history = ref<{ label: string, revert: () => Promise<void> }[]>([])
  const busy = ref(false)
  const message = ref('')

  const find = (id?: string) => data.persons.find(p => p.id === id)
  const freeSlots = (child: Person): Slot[] => SLOTS.filter(slot => !find(child[slot]))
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
      for (const slot of SLOTS) {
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
    if (kind === 'sibling') {
      const shared = SLOTS.filter(slot => find(from[slot]))
      if (!shared.length) return 'Add a parent for ' + name(from) + ' first: siblings are linked through a shared parent'
      if (!to) return ''
      if (shared.every(slot => to[slot] === from[slot])) return 'Already siblings'
      if (!shared.some(slot => !find(to[slot]) && !descendsFrom(find(from[slot])!, to))) return name(to) + ' already has other parents'
      return ''
    }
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

  function failure(err: unknown) {
    const status = isAxiosError(err) && err.response?.status
    if (status === 409) return 'The tree changed somewhere else. Refresh the page, then try again.'
    if (status === 403) return 'This account can’t edit the tree.'
    return 'Couldn’t save that change. Nothing was added.'
  }
  /** Runs several saves as one change. Each save registers how to reverse itself. */
  async function run(label: string, action: (undo: (step: () => Promise<unknown>) => void) => Promise<void>) {
    if (busy.value) return false
    busy.value = true
    message.value = ''
    const steps: (() => Promise<unknown>)[] = []
    const revert = async () => { while (steps.length) await steps.pop()!() }
    try {
      await action(step => steps.push(step))
      history.value.push({ label, revert })
      return true
    } catch (err) {
      message.value = failure(err)
      await revert().catch(() => { message.value = 'Couldn’t save that change, and part of it may have been kept. Refresh to check.' })
      return false
    } finally {
      busy.value = false
    }
  }

  /** Adds a new person (when `other` is null) or connects two existing people. */
  function apply(kind: Link, anchor: Person, other: Person | null, form: LinkForm) {
    const fresh = !other
    const person: Person = other ? { ...other } : { id: crypto.randomUUID(), first_name: form.first.trim(), last_name: form.last.trim() }
    if (fresh && form.born) person.dob = form.born
    if (fresh && form.died) person.dod = form.died
    const event = async (undo: (step: () => Promise<unknown>) => void, fields: { type: string, pId: string, oId: string, date?: string }) => {
      const id = crypto.randomUUID()
      await data.saveEvent({ id, ...fields, date: fields.date ?? '' })
      undo(() => data.deleteEvent(id))
    }
    const word = { parent: 'parent', child: 'child', spouse: form.divorced ? 'former spouse' : 'spouse', sibling: 'sibling' }[kind]
    return run(name(person) + ' → ' + word + ' of ' + name(anchor), async undo => {
      const adoptive: Person[] = []
      if (kind === 'child') {
        person[form.slot] = anchor.id
        if (form.co) person[otherSlot(form.slot)] = form.co.id
        adoptive.push(anchor, ...(form.co ? [form.co] : []))
      }
      if (kind === 'sibling') for (const slot of form.share) person[slot] = anchor[slot]
      if (fresh) {
        await data.savePerson(person)
        undo(() => data.deletePerson(person.id))
      } else if (kind === 'child' || kind === 'sibling') {
        const before = { ...other! }
        await data.savePerson(person)
        undo(async () => { const now = find(person.id); if (now) await data.savePerson({ ...now, dadId: before.dadId ?? '', momId: before.momId ?? '' }) })
      }
      if (kind === 'parent') {
        const before = anchor[form.slot] ?? ''
        await data.savePerson({ ...anchor, [form.slot]: person.id })
        undo(async () => { const now = find(anchor.id); if (now) await data.savePerson({ ...now, [form.slot]: before }) })
        if (form.adopted) await event(undo, { type: 'Adopted By', pId: anchor.id, oId: person.id, date: form.adoptedOn })
      }
      if (kind === 'child' && form.adopted) {
        for (const parent of adoptive) await event(undo, { type: 'Adopted By', pId: person.id, oId: parent.id, date: form.adoptedOn })
      }
      if (kind === 'spouse') {
        await event(undo, { type: 'Marriage', pId: anchor.id, oId: person.id, date: form.wedOn })
        if (form.divorced) await event(undo, { type: 'Divorce', pId: anchor.id, oId: person.id, date: form.divorcedOn })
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

  return { history, busy, message, find, freeSlots, roleOf, spouses, blocked, apply, undo }
}
export type Edits = ReturnType<typeof useEdits>
