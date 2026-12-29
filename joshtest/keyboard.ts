/** Phones draw the keyboard over the page without making it shorter, so whatever is underneath can't be scrolled to.
    These say which part of the screen is still visible. They follow the keyboard, not the focus: a tap on a name
    takes the focus away first, and the name must not move before the tap lands. */
const view = window.visualViewport
function settle() {
  const root = document.documentElement.style
  const covered = view && view.scale < 1.05 ? innerHeight - view.height - view.offsetTop : 0
  // Anything smaller is the browser's own bars.
  if (!view || covered < 120) { root.removeProperty('--view-top'); root.removeProperty('--covered'); return }
  root.setProperty('--view-top', Math.max(0, view.offsetTop) + 'px')
  root.setProperty('--covered', covered + 'px')
}
view?.addEventListener('resize', settle)
view?.addEventListener('scroll', settle)
export {}
