import type { Event } from '../src/types/models'

/** The icon for each type of event, wherever events are listed. */
export const eventIcons: Record<string, string> = { Birth: 'mdi-baby-face-outline', Death: 'mdi-flower-outline', Marriage: 'mdi-heart', Divorce: 'mdi-heart-broken',
  'Adopted By': 'mdi-home-heart', Baptism: 'mdi-water-outline', Confirmation: 'mdi-water-outline', Move: 'mdi-map-marker-path', Enlist: 'mdi-shield-outline',
  Graduation: 'mdi-school-outline', Employment: 'mdi-briefcase-outline', Retirement: 'mdi-briefcase-outline', Citizenship: 'mdi-passport', Funeral: 'mdi-candle' }
/** Hard news belongs on the person's timeline, but isn't announced to the family. Nor is an event marked `quiet`. */
const hard = new Set(['Death', 'Funeral', 'Divorce', 'Accident', 'Surgery', 'Illness', 'Diagnosis', 'Hospital stay', 'Miscarriage', 'Stillbirth'])
export const offNews = (event: Event) => event.quiet === true || hard.has(event.type ?? '')
