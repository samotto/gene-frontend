// /joshtest/ shows the fictional test family and never contacts the Gene API.
// /joshtest/family/ (or ?family while developing) signs in to the real one.
export const testFamily = !/\/family\/?$/.test(location.pathname) && !new URLSearchParams(location.search).has('family')
export const otherTree = testFamily
  ? (import.meta.env.DEV ? '?family' : location.pathname.replace(/\/?$/, '/') + 'family/')
  : location.pathname.replace(/family\/?$/, '')
