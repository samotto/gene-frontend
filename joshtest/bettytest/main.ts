// The simple page for an older relative: what would you like to do, then one question per screen.
// Published only with the josh preview: at /josh/hello/ for anyone, and at /josh/bettytest/ for Betty. It saves stories and pictures to the signed-in family;
// save.ts limits what it can change. /josh/bettytest/?test shows the made-up family, kept in this browser.
import { isAxiosError } from 'axios'
import '@fontsource-variable/dm-sans'
import './style.css'
import http from '../../src/api/http'
import { AUTH_TOKEN_KEY, logout, type AuthUser } from '../../src/api/auth'
import { fetchAllData } from '../../src/api/data'
import type { Event, Location, Person } from '../../src/types/models'
import { contentUrl, isImage, listFiles, noteOn, type FileItem } from '../files'
import { matches } from '../kin'
import { dateLabel } from '../dateInput'
import { name } from '../names'
import { installTestFamily } from '../demo/api'
import { setLimited } from './save'
import { claimLink, whoseLink } from '../links'
import { allStories, heading, teller, toldAbout, toldBy, type Told } from '../stories'
import { around, questions, search, short, type Someone } from './family'
import { canListen, listen } from './listen'
import { branches, branchName, branchQuestion, relation, relations, sharedParents } from './relations'
import { asksLiving, birthday, partnersOf, plan, sideOf, unclear, type Answers, type Living, type Slot } from './join'
import { birthdayBody, faceTile, familyBody, personScreen, whose } from './see'
import { addPerson, removePerson, savePicture, saveStory, type Added, type Work } from './save'

const test = new URLSearchParams(location.search).has('test')
if (test) installTestFamily()
// Whose page this is comes from the address: /bettytest/ looks for a Betty in the signed-in family.
const wanted = test ? 'peggy' : /([a-z]+)test\/?(?:index\.html)?$/i.exec(location.pathname)?.[1]?.toLowerCase() ?? ''

type Task = 'story' | 'photo' | 'read' | 'person'
type Folder = Task | 'see'
/** `over` means it is saved to the family. `me` is who was using the page. */
interface Draft extends Work, Answers, Added { id: number, kind: Task, me?: string, step?: string, over?: boolean, who?: string[], q?: string, title?: string, asked?: boolean, isNew?: boolean, known?: string, fix?: boolean, read?: string
  /** The person whose simplified view this was started from, to go back to. */
  from?: string }
/** `key` is this device's own sign-in, from a texted link. `hi`, her name, is kept on this device only, for the day the sign-in is lost. */
interface State { n: number, drafts: Draft[], cur: number | null, me: string, key?: string, hi?: string }
const fresh = (): State => ({ n: 0, drafts: [], cur: null, me: '' })

