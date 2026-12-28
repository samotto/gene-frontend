// Three ways this app is published.
// As the whole site (build:site): the real family is the homepage and the fictional
// test family, which never contacts the Gene API, lives at /joshtest/.
// As a branch preview (build:branch): /sam/ and /josh/ show the real family with that
// branch's code, and /sam/test/ and /josh/test/ show the test family.
// As a local preview (build:preview): /joshtest/ is the test family and /joshtest/family/
// (or ?family while developing) signs in to the real one.
const site = import.meta.env.VITE_SITE === 'root'
const base = import.meta.env.BASE_URL
const path = location.pathname
/** 'sam' or 'josh' on a branch preview, otherwise undefined. */
export const branch = site ? /^\/(sam|josh)\/$/.exec(base)?.[1] : undefined
// On a branch preview only the exact home address opens the real family, so a
// mistyped or unexpected address can never put real records on a test page.
export const testFamily = branch
  ? path !== base && path !== base + 'index.html'
  : site
    ? /^\/joshtest\/?$/.test(path)
    : !/\/family\/?$/.test(path) && !new URLSearchParams(location.search).has('family')
export const home = branch ? base : '/'
export const otherTree = branch
  ? (testFamily ? base : base + 'test/')
  : site
    ? (testFamily ? '/' : '/joshtest/')
    : testFamily
      ? (import.meta.env.DEV ? '?family' : path.replace(/\/?$/, '/') + 'family/')
      : path.replace(/family\/?$/, '')
/** A branch preview of the real family: shows the warning strip across the top. */
export const live = Boolean(branch) && !testFamily
export const stripHeight = live ? 24 : 0
// Every page shares one browser storage, so each preview and its test family get their own names.
export const storage = branch ? `gene:${branch}${testFamily ? ':test' : ''}` : 'gene:joshtest'
export const filesDb = branch ? `gene-${branch}-test-files` : 'gene-joshtest-files'
const params = new URLSearchParams(location.search)
export const emailAction = !testFamily && location.hash.startsWith('#account=') ? 'account' : testFamily ? undefined :
  (['verify_token', 'invite_token', 'reset_token', 'signup', 'forgot'] as const).find(key => params.has(key))
