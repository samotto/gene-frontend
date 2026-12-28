// The simple page for an older relative: what would you like to do, then one question per screen.
// Published only with the josh preview, at /josh/bettytest/. It reads the signed-in family and changes nothing:
// what is entered stays in this browser. /josh/bettytest/?test shows the made-up family instead.
import { isAxiosError } from 'axios'
import '@fontsource-variable/dm-sans'
import './style.css'
import http from '../../src/api/http'
import { login, type AuthUser } from '../../src/api/auth'
import { fetchAllData } from '../../src/api/data'
import type { Event, Person } from '../../src/types/models'
import { contentUrl } from '../files'
import { installTestFamily } from '../demo/api'
import { allStories, heading, type Told } from '../stories'
import { around, questions, search, short, type Someone } from './family'
import { canListen, listen } from './listen'

const test = new URLSearchParams(location.search).has('test')
if (test) installTestFamily()
// Nothing but signing in may write to the API from here, whatever the code below does.
http.interceptors.request.use(config => {
  if ((config.method ?? 'get').toLowerCase() !== 'get' && config.url !== '/auth/login') throw new Error('This page only reads')
  return config
})
// Whose page this is comes from the address: /bettytest/ looks for a Betty in the signed-in family.
const wanted = test ? 'peggy' : /([a-z]+)test\/?(?:index\.html)?$/i.exec(location.pathname)?.[1]?.toLowerCase() ?? ''

type Task = 'story' | 'photo' | 'read'
interface Draft { id: number, kind: Task, step?: string, over?: boolean, who?: string[], text?: string, img?: string, q?: string, title?: string, by?: string, read?: string, date?: string }
interface State { n: number, drafts: Draft[], cur: number | null, asked: boolean, me: string }
const fresh = (): State => ({ n: 0, drafts: [], cur: null, asked: true, me: '' })

