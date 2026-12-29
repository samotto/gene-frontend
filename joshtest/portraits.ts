// Trying out bigger pictures on the tree's cards. Adding ?cards to the tree's address shows a switch between the versions.
// Without it, nothing changes: the tree and the simple page keep today's cards.
import { ref, watch } from 'vue'

export const versions = { today: 'Today', bigger: 'Bigger', biggest: 'Biggest' }
export type Version = keyof typeof versions
const asked = new URLSearchParams(location.search).get('cards')
export const trying = asked !== null && !/^\/(hello|josh\/(hello|bettytest))\b/.test(location.pathname)
export const version = ref<Version>(!trying ? 'today' : asked && Object.hasOwn(versions, asked) ? asked as Version : 'bigger')
// The address keeps the choice, so a refresh or a shared link shows the same one.
if (trying) watch(version, v => {
  const url = new URL(location.href)
  url.searchParams.set('cards', v)
  history.replaceState(history.state, '', url)
})
