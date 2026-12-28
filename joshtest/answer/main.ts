// What a texted question opens: that one question, with no sign-in and nothing else about the family.
// The secret part of the link sits after the # and stays in the address, so reloading works.
import { isAxiosError } from 'axios'
import '@fontsource-variable/dm-sans'
import '../bettytest/style.css'
import './style.css'
import { canListen, listen } from '../bettytest/listen'
import { installTestFamily } from '../demo/api'
import { shrink } from '../files'
import { answerLink, declineLink, linksLive, openLink, type Question } from '../links'

const test = new URLSearchParams(location.search).has('test')
if (test) installTestFamily()
const token = location.hash.slice(1)

const app = document.getElementById('app')!, file = document.getElementById('file') as HTMLInputElement
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const svg = (p: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`
const right = svg('<path d="M5 12h14M13 6l6 6-6 6"/>'), left = svg('<path d="M19 12H5M11 6l-6 6 6 6"/>')
const mic = svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>')
const btn = (act: string, label: string, cls = '', before = '') => `<button class="b ${cls}" data-do="${act}">${before}${label}</button>`

// Kept on this phone until it has been sent, so a dropped connection or a closed page loses no words.
const KEY = 'gene:answer:' + token.slice(0, 12)
let text = '', photo: File | undefined, picture = '', q: Question, step = '', message = '', busy = false
let ear: ReturnType<typeof listen> | undefined
try { text = localStorage.getItem(KEY) ?? '' } catch { /* starts empty */ }
const keep = () => { try { localStorage.setItem(KEY, text) } catch { /* only in memory */ } }

const screen = (h: string, body: string, bar = '', lead = '', cls = '') => `<div class="step ${cls}"><main class="sheet only"><div class="q">${cls === 'live' ? '<div class="dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' : ''}<h1 tabindex="-1">${h}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}<div class="r">${body}</div></div>${message ? `<p class="say" role="alert">${message}</p>` : ''}${bar ? `<div class="bar">${bar}</div>` : ''}</main></div>`
const asked = () => esc(q.question)
const box = () => `<textarea id="text" aria-label="Your story" placeholder="Start anywhere…">${esc(text)}</textarea>`
const screens: Record<string, () => string> = {
  tell: () => screen(asked(), (canListen() ? `<button class="talk" data-do="talk">${mic}Tap to talk</button><div class="or">${btn('go:type', 'I’d rather type')}</div>` : box()),
    btn('go:skip', 'I’d rather not', 'line') + (canListen() ? (text ? btn('go:check', 'Next' + right, 'blue') : '') : btn('typed', 'Next' + right, 'blue')), `${esc(q.asked_by)} would love to know. Take as long as you like. You can fix it after.`),
  hear: () => screen('I’m listening.', `<p class="words" id="heard" aria-live="off">${esc(text)}</p>`, btn('stop', 'I’m done talking'), 'Pause whenever you need to.', 'live'),
  type: () => screen(asked(), box(), btn('go:tell', 'Back', '', left) + btn('typed', 'Next' + right, 'blue')),
  check: () => screen('Here is your story. Is it right?', box(), btn('go:tell', 'Back', '', left) + btn('typed:picture', 'Keep it' + right, 'blue')),
  picture: () => picture
    ? screen('Is this the right picture?', `<img class="shot" src="${picture}" alt="The picture you chose">`, btn('nopic', 'Try another') + btn('send', 'Send it' + right, 'blue'))
    : screen('Do you have a picture to go with it?', `<div class="many">${btn('pick', 'Add a picture')}${btn('send', 'No, send my story', 'blue')}</div>`, btn('go:check', 'Back', '', left)),
  sending: () => screen('Sending…', ''),
  thanks: () => screen(`Thank you. ${esc(q.asked_by)} has your story.`, `<div class="card ${picture ? 'pic' : ''}">${picture ? `<img src="${picture}" alt="">` : ''}<div><b>The story of ${esc(q.title)}</b><p>${esc(text)}</p></div></div>`, '', 'Your family can read it now. You can close this page.'),
  skip: () => screen('That’s all right. Leave this one?', `<div class="many">${btn('decline', 'Yes, leave it')}${btn('go:tell', 'No, go back', 'blue')}</div>`, '', `We’ll let ${esc(q.asked_by)} know you’d rather not tell this one.`),
  left: () => screen('That’s all right.', '', '', 'You can close this page.'),
  closed: () => screen('This question isn’t open any more.', text ? `<p class="lead">Your words are still on this phone. You can copy them.</p>${box()}` : '', '', 'It may have been answered already. Ask whoever sent it for a new one.'),
  lost: () => screen('We couldn’t open your question.', `<div class="many">${btn('retry', 'Try again', 'blue')}</div>`, '', 'Check your connection.'),
  wait: () => screen('One moment…', ''),
}
const field = () => document.getElementById('text') as HTMLTextAreaElement | null
function draw(to: string) {
  ear?.drop()
  ear = undefined
  step = to
  app.innerHTML = screens[to]()
  message = ''
  app.querySelector<HTMLElement>('h1')!.focus({ preventScroll: true })
  scrollTo(0, 0)
}
const nag = (words: string) => { message = words; draw(step) }
const status = (err: unknown) => isAxiosError(err) ? err.response?.status : undefined
/** A link that is used up, cancelled or wrong says so; anything else can be tried again. */
const over = (err: unknown) => [404, 410].includes(status(err) ?? 0)

const acts: Record<string, (value: string) => void> = {
  go: to => { if (to === 'type') { draw('type'); field()!.focus() } else draw(to) },
  talk() {
    const before = text.trim()
    draw('hear')
    ear = listen(heard => {
      text = [before, heard].filter(Boolean).join(before ? '\n\n' : '')
      keep()
      const el = document.getElementById('heard')
      if (el) { el.textContent = text; el.closest('.q')!.scrollTop = 1e6 }
    }, () => { ear = undefined; message = 'This phone can’t listen right now. You can type instead.'; draw('type') })
  },
  async stop() {
    const e = ear
    ear = undefined
    await e?.stop()
    if (!text.trim()) { message = 'I didn’t hear anything. Try again, or type it.'; return draw('tell') }
    draw('check')
  },
  typed(to) {
    if (!text.trim()) return nag(canListen() ? 'Say or type a few words first.' : 'Type a few words first.')
    draw(to || 'check')
  },
  pick: () => file.click(),
  nopic() { URL.revokeObjectURL(picture); picture = ''; photo = undefined; draw('picture') },
  async send() {
    if (busy) return
    busy = true
    draw('sending')
    try {
      await answerLink(token, text.trim(), photo)
      try { localStorage.removeItem(KEY) } catch { /* nothing kept */ }
      draw('thanks')
    } catch (err) {
      if (over(err)) return draw('closed')
      step = 'picture'
      nag('It didn’t send. Your words are safe on this phone. Please try again.')
    } finally { busy = false }
  },
  async decline() {
    try { await declineLink(token); draw('left') } catch (err) { if (over(err)) draw('closed'); else nag('That didn’t go through. Please try again.') }
  },
  retry: () => void start(),
}
app.addEventListener('click', e => {
  const [act, value = ''] = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do?.split(':') ?? []
  if (act) acts[act](value)
})
app.addEventListener('input', () => { if (field()) { text = field()!.value; keep() } })
file.addEventListener('change', async () => {
  const chosen = file.files?.[0]
  file.value = ''
  if (!chosen) return
  try {
    photo = await shrink(chosen, chosen.name, 1600)
    picture = URL.createObjectURL(photo)
    draw('picture')
  } catch { nag('That one wouldn’t open. Please try another.') }
})

async function start() {
  draw('wait')
  // Until the family's API has these links, only the made-up family's can be opened.
  if (!token || !test && !linksLive) return draw('closed')
  try { q = await openLink(token); draw('tell') } catch (err) { draw(over(err) ? 'closed' : 'lost') }
}
void start()