const app = document.getElementById('app')!, file = document.getElementById('file') as HTMLInputElement
const field = (id: string) => document.getElementById(id) as HTMLInputElement | null
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const svg = (p: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`
const icon = {
  right: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'), left: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'), check: svg('<path d="m5 13 4.5 4.5L19 7"/>'),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'), ear: svg('<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/>'),
  story: svg('<path d="M4 5h16v11H11l-5 4v-4H4z"/>'), photo: svg('<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="m4 17 5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="9.500" r="1"/>'),
  read: svg('<path d="M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14"/>'), person: svg('<circle cx="12" cy="8" r="4"/><path d="M4.500 20c.6-4 3.500-6 7.500-6s6.900 2 7.500 6"/>'),
  cam: svg('<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/>'),
}
const swoop = '<svg class="s" viewBox="0 0 90 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C43 0 41 60 90 60H0Z"/></svg>'
const tasks: Record<Task, { tab: string, label: string, note: string, icon: string }> = {
  story: { tab: 'Stories', label: 'Tell a story', note: 'Just talk. We’ll write it down.', icon: icon.story },
  photo: { tab: 'Pictures', label: 'Add a picture', note: 'Photos, letters, old papers.', icon: icon.photo },
  read: { tab: 'Read', label: 'Read a family story', note: 'See what the others told.', icon: icon.read },
}

// What has been entered, kept in this browser so stopping halfway loses nothing.
const KEY = 'gene:josh:bettytest' + (test ? ':test' : '')
let state = fresh()
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { /* start fresh */ }
let full = false
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); full = false } catch { full = true } }
const draft = () => state.drafts.find(d => d.id === state.cur)
const worth = (d: Draft) => d.kind === 'story' ? d.text || d.who?.length : d.kind === 'photo' ? d.img : false

let people: Person[] = [], events: Event[] = [], kin: Someone[] = [], told: Told[] = [], account = '', me: Person | undefined
const myName = () => me ? short(me) : ''
const someone = (id = ''): Someone => kin.find(p => p.id === id) ?? { id, name: id.replace(/^new:/, ''), rel: 'Not in Gene yet', kind: 'other', rank: 999 }
const mine = (id?: string) => !!me && id === me.id
const and = (a: string[]) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]
const cap = (t: string) => t.trim().replace(/(^|\s)\p{Ll}/gu, c => c.toUpperCase())
const titled = (d: Draft) => d.title || (mine(d.who?.[0]) ? myName() : someone(d.who?.[0]).name)

interface Readable { id: string, title: string, by: string, text: string, about?: string, photo?: { owner: string, id: string }, img?: string }
const shelf = (): Readable[] => [
  ...state.drafts.filter(d => d.over && d.kind === 'story').reverse().map(d => ({ id: 'mine-' + d.id, title: 'The story of ' + titled(d), by: 'You', text: d.text ?? '', about: d.who?.[0], img: d.img })),
  ...told.map(({ story, owner }) => ({ id: story.id, title: heading(story), by: story.by ?? '', text: story.text, about: owner.id, photo: story.photos?.[0] ? { owner: owner.id, id: story.photos[0] } : undefined })),
]

// Moving around. Every screen has its own #name, so the device's own back button works too.
let msg = '', other = false, typing = false, find = '', shown = ''
function go(step: string) {
  const d = draft()
  if (d && step.startsWith(d.kind + '-')) d.step = step
  save()
  msg = ''; other = false; find = ''
  if (location.hash === '#' + step) draw(); else location.hash = step
}
function start(kind: Task, extra: Partial<Draft> = {}, step?: string) {
  state.drafts = state.drafts.filter(worth)
  state.drafts.push({ id: ++state.n, kind, ...extra })
  state.cur = state.n
  typing = false
  go(step ?? { story: 'story-who', photo: 'photo-get', read: 'read-list' }[kind])
}
function finish() {
  const d = draft()!
  d.over = true
  d.date = new Date().toISOString()
  if (d.by) state.asked = false
  go(d.kind + '-done')
}
const box = () => app.querySelector<HTMLElement>('.q')
function redraw() { const y = box()?.scrollTop ?? 0; draw(true); if (box()) box()!.scrollTop = y }
const nag = (text: string) => { msg = text; redraw() }

const btn = (act: string, label: string, cls = '', before = '') => `<button class="b ${cls}" data-do="${esc(act)}">${before}${label}</button>`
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
  return hits.slice(0, 60).map(p => row(p, chosen.includes(p.id))).join('') + (typed && !exact ? row({ id: 'new:' + typed, name: typed, rel: 'Someone not in Gene yet', kind: 'other', rank: 999 }, chosen.includes('new:' + typed)) : '')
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
const practice = () => full ? 'This is a practice page, and this device has no room left to keep it.' : 'This is a practice page, so it’s only kept on this device for now.'
const change = (to: string) => `<p style="margin-top:12px"><button class="plain" data-do="go:${to}">I need to change something</button></p>`

// A relative's question, asked by whoever is signed in. It is about the first spouse, or about growing up.
const waiting = () => {
  const p = kin.find(p => p.kind === 'spouse') ?? kin[0]
  const [q, title] = questions(p, myName())[0]
  return { who: [p.id], q, title, by: account }
}
const showAsk = () => state.asked && !!account && account.toLowerCase() !== myName().toLowerCase()

const screens: Record<string, (d: Draft) => string> = {
  home() {
    const open = state.drafts.filter(d => !d.over && worth(d)).pop()
    const ask = (act: string, a: string, b: string) => `<button class="wait" data-do="${act}"><span>${a}<b>${b}</b></span><span class="go">${icon.right}</span></button>`
    const about = open && (open.kind === 'photo' ? 'adding your picture' : mine(open.who?.[0]) ? 'your story about yourself' : 'your story about ' + someone(open.who?.[0]).name)
    const top = open ? ask('resume:' + open.id, 'You stopped partway.', esc('Finish ' + about)) : showAsk() ? ask('answer', esc(account) + ' has a question:', esc(waiting().q)) : ''
    const none = !shelf().length
    return `<main class="home"><div class="hi"><p>Hello, ${esc(myName())}.</p><h1 tabindex="-1">What would you like to do?</h1></div>${top}<div class="stack">${(Object.keys(tasks) as Task[]).map(k => {
      const t = tasks[k], note = k === 'read' && none ? 'Nobody has told one yet.' : t.note
      return `<button class="f" data-do="start:${k}" aria-label="${t.label}. ${note}"><span class="tab">${t.icon}${t.tab}${swoop}</span><span class="face"><span><b>${t.label}</b><small>${note}</small></span><span class="go">${icon.right}</span></span></button>`
    }).join('')}</div><p class="mock">Practice page. What you add stays on this device and isn’t in Gene yet. <button data-do="reset">Start over</button></p></main>`
  },
  hello: () => alone({ h: `Hello. Is this ${esc(myName())}?`, body: `<div class="many">${btn('yes', `Yes, I’m ${esc(myName())}`, 'blue')}${btn('go:hello-who', 'No')}</div>` }),
  'hello-who': () => alone({ h: 'Who is using this page?', lead: 'Type your name.', body: `<label for="who">Name<input type="text" id="who" value="${esc(find)}" autocomplete="off" autocapitalize="words" enterkeyhint="done"></label><ul class="ppl" id="mes" style="margin-top:18px">${mes()}</ul>` }),

  'story-who': d => step(d, { h: 'Who is your story about?', lead: 'Tap one person.', body: pickFrom(d.who ?? []), bar: back('home') + next('whoNext', d.who?.length) }),
  'story-tell'(d) {
    const p = someone(d.who?.[0])
    return step(d, { h: esc(d.q || (p.kind === 'self' ? 'What would you like to tell us?' : `What would you like to say about ${p.name}?`)), lead: d.by ? `${esc(d.by)} asked you this.` : typing ? '' : 'Take as long as you like. You can fix it after.',
      body: talkBox(d, d.by || d.q && questions(p, myName()).length < 2 ? '' : btn('idea', d.q ? 'Ask me another' : 'Ask me a question')), bar: back(d.by ? 'home' : 'story-who') + (typing || !canListen() || d.text ? next('textNext', d.text?.trim()) : '') })
  },
  'story-check': d => step(d, { h: 'Here is your story. Is it right?', body: words(d), bar: back('story-tell') + next('textKeep:story-picture', d.text?.trim(), 'Keep it') }),
  'story-picture': d => step(d, d.img ? { h: 'Is this the right picture?', body: `<img class="shot" src="${esc(d.img)}" alt="The picture you chose">`, bar: btn('noimg', 'Try another') + next('finish', 1, 'Yes') }
    : { h: 'Do you have a picture to go with it?', body: getPicture() + `<div class="many" style="margin-top:14px">${btn('finish', 'No, that’s all', 'line')}</div>`, bar: back('story-check') }),
  'story-done': d => step(d, { h: `Thank you, ${esc(myName())}. That’s a good one.`, lead: practice(),
    body: `<div class="card ${d.img ? 'pic' : ''}">${d.img ? `<img src="${esc(d.img)}" alt="">` : ''}<div><b>The story of ${esc(titled(d))}</b><p>${esc(d.text)}</p></div></div>` + change('story-check'), bar: btn('go:home', 'I’m finished') + btn('start:story', 'Tell another', 'blue') }),

  'photo-get': d => step(d, { h: d.img ? 'Can you see it clearly?' : 'Let’s get your picture.', lead: d.img ? '' : 'For a letter or an old photo, lay it flat near a window.',
    body: d.img ? `<img class="shot" src="${esc(d.img)}" alt="The picture you chose">` : getPicture(), bar: d.img ? btn('noimg', 'Try again') + next('go:photo-who', 1, 'Yes') : back('home') }),
  'photo-who'(d) {
    const w = d.who ?? [], lost = w.includes('?')
    return step(d, { h: 'Who is in it, or whose is it?', lead: 'Tap everyone you know.', body: pickFrom(w, `<li><button data-pick="?" aria-pressed="${lost}"><i aria-hidden="true">${lost ? icon.check : '?'}</i><span><b>I don’t know</b></span></button></li>`), bar: back('photo-get') + next('whoNext', w.length) })
  },
  'photo-say': d => step(d, { h: 'Is there anything to tell about it?', lead: typing ? '' : 'Where it was, or why you kept it.', body: talkBox(d, btn('finish', 'No, that’s all')), bar: back('photo-who') + (typing || d.text ? next('textNext', d.text?.trim()) : '') }),
  'photo-check': d => step(d, { h: 'Is this right?', body: words(d), bar: back('photo-say') + next('textKeep', d.text?.trim(), 'Keep it') }),
  'photo-done'(d) {
    const w = (d.who ?? []).filter(id => id !== '?').map(id => mine(id) ? 'you' : someone(id).name)
    return step(d, { h: `Thank you, ${esc(myName())}. We have your picture.`, lead: (w.length ? `It goes with ${esc(and(w))}. ` : 'The family can help work out who it is. ') + practice(),
      body: `<div class="card pic"><img src="${esc(d.img)}" alt="Your picture">${d.text ? `<div><p style="margin:0">${esc(d.text)}</p></div>` : ''}</div>` + change('photo-who'), bar: btn('go:home', 'I’m finished') + btn('start:photo', 'Add another', 'blue') })
  },

  'read-list'(d) {
    const all = shelf()
    return all.length ? step(d, { h: 'Which story would you like?', body: `<ul class="shelf">${all.map(s => `<li><button class="${s.photo || s.img ? 'pic' : ''}" data-do="open:${esc(s.id)}">${picture(s)}<b>${esc(s.title)}</b><small>${s.by ? 'Told by ' + esc(s.by === 'You' ? 'you' : s.by) : 'A family story'}</small></button></li>`).join('')}</ul>`, bar: back('home') })
      : step(d, { h: 'Nobody has told a story yet.', lead: 'You could be the first. It can be a small one.', body: `<div class="many">${btn('start:story', 'Tell a story', 'blue', icon.story)}</div>`, bar: back('home') })
  },
  'read-one'(d) {
    const all = shelf(), i = all.findIndex(s => s.id === d.read), s = all[i]
    if (!s) return screens['read-list'](d)
    const p = someone(s.about)
    return step(d, { h: esc(s.title), lead: s.by ? 'Told by ' + esc(s.by === 'You' ? 'you' : s.by) : '',
      body: `${s.photo || s.img ? `<div class="big">${picture(s)}</div>` : ''}<p class="words">${esc(s.text)}</p>${speaks ? `<div class="or" style="margin-top:24px">${btn('aloud', 'Read it to me', '', icon.ear)}</div>` : ''}<div class="mind"><b>Does it remind you of something?</b>${btn('remind:' + (s.about ?? ''), mine(s.about) ? 'Tell another story' : 'Tell a story about ' + esc(p.name), 'blue')}</div>`,
      bar: btn('go:read-list', 'All stories', '', icon.left) + (all.length > 1 ? next('open:' + all[(i + 1) % all.length].id, 1) : '') })
  },
}
const picture = (s: Readable) => s.img ? `<span class="ph" style="background-image:url(${esc(s.img)})"></span>` : s.photo ? `<span class="ph" data-face="${esc(s.photo.owner)}/${esc(s.photo.id)}"></span>` : ''
const mes = () => search(find, people.filter(p => !p.dod).map((p): Someone => ({ id: p.id, name: [short(p), p.last_name].filter(Boolean).join(' '), rel: p.dob ? 'Born ' + p.dob.slice(0, 4) : '', kind: 'other', person: p, rank: 0 })), people)
  .slice(0, 12).map(p => row(p, false)).join('')

// Photos need the signed-in session, so they are fetched after the screen is drawn.
function faces() {
  for (const el of app.querySelectorAll<HTMLElement>('[data-face]')) {
    const [owner, id] = el.dataset.face!.split('/')
    contentUrl(owner, id).then(url => { el.style.backgroundImage = `url(${url})`; if (el.tagName === 'I') el.textContent = '' }).catch(() => { if (el.tagName !== 'I') el.remove() })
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

function be(p: Person) {
  me = p
  kin = around(p, people, events)
}
const acts: Record<string, (arg: string) => void> = {
  go, start: k => start(k as Task), finish, talk, done: () => void doneTalking(),
  yes() { state.me = me!.id; go('home') },
  resume(id) { state.cur = Number(id); typing = false; go(draft()!.step ?? 'home') },
  answer: () => start('story', waiting(), 'story-tell'),
  reset() { const keep = state.me; state = { ...fresh(), me: keep }; go('home'); if (location.hash === '#home') draw() },
  other() { other = true; draw(true); field('find')!.focus() },
  fewer() { other = false; find = ''; draw(true) },
  whoNext() { const d = draft()!; if (!d.who?.length) return nag('Tap a person first.'); go(d.kind === 'photo' ? 'photo-say' : 'story-tell') },
  idea() { const d = draft()!, qs = questions(someone(d.who?.[0]), myName()), i = (qs.findIndex(q => q[0] === d.q) + 1) % qs.length; [d.q, d.title] = qs[i]; save(); draw(true) },
  type() { typing = true; draw(true); const t = field('text')!; t.focus(); t.setSelectionRange(t.value.length, t.value.length) },
  textNext() { const d = draft()!; if (!d.text?.trim()) return nag('Say or type a few words first.'); typing = false; go(d.kind + '-check') },
  textKeep(to) { if (!draft()!.text?.trim()) return nag('Say or type a few words first.'); typing = false; if (to) go(to); else finish() },
  aloud() { const d = draft()!; aloud(d.kind === 'read' ? shelf().find(s => s.id === d.read)?.text ?? '' : d.text ?? '') },
  camera() { file.setAttribute('capture', 'environment'); file.click() },
  choose() { file.removeAttribute('capture'); file.click() },
  noimg() { draft()!.img = ''; save(); draw() },
  open(id) { draft()!.read = id; go('read-one') },
  remind(id) { start('story', id ? { who: [id] } : {}, id ? 'story-tell' : undefined) },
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
  if (location.hash === '#hello-who') { be(people.find(p => p.id === id)!); state = { ...fresh(), me: id }; return go('home') }
  const d = draft()!, w = d.who ?? []
  msg = ''
  if (d.kind === 'photo') d.who = id === '?' ? (w.includes('?') ? [] : ['?']) : w.includes(id) ? w.filter(x => x !== id) : [...w.filter(x => x !== '?'), id]
  else { if (w[0] !== id) d.q = d.title = d.by = ''; d.who = [id] }
  other = false; find = ''
  save()
  redraw()
  ;[...app.querySelectorAll<HTMLElement>('[data-pick]')].find(x => x.dataset.pick === id)?.focus({ preventScroll: true })
})
app.addEventListener('input', e => {
  const t = e.target as HTMLInputElement
  if (t.id === 'find') { find = t.value; document.getElementById('found')!.innerHTML = found(draft()!.who ?? []); return faces() }
  if (t.id === 'who') { find = t.value; document.getElementById('mes')!.innerHTML = mes(); return faces() }
  if (t.id !== 'text') return
  keep()
  const forward = app.querySelector('.bar .b:last-child')
  forward?.classList.toggle('blue', !!t.value.trim())
  forward?.classList.toggle('off', !t.value.trim())
})
app.addEventListener('keydown', e => { const t = e.target as HTMLElement; if (e.key === 'Enter' && /^(find|who)$/.test(t.id)) { e.preventDefault(); t.blur() } })
file.addEventListener('change', async () => {
  const f = file.files?.[0], d = draft()
  file.value = ''
  if (!f || !d) return
  const url = URL.createObjectURL(f)
  try {
    const i = new Image()
    i.src = url
    await i.decode()
    const k = Math.min(1, 1000 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas')
    c.width = i.naturalWidth * k; c.height = i.naturalHeight * k
    c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height)
    d.img = c.toDataURL('image/jpeg', .8)
    save(); draw()
  } catch { nag('That one wouldn’t open. Please try another.') } finally { URL.revokeObjectURL(url) }
})

function draw(still = false) {
  ear?.drop(); ear = undefined
  if (speaks) speechSynthesis.cancel()
  if (!people.length) return
  let s = location.hash.slice(1)
  const d = draft(), kind = s.split('-')[0]
  if (!me) s = 'hello-who'
  else if (s !== 'hello-who') {
    if (!state.me) s = 'hello'
    else if (!screens[s] || kind === 'hello') s = 'home'
    else if (s !== 'home') {
      const first = ['story-who', 'photo-get', 'read-list'].includes(s)
      if (!d || d.kind !== kind || !first && kind !== 'read' && !worth(d)) s = 'home'
      else if (s.endsWith('-done') && !d.over) s = kind + '-check'
    }
  }
  if (s !== shown && !still) typing = typing && s.endsWith('-tell')
  shown = s
  app.innerHTML = screens[s](d!)
  faces()
  if (still) { if (box()) box()!.style.animation = 'none' } else { app.querySelector('h1')!.focus({ preventScroll: true }); scrollTo(0, 0) }
}
addEventListener('hashchange', () => { msg = ''; other = false; find = ''; draw() })

const wait = (h: string, body = '', lead = '') => { app.innerHTML = alone({ h, body, lead }) }
function signIn(problem = '') {
  msg = ''
  wait('Sign in to Gene', `<form id="in"><label for="email">Email<input type="email" id="email" name="email" autocomplete="username" required></label><label for="pass">Password<input type="password" id="pass" name="password" autocomplete="current-password" required></label>${problem ? `<p class="say" role="alert" style="padding-inline:0">${problem}</p>` : ''}<button class="b blue" type="submit" style="margin-top:20px">Sign in${icon.right}</button></form>`, 'Use your own Gene account. Someone in the family does this part once.')
  document.getElementById('in')!.addEventListener('submit', async e => {
    e.preventDefault()
    const email = field('email')!.value, pass = field('pass')!.value
    wait('One moment…')
    try { await login(email, pass) } catch (err) { return signIn(isAxiosError(err) && err.response?.status === 401 ? 'Check your email and password.' : 'Couldn’t sign in. Please try again.') }
    void load(true)
  })
}
async function load(again = false) {
  wait('One moment…')
  try {
    const [profile, data] = await Promise.all([http.get<AuthUser>('/users/me'), fetchAllData()])
    account = profile.data.name.trim().split(/\s+/)[0] ?? ''
    people = data.persons; events = data.events
  } catch (err) {
    const status = isAxiosError(err) ? err.response?.status : 0
    if (status === 401 || status === 400) return signIn(again ? 'Allow cookies for Gene, then sign in again.' : '')
    return wait(status === 403 ? 'This account doesn’t have family access.' : 'Couldn’t load your family.', `<div class="many">${btn('reload', 'Try again', 'blue')}</div>`, status === 403 ? '' : 'Check your connection and try again.')
  }
  if (!people.length) return wait('There’s nobody in this family yet.')
  told = allStories(people)
  const called = (p: Person) => [p.nickname, p.first_name].join(' ').toLowerCase().split(/\s+/).includes(wanted)
  const it = people.find(p => p.id === state.me) ?? people.find(p => !p.dod && called(p)) ?? people.find(called)
  if (it) be(it)
  if (!people.some(p => p.id === state.me)) state.me = ''
  draw()
}
acts.reload = () => void load()
void load()
