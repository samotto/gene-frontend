// Runs /joshtest/ on the fictional family with no server at all. Every request
// the app would send to the Gene API is answered here from the browser's own
// storage, so nothing typed into the test family can reach a real one.
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import http from '../../src/api/http'
import type { DataResponse } from '../../src/types/models'
import { buildFamily, demoAccount } from './family'

const KEY = 'gene:joshtest:test-family:v2'
type Collection = 'persons' | 'events' | 'locations'

function load(): DataResponse {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved) return JSON.parse(saved)
  } catch { /* storage unavailable or corrupt: start fresh */ }
  return buildFamily()
}
let family = load()
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(family)) } catch { /* keep working in memory */ }
}
export function resetTestFamily() {
  try { localStorage.removeItem(KEY) } catch { /* nothing stored */ }
  family = buildFamily()
}

export function installTestFamily() {
  http.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const reply = (data: unknown, status = 200): AxiosResponse => ({ data, status, statusText: '', headers: {}, config })
    const fail = (status: number, detail: unknown): never => {
      throw new AxiosError('Request failed with status code ' + status, 'ERR_BAD_REQUEST', config, null, reply({ detail }, status))
    }
    const method = (config.method ?? 'get').toLowerCase()
    const path = (config.url ?? '').split('?')[0]
    if (path === '/users/me') return reply(demoAccount)
    if (path === '/auth/logout') return reply({ message: 'Logged out' })
    if (path === '/family' && method === 'get') return reply(family)

    const edit = path.match(/^\/family\/(person|event|location)$/)
    if (edit && (method === 'post' || method === 'put')) {
      const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data
      const name = (edit[1] + 's') as Collection
      const item = body[edit[1]]
      if (family.versions[name] !== body.version) fail(409, { message: 'The ' + name + ' collection has changed', version: family.versions[name] })
      const index = family[name].findIndex(current => current.id === item.id)
      if (method === 'post' ? index >= 0 : index < 0) fail(method === 'post' ? 409 : 404, 'Object mismatch')
      family = { ...family, [name]: method === 'post' ? [...family[name], item] : family[name].map((current, i) => i === index ? item : current),
        versions: { ...family.versions, [name]: body.version + 1 } }
      save()
      return reply({ item, version: body.version + 1 }, method === 'post' ? 201 : 200)
    }
    const remove = path.match(/^\/family\/(person|event|location)\/([^/]+)$/)
    if (remove && method === 'delete') {
      const name = (remove[1] + 's') as Collection, target = remove[2]
      if (family.versions[name] !== Number(config.params?.version)) fail(409, 'The ' + name + ' collection has changed')
      if (!family[name].some(item => item.id === target)) fail(404, 'Object not found')
      const next = { ...family, [name]: family[name].filter(item => item.id !== target), versions: { ...family.versions } }
      next.versions[name]++
      // Same clean-up of references as the real API.
      if (name === 'persons') {
        next.persons = next.persons.map(p => ({ ...p, dadId: p.dadId === target ? '' : p.dadId ?? '', momId: p.momId === target ? '' : p.momId ?? '' }))
        next.events = next.events.filter(e => e.pId !== target).map(e => ({ ...e, oId: e.oId === target ? '' : e.oId ?? '' }))
        next.versions.events++
      } else if (name === 'locations') {
        next.events = next.events.map(e => ({ ...e, locId: e.locId === target ? '' : e.locId ?? '' }))
        next.versions.events++
      }
      family = next
      save()
      return reply({ message: remove[1] + ' deleted', versions: family.versions })
    }
    if (/\/attachments$/.test(path) && method === 'get') return reply([])
    return fail(403, 'Not available in the test family')
  }
}
