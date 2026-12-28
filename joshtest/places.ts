import type { Location } from '../src/types/models'

export const placeLabel = (l?: Location) => l ? [l.name, l.city, l.state].filter(Boolean).join(', ') : ''
/** Compares places the way a person would: capitals, accents, spacing and punctuation don't count. */
export const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** Places already recorded that these words name. More than one means the words don't settle which. */
export function findPlace(text: string, places: Location[]) {
  const wanted = plain(text)
  if (!wanted) return []
  const whole = places.filter(l => plain(placeLabel(l)) === wanted)
  if (whole.length) return whole.slice(0, 1)
  return places.filter(l => plain(l.name ?? '') === wanted || plain([l.name, l.city].filter(Boolean).join(' ')) === wanted)
}
