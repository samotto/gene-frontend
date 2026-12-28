// What can go on a timeline: the kinds of event Gene knows, the names families have for them, and a family's own.
import type { Event } from '../src/types/models'
import { plain } from './places'

/** `names` are kept as chosen, so a quinceañera stays a quinceañera. `words` only help someone find it.
 * `hard` ones are sad or private: they go on the timeline, but aren't announced on the New page. */
interface Kind { type: string, icon: string, names?: string[], words?: string[], hard?: boolean }
export const GROUPS: [title: string, kinds: Kind[]][] = [
  ['Birth and childhood', [
    { type: 'Birth', icon: 'baby-face-outline', words: ['born', 'baby'] },
    { type: 'Adopted By', icon: 'home-heart', words: ['adoption', 'fostered', 'foster'] },
    { type: 'Naming Ceremony', icon: 'card-text-outline', names: ['Namkaran', 'Aqiqah', 'Simchat Bat', 'Outdooring', 'Nwaran', 'Oshichiya'], words: ['name giving', 'baby naming'] },
    { type: 'Childhood Celebration', icon: 'balloon', names: ['First Birthday', 'Full Month', 'Red Egg and Ginger Party', 'Baek-il', 'Doljanchi', 'Zhuazhou', 'Annaprashan', 'Pasni', 'Okuizome', 'Shichi-Go-San'], words: ['birthday', '100 days', 'hundred days', 'first rice', 'first food', 'manyue', 'dol'] },
    { type: 'First Haircut', icon: 'content-cut', names: ['Mundan', 'Upsherin', 'Chudakarana', 'Cukur Jambul', 'Postrzyżyny'] },
    { type: 'Circumcision', icon: 'star-four-points-outline', hard: true, names: ['Brit Milah', 'Bris', 'Khitan', 'Sünnet', 'Tuli'] },
  ]],
  ['Love and family', [
    { type: 'Engagement', icon: 'ring', names: ['Roka', 'Mangni', 'Nişan', 'Yuino', 'Vort', 'Lobola', 'Knocking Ceremony', 'Betrothal'], words: ['engaged', 'proposal', 'proposed', 'fiance'] },
    { type: 'Marriage', icon: 'heart', names: ['Nikah', 'Anand Karaj', 'Vivaha', 'Customary Marriage', 'Traditional Wedding', 'Civil Partnership', 'Common-Law Marriage', 'Handfasting', 'Elopement'], words: ['wedding', 'married', 'husband', 'wife', 'spouse', 'domestic partnership', 'civil union', 'shaadi', 'boda'] },
    { type: 'Anniversary', icon: 'party-popper', names: ['Silver Anniversary', 'Golden Anniversary', 'Diamond Anniversary', 'Vow Renewal'], words: ['wedding anniversary'] },
    { type: 'Separation', icon: 'call-split', hard: true, words: ['separated', 'split up'] },
    { type: 'Divorce', icon: 'heart-broken', hard: true, names: ['Annulment'], words: ['divorced', 'get', 'talaq'] },
    { type: 'Reunion', icon: 'account-group-outline', words: ['family reunion', 'gathering'] },
  ]],
  ['Growing up and faith', [
    { type: 'Baptism', icon: 'water-outline', names: ['Christening', 'Dedication'], words: ['baptized', 'baptised'] },
    { type: 'First Communion', icon: 'glass-wine', names: ['First Holy Communion'], words: ['eucharist'] },
    { type: 'Confirmation', icon: 'hand-heart-outline', names: ['Chrismation'] },
    { type: 'Bar or Bat Mitzvah', icon: 'script-text-outline', names: ['Bar Mitzvah', 'Bat Mitzvah', 'B’nai Mitzvah'], words: ['torah'] },
    { type: 'Sacred Thread Ceremony', icon: 'infinity', names: ['Upanayana', 'Janeu', 'Bratabandha'] },
    { type: 'Coming of Age', icon: 'crown-outline', names: ['Quinceañera', 'Sweet Sixteen', 'Debut', 'Seijin-shiki', 'Gwallye', 'Guan Li', 'Ji Li', 'Sunrise Ceremony', 'Kinaaldá', 'Ulwaluko', 'Half-Sari Ceremony', 'Debutante Ball'], words: ['rite of passage', '15th birthday', 'cotillion', 'initiation'] },
    { type: 'Religious Initiation', icon: 'hands-pray', names: ['Amrit Sanchar', 'Navjote', 'Refuge Ceremony'], words: ['khalsa', 'sedreh pushi'] },
    { type: 'Conversion', icon: 'compass-outline', names: ['Shahada', 'Giyur'], words: ['converted', 'joined the faith', 'revert'] },
    { type: 'Ordination', icon: 'book-open-variant', names: ['Shinbyu', 'Semikhah', 'Diksha'], words: ['priest', 'monk', 'nun', 'rabbi', 'pastor', 'minister', 'vows'] },
    { type: 'Pilgrimage', icon: 'walk', names: ['Hajj', 'Umrah', 'Camino de Santiago', 'Kumbh Mela', 'Arbaeen', 'Char Dham'] },
  ]],
  ['School and work', [
    { type: 'Started School', icon: 'bag-personal-outline', names: ['Einschulung', 'Vidyarambham'], words: ['first day of school', 'kindergarten', 'university', 'college'] },
    { type: 'Graduation', icon: 'school-outline', words: ['graduated', 'degree', 'diploma', 'college', 'university'] },
    { type: 'Apprenticeship', icon: 'hammer-wrench', words: ['trade', 'trained'] },
    { type: 'Employment', icon: 'briefcase-outline', words: ['job', 'work', 'hired', 'career', 'promotion'] },
    { type: 'New Business', icon: 'storefront-outline', words: ['opened a shop', 'company', 'farm', 'restaurant'] },
    { type: 'Award', icon: 'trophy-outline', words: ['prize', 'medal', 'honor', 'honour', 'won'] },
    { type: 'Retirement', icon: 'beach', words: ['retired', 'pension'] },
  ]],
  ['Home and travel', [
    { type: 'Move', icon: 'map-marker-path', words: ['moved', 'relocated'] },
    { type: 'New Home', icon: 'home-outline', names: ['Housewarming', 'Griha Pravesh'], words: ['bought a house', 'built a house'] },
    { type: 'Immigration', icon: 'ferry', names: ['Aliyah'], words: ['immigrated', 'emigrated', 'emigration', 'migration', 'arrived', 'ellis island', 'visa'] },
    { type: 'Displacement', icon: 'tent', hard: true, names: ['Internment', 'Exile', 'Evacuation'], words: ['refugee', 'fled', 'war', 'partition', 'forced removal'] },
    { type: 'Citizenship', icon: 'passport', names: ['Naturalization'], words: ['citizen', 'naturalisation', 'oath'] },
    { type: 'Name Change', icon: 'signature-freehand', words: ['changed name', 'renamed'] },
    { type: 'Trip', icon: 'bag-suitcase-outline', words: ['travel', 'vacation', 'holiday', 'honeymoon', 'journey'] },
  ]],
  ['Service', [
    { type: 'Enlist', icon: 'shield-outline', names: ['Drafted', 'National Service'], words: ['enlisted', 'army', 'navy', 'air force', 'marines', 'military', 'conscription', 'joined up'] },
    { type: 'Deployment', icon: 'airplane', words: ['deployed', 'war', 'tour of duty', 'posted overseas', 'military', 'army', 'navy'] },
    { type: 'Discharge', icon: 'shield-check-outline', words: ['veteran', 'demobilized', 'came home', 'military', 'army', 'navy'] },
  ]],
  ['Health', [
    { type: 'Accident', icon: 'alert-outline', hard: true, words: ['crash', 'injury', 'injured', 'hurt'] },
    { type: 'Illness', icon: 'thermometer', hard: true, names: ['Diagnosis', 'Hospital Stay'], words: ['sick', 'disease', 'diagnosed', 'hospital', 'cancer'] },
    { type: 'Surgery', icon: 'hospital-box-outline', hard: true, words: ['operation', 'transplant', 'hospital'] },
  ]],
  ['Death and remembrance', [
    { type: 'Death', icon: 'flower-outline', hard: true, words: ['died', 'passed away'] },
    { type: 'Pregnancy Loss', icon: 'flower-tulip-outline', hard: true, names: ['Miscarriage', 'Stillbirth'] },
    { type: 'Funeral', icon: 'candle', hard: true, names: ['Janazah', 'Homegoing', 'Wake', 'Tangihanga', 'Nine-Night', 'Shiva', 'Celebration of Life'], words: ['viewing', 'visitation', 'mourning'] },
    { type: 'Burial', icon: 'grave-stone', hard: true, words: ['buried', 'interment', 'cemetery', 'grave'] },
    { type: 'Cremation', icon: 'fire', hard: true, names: ['Antyesti'], words: ['cremated', 'ashes'] },
    { type: 'Memorial', icon: 'candelabra', hard: true, names: ['Yahrzeit', 'Unveiling', 'Jesa', 'Giỗ', 'Shraddha', 'Pasiyam', 'Babang Luksa', 'Forty-Day Memorial', 'Qingming', 'Obon', 'Día de los Muertos'], words: ['death anniversary', 'remembrance', 'day of the dead'] },
  ]],
]

