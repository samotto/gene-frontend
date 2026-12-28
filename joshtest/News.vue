<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import Avatar from './Avatar.vue'
import StoryPhoto from './StoryPhoto.vue'
import { describe, type Group } from './added'
import { emojiOf, iconOf } from './eventTypes'
import { name, tell } from './names'
import { cover, heading, markRead, storiesOn, type Told } from './stories'

const props = defineProps<{ view: 'new' | 'stories', library: Told[], unread: Told[], fresh: Group[], earlier: Group[], me?: string, start?: Person, canEdit: boolean, closing?: boolean }>()
const emit = defineEmits<{ read: [told: Told], see: [group: Group, person?: Person], write: [person: Person], close: [] }>()
const data = useDataStore()

const ids = computed(() => new Set(props.unread.map(t => t.story.id)))
// With no new story, an older one is offered: a different one each day, never one marked private or sad.
const day = Math.floor(Date.now() / 864e5)
const again = computed(() => { const from = props.library.filter(t => !t.story.quiet); return from.length ? from[day % from.length] : undefined })
const lead = computed(() => props.unread[0] ?? again.value)
const rest = computed(() => props.unread.slice(1))
const opening = (told: Told) => told.story.text.split('\n\n')[0]

const DAY = 864e5
function when(date?: string) {
  if (!date) return ''
  const then = new Date(date.length === 10 ? date + 'T00:00' : date), now = new Date()
  const ago = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()) / DAY)
  if (ago <= 0) return 'today'
  if (ago === 1) return 'yesterday'
  if (ago < 7) return then.toLocaleDateString('en-US', { weekday: 'long' })
  return then.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(then.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })
}
const told = (t: Told) => [t.story.by && 'Told by ' + t.story.by, when(t.story.date).replace(' ', '\u00a0')].filter(Boolean).join(' · ')
const list = (all: string[]) => all.length < 2 ? all.join('') : all.slice(0, -1).join(', ') + ' and ' + all.at(-1)

const call = (p: Person) => p.first_name || p.nickname || name(p)
const line = (g: Group) => describe(g, g.kind === 'people' ? name : call, data.persons)
// Several people can share one account, so its own name is left out: it might not have been the reader.
const credit = (g: Group) => (g.by && g.by !== props.me ? g.by + ' · ' : 'Added ') + when(g.at)
const detail = (g: Group) => {
  if (g.kind === 'events' && g.items.length === 1) return g.items[0].event?.date?.slice(0, 4) ?? ''
  if (g.kind === 'papers') return g.items.length === 1 ? g.items[0].file!.filename : ''
  return g.kind === 'people' && g.items.length === 1 ? tell(g.person, data.persons) : ''
}
const shelves = computed(() => [{ title: props.unread.length ? 'Also added' : '', groups: props.fresh, old: false }, { title: 'Earlier', groups: props.earlier.slice(0, 8), old: true }].filter(s => s.groups.length))
const all = ref<Record<string, boolean>>({})
const crowd = (g: Group) => all.value[g.key] ? g.items : g.items.slice(0, 6)

const summary = computed(() => {
  const count = (kind: Group['kind']) => props.fresh.filter(g => g.kind === kind).reduce((n, g) => n + g.items.length, 0)
  const some = (n: number, one: string, many: string) => n ? [n + ' ' + (n === 1 ? one : many)] : []
  return list([...some(props.unread.length, 'story', 'stories'), ...some(count('photos'), 'photo', 'photos'), ...some(count('papers'), 'document', 'documents'),
    ...some(count('events'), 'event', 'events'), ...some(count('people'), 'person', 'people')])
})
const last = computed(() => [props.library[0]?.story.date, props.earlier[0]?.at].filter((x): x is string => !!x).sort().at(-1))

// Someone living who is in the reader's close family and hasn't told a story yet.
const quietOne = computed(() => {
  const me = data.persons.find(p => name(p) === props.me)
  const told = new Set(props.library.map(t => t.story.by))
  return [me?.dadId, me?.momId].map(id => data.persons.find(p => p.id === id)).find(p => p && !p.dod && !told.has(name(p)) && !storiesOn(p).length)
})
// With no stories at all, the page is an invitation to write the first one.
const invite = computed(() => props.unread.length ? undefined : quietOne.value ?? (props.library.length ? undefined : props.start))
</script>

