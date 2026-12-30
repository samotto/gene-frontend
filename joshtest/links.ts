// Links sent by text. Each belongs to one person in the tree and does one thing: answer one question, open the simple
// page as them, or set up their own account. Demo links never leave this browser.
import http from '../src/api/http'
import { branch, testFamily } from './mode'

/** Turn on only once the API has these routes and they've been tried. Until then a question to a real relative is
 * sent without a link, so that nobody can answer into nothing. */
export let linksLive = false
export let canInvite = false
export let canInviteFull = false
export function enableLinks(enabled: boolean, role: string) {
  canInvite = role === 'Owner' || role === 'Editor'
  canInviteFull = role === 'Owner'
  linksLive = enabled
  linksWork = tryable || (enabled && !testFamily)
}
/** The made-up family has working links only where the page they open is published. */
const tryable = testFamily && (branch === 'josh' || import.meta.env.DEV || import.meta.env.VITE_TRY_LINKS === '1')
/** The buttons for texting someone: always for a real family, but not for made-up people nobody can text. */
export const canText = !testFamily || tryable
export let linksWork = linksLive && !testFamily || tryable

export type Scope = 'answer' | 'simple' | 'full'
/** Only a question carries `question`, `title` and `with_ids`. */
export interface NewLink { person_id: string, scope: Scope, question?: string, title?: string, with_ids?: string[] }
export interface SentLink extends NewLink { id: string, create_time: string, status: 'waiting' | 'answered' | 'declined' | 'joined' }
/** The token comes back once, here, and is never listed again. */
export const makeLink = async (link: NewLink) => (await http.post<SentLink & { token: string }>('/links', link)).data
export const listLinks = async () => (await http.get<SentLink[]>('/links')).data
export const cancelLink = (id: string) => http.delete('/links/' + id)

// What someone holding a link can do. It travels in the body so it stays out of server logs, and any Gene sign-in on
// that device is left out of it.
const open = { withCredentials: false, headers: { Authorization: null } }
export interface Question { question: string, title: string, asked_by: string }
export const openLink = async (token: string) => (await http.post<Question>('/links/open', { token }, open)).data
export const declineLink = (token: string) => http.post('/links/decline', { token }, open)
export function answerLink(token: string, text: string, photo?: File) {
  const body = new FormData()
  body.append('token', token)
  body.append('text', text)
  if (photo) body.append('photos', photo)
  return http.post('/links/answer', body, { ...open, timeout: 120000 })
}
/** Whose simple page a link opens. Asking uses nothing up. */
export const whoseLink = async (token: string) => (await http.post<{ name: string }>('/links/open', { token }, open)).data.name
/** Swaps the link for a key that keeps this one device signed in until someone turns it off. */
export const claimLink = async (token: string) => (await http.post<{ key: string, person_id: string }>('/links/claim', { token }, open)).data
/** Makes an account in the family the link came from, as the person it is for. It can't sign in until its email is confirmed. */
export const joinFamily = (account: { token: string, name: string, email: string, password: string }) => http.post('/links/join', account, open)
/** For an account still waiting on its email, this sends the confirmation again. */
export const askAgain = (email: string) => http.post('/auth/forgot-password', { email }, open)
/** The token goes after the #, which browsers don't send to the server. */
export const linkUrl = (scope: Scope, token: string) => new URL((testFamily ? scope === 'full' ? location.pathname : import.meta.env.BASE_URL : '/') + (scope === 'answer' ? 'answer/' : scope === 'simple' ? 'hello/' : '') + (testFamily ? '?test' : '') + (scope === 'full' ? '#account=' : scope === 'simple' ? '#join=' : '#') + token, location.href).href
