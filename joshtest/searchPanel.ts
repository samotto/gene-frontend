import { nextTick, onBeforeUnmount, ref, type Ref } from 'vue'
import { stripHeight } from './mode'

/** A search box that opens over the button that was pressed, for choosing a person or an event type. */
export function useSearchPanel(button: Ref<HTMLElement | undefined>, input: Ref<HTMLElement | undefined>) {
  const on = ref(false)
  const box = ref<Record<string, string>>({})
  function settle() {
    const view = window.visualViewport, high = view?.height ?? innerHeight, top = view?.offsetTop ?? 0
    // On a phone it fills the space above the keyboard. Elsewhere it opens where the button is.
    if (innerWidth <= 740) return void (box.value = { left: '8px', right: '8px', top: top + 8 + stripHeight + 'px', maxHeight: high - 16 - stripHeight + 'px' })
    const from = button.value!.getBoundingClientRect(), width = Math.max(340, Math.min(from.width, 460))
    // Near the bottom of the screen it starts a little higher, so there is always room for a few names. The box itself never moves while typing.
    const y = Math.max(top + 12 + stripHeight, Math.min(from.top, top + high - 342))
    box.value = { left: Math.max(12, Math.min(from.left, innerWidth - width - 12)) + 'px', width: width + 'px', top: y + 'px', maxHeight: Math.min(430, top + high - 12 - y) + 'px' }
  }
  function show() {
    on.value = true
    settle()
    addEventListener('resize', settle)
    window.visualViewport?.addEventListener('resize', settle)
    window.visualViewport?.addEventListener('scroll', settle)
    nextTick(() => input.value?.focus({ preventScroll: true }))
  }
  function stop() {
    on.value = false
    removeEventListener('resize', settle)
    window.visualViewport?.removeEventListener('resize', settle)
    window.visualViewport?.removeEventListener('scroll', settle)
  }
  function close() { stop(); nextTick(() => button.value?.focus({ preventScroll: true })) }
  onBeforeUnmount(stop)
  return { on, box, show, close }
}