<template>
  <section class="pf fresh news" :class="{ closing }" :aria-label="view === 'new' ? 'What’s new' : 'Family stories'">
    <div class="pf-in">
      <div class="drawer">
        <div :key="view" class="nw">
          <header>
            <div>
              <h2>{{ view === 'new' ? 'What’s new' : 'Family stories' }}</h2>
              <p v-if="view === 'new'">{{ summary || (last ? 'Nothing since ' + when(last) + '.' : 'Nothing yet. What your family adds will show up here.') }}</p>
              <p v-else>{{ library.length ? library.length + (library.length === 1 ? ' story' : ' stories') + ' so far' : 'Nobody has told one yet.' }}</p>
            </div>
            <button v-if="unread.length" type="button" class="pill nw-all" @click="unread.slice().forEach(t => markRead(t.story.id))">Mark stories as read</button>
            <button type="button" class="circle close" aria-label="Close" title="Close" @click="emit('close')"><i class="mdi mdi-close" /></button>
          </header>

          <template v-if="view === 'new'">
            <div v-if="lead || invite" class="nw-top" :class="{ single: !rest.length && (!lead || !invite), after: !unread.length && fresh.length }">
              <button v-if="lead" type="button" class="nw-lead" :class="{ pictured: cover(lead.story), again: !unread.length }" @click="emit('read', lead)">
                <StoryPhoto v-if="cover(lead.story)" :id="cover(lead.story)!" :owner="lead.owner.id" />
                <span class="nw-words">
                  <small v-if="!unread.length">One to read again</small>
                  <small v-else-if="lead.story.asked">{{ lead.story.asked.by === me ? 'You' : lead.story.asked.by }} asked: {{ lead.story.asked.question }}</small>
                  <strong>{{ heading(lead.story) }}</strong>
                  <span class="nw-open">{{ opening(lead) }}</span>
                  <small class="nw-by">{{ told(lead) }}<i class="mdi mdi-arrow-right" /></small>
                </span>
              </button>
              <ul v-if="rest.length" class="nw-rest">
                <li v-for="t in rest" :key="t.story.id">
                  <button type="button" :class="{ bare: !cover(t.story) }" @click="emit('read', t)">
                    <StoryPhoto v-if="cover(t.story)" :id="cover(t.story)!" :owner="t.owner.id" />
                    <span><small v-if="t.story.asked">{{ t.story.asked.by === me ? 'You' : t.story.asked.by }} asked: {{ t.story.asked.question }}</small><strong>{{ heading(t.story) }}</strong><small>{{ told(t) }}</small></span>
                  </button>
                </li>
              </ul>
              <div v-else-if="invite" class="nw-ask">
                <small>{{ library.length ? invite.first_name + ' hasn’t told a story yet' : 'Start with one question' }}</small>
                <strong>{{ invite === quietOne ? 'Ask ' + invite.first_name + ': “What was the first place you ever lived?”' : 'What’s one thing everyone should know about ' + (invite.first_name || name(invite)) + '?' }}</strong>
                <button v-if="canEdit" type="button" class="pill accent" @click="emit('write', invite)">Write it down</button>
              </div>
            </div>

            <section v-for="s in shelves" :key="s.title" class="nw-adds" :class="{ old: s.old }">
              <h3 v-if="s.title">{{ s.title }}</h3>
              <ul>
                <li v-for="g in s.groups" :key="g.key" :class="{ wide: g.kind === 'people' && g.items.length > 1 }">
                  <div v-if="g.kind === 'people' && g.items.length > 1" class="nw-add crowd">
                    <span class="nw-what"><strong>{{ line(g) }}</strong><small>{{ credit(g) }}</small></span>
                    <span class="st-row">
                      <button v-for="i in crowd(g)" :key="i.id" type="button" class="pill st-who" @click="emit('see', g, i.person)"><Avatar :person="i.person" />{{ name(i.person) }}</button>
                      <button v-if="g.items.length > crowd(g).length" type="button" class="pill" @click="all[g.key] = true">{{ g.items.length - crowd(g).length }} more</button>
                    </span>
                  </div>
                  <button v-else type="button" class="nw-add" @click="emit('see', g)">
                    <span v-if="g.kind === 'photos'" class="nw-thumbs"><StoryPhoto v-for="i in g.items.slice(0, 3)" :id="i.id" :key="i.id" :owner="g.person.id" /></span>
                    <Avatar v-else-if="g.kind === 'people'" :person="g.person" />
                    <i v-else-if="g.items.length === 1 && g.items[0].event && emojiOf(g.items[0].event)" class="emoji" aria-hidden="true">{{ emojiOf(g.items[0].event) }}</i>
                    <i v-else class="mdi" :class="g.kind === 'papers' ? 'mdi-file-document-outline' : g.items.length > 1 ? 'mdi-calendar-multiple' : iconOf(g.items[0].event!)" />
                    <span class="nw-what"><strong>{{ line(g) }}</strong><small v-if="detail(g)">{{ detail(g) }}</small><small>{{ credit(g) }}</small></span>
                  </button>
                </li>
              </ul>
            </section>
          </template>

          <template v-else>
            <ul v-if="library.length" class="nw-shelf">
              <li v-for="t in library" :key="t.story.id">
                <button type="button" class="st-cover" :class="{ pictured: cover(t.story), unread: ids.has(t.story.id) }" @click="emit('read', t)">
                  <StoryPhoto v-if="cover(t.story)" :id="cover(t.story)!" :owner="t.owner.id" />
                  <b v-if="ids.has(t.story.id)">New</b>
                  <span><strong>{{ heading(t.story) }}</strong><small v-if="t.story.by">Told by {{ t.story.by }}</small></span>
                </button>
              </li>
            </ul>
            <button v-else-if="start && canEdit" type="button" class="pill accent nw-first" @click="emit('write', start)">Write the first one about {{ call(start) }}</button>
          </template>
        </div>
      </div>
    </div>
  </section>
</template>
