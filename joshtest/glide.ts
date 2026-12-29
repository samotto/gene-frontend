import { nextTick } from 'vue'

// Moves a page from one layout to another as one motion. Everything marked `data-glide` slides from where it was
// to where it belongs, new parts fade in and parts that are leaving fade out. The layout itself changes at once,
// so nothing that measures or scrolls the page has to wait for the animation.
//   data-glide="name"   the same name before and after is treated as the same thing, even if it is a new element
//   data-glide="+name"  grows and shrinks as well as moving (an event being opened)
//   data-glide="~name"  only its height changes, and what follows it moves along (a relative's row)
const MS = 340, EASE = 'cubic-bezier(.22,.8,.26,1)'
interface Spot { el: HTMLElement, box: DOMRect }

function spots(root: HTMLElement) {
  const found = new Map<string, Spot>()
  for (const el of root.querySelectorAll<HTMLElement>('[data-glide]')) {
    const box = el.getBoundingClientRect()
    if (box.width && !el.closest('.glide-ghost')) found.set(el.dataset.glide!, { el, box })
  }
  return found
}
function play(el: HTMLElement, frames: Keyframe[], duration = MS) { return el.animate(frames, { duration, easing: EASE, id: 'glide' }) }

/** `change` alters the page. `after` runs once the new layout is there, before it is shown, so it can scroll. */
export async function glide(root: HTMLElement | undefined, change: () => void, after?: () => void) {
  const still = !root || matchMedia('(prefers-reduced-motion: reduce)').matches
  const before = still ? null : spots(root)
  // A copy of each part that may leave, taken while it is still on the page.
  const copies = new Map([...before ?? []].filter(([key]) => !/^[~+]/.test(key)).map(([key, { el }]) => [key, el.cloneNode(true) as HTMLElement]))
  change()
  // The page settles in a few steps, because a large family's rows are measured after they are drawn.
  for (let i = 0; i < 4; i++) await nextTick()
  // With reduced motion, style.css turns every change into a transition of a hundredth of a millisecond, so sizes are only right a moment later.
  if (still && root) await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  after?.()
  if (!before || !root?.isConnected) return
  for (const el of root.querySelectorAll<HTMLElement>('[data-glide]')) for (const a of el.getAnimations()) if (a.id === 'glide') a.cancel()
  const now = spots(root)
  for (const [key, { el, box }] of now) {
    const was = before.get(key)?.box
    if (key[0] === '~') {
      if (was && Math.abs(was.height - box.height) > 1) play(el, [{ height: was.height + 'px', minHeight: 0 }, { height: box.height + 'px', minHeight: 0 }])
      continue
    }
    if (!was) { play(el, [{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }]); continue }
    const x = was.left - box.left, y = was.top - box.top, from: Keyframe = { translate: `${x}px ${y}px` }, to: Keyframe = { translate: '0 0' }
    if (key[0] === '+' && box.height - was.height > 20) { from.clipPath = `inset(0 0 ${box.height - was.height}px 0 round 18px)`; to.clipPath = 'inset(0 round 18px)' }
    // One being closed passes over the others on its way to its place.
    if (key[0] === '+' && was.height - box.height > 60) for (const frame of [from, to]) Object.assign(frame, { zIndex: 1, background: 'var(--white)', borderRadius: '18px' })
    if (el.dataset.glideWidth !== undefined && Math.abs(was.width - box.width) > 1) { from.width = was.width + 'px'; to.width = box.width + 'px' }
    if (Math.abs(x) > .5 || Math.abs(y) > .5 || from.clipPath || from.width) play(el, [from, to])
  }
  // The copies go in the page itself, so they keep its styles.
  const sheet = root.querySelector('.drawer') ?? root, home = sheet.getBoundingClientRect()
  for (const [key, copy] of copies) {
    if (now.has(key)) continue
    const { box } = before.get(key)!
    if (box.bottom < home.top || box.top > home.bottom) continue
    copy.classList.add('glide-ghost')
    copy.setAttribute('aria-hidden', 'true')
    copy.inert = true
    for (const el of [copy, ...copy.querySelectorAll('[id], [data-name], [name]')]) for (const name of ['id', 'name', 'data-name']) el.removeAttribute(name)
    Object.assign(copy.style, { left: box.left - home.left + 'px', top: box.top - home.top + 'px', width: box.width + 'px', height: box.height + 'px' })
    sheet.append(copy)
    play(copy, [{ opacity: 1 }, { opacity: 0 }], 150).finished.catch(() => {}).then(() => copy.remove())
  }
}
