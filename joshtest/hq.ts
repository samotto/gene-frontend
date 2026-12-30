// Gene HQ: the administrators' own list of tasks, features and questions about Gene itself.
// It holds no family records. On the real site it is kept by the API and only a site Admin can
// open it. On the test family it lives in this browser and starts empty.
import http from '../src/api/http'
import { storage } from './mode'

export type HqKind = 'task' | 'feature' | 'question'
export interface HqItem {
  id: string, kind: HqKind, text: string, answer: string, who: number | null, feature_id: string | null,
  done: boolean, create_time: string, done_time: string | null
}
export interface HqPerson { id: number, name: string }
export type HqChange = Partial<Pick<HqItem, 'text' | 'answer' | 'who' | 'feature_id' | 'done'>>

const KEY = storage + ':hq'
const read = (): HqItem[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] } }
const write = (items: HqItem[]) => { try { localStorage.setItem(KEY, JSON.stringify(items)) } catch { /* keep going without storage */ } }

export function hqApi(demo: boolean, people: HqPerson[]) {
  if (!demo) return {
    list: async () => (await http.get<{ items: HqItem[], people: HqPerson[] }>('/hq')).data,
    add: async (item: Pick<HqItem, 'id' | 'kind' | 'text'> & HqChange) => (await http.post<HqItem>('/hq', item)).data,
    change: async (id: string, fields: HqChange) => (await http.put<HqItem>('/hq/' + id, fields)).data,
    remove: async (id: string) => void await http.delete('/hq/' + id),
  }
  return {
    list: async () => ({ items: read(), people }),
    add: async (item: Pick<HqItem, 'id' | 'kind' | 'text'> & HqChange) => {
      const made: HqItem = { answer: '', who: null, feature_id: null, done: false, ...item, create_time: new Date().toISOString(), done_time: item.done ? new Date().toISOString() : null }
      write([...read(), made])
      return made
    },
    change: async (id: string, fields: HqChange) => {
      const items = read(), item = items.find(i => i.id === id)
      if (!item) throw new Error('gone')
      if (fields.done !== undefined && fields.done !== item.done) item.done_time = fields.done ? new Date().toISOString() : null
      Object.assign(item, fields)
      write(items)
      return item
    },
    remove: async (id: string) => write(read().filter(i => i.id !== id).map(i => i.feature_id === id ? { ...i, feature_id: null } : i)),
  }
}
