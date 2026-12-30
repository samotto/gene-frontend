// The family tree on the simple page. It is the regular tree itself (Tree.vue), so it looks and zooms the same way.
// Two differences: nothing can be edited, and tapping anyone opens their simplified page.
// The tree's own stylesheet shares class names with the simple page, so it is kept inside a shadow root.
import { createApp, h, reactive, ref, type App, type Ref } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource-variable/red-hat-mono'
import icons from '@mdi/font/fonts/materialdesignicons-webfont.woff2?url'
import sheet from '../style.css?inline'
import type { Event, Person } from '../../src/types/models'
import { useDataStore } from '../../src/stores/data'
import Tree from '../Tree.vue'

// Vuetify's reset is not loaded here, so the few rules the tree relies on are spelled out, and only the icons the tree draws are named.
const glyphs = { heart: 'F02D1', 'heart-outline': 'F02D5', 'heart-broken': 'F02D4', 'heart-broken-outline': 'F0D14', 'menu-up': 'F0360', 'menu-down': 'F035D',
  'folder-open-outline': 'F0DCF', water: 'F058C', 'chevron-up': 'F0143', 'chevron-down': 'F0140', 'format-list-bulleted': 'F0279', close: 'F0156' }
const base = `*,*:before,*:after{box-sizing:border-box}
button{border:0;background:none;padding:0;margin:0;font:inherit;color:inherit;letter-spacing:inherit;cursor:pointer;text-align:inherit}
small{font-size:inherit}
.mdi:before{display:inline-block;font:normal normal normal 24px/1 "Material Design Icons";font-size:inherit;line-height:inherit;-webkit-font-smoothing:antialiased}
${Object.entries(glyphs).map(([name, code]) => `.mdi-${name}:before{content:"\\${code}"}`).join('')}
`
const own = `:host{display:flex;flex:1;min-width:0;min-height:0}
.wrap{flex:1;min-width:0;min-height:0;display:flex;background:var(--paper);color:var(--ink);font:16px/1.5 'DM Sans Variable','DM Sans',sans-serif;letter-spacing:-.01em}
/* Photos don't show their notes here, and every card is one large button. */
.avatar{pointer-events:none}
.open-folder{display:none}
.cover{padding-right:14px}
/* People not linked to anyone are for whoever keeps the tree, not for someone reading it. */
.lists-toggle,.side{display:none}
`
let css: CSSStyleSheet | undefined
function styles() {
  if (!css) {
    css = new CSSStyleSheet()
    css.replaceSync(base + sheet.replace(/:root\b/g, ':host') + own)
    // A font can't be declared inside a shadow root, so the icon font is declared on the page.
    const face = document.createElement('style')
    face.textContent = `@font-face{font-family:"Material Design Icons";src:url("${icons}") format("woff2");font-display:block}`
    document.head.append(face)
  }
  return css
}

interface Shown { app: App, host: HTMLElement, state: { focus: Person }, zoom: { value: number }, tree: Ref<{ zoomBy(points: number): void, resetZoom(): void } | undefined> }
let shown: Shown | undefined
/** Where the reader was looking, so coming back from someone's page returns to the same spot. */
let last: { id: string, zoom: number, x: number, y: number } | undefined

export function closeTree() {
  const view = shown?.host.shadowRoot?.querySelector('.viewport')
  if (shown && view) last = { id: shown.state.focus.id, zoom: shown.zoom.value, x: view.scrollLeft, y: view.scrollTop }
  shown?.app.unmount()
  shown = undefined
}
export const zoomTree = (points: number) => points ? shown?.tree.value?.zoomBy(points) : shown?.tree.value?.resetZoom()

/** Draws the tree into `host`, or moves the one already there to a new person. */
export function showTree(host: HTMLElement, people: Person[], events: Event[], focus: Person, pick: (id: string) => void) {
  if (shown?.host === host && host.isConnected) { shown.state.focus = focus; return }
  closeTree()
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  root.adoptedStyleSheets = [styles()]
  const wrap = document.createElement('div')
  wrap.className = 'wrap'
  root.replaceChildren(wrap)
  const back = last?.id === focus.id ? last : undefined
  const state = reactive({ focus }) as { focus: Person }, zoom = ref(back?.zoom ?? (innerWidth < 740 ? 70 : 80)), tree: Shown['tree'] = ref()
  const open = (p: Person) => pick(p.id)
  const pinia = createPinia()
  const app = createApp({ render: () => h(Tree, { ref: tree, focus: state.focus, zoom: zoom.value, 'onUpdate:zoom': (z: number) => { zoom.value = z }, onSelect: open, onOpen: open }) }).use(pinia)
  const data = useDataStore(pinia)
  data.persons = people
  data.events = events
  app.mount(wrap)
  shown = { app, host, state, zoom, tree }
  // The tree centers itself once it knows its size; the remembered spot goes on after that.
  if (back) setTimeout(() => { if (shown?.app === app) wrap.querySelector('.viewport')?.scrollTo(back.x, back.y) }, 120)
}