const app = document.getElementById('app')!, file = document.getElementById('file') as HTMLInputElement
const field = (id: string) => document.getElementById(id) as HTMLInputElement | null
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const svg = (p: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`
const icon = {
  right: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'), left: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'), check: svg('<path d="m5 13 4.5 4.5L19 7"/>'),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'), ear: svg('<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/>'),
  story: svg('<path d="M4 5h16v11H11l-5 4v-4H4z"/>'), photo: svg('<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="m4 17 5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="9.500" r="1"/>'),
  read: svg('<path d="M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14"/>'), person: svg('<circle cx="12" cy="8" r="4"/><path d="M4.500 20c.6-4 3.500-6 7.500-6s6.900 2 7.500 6"/>'),
  cake: svg('<path d="M4 20v-7.500a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2V20M2.500 20h19M4 15.500c1.600 1.300 3.200 1.300 4.800 0 1.600 1.300 3.200 1.300 4.800 0 1.600 1.300 3.200 1.300 4.800 0M12 10.500V7.500M12 4.800c-.9-1-.5-2 0-2.600.5.600.9 1.600 0 2.600z"/>'),
  faces: svg('<circle cx="8" cy="9" r="3.200"/><circle cx="17" cy="10" r="2.600"/><path d="M2.500 19c.5-3.200 2.600-4.800 5.500-4.800s5 1.600 5.500 4.800M15 15c3-.6 5.500.8 6 3.800"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'), minus: svg('<path d="M5 12h14"/>'),
  tree: svg('<rect x="8.5" y="3" width="7" height="5.500" rx="1.2"/><rect x="2.500" y="15.500" width="7" height="5.500" rx="1.2"/><rect x="14.500" y="15.500" width="7" height="5.500" rx="1.2"/><path d="M12 8.500V12M6 15.500V12h12v3.500"/>'),
  cam: svg('<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/>'),
}
const swoop = '<svg class="s" viewBox="0 0 90 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C43 0 41 60 90 60H0Z"/></svg>'
const tasks: Record<Folder, { tab: string, label: string, note: string, icon: string }> = {
  story: { tab: 'Stories', label: 'Tell a story', note: 'Just talk. We’ll write it down.', icon: icon.story },
  photo: { tab: 'Pictures', label: 'Add a picture', note: 'Photos, letters, old papers.', icon: icon.photo },
  person: { tab: 'People', label: 'Add a person', note: 'A new baby, or anyone missing.', icon: icon.person },
  see: { tab: 'Family', label: 'See your family', note: 'Faces, and who’s who.', icon: icon.person },
  read: { tab: 'Read', label: 'Read a family story', note: 'See what the others told.', icon: icon.read },
}

// What has been entered, kept in this browser so stopping halfway loses nothing.
const KEY = test ? 'gene:josh:bettytest:test' : 'gene:device:' + import.meta.env.BASE_URL
let state = fresh()
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { /* start fresh */ }
// An earlier version kept a relative's mobile number here. Nothing uses it now, so it is removed.
if ('help' in state) { delete state.help; try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* gone from memory at least */ } }
// The first version of this page kept finished things in the browser only. Offer those again, to be saved for real.
for (const d of state.drafts) if (d.over && !d.kept) { d.over = false; d.step = d.kind === 'photo' ? 'photo-who' : 'story-check' }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* no room: it stays in memory until saved */ } }
const draft = () => state.drafts.find(d => d.id === state.cur)
const worth = (d: Draft) => d.kind === 'story' ? d.text || d.who?.length && !d.from : d.kind === 'photo' ? d.img : d.kind === 'person' ? d.first?.trim() && !d.known : false

let people: Person[] = [], events: Event[] = [], places: Location[] = [], kin: Someone[] = [], told: Told[] = [], canSave = false, busy = false, me: Person | undefined
/** Someone has just signed this device in, and is setting it up for a relative. */
let settingUp = false
const myName = () => me ? short(me) : ''
const someone = (id = ''): Someone => kin.find(p => p.id === id) ?? { id, name: id.replace(/^new:/, ''), rel: 'Not in Gene yet', kind: 'other', rank: 999 }
const mine = (id?: string) => !!me && id === me.id
const cap = (t: string) => t.trim().replace(/(^|\s)\p{Ll}/gu, c => c.toUpperCase())
const titled = (d: Draft) => d.title || (mine(d.who?.[0]) ? myName() : someone(d.who?.[0]).name)

interface Readable { id: string, title: string, by: string, text: string, about?: string, photo?: { owner: string, id: string } }
const shelf = (from?: string): Readable[] => [
  ...(from ? toldAbout(from, people) : told).map(({ story, owner }) => ({ id: story.id, title: heading(story), by: me && teller(story, people)?.id === me.id ? 'You' : toldBy(story, people), text: story.text, about: owner.id, photo: story.photos?.[0] ? { owner: owner.id, id: story.photos[0] } : undefined })),
]

// Moving around. Every screen has its own #name, so the device's own back button works too.
let msg = '', other = false, typing = false, find = '', shown = ''
let trail: string[] = []
function go(step: string) {
  const d = draft()
  if (d && step.startsWith(d.kind + '-')) d.step = step
  save()
  msg = ''; other = false; find = ''
  if (location.hash === '#' + step) draw(); else location.hash = step
}
function start(kind: Task, extra: Partial<Draft> = {}, step?: string) {
  state.drafts = state.drafts.filter(d => worth(d) && !d.over)
  state.drafts.push({ id: ++state.n, kind, me: state.me, ...extra })
  state.cur = state.n
  typing = false
  go(step ?? { story: 'story-who', photo: 'photo-get', read: 'read-list', person: 'person-name' }[kind])
}
/** Saves to the family, and says thank you only once that has worked. */
async function finish() {
  const d = draft()!
  if (busy) return
  if (!canSave) return nag('This Gene account can’t save. Your words are safe on this device.')
  busy = true
  const real = (d.who ?? []).filter(id => people.some(p => p.id === id)), owner = real[0] ?? me!.id, by = name(me!)
  app.innerHTML = step(d, { cls: 'saving', h: 'Saving…' })
  try {
    if (d.kind === 'story') {
      const title = titled(d)
      // A story that names its teller belongs on their page too.
      take(await saveStory(d, owner, { title, by, by_id: me!.id, with: owner !== me!.id && title.includes(myName()) ? [me!.id] : [] }, save))
    } else if (d.kind === 'person') {
      if (!relation(d) || ask(d) !== 'person-check' || relation(d)?.path && !branches(d, people, events).some(p => p.id === d.via)) {
        busy = false
        return go('person-how')
      }
      take(await addPerson(d, by, (id, people) => plan(d, id, people), save))
    } else {
      const also = (d.who ?? []).filter(id => id !== '?' && id !== owner).map(id => mine(id) ? by : someone(id).name)
      const note = [d.text?.trim(), also.length ? 'Also in it: ' + also.join(', ') + '.' : '', d.who?.includes('?') ? myName() + ' doesn’t know who this is.' : '', 'Added by ' + by + '.'].filter(Boolean).join('\n')
      await savePicture(d, owner, 'Picture from ' + myName() + '.jpg', note, by, save)
    }
    d.over = true
    busy = false
    go(d.kind + '-done')
  } catch (err) {
    busy = false
    save()
    draw()
    if (d.kind === 'person' && err instanceof Error && err.message === 'This connection is no longer available') {
      const latest = await fetchAllData().catch(() => null)
      if (latest) take(latest)
      go('person-how')
      return nag('This connection is no longer available. Choose a different relationship.')
    }
    const status = isAxiosError(err) ? err.response?.status : 0
    nag(status === 401 ? 'Gene needs someone to sign in again. Your words are safe on this device.' : status === 403 ? 'This Gene account can’t save. Your words are safe on this device.' : 'It didn’t save. Your words are safe here. Please try again.')
  }
}
const box = () => app.querySelector<HTMLElement>('.q')
function redraw() { const y = box()?.scrollTop ?? 0; draw(true); if (box()) box()!.scrollTop = y }
const nag = (text: string) => { msg = text; redraw() }

const btn = (act: string, label: string, cls = '', before = '') => `<button type="button" class="b ${cls}" data-do="${esc(act)}">${before}${label}</button>`
const back = (step: string) => btn('go:' + step, 'Back', '', icon.left)
const next = (act: string, ok: unknown, label = 'Next') => btn(act, label + icon.right, ok ? 'blue' : 'off')
interface Screen { h: string, lead?: string, body?: string, bar?: string, cls?: string }
const sheet = ({ h, lead, body = '', bar }: Screen, cls = '', above = '') => `<main class="sheet ${cls}"><div class="q two"><div>${above}<h1 tabindex="-1">${h}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}</div><div class="r">${body}</div></div>${msg ? `<p class="say" role="alert">${msg}</p>` : ''}${bar ? `<div class="bar">${bar}</div>` : ''}</main>`
const step = (d: Draft, s: Screen) => `<div class="step ${d.kind} ${s.cls ?? ''}"><div class="top"><div class="tab">${tasks[d.kind].icon}${tasks[d.kind].tab}${swoop}</div>${s.cls || location.hash.endsWith('-done') ? '' : `<button class="stop" data-do="go:home">${d.kind === 'read' ? 'Close' : 'Stop for now'}</button>`}</div>${sheet(s, '', s.cls === 'live' ? '<div class="dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' : '')}</div>`
const alone = (s: Screen) => `<div class="step">${sheet(s, 'only')}</div>`

const face = (p: Someone, on: boolean) => on ? `<i aria-hidden="true">${icon.check}</i>` : `<i aria-hidden="true" ${p.person?.photo_id ? `data-face="${esc(p.id)}/${esc(p.person.photo_id)}"` : ''}>${p.kind === 'self' ? 'Me' : esc([...p.name][0] ?? '?')}</i>`
const row = (p: Someone, on: boolean) => `<li><button data-pick="${esc(p.id)}" aria-pressed="${on}">${face(p, on)}<span><b>${esc(p.name)}</b><small>${esc(p.rel)}</small></span></button></li>`
function found(chosen: string[]) {
  const typed = cap(find), hits = search(find, kin, people)
  const exact = hits.some(p => p.name.toLowerCase() === typed.toLowerCase())
  return hits.slice(0, 60).map(p => row(p, chosen.includes(p.id))).join('') + (typed && !exact && draft()?.kind !== 'person' ? row({ id: 'new:' + typed, name: typed, rel: 'Someone not in Gene yet', kind: 'other', rank: 999 }, chosen.includes('new:' + typed)) : '')
}
function pickFrom(chosen: string[], extra = '') {
  if (other) return `<label for="find">Type their name<input type="text" id="find" value="${esc(find)}" autocomplete="off" autocapitalize="words" enterkeyhint="done"></label><ul class="ppl" id="found" style="margin-top:18px">${found(chosen)}</ul><button class="plain" data-do="fewer" style="margin-top:12px">Show the short list</button>`
  const top = kin.slice(0, 9), more = chosen.filter(id => id !== '?' && !top.some(p => p.id === id)).map(someone)
  return `<ul class="ppl">${[...more, ...top].map(p => row(p, chosen.includes(p.id))).join('')}<li><button class="ask" data-do="other"><i aria-hidden="true">${icon.person}</i><span><b>Someone else</b></span></button></li>${extra}</ul>`
}
const speaks = 'speechSynthesis' in window
const talkBox = (d: Draft, second: string) => typing || !canListen()
  ? `<textarea id="text" aria-label="Your words" placeholder="Start anywhere. Spelling doesn’t matter.">${esc(d.text)}</textarea><div class="or">${canListen() ? btn('talk', 'Talk instead', '', icon.mic) : second}</div>`
  : `<button class="talk" data-do="talk">${icon.mic}Tap to talk</button><div class="or">${btn('type', 'I’d rather type')}${second}</div>`
const words = (d: Draft) => typing ? `<textarea id="text" aria-label="Your words">${esc(d.text)}</textarea>`
  : `<p class="words">${esc(d.text)}</p><div class="or" style="margin-top:26px">${canListen() ? btn('talk', 'Say some more', '', icon.mic) : ''}${btn('type', 'Fix the words')}${speaks ? btn('aloud', 'Read it to me', '', icon.ear) : ''}</div>`
const touch = matchMedia('(pointer:coarse)').matches
const getPicture = () => `<div class="many">${touch ? btn('camera', 'Take a picture', 'blue', icon.cam) + btn('choose', 'Use one I have', '', icon.photo) : btn('choose', 'Choose a picture', 'blue', icon.photo)}</div>`
const change = (to: string) => `<p style="margin-top:12px"><button class="plain" data-do="go:${to}">I need to change something</button></p>`

// Adding a person.
const before = btn('before', 'Back', '', icon.left)
const cap1 = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const nearName = (d: Draft, id = d.near) => { const p = people.find(p => p.id === id); return p ? short(p) : '' }
const ofText = (d: Draft) => mine(d.near) ? 'your' : whose(nearName(d))
const of = (d: Draft) => esc(ofText(d))
/** People already here with the same first name or nickname, closest first. */
const same = (d: Draft) => { const typed = d.first?.trim().toLowerCase(); return kin.filter(p => p.id !== d.pid && [p.person?.first_name, p.person?.nickname].some(n => n && n.trim().toLowerCase() === typed)).slice(0, 6) }
const choices = (key: string, now: string | undefined, all: readonly (readonly [string, string])[], wide = false) => `<ul class="ppl" ${wide ? '' : 'style="grid-template-columns:minmax(0,1fr)"'}>${all.map(([k, t]) => `<li><button data-do="set:${key}:${esc(k)}" aria-pressed="${now === k}"><i aria-hidden="true" class="o">${now === k ? icon.check : ''}</i><span><b>${t}</b></span></button></li>`).join('')}</ul>`
/** The next thing to ask. Only what Gene can't work out for itself. */
function ask(d: Draft): string {
  if (!d.near) return 'person-near'
  if (!relation(d)) return 'person-how'
  if (relation(d)?.path && !d.via) return 'person-branch'
  if (d.how === 'sib' && !d.shared && (sharedParents(d, people).length > 1 || d.relationship?.startsWith('Half-'))) return 'person-shared'
  if (d.how === 'child' && d.co === undefined && partnersOf(d.via ?? d.near, people, events).length) return 'person-co'
  if ((d.how === 'child' || d.how === 'parent' && !d.slot) && !sideOf(d, people)) return 'person-slot'
  if (d.born === undefined) return 'person-born'
  if (d.living === undefined && asksLiving(d.born)) return 'person-living'
  return d.living === 'no' && d.died === undefined ? 'person-died' : 'person-check'
}

/** A story with words in it that was never kept. Offered on opening "Tell a story", so that nothing said is lost. */
const unfinished = () => state.drafts.filter(d => d.kind === 'story' && !d.over && d.me === state.me && d.text?.trim()).pop()

const screens: Record<string, (d: Draft) => string> = {
  home() {
    // Six equal tiles, one word or two each. The colours only tell them apart; blue marks the one most people come for.
    const tiles: [string, string, string, string][] = [['start:story', icon.mic, 'Tell a story', 'blue'], ['start:photo', icon.photo, 'Add a picture', 'white'], ['start:person', icon.person, 'Add a person', 'grey'],
      ['go:days', icon.cake, 'Birthdays', 'grey'], ['go:tree', icon.tree, 'Family tree', 'white'], ['start:read', icon.read, 'Read a story', 'dark']]
    return `<main class="home"><div class="hi"><div><p>Hello, ${esc(myName())}.</p><h1 tabindex="-1">Your family</h1></div><button type="button" class="tree-link" data-do="full">Go to the full site</button></div><div class="six">${tiles.map(([act, pic, label, tone]) => `<button class="${tone}" data-do="${act}">${pic}<b>${label}</b></button>`).join('')}</div><p class="mock">${test ? 'A made-up family. Nothing here is real.' : `What you add is saved for the family, from ${esc(myName())}.`}${state.key ? '' : ` <button data-do="go:hello-who">Not ${esc(myName())}?</button>`}</p></main>`
  },
  hello: () => alone({ h: `Hello. Is this ${esc(myName())}?`, body: `<div class="many">${btn('yes', `Yes, I’m ${esc(myName())}`, 'blue')}${btn('go:hello-who', 'No')}</div>` }),
  'hello-who': () => alone({ h: settingUp ? 'Who is this page for?' : 'Who is using this page?', lead: settingUp ? 'Type their name.' : 'Type your name.', body: `<label for="who">Name<input type="text" id="who" value="${esc(find)}" autocomplete="off" autocapitalize="words" enterkeyhint="done"></label><ul class="ppl" id="mes" style="margin-top:18px">${mes()}</ul>${settingUp || test ? '' : '<p style="margin-top:26px"><button class="plain" data-do="go:hello-out">Sign this device out</button></p>'}` }),
  'hello-out': () => alone({ h: 'Sign this device out?', lead: 'Someone in the family will have to sign it in again.', body: `<div class="many">${btn('go:home', 'No, go back', 'blue')}${btn('out', 'Yes, sign out', 'line')}</div>` }),

  'story-who': d => step(d, { h: 'Who is your story about?', lead: 'Tap one person.', body: pickFrom(d.who ?? []), bar: back('home') + next('whoNext', d.who?.length) }),
  'story-tell'(d) {
    const p = someone(d.who?.[0])
    return step(d, { h: esc(d.q || (p.kind === 'self' ? 'What would you like to tell us?' : `What would you like to say about ${p.name}?`)), lead: typing ? '' : 'Take as long as you like. You can fix it after.',
      body: talkBox(d, d.asked || d.q && questions(p, myName()).length < 2 ? '' : btn('idea', d.q ? 'Ask me another' : 'Ask me a question')), bar: (d.from ? btn('back', 'Back', '', icon.left) : back(d.asked ? 'home' : 'story-who')) + (typing || !canListen() || d.text ? next('textNext', d.text?.trim()) : '') })
  },
  'story-check': d => step(d, { h: 'Here is your story. Is it right?', body: words(d), bar: back('story-tell') + next('textKeep:story-picture', d.text?.trim(), 'Keep it') }),
  'story-picture': d => step(d, d.img ? { h: 'Is this the right picture?', body: `<img class="shot" src="${esc(d.img)}" alt="The picture you chose">`, bar: btn('noimg', 'Try another') + next('finish', 1, 'Yes') }
    : { h: 'Do you have a picture to go with it?', body: getPicture() + `<div class="many" style="margin-top:14px">${btn('finish', 'No, that’s all', 'line')}</div>`, bar: back('story-check') }),
  'story-done': d => step(d, { h: `Thank you, ${esc(myName())}. Your story is saved.`, lead: 'Your family can read it now.',
    body: `<div class="card ${d.img ? 'pic' : ''}">${d.img ? `<img src="${esc(d.img)}" alt="">` : ''}<div><b>The story of ${esc(titled(d))}</b><p>${esc(d.text)}</p></div></div>` + change('story-check'), bar: btn(d.from ? 'fresh:' + d.from : 'go:home', 'I’m finished') + btn('start:story', 'Tell another', 'blue') }),

  'photo-get': d => step(d, { h: d.img ? 'Can you see it clearly?' : 'Let’s get your picture.', lead: d.img ? '' : 'For a letter or an old photo, lay it flat near a window.',
    body: d.img ? `<img class="shot" src="${esc(d.img)}" alt="The picture you chose">` : getPicture(), bar: d.img ? btn('noimg', 'Try again') + next('go:photo-who', 1, 'Yes') : d.from ? btn('back', 'Back', '', icon.left) : back('home') }),
  'photo-who'(d) {
    const w = d.who ?? [], lost = w.includes('?')
    return step(d, { h: 'Who is in it, or whose is it?', lead: 'Tap everyone you know.', body: pickFrom(w, `<li><button data-pick="?" aria-pressed="${lost}"><i aria-hidden="true">${lost ? icon.check : '?'}</i><span><b>I don’t know</b></span></button></li>`), bar: back('photo-get') + next('whoNext', w.length) })
  },
  'photo-say': d => step(d, { h: 'Is there anything to tell about it?', lead: typing ? '' : 'Where it was, or why you kept it.', body: talkBox(d, btn('finish', 'No, that’s all')), bar: back('photo-who') + (typing || d.text ? next('textNext', d.text?.trim()) : '') }),
  'photo-check': d => step(d, { h: 'Is this right?', body: words(d), bar: back('photo-say') + next('textKeep', d.text?.trim(), 'Keep it') }),
  'photo-done'(d) {
    const w = d.kept?.owner
    return step(d, { h: `Thank you, ${esc(myName())}. Your picture is saved.`, lead: mine(w) ? 'It’s on your own page.' : `It’s on ${esc(someone(w).name)}’s page.`,
      body: `<div class="card pic"><img src="${esc(d.img)}" alt="Your picture">${d.text ? `<div><p style="margin:0">${esc(d.text)}</p></div>` : ''}</div>` + change('photo-who'), bar: btn(d.from ? 'fresh:' + d.from : 'go:home', 'I’m finished') + btn('start:photo', 'Add another', 'blue') })
  },

  'person-name': d => step(d, { h: 'What is their name?', body: `<label for="first">First name<input type="text" id="first" value="${esc(d.first)}" autocomplete="off" autocapitalize="words" enterkeyhint="done"></label><label for="last">Last name <small>if you know it</small><input type="text" id="last" value="${esc(d.last)}" autocomplete="off" autocapitalize="words" enterkeyhint="done"></label>`, bar: before + next('nameNext', d.first?.trim()) }),
  'person-same': d => step(d, { h: same(d).length > 1 ? 'Do you mean one of these people?' : `Do you mean this ${esc(d.first)}?`, lead: 'They’re already in Gene.', body: `<ul class="ppl">${same(d).map(p => row(p, false)).join('')}</ul><div class="many" style="margin-top:18px">${btn('isNew', 'No, this is someone new', 'line')}</div>`, bar: before }),
  'person-known'(d) {
    const n = esc(someone(d.known).name)
    return step(d, { h: `Good news. ${n} is already here.`, lead: 'There’s nothing more to do.', body: `<div class="many">${btn('see:' + d.known, 'See ' + n, 'blue')}${btn('go:home', 'I’m finished')}</div>`, bar: before })
  },
  'person-near': d => step(d, { h: `Who is ${esc(d.first)} related to?`, lead: 'Tap the closest person.', body: pickFrom(d.near ? [d.near] : []), bar: before + next('nearNext', d.near) }),
  'person-how'(d) {
    const near = people.find(p => p.id === d.near)
    // A mother or father who is already in the tree can't be added again, so it isn't offered. The closest family comes first, the rest on request.
    const free = relations.filter(r => r.path || !r.slot || !near?.[r.slot]), close = free.filter(r => relations.indexOf(r) < 15)
    const all = other || !close.length || free.some(r => r.label === d.relationship && !close.includes(r))
    return step(d, { h: `${esc(d.first)} is ${of(d)}…`, lead: 'Tap one.', body: choices('how', d.relationship, (all ? free : close).map(r => [r.label, r.label] as const), true) + (all ? '' : `<div class="many" style="margin-top:14px">${btn('more', 'Someone further away', 'line')}</div>`), bar: before + next('howNext', d.how) })
  },
  'person-branch': d => step(d, { h: esc(branchQuestion(d, d.first ?? 'this')), lead: `Tap the person who links ${esc(d.first)} to the family.`, body: choices('via', d.via, branches(d, people, events).map(p => [p.id, esc(branchName(p))])), bar: before + next('howNext', d.via) }),
  'person-shared': d => step(d, { h: 'Which parents do they share?', body: choices('shared', d.shared, [...sharedParents(d, people).map(p => [p.id, esc(branchName(p))] as const), ...(d.relationship?.startsWith('Half-') ? [] : [['both', 'Both parents'] as const])]), bar: before + next('howNext', d.shared) }),
  'person-co': d => step(d, { h: `Who is ${esc(d.first)}’s other parent?`, body: choices('co', d.co, [...partnersOf(d.via ?? d.near!, people, events).map(p => [p.id, esc(short(p))] as const), ['', 'Someone else, or I’m not sure']]), bar: before + next('coNext', d.co !== undefined) }),
  'person-slot': d => step(d, { h: `Is ${esc(nearName(d, d.via))} the child’s mother or father?`, body: choices('slot', d.slot, [['momId', 'Mother'], ['dadId', 'Father']]), bar: before + next('slotNext', d.slot) }),
  'person-born': d => step(d, { h: `When was ${esc(d.first)} born?`, lead: 'Just the year is fine. So is “about 1950”.', body: `<label for="born">Date or year<input type="text" id="born" value="${esc(d.born)}" autocomplete="off" enterkeyhint="done"></label><div class="many" style="margin-top:18px">${btn('noBorn', 'I don’t know')}</div>`, bar: before + next('bornNext', d.born?.trim()) }),
  'person-living': d => step(d, { h: `Is ${esc(d.first)} still living?`, body: choices('living', d.living, [['yes', 'Yes'], ['no', 'No'], ['unsure', 'I’m not sure']]), bar: before + next('livingNext', d.living) }),
  'person-died': d => step(d, { h: `When did ${esc(d.first)} die?`, lead: 'Just the year is fine.', body: `<label for="died">Date or year<input type="text" id="died" value="${esc(d.died)}" autocomplete="off" enterkeyhint="done"></label><div class="many" style="margin-top:18px">${btn('noDied', 'I don’t know')}</div>`, bar: before + next('diedNext', d.died?.trim()) }),
  'person-check'(d) {
    const anchor = nearName(d, d.via)
    const shared = d.shared && d.shared !== 'both' ? ' · shares ' + nearName(d, d.shared) : ''
    const otherParent = d.co ? ' · other parent: ' + nearName(d, d.co) : ''
    const link = d.how === 'parent' ? (d.slot === 'momId' ? 'mother' : 'father') : d.how === 'spouse' ? 'spouse' : d.how === 'sib' ? 'sibling' : 'child'
    const tie = `${ofText(d)} ${d.relationship?.toLowerCase()}` + (d.via ? ` · ${link} of ${anchor}` : '') + shared + otherParent
    const born = birthday(d.born ?? ''), died = birthday(d.died ?? '')
    const alive = !d.living ? [] : [[d.living === 'yes' ? 'Still living' : d.living === 'unsure' ? 'Not sure if they’re living' : died ? 'Died ' + dateLabel(died) : 'No longer living', 'person-living', 'whether they are living']]
    return step(d, { h: 'Is this right?', body: `<ul class="facts">${[[[d.first, d.last].filter(Boolean).join(' '), 'person-name', 'name'], [cap1(tie), 'person-near', 'relative'], [born ? 'Born ' + dateLabel(born) : 'Birthday not known', 'person-born', 'birthday'], ...alive].map(([t, to, what]) => `<li>${esc(t)}<button class="b" data-do="fix:${to}" aria-label="Change ${what}">Change</button></li>`).join('')}</ul>`, bar: before + next('finish', 1, 'Yes') })
  },
  'person-done'(d) {
    const n = esc(d.first)
    return step(d, { h: `Thank you, ${esc(myName())}. ${n} is in the family.`, lead: 'Everyone can see them now.',
      body: `<div class="many">${btn('tell:' + d.pid, 'Tell a story about ' + n, 'blue', icon.mic)}${btn('add:' + d.pid, 'Add a picture of ' + n, '', icon.photo)}${btn('start:person', 'Add another person', '', icon.person)}</div><p style="margin-top:12px"><button class="plain" data-do="undo">I need to change something</button></p>`, bar: btn('fresh:' + d.pid, 'I’m finished') })
  },

  'read-list'(d) {
    const all = shelf(d.from)
    return all.length ? step(d, { h: d.from ? (mine(d.from) ? 'Stories about you' : 'Stories about ' + esc(someone(d.from).name)) : 'Which story would you like?', body: `<ul class="shelf">${all.map(s => `<li><button class="${s.photo ? 'pic' : ''}" data-do="open:${esc(s.id)}">${picture(s)}<b>${esc(s.title)}</b><small>${s.by ? 'Told by ' + esc(s.by === 'You' ? 'you' : s.by) : 'A family story'}</small></button></li>`).join('')}</ul>`, bar: d.from ? btn('back', 'Back', '', icon.left) : back('home') })
      : step(d, { h: 'Nobody has told a story yet.', lead: 'You could be the first. It can be a small one.', body: `<div class="many">${btn('start:story', 'Tell a story', 'blue', icon.story)}</div>`, bar: back('home') })
  },
  'read-one'(d) {
    const all = shelf(d.from), i = all.findIndex(s => s.id === d.read), s = all[i]
    if (!s) return screens['read-list'](d)
    const p = someone(s.about)
    return step(d, { h: esc(s.title), lead: s.by ? 'Told by ' + esc(s.by === 'You' ? 'you' : s.by) : '',
      body: `${s.photo ? `<div class="big">${picture(s)}</div>` : ''}<p class="words">${esc(s.text)}</p>${speaks ? `<div class="or" style="margin-top:24px">${btn('aloud', 'Read it to me', '', icon.ear)}</div>` : ''}<div class="mind"><b>Does it remind you of something?</b>${btn('remind:' + (s.about ?? ''), mine(s.about) ? 'Tell another story' : 'Tell a story about ' + esc(p.name), 'blue')}</div>`,
      bar: (d.from ? btn('back', 'Back', '', icon.left) : btn('go:read-list', 'All stories', '', icon.left)) + (all.length > 1 ? next('open:' + all[(i + 1) % all.length].id, 1) : '') })
  },
}
const picture = (s: Readable) => s.photo ? `<span class="ph" data-face="${esc(s.photo.owner)}/${esc(s.photo.id)}"></span>` : ''
const mes = () => search(find, people.filter(p => !p.dod).map((p): Someone => ({ id: p.id, name: [short(p), p.last_name].filter(Boolean).join(' '), rel: p.dob ? 'Born ' + p.dob.slice(0, 4) : '', kind: 'other', person: p, rank: 0 })), people)
  .slice(0, 12).map(p => row(p, false)).join('')

// Photos need the signed-in session, so they are fetched after the screen is drawn.
function faces() {
  for (const el of app.querySelectorAll<HTMLElement>('[data-face]')) {
    const [owner, id] = el.dataset.face!.split('/')
    contentUrl(owner, id).then(url => { el.style.backgroundImage = `url(${url})`; if (el.matches('i,.pf')) el.textContent = '' }).catch(() => { if (!el.matches('i,.pf')) el.remove() })
  }
}

let ear: ReturnType<typeof listen> | undefined
function talk() {
  const d = draft()!, before = (d.text ?? '').trim()
  app.innerHTML = step(d, { cls: 'live', h: 'I’m listening. Take your time.', body: '<p class="words" id="said" aria-live="polite"></p>', bar: btn('done', 'I’m done talking') })
  app.querySelector('h1')!.focus()
  const said = (text: string) => {
    d.text = [before, text].filter(Boolean).join(' ')
    save()
    const at = document.getElementById('said')
    if (at) { at.textContent = d.text; box()!.scrollTop = box()!.scrollHeight }
  }
  said('')
  ear = listen(said, () => { ear = undefined; typing = true; draw(); nag('This device can’t listen right now. You can type instead.') })
}
async function doneTalking() {
  const d = draft()!, it = ear
  if (!it) return
  ear = undefined
  await it.stop()
  typing = false
  if (!d.text) { draw(); return nag('We didn’t catch any words. Tap the blue button to try again.') }
  go(d.kind + '-check')
}
function aloud(text: string) {
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'; u.rate = .9
  speechSynthesis.speak(u)
}

function take(data: { persons: Person[], events: Event[], locations: Location[] }) {
  people = data.persons; events = data.events; places = data.locations; files.clear()
  told = allStories(people)
  const now = people.find(p => p.id === me?.id)
  if (now) be(now)
}
function be(p: Person) {
  me = p
  kin = around(p, people, events)
}
const acts: Record<string, (arg: string) => unknown> = {
  go, start: k => k === 'story' && shown === 'home' && unfinished() ? go('again') : start(k as Task), finish: () => void finish(), talk, done: () => void doneTalking(),
  yes() { state.me = me!.id; settled() },
  async out() {
    wait('One moment…')
    try { await logout() } catch { draw(); return nag('That didn’t work. Check your connection and try again.') }
    // Anything unfinished stays, so signing out by mistake loses no words.
    state = { ...fresh(), n: state.n, drafts: state.drafts.filter(d => worth(d) && !d.over) }
    save()
    people = []; me = undefined
    signedOut()
  },
  helping: () => signIn(),
  signin: () => signIn(),
  signedOut: () => signedOut(),
  resume() { const d = unfinished(); if (!d) return start('story', {}, 'story-who'); state.cur = d.id; typing = false; go('story-check') },
  anew() { state.drafts = state.drafts.filter(d => d !== unfinished()); start('story') },
  other() { other = true; draw(true); field('find')!.focus() },
  fewer() { other = false; find = ''; draw(true) },
  more() { other = true; redraw() },
  set(what) {
    const d = draft()!, [key, ...value] = what.split(':'), v = value.join(':')
    if (key === 'how') {
      d.co = d.via = d.shared = undefined
      d.relationship = v
      d.how = relation(d)?.how
      d.slot = relation(d)?.slot
    }
    if (key === 'via') { d.via = v; d.co = d.shared = undefined; d.slot = relation(d)?.slot }
    if (key === 'shared') d.shared = v
    if (key === 'co') { d.co = v; d.slot = undefined }
    if (key === 'slot') d.slot = v as Slot
    if (key === 'living') { if (d.living !== v) d.died = undefined; d.living = v as Living }
    msg = ''; save(); redraw()
    ;[...app.querySelectorAll<HTMLElement>('[data-do]')].find(x => x.dataset.do === 'set:' + what)?.focus({ preventScroll: true })
  },
  nameNext() {
    const d = draft()!
    d.first = cap(d.first ?? ''); d.last = cap(d.last ?? '')
    if (!d.first) return nag('Type a first name first.')
    go(!d.isNew && same(d).length ? 'person-same' : ask(d))
  },
  isNew() { const d = draft()!; d.isNew = true; d.known = undefined; go(ask(d)) },
  nearNext() { const d = draft()!; if (!d.near) return nag('Tap a person first.'); go('person-how') },
  howNext() {
    const d = draft()!, r = relation(d), near = people.find(p => p.id === d.near)
    if (!r || !near) return nag('Choose a relationship first.')
    if (r.path) {
      const options = branches(d, people, events)
      if (!options.length) return nag('No available connection yet. Add the relative who links them first, or choose a closer relative.')
      if ((shown === 'person-branch' || d.via) && !options.some(p => p.id === d.via)) return nag('Choose a person first.')
    } else if (r.slot && near[r.slot]) return nag('That parent is already recorded. Choose a different relationship.')
    if (r.how === 'sib' && !sharedParents(d, people).length && (!r.path || d.via)) return nag('Add a shared parent first.')
    if (shown === 'person-shared' && !d.shared) return nag('Choose the parent they share.')
    go(ask(d))
  },
  coNext() { const d = draft()!; if (d.co === undefined) return nag('Tap one of the choices first.'); go(ask(d)) },
  slotNext() { const d = draft()!; if (!d.slot) return nag('Tap one of the choices first.'); go(ask(d)) },
  noBorn() { const d = draft()!; d.born = ''; go(ask(d)) },
  bornNext() {
    const d = draft()!, typed = d.born?.trim() ?? ''
    if (!typed) return nag('Type a year, or tap “I don’t know”.')
    if (!birthday(typed)) return nag(unclear(typed) ? 'Type the month as a word, like March 4, 1950.' : 'We couldn’t read that date. Just the year is fine, like 1950.')
    if (!asksLiving(typed)) d.living = d.died = undefined
    go(ask(d))
  },
  livingNext() { const d = draft()!; if (!d.living) return nag('Tap one of the choices first.'); go(d.living === 'no' ? 'person-died' : ask(d)) },
  noDied() { const d = draft()!; d.died = ''; go(ask(d)) },
  diedNext() {
    const d = draft()!, typed = d.died?.trim() ?? '', died = birthday(typed), born = birthday(d.born ?? '')
    if (!typed) return nag('Type a year, or tap “I don’t know”.')
    if (!died) return nag(unclear(typed) ? 'Type the month as a word, like March 4, 1998.' : 'We couldn’t read that date. Just the year is fine, like 1998.')
    if (born && died.slice(0, 4) < born.slice(0, 4)) return nag(`That’s before ${d.first} was born. Please check the year.`)
    go(ask(d))
  },
  fix(step) { draft()!.fix = true; go(step) },
  before() { if (trail.length > 1) history.back(); else go(shown === 'person-name' ? 'home' : 'person-name') },
  // Taken off the tree and back to the last question, so nothing typed is lost.
  async undo() {
    const d = draft()!
    if (busy) return
    busy = true
    app.innerHTML = step(d, { cls: 'saving', h: 'One moment…' })
    let gone: Awaited<ReturnType<typeof removePerson>> | undefined
    try { gone = await removePerson(d) } catch { /* said below */ }
    busy = false
    if (!gone) { draw(); return nag(gone === false ? `Someone has already added to ${d.first}. Ask a relative to change it.` : 'That didn’t work. Please try again.') }
    d.over = false
    take(gone)
    go('person-check')
    nag(`${d.first} is off the tree until you tap Yes.`)
  },
  whoNext() { const d = draft()!; if (!d.who?.length) return nag('Tap a person first.'); go(d.kind === 'photo' ? 'photo-say' : 'story-tell') },
  idea() { const d = draft()!, qs = questions(someone(d.who?.[0]), myName()), i = (qs.findIndex(q => q[0] === d.q) + 1) % qs.length; [d.q, d.title] = qs[i]; save(); draw(true) },
  type() { typing = true; draw(true); const t = field('text')!; t.focus(); t.setSelectionRange(t.value.length, t.value.length) },
  textNext() { const d = draft()!; if (!d.text?.trim()) return nag('Say or type a few words first.'); typing = false; go(d.kind + '-check') },
  textKeep(to) { if (!draft()!.text?.trim()) return nag('Say or type a few words first.'); typing = false; if (to) go(to); else void finish() },
  aloud() { const d = draft()!; aloud(d.kind === 'read' ? shelf().find(s => s.id === d.read)?.text ?? '' : d.text ?? '') },
  camera() { file.setAttribute('capture', 'environment'); file.click() },
  choose() { file.removeAttribute('capture'); file.click() },
  noimg() { swap(draft()!, ''); draw() },
  open(id) { draft()!.read = id; go('read-one') },
  remind(id) { start('story', id ? { who: [id] } : {}, id ? 'story-tell' : undefined) },
}
/** A different picture. One already saved is taken back once its replacement is in. */
function swap(d: Draft, img: string) {
  if (d.photo) (d.stale ??= []).push(d.photo)
  d.photo = undefined
  d.img = img
  save()
}
const keep = () => { const d = draft(), t = field('text'); if (d && t) { d.text = t.value; save() } }
app.addEventListener('click', e => {
  const b = (e.target as Element).closest('button')
  if (!b || b.type === 'submit' && b.form) return
  if (b.dataset.do) {
    keep()
    const [act, ...rest] = b.dataset.do.split(':')
    return acts[act](rest.join(':'))
  }
  const id = b.dataset.pick
  if (!id) return
  // Shown whenever nobody has been chosen, whatever the address says.
  if (shown === 'hello-who') { be(people.find(p => p.id === id)!); state.me = id; state.cur = null; return settled() }
  const d = draft()
  if (!d) return
  const w = d.who ?? []
  msg = ''
  if (d.kind === 'person') {
    if (shown === 'person-same') { d.known = id; save(); return go('person-known') }
    if (d.near !== id) d.via = d.shared = d.relationship = d.how = d.co = d.slot = undefined
    d.near = id
  } else if (d.kind === 'photo') d.who = id === '?' ? (w.includes('?') ? [] : ['?']) : w.includes(id) ? w.filter(x => x !== id) : [...w.filter(x => x !== '?'), id]
  else { if (w[0] !== id) { d.q = d.title = ''; d.asked = false }; d.who = [id] }
  other = false; find = ''
  save()
  redraw()
  ;[...app.querySelectorAll<HTMLElement>('[data-pick]')].find(x => x.dataset.pick === id)?.focus({ preventScroll: true })
})
app.addEventListener('input', e => {
  const t = e.target as HTMLInputElement
  if (t.id === 'find') { find = t.value; document.getElementById('found')!.innerHTML = found(draft()!.kind === 'person' ? [draft()!.near ?? ''] : draft()!.who ?? []); return faces() }
  if (t.id === 'seek') { find = t.value; document.getElementById('seen')!.innerHTML = seen(); return faces() }
  if (t.id === 'who') { find = t.value; document.getElementById('mes')!.innerHTML = mes(); return faces() }
  if (/^(first|last|born|died)$/.test(t.id)) {
    const d = draft()!, key = t.id as 'first' | 'last' | 'born' | 'died'
    d[key] = t.value
    if (key === 'first') { d.isNew = false; d.known = undefined }
    save()
    if (key === 'last') return
  } else if (t.id !== 'text') return
  keep()
  const forward = app.querySelector('.bar .b:last-child')
  forward?.classList.toggle('blue', !!t.value.trim())
  forward?.classList.toggle('off', !t.value.trim())
})
app.addEventListener('keydown', e => { const t = e.target as HTMLElement; if (e.key === 'Enter' && /^(find|who|seek|first|last|born|died)$/.test(t.id)) { e.preventDefault(); t.blur() } })
file.addEventListener('change', async () => {
  const f = file.files?.[0], d = draft()
  file.value = ''
  if (!f || !d) return
  const url = URL.createObjectURL(f)
  try {
    const i = new Image()
    i.src = url
    await i.decode()
    const k = Math.min(1, 1800 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas')
    c.width = i.naturalWidth * k; c.height = i.naturalHeight * k
    c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height)
    swap(d, c.toDataURL('image/jpeg', .82))
    draw()
  } catch { nag('That one wouldn’t open. Please try another.') } finally { URL.revokeObjectURL(url) }
})

/** The family tree: the regular one, loaded only when it is asked for. Tapping anyone opens their simplified page. */
let leaveTree = () => {}
async function tree(s: string, still: boolean) {
  const focus = people.find(p => p.id === s.slice(5)) ?? me!
  shown = s
  if (!document.getElementById('tree')) {
    const zoom = (by: number, label: string, pic: string) => `<button class="b" data-do="zoom:${by}" aria-label="${label}">${pic}</button>`
    app.innerHTML = `<div class="step see tree"><div class="top"><div class="tab">${icon.tree}Family tree${swoop}</div><button class="stop" data-do="go:home">Close</button></div><main class="sheet"><h1 class="sr" tabindex="-1">Family tree</h1><div class="treebox" id="tree"></div><div class="bar">${btn('back', 'Back', '', icon.left)}<p class="hint">Tap anyone to see them.</p><div class="zoom">${zoom(-20, 'Make the tree smaller', icon.minus)}${zoom(20, 'Make the tree bigger', icon.plus)}</div></div></main></div>`
    if (!still) app.querySelector('h1')!.focus({ preventScroll: true })
  }
  let made: typeof import('./simpleTree')
  try { made = await import('./simpleTree') } catch {
    if (shown === s) { shown = ''; wait('Couldn’t open the tree.', `<div class="many">${btn('go:home', 'Go back', 'blue')}</div>`, 'Check your connection and try again.') }
    return
  }
  const host = document.getElementById('tree')
  if (shown !== s || !host) return
  leaveTree = made.closeTree
  acts.zoom = by => made.zoomTree(Number(by))
  made.showTree(host, people, events, focus, id => go('see-' + id))
}
function draw(still = false) {
  if (busy) return
  if (!location.hash.startsWith('#tree')) leaveTree()
  ear?.drop(); ear = undefined
  if (speaks) speechSynthesis.cancel()
  if (!people.length) return
  let s = location.hash.slice(1)
  const d = draft(), kind = s.split('-')[0]
  if (state.key && s.startsWith('hello')) s = 'home'
  if (!me) s = s === 'hello-out' ? s : 'hello-who'
  else if (s !== 'hello-who' && s !== 'hello-out') {
    if (!state.me) s = 'hello'
    else if (kind === 'tree') return void tree(s, still)
    else if (s === 'full' && state.key) { shown = s; return fullSiteSignIn() }
    else if (s === 'again' && unfinished() || kind === 'see' || kind === 'kin' || kind === 'pics' || kind === 'days') return look(s, still)
    else if (!screens[s] || kind === 'hello') s = 'home'
    else if (s !== 'home' && kind !== 'hello') {
      const first = ['story-who', 'photo-get', 'read-list', 'person-name'].includes(s)
      if (!d || d.kind !== kind || !first && kind !== 'read' && !worth(d) && !d.from && !d.known) s = 'home'
      else if (s.endsWith('-done') && !d.over) s = kind + '-check'
      else if (kind === 'person' && d.over) s = 'person-done'
    }
  }
  // Back to the thank-you for a new person, after starting a story about them: that person is the better place.
  if (kind === 'person' && s === 'home' && d?.from) { trail = []; return location.replace('#see-' + d.from) }
  if (s !== shown && !still) typing = typing && s.endsWith('-tell')
  shown = s
  app.innerHTML = screens[s](d!)
  faces()
  if (still) { if (box()) box()!.style.animation = 'none' } else { app.querySelector('h1')!.focus({ preventScroll: true }); scrollTo(0, 0) }
}
// The simplified view of one person, their family and their pictures. Only looking: nothing here is saved.
const parts = { esc, icon, btn }
const files = new Map<string, FileItem[]>()
/** The pictures on someone's page other than their profile photo, and the ones cut from it. */
const pictures = (p: Someone) => (files.get(p.id) ?? []).filter(f => isImage(f) && f.id !== p.person?.photo_id && !/ \(profile\)\.jpg$/.test(f.filename))
function seen() {
  const typed = find.trim(), hits = search(find, kin, people)
  const near = [...kin.filter(p => p.kind !== 'self').slice(0, 11), kin[0]]
  return (typed ? hits.slice(0, 40) : near).map(p => faceTile(p, myName(), parts)).join('') || `<li class="nobody">Nobody by that name.${btn('missing', 'Add ' + esc(cap(typed)), 'blue', icon.plus)}</li>`
}
function look(s: string, still: boolean) {
  if (s === 'again') {
    const d = unfinished()!, about = mine(d.who?.[0]) ? 'yourself' : someone(d.who?.[0]).name
    shown = s
    app.innerHTML = step(d, { cls: 'ask', h: `Carry on with your story about ${esc(about)}?`, body: `<div class="many">${btn('resume', 'Yes, carry on', 'blue')}${btn('anew', 'No, start a new one')}</div>`, bar: back('home') })
    if (!still) app.querySelector('h1')!.focus({ preventScroll: true })
    return
  }
  const [, kind, at, id] = /^(see|kin|pics|days)(?:-(\d+)(?=-.*-.*-.*-.*-))?-?(.*)$/.exec(s)!, p = kin.find(k => k.id === id)
  const screen = (h: string, body: string, bar: string, cls: string) => `<div class="step see ${cls}"><div class="top"><div class="tab">${icon.person}Family${swoop}</div><button class="stop" data-do="go:home">Close</button></div><main class="sheet"><div class="q"><h1 tabindex="-1">${h}</h1>${body}</div><div class="bar">${bar}</div></main></div>`
  shown = s
  if (kind === 'days') {
    const body = birthdayBody(kin, myName(), parts)
    app.innerHTML = body ? screen('Birthdays coming up', `<p class="lead">Tap someone to see them.</p>${body}`, back('home'), 'days')
      : screen('No birthdays are written down yet.', '<p class="lead">When the family adds the day someone was born, their birthday shows up here.</p>', back('home'), 'days')
  }
  else if (!p?.person) app.innerHTML = screen('Who would you like to see?', `<ul class="tiles" id="seen">${seen()}</ul><label for="seek">Looking for someone else?<input type="text" id="seek" value="${esc(find)}" placeholder="Type their name" autocomplete="off" autocapitalize="words" enterkeyhint="done"></label><div class="or" style="margin-top:26px">${btn('go:tree', 'See the family tree', '', icon.tree)}${btn('start:person', 'Add someone who’s missing', '', icon.plus)}</div>`, back('home'), 'all')
  else if (kind === 'kin') app.innerHTML = screen(mine(p.id) ? 'Your family' : esc(whose(p.name)) + ' family', familyBody(p, myName(), kin, events, parts) + `<div class="or" style="margin-top:30px">${btn('go:tree-' + p.id, mine(p.id) ? 'See yourself on the tree' : 'See ' + esc(p.name) + ' on the tree', '', icon.tree)}${btn('join:' + p.id, mine(p.id) ? 'Add someone to your family' : 'Add someone to this family', '', icon.plus)}</div>`, btn('back', 'Back', '', icon.left), 'kin')
  else {
    const pics = pictures(p), i = Number(at ?? 0) % (pics.length || 1), f = pics[i]
    if (kind === 'pics' && f) app.innerHTML = screen(pics.length > 1 ? `Picture ${i + 1} of ${pics.length}` : 'One picture', `<div class="big one"><span class="ph" data-face="${esc(p.id)}/${esc(f.id)}"></span></div>${noteOn(f) ? `<p class="words">${esc(noteOn(f))}</p>` : ''}`, btn('back', 'Back', '', icon.left) + (pics.length > 1 ? next(`turn:${(i + 1) % pics.length}-${p.id}`, 1, 'Next picture') : ''), 'pics')
    else app.innerHTML = personScreen({ p, me: myName(), kin, events, places, told: toldAbout(p.id, people), pictures: pics, question: questions(p, myName())[0][0] }, parts)
    if (!files.has(p.id)) {
      files.set(p.id, [])
      listFiles(p.id).then(all => { files.set(p.id, all); if (shown === s && pictures(p).length) look(s, true) }).catch(() => files.delete(p.id))
    }
  }
  faces()
  if (still) for (const el of app.querySelectorAll<HTMLElement>('.q,.who')) el.style.animation = 'none'
  else { app.querySelector('h1')!.focus({ preventScroll: true }); scrollTo(0, 0) }
}
acts.see = id => go('see-' + id)
acts.kin = id => go('kin-' + id)
acts.pics = id => go('pics-0-' + id)
// Turning to the next picture replaces this one, so that the device's back button leaves the pictures at once.
acts.turn = to => location.replace('#pics-' + to)
acts.join = id => start('person', { near: id })
acts.missing = () => { const [first, ...last] = cap(find).split(/\s+/); start('person', { first, last: last.join(' ') }) }
acts.add = id => start('photo', { who: [id], from: id })
acts.tell = id => { const [q, title] = questions(someone(id), myName())[0]; start('story', { who: [id], from: id, ...(toldAbout(id, people).length ? {} : { q, title }) }, 'story-tell') }
acts.told = id => { const all = shelf(id); start('read', { from: id, read: all[0]?.id }, all.length > 1 ? 'read-list' : 'read-one') }
acts.back = () => { if (trail.length > 1) history.back(); else go(shown.startsWith('tree') ? 'home' : draft()?.from && !shown.startsWith('see-') ? 'see-' + draft()!.from : 'see') }
/** Opens someone's view with nothing behind it, so Back doesn't return to steps that are finished. */
acts.fresh = id => { trail = []; go('see-' + id) }
/** Where the reader has been since the first screen, so Back retraces the people they looked at. */
function walk() {
  const s = location.hash.slice(1) || 'home'
  if (s === 'home') trail = []
  else if (trail.at(-2) === s) trail.pop()
  else if (trail.at(-1) !== s) { if (s.startsWith('pics-') && trail.at(-1)?.startsWith('pics-')) trail.pop(); trail.push(s) }
}
addEventListener('hashchange', () => { if (location.hash.startsWith('#join=')) return void arrive(); walk(); msg = ''; other = false; find = ''; draw() })

const wait = (h: string, body = '', lead = '') => { leaveTree(); app.innerHTML = alone({ h, body, lead }) }
/** After choosing whose page it is, straight to it. */
function settled() { settingUp = false; state.hi = myName(); save(); go('home') }

/** What an older relative sees when there is no sign-in. Never a password: that is one step away, for whoever is helping. */
function signedOut() {
  const { hi } = state, helping = '<p style="margin-top:26px"><button type="button" class="plain" data-do="helping">I already have an account</button></p>'
  msg = ''
  if (!hi) return wait('Ask your family to text you a link.', helping, 'Gene is a private story book for one family. Someone already in it can invite you from their phone.')
  wait(`Hello, ${esc(hi)}. Ask your family to text you a new link.`, `<div class="many">${btn('reload', 'Try again', 'blue')}</div>` + helping, 'Nothing you told us is lost. Tap the new link and you’ll be back here.')
}
/** Email and password, for a full account. Sent without this device's own key, which stays as it is whatever happens here. */
async function passwordSignIn(email: string, password: string) {
  await http.post<AuthUser>('/auth/login', { email: email.trim(), password }, { withCredentials: true, headers: { Authorization: null } })
  try { localStorage.setItem(AUTH_TOKEN_KEY, 'true') } catch { /* the sign-in itself is a cookie */ }
}
function signInForm(h: string, lead: string, leave: string, done: () => void, under = '', first = '') {
  msg = ''
  wait(h, `<form id="in"><label for="email">Email<input type="email" id="email" name="email" autocomplete="username" required></label><label for="pass">Password<input type="password" id="pass" name="password" autocomplete="current-password" required></label><p class="say" id="wrong" role="alert" style="padding-inline:0">${first}</p><div class="or pair" style="margin-top:20px">${btn(leave, 'Back', '', icon.left)}<button class="b blue" type="submit">Sign in${icon.right}</button></div></form><p style="margin-top:18px"><a class="plain" href="${import.meta.env.BASE_URL}?forgot">Forgot your password?</a></p>${under}`, lead)
  const form = document.getElementById('in') as HTMLFormElement, send = form.querySelector<HTMLButtonElement>('[type=submit]')!, wrong = document.getElementById('wrong')!
  form.addEventListener('submit', async e => {
    e.preventDefault()
    if (send.disabled) return
    send.disabled = true
    wrong.textContent = ''
    try { await passwordSignIn(field('email')!.value, field('pass')!.value) } catch (err) {
      const status = isAxiosError(err) ? err.response?.status : 0
      wrong.textContent = status === 401 ? 'Check your email and password.' : status === 403 ? 'This account isn’t finished yet. Tap “Forgot your password?” to finish it.' : 'Couldn’t sign in. Please try again.'
      send.disabled = false
      return
    }
    // Someone who has gone back in the meantime stays where they are.
    if (form.isConnected) done()
  })
}
function signIn(problem = '') {
  signInForm('Sign in with your Gene account', 'This is for family who already have an email and password.', 'signedOut', () => {
    state.key = undefined
    useKey()
    settingUp = !state.me
    void load(true)
  }, '', problem)
}
/** The full site needs an email and password. A device that joined by link has none, so it asks; anyone else is signed in already. */
const fullSite = import.meta.env.BASE_URL + (test ? import.meta.env.BASE_URL === '/' ? 'joshtest/' : 'test/' : '')
acts.full = () => state.key ? go('full') : location.assign(fullSite)
function fullSiteSignIn() {
  signInForm('Go to the full site', 'The full site needs an email and password. You don’t need one for this page. If you’d like one, ask your family for a full account.', 'go:home', () => location.assign(fullSite))
}
async function load(again = false) {
  wait('One moment…')
  try {
    const [profile, data] = await Promise.all([http.get<AuthUser>('/users/me'), fetchAllData()])
    setLimited(profile.data.role === "Contributor")
    if (profile.data.person_id) state.me = profile.data.person_id
    canSave = ['Owner', 'Editor', 'Contributor'].includes(profile.data.role) || profile.data.role === 'Admin' && !profile.data.site_roles
    take(data)
  } catch (err) {
    const status = isAxiosError(err) ? err.response?.status : 0
    if (status === 401 || status === 400) return again ? signIn('Allow cookies for Gene, then sign in again.') : signedOut()
    return wait(status === 403 ? 'This account doesn’t have family access.' : 'Couldn’t load your family.', `<div class="many">${btn('reload', 'Try again', 'blue')}</div>`, status === 403 ? '' : 'Check your connection and try again.')
  }
  if (!people.length) return wait('There’s nobody in this family yet.')
  const called = people.filter(p => !p.dod && wanted && matches(wanted, p, people) === 2)
  const it = people.find(p => p.id === state.me) ?? called.find(p => short(p).toLowerCase() === wanted) ?? called[0]
  if (it) be(it)
  // Remembered from before this was kept, so a later sign-out can still greet them.
  if (it && it.id === state.me) { state.hi = myName(); save() }
  if (!people.some(p => p.id === state.me)) state.me = ''
  draw()
}
acts.reload = () => void load()
/** Opened from a texted link, #join=TOKEN. Asks "Is this you?" even on a device that has been used before. */
async function arrive() {
  const token = /^#join=(.+)$/.exec(location.hash)?.[1]
  if (!token) return void load()
  const closed = () => wait('This link isn’t working.', '', 'Ask the person who sent it to text you a new one.')
  // The server validates the link even when the sender is not signed in.
  const failed = (err: unknown) => isAxiosError(err) && err.response ? closed() : wait('That didn’t work.', `<div class="many">${btn('arrive', 'Try again', 'blue')}</div>`, 'Check your connection and try again.')
  wait('One moment…')
  let who = ''
  try { who = esc(await whoseLink(token)) } catch (err) {
    // Tapping the same text again later: this device has already joined, so just open the page.
    if (state.key && isAxiosError(err) && err.response) { history.replaceState(null, '', location.pathname + location.search + '#home'); return void load() }
    return failed(err)
  }
  wait(`Hi, ${who}. Your family added you to Gene.`, `<div class="many">${btn('claim', `Yes, I’m ${who}`, 'blue')}${btn('notMe', `I’m not ${who}`)}</div>`, 'You can read the family’s stories and add your own. This device will remember you, so there is nothing to sign in to.')
  acts.notMe = () => wait(`This page is for ${who}.`, `<div class="many">${btn('arrive', 'Go back')}</div>`, 'Ask the person who sent it to text you one of your own.')
  acts.claim = async () => {
    wait('One moment…')
    try {
      const { key, person_id } = await claimLink(token)
      state = { ...fresh(), n: state.n, drafts: state.drafts.filter(d => d.me === person_id), key, me: person_id }
      save()
    } catch (err) { return failed(err) }
    history.replaceState(null, '', location.pathname + location.search + '#home')
    useKey()
    void load()
  }
}
acts.arrive = () => void arrive()
/** A device that joined by link sends its own key and never the Gene sign-in that may also be in this browser. */
function useKey() {
  http.defaults.withCredentials = !state.key
  if (state.key) http.defaults.headers.common.Authorization = 'Bearer ' + state.key
  else delete http.defaults.headers.common.Authorization
}
useKey()
void arrive()
