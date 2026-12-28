import { reactive } from 'vue'

/** The note shown beside a photo while the mouse is over it. App.vue draws it. */
export const tip = reactive({ text: '', x: 0, y: 0, above: false })
let turn = 0
/** `note` is looked up only once the mouse has rested a moment. Touch opens the photo instead. */
export async function showNote(event: PointerEvent, note: () => string | Promise<string>) {
  if (event.pointerType !== 'mouse') return
  const mine = ++turn, el = event.currentTarget as HTMLElement
  await new Promise(done => setTimeout(done, 180))
  if (mine !== turn) return
  const text = await Promise.resolve(note()).catch(() => '')
  if (mine !== turn || !text || !el.isConnected) return
  const box = el.getBoundingClientRect()
  const above = box.bottom + 130 > innerHeight
  Object.assign(tip, { text, above, x: Math.max(150, Math.min(box.left + box.width / 2, innerWidth - 150)), y: above ? box.top - 8 : box.bottom + 8 })
}
export function hideNote() { turn++; tip.text = '' }
