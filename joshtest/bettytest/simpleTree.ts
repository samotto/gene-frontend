import type { Person, Event } from '../../src/types/models'
import { layout, type Folder } from '../tree'
import { name } from '../names'

export function showTree(app: HTMLElement, people: Person[], events: Event[], focus: Person, esc: (s: unknown) => string) {
  const { folders, edges, loose, levels } = layout(people, events, focus)
  const left = Math.min(...folders.map(f => f.x))
  const width = (Math.max(...folders.map(f => f.x)) - left) * 224 + 280
  const height = (levels.at(-1)! - levels[0]) * 160 + 160
  const x = (f: Folder) => 140 + (f.x - left) * 224
  const y = (f: Folder) => 80 + (f.level - levels[0]) * 160
  const lines = edges.map(({ from, to, marriage, ended, lane }) => {
    const a = x(from), b = x(to), top = y(from), bottom = y(to)
    const mid = (top + bottom) / 2 + lane * 28
    const path = marriage ? `M${a} ${top} H${b}` : `M${a} ${top} V${mid} H${b} V${bottom}`
    return `<path d="${path}" stroke="${marriage ? '#205de5' : '#777c74'}" ${ended ? 'stroke-dasharray="6 5"' : ''}/>`
  }).join('')
  const card = (p: Person, label: string, position = '') => `<a href="#tree-${esc(p.id)}" ${position} ${p.id === focus.id ? 'aria-current="true"' : ''}><b>${esc(name(p))}</b><small>${esc(label)}</small></a>`
  app.innerHTML = `<main class="simple-tree"><header><a href="#home">← Home</a><h1 tabindex="-1">Family tree</h1><p>View only · Tap a name to center the tree.</p></header>
    <div class="tree-scroll" tabindex="0" aria-label="Family tree"><div class="tree-map" style="width:${width}px;height:${height}px">
    <svg aria-hidden="true" width="${width}" height="${height}" fill="none" stroke-width="3">${lines}</svg>
    ${folders.map(f => card(f.person, f.side === 'focus' ? 'In focus' : f.label, `style="left:${x(f)}px;top:${y(f)}px"`)).join('')}</div>
    ${loose.length ? `<section><h2>Other people in the family</h2>${loose.map(p => card(p, 'View tree')).join('')}</section>` : ''}</div></main>`
  app.querySelector('h1')!.focus({ preventScroll: true })
  app.querySelector('[aria-current]')?.scrollIntoView({ block: 'center', inline: 'center' })
}