const kinds = GROUPS.flatMap(([, list]) => list)
/** Every recorded name that Gene has an icon for. */
const known = new Map<string, { kind: Kind, title: string }>()
for (const kind of kinds) for (const title of [kind.type, ...kind.names ?? []]) known.set(plain(title), { kind, title })
/** The tree and the family list look these up by type, so another name for one is kept beside it instead. */
const FIXED = ['Birth', 'Death', 'Marriage', 'Divorce', 'Adopted By']

/** What an event is, as it is saved. `called` is the family's word for a type the tree needs; `emoji` marks one of their own, and `quiet` keeps it off the New page. */
export interface Choice { type: string, called?: string, emoji?: string, quiet?: boolean }
export const choiceOf = (e: Event): Choice => ({ type: e.type ?? '', ...(typeof e.called === 'string' && e.called ? { called: e.called } : {}), ...(typeof e.emoji === 'string' && e.emoji ? { emoji: e.emoji } : {}), ...(e.quiet === true ? { quiet: true } : {}) })
/** The name to show for an event: the family's word when they have one. */
export const calledOf = (e: Event) => choiceOf(e).called || e.type || ''
export const iconOf = (e: Event) => 'mdi-' + (known.get(plain(e.type ?? ''))?.kind.icon ?? 'calendar-blank-outline')
export const emojiOf = (e: Event) => known.has(plain(e.type ?? '')) ? '' : choiceOf(e).emoji ?? ''

