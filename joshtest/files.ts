// A person's files: photos and documents kept with their record on the Gene API.
import http from '../src/api/http'

export interface FileItem {
  id: string
  filename: string
  content_type: string
  size: number
  date: string | null
  comment: string
}
export const ACCEPT = 'image/jpeg,image/png,image/gif,image/webp,application/pdf'
export const isImage = (item: { content_type: string }) => item.content_type.startsWith('image/')
const base = (personId: string) => `/family/person/${personId}/attachments`

export const listFiles = async (personId: string) => (await http.get<FileItem[]>(base(personId))).data
export async function uploadFile(personId: string, file: File, date = '', comment = '') {
  const body = new FormData()
  body.append('file', file)
  if (date) body.append('attachment_date', date)
  body.append('comment', comment)
  return (await http.post<FileItem>(base(personId), body, { timeout: 120000 })).data
}
export const updateFile = async (personId: string, id: string, date: string, comment: string) =>
  (await http.put<FileItem>(`${base(personId)}/${id}`, { date: date || null, comment })).data
export const deleteFile = (personId: string, id: string) => { forget(personId, id); return http.delete(`${base(personId)}/${id}`) }

// File contents need the signed-in session, so they are fetched once and shown from memory.
const cache = new Map<string, Promise<string>>()
export function contentUrl(personId: string, id: string) {
  const key = personId + '/' + id
  let url = cache.get(key)
  if (!url) {
    url = http.get<Blob>(`${base(personId)}/${id}/content`, { responseType: 'blob', timeout: 120000 }).then(r => URL.createObjectURL(r.data))
    url.catch(() => cache.delete(key))
    cache.set(key, url)
  }
  return url
}
function forget(personId: string, id: string) {
  const key = personId + '/' + id
  cache.get(key)?.then(url => URL.revokeObjectURL(url)).catch(() => {})
  cache.delete(key)
}

/** A square-ish small JPEG for a profile photo, so every card doesn't have to load a full-size picture. */
export async function shrink(source: Blob, filename: string, edge = 640): Promise<File> {
  const bitmap = await createImageBitmap(source)
  const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', .86))
  if (!blob) throw new Error('Could not read that picture')
  return new File([blob], filename.replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' })
}

export function size(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB'
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
}
export const failure = (err: unknown, fallback: string) => {
  const detail = (err as { response?: { data?: { detail?: unknown } } }).response?.data?.detail
  return typeof detail === 'string' ? detail : fallback
}

/**
 * Makes a picture already in someone's files usable as their profile photo. A big one is
 * copied down to a small one first, so cards across the tree stay quick; `copy` is that new file.
 */
export async function asPhoto(personId: string, item: FileItem): Promise<{ id: string, copy?: FileItem }> {
  if (item.size <= 400 * 1024) return { id: item.id }
  const blob = await (await fetch(await contentUrl(personId, item.id))).blob()
  const small = await shrink(blob, item.filename.replace(/\.[^.]*$/, '') + ' (profile)')
  const copy = await uploadFile(personId, small, item.date ?? '', 'Profile photo')
  return { id: copy.id, copy }
}
