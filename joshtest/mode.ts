// Two ways this app is published.
// As the whole site (build:site): the real family is the homepage and the fictional
// test family, which never contacts the Gene API, lives at /joshtest/.
// As a preview (build:preview): /joshtest/ is the test family and /joshtest/family/
// (or ?family while developing) signs in to the real one.
const site = import.meta.env.VITE_SITE === 'root'
const path = location.pathname
export const testFamily = site
  ? /^\/joshtest\/?$/.test(path)
  : !/\/family\/?$/.test(path) && !new URLSearchParams(location.search).has('family')
export const otherTree = site
  ? (testFamily ? '/' : '/joshtest/')
  : testFamily
    ? (import.meta.env.DEV ? '?family' : path.replace(/\/?$/, '/') + 'family/')
    : path.replace(/family\/?$/, '')
const params = new URLSearchParams(location.search)
export const emailAction = testFamily ? undefined :
  (['verify_token', 'invite_token', 'reset_token', 'signup', 'forgot'] as const).find(key => params.has(key))