/** Whether this is one of Gene's own general types, not a tradition's name or something a family added. */
export const isGeneral = (type: string) => kinds.some(kind => kind.type === type)
/** Hard news belongs on the person's timeline, but isn't announced to the family. Nor is an event marked `quiet`. */
export const offNews = (e: Event) => e.quiet === true || !!known.get(plain(e.type ?? ''))?.kind.hard

/** The types a family has added, read from the events that use them, most used first. */
export function ownTypes(events: Event[]): Choice[] {
  const found = new Map<string, { spelling: Map<string, number>, emoji: Map<string, number>, count: number, quiet: number }>()
  const add = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1)
  const top = (map: Map<string, number>) => [...map].sort((a, b) => b[1] - a[1])[0]?.[0]
  for (const e of events) {
    const key = plain(e.type ?? '')
    if (!key || known.has(key)) continue
    const own = found.get(key) ?? { spelling: new Map(), emoji: new Map(), count: 0, quiet: 0 }
    own.count++
    if (e.quiet === true) own.quiet++
    add(own.spelling, e.type!)
    if (emojiOf(e)) add(own.emoji, emojiOf(e))
    found.set(key, own)
  }
  return [...found.values()].sort((a, b) => b.count - a.count).map(own => ({ type: top(own.spelling)!, ...(own.emoji.size ? { emoji: top(own.emoji) } : {}), ...(own.quiet * 2 > own.count ? { quiet: true } : {}) }))
}
/** The choice these words already name, so a second version of it isn't made. */
export function findType(text: string, own: Choice[]): Choice | undefined {
  const key = plain(text), hit = known.get(key)
  return hit ? choose(hit.kind, hit.title) : own.find(c => plain(c.type) === key)
}
const choose = (kind: Kind, title: string): Choice => title === kind.type || !FIXED.includes(kind.type) ? { type: title } : { type: kind.type, called: title }

/** Whether two words are the same but for a slip of the finger: one letter wrong, missing, extra or swapped. */
function slip(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
}
/** How well typed words fit a name, from 0 (not at all) to 10 (exactly). */
function fit(text: string, label: string) {
  const typed = plain(text), name = plain(label)
  if (typed === name || typed.replace(/ /g, '') === name.replace(/ /g, '')) return 10
  if (name.startsWith(typed)) return 8
  const words = typed.split(' '), names = name.split(' ')
  if (words.every(w => names.some(n => n.startsWith(w)))) return 6
  if (typed.length > 3 && name.includes(typed)) return 3
  if (typed.length > 3 && words.every(w => names.some(n => n.startsWith(w) || (w.length > 3 && (slip(w, n) || slip(w, n.slice(0, w.length))))))) return 2
  return 0
}

export interface Row { key: string, choice: Choice, title: string, hint: string, icon: string, emoji: string }
const row = (kind: Kind, title: string): Row => ({ key: title, choice: choose(kind, title), title: title === 'Adopted By' ? 'Adoption' : title, icon: 'mdi-' + kind.icon, emoji: '',
  hint: title !== kind.type ? kind.type : (kind.names ?? []).slice(0, 3).join(', ') })
const ownRow = (c: Choice): Row => ({ key: 'own:' + c.type, choice: c, title: c.type, hint: 'Added by your family', icon: 'mdi-calendar-blank-outline', emoji: c.emoji ?? '' })

/** Everything to choose from, in groups, with the family's own first. */
export const listed = (own: Choice[]): [string, Row[]][] => [
  ...(own.length ? [['Your family’s own', own.map(c => ({ ...ownRow(c), hint: '' }))] as [string, Row[]]] : []),
  ...GROUPS.map(([title, list]): [string, Row[]] => [title, list.map(kind => row(kind, kind.type))]),
]
/** What typed words find, best first. A tradition's own name brings the general type along below it. */
export function search(text: string, own: Choice[]): Row[] {
  const found: { row: Row, score: number }[] = own.map(c => ({ row: ownRow(c), score: fit(text, c.type) + .5 }))
  for (const kind of kinds) {
    const names = (kind.names ?? []).map(title => ({ row: row(kind, title), score: fit(text, title) }))
    const best = Math.max(0, ...names.map(n => n.score))
    const main = Math.max(fit(text, kind.type), kind.type === 'Adopted By' ? fit(text, 'Adoption') : 0) + .4
    const words = Math.max(0, ...(kind.words ?? []).map(w => fit(text, w))) + .2
    found.push({ row: row(kind, kind.type), score: Math.max(main, words, best - .1) }, ...names)
  }
  // Near misses are only worth showing when nothing fits properly.
  const good = found.some(f => f.score >= 5) ? 5 : 1
  return found.filter(f => f.score >= good).sort((a, b) => b.score - a.score).map(f => f.row)
}

// ---- Emoji for a family's own types ----
export const EMOJI: [emoji: string, words: string][] = ([
  '⭐ star special favorite', '🎉 party celebration', '🎂 birthday cake', '🎈 balloon', '🎁 gift present', '🎄 christmas tree', '🕎 hanukkah menorah', '🪔 diwali lamp', '🌙 eid ramadan moon', '🧧 lunar new year red envelope', '🎃 halloween', '🦃 thanksgiving turkey', '🎆 fireworks new year july',
  '❤️ love heart', '💍 ring', '💌 letter love wrote', '👶 baby grandchild', '👵 grandma', '👴 grandpa', '👨‍👩‍👧‍👦 family', '🤝 met friend friendship', '🫂 hug together', '🕊️ peace dove', '🙏 prayer blessing', '🕯️ candle',
  '🐶 dog puppy pet', '🐱 cat kitten pet', '🐴 horse riding', '🐄 cow cattle farm', '🐔 chicken hen', '🐝 bee honey', '🐟 fish fishing fry', '🎣 fishing trip', '🦌 deer hunting hunt', '🌻 flower sunflower garden', '🌳 tree planted', '🌾 harvest wheat farm', '🍇 grapes wine',
  '🍳 cooking recipe cook', '🍞 bread baking', '🥧 pie', '🍝 pasta dinner', '🍜 noodles', '🍖 barbecue bbq cookout', '☕ coffee', '🍺 beer brewery',
  '🏠 house home', '🏡 cottage cabin', '🔑 key keys', '🚗 car drive license', '🚜 tractor', '🚚 truck', '🏍️ motorcycle motorbike', '🚲 bike bicycle', '🚂 train railway railroad', '✈️ plane flight flew', '🚢 ship voyage', '⛵ boat sailing sail', '🏕️ camping camp', '🏖️ beach', '🏔️ mountain climb hike', '🗺️ map adventure', '🌍 world travel abroad',
  '⚽ soccer football goal', '🏈 football', '🏀 basketball', '⚾ baseball', '🏏 cricket', '🎾 tennis', '🏊 swimming swim', '🏃 marathon race run running', '🥋 martial arts karate', '⛳ golf', '🎳 bowling', '♟️ chess', '🏆 trophy championship won', '🥇 medal first',
  '🎵 music song', '🎸 guitar band', '🎹 piano recital', '🎻 violin', '🎤 singing sang concert', '💃 dance dancing', '🎭 play theater theatre', '🎨 art painting', '🎬 film movie', '📷 photo photograph', '📚 book books published', '✍️ writing wrote', '📰 newspaper news', '📺 tv television',
  '🧵 sewing quilt', '🧶 knitting', '🔨 built build', '🔧 repair fixed', '💻 computer', '🔬 science discovery', '🚀 rocket space', '💡 idea invention', '💰 money lottery', '⚖️ court law trial', '🗳️ election vote voted', '🚒 fire firefighter', '🌪️ tornado storm hurricane', '🌊 flood sea', '❄️ snow blizzard winter', '🌈 pride rainbow', '🪦 grave', '💪 recovery strong recovered',
]).map(line => { const at = line.indexOf(' '); return [line.slice(0, at), line.slice(at + 1)] })
/** The emoji whose words fit what was typed, best guess first. */
export const suggestEmoji = (text: string) => {
  const typed = plain(text).split(' ').filter(w => w.length > 2)
  const score = (words: string) => { const all = words.split(' '); return typed.reduce((n, w) => n + (all.includes(w) ? 2 : all.some(x => x.startsWith(w) || (x.length > 3 && w.startsWith(x))) ? 1 : 0), 0) }
  return EMOJI.map(([emoji, words]) => ({ emoji, n: score(words) })).filter(x => x.n).sort((a, b) => b.n - a.n).map(x => x.emoji)
}
/** The last emoji in some text, whole, so skin tones, families and flags aren't cut apart. */
export function emojiIn(text: string) {
  const parts = 'Segmenter' in Intl ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map(s => s.segment) : [...text]
  return parts.filter(s => /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\ufe0f?\u20e3/u.test(s)).pop() ?? ''
}
