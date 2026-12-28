<script setup lang="ts">
import { computed } from 'vue'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import StoryPhoto from './StoryPhoto.vue'
import { name } from './names'
import { cover, heading, markRead, storiesOn, type Told } from './stories'

const props = defineProps<{ library: Told[], unread: Told[], me?: string, start?: Person, canEdit: boolean, closing?: boolean }>()
const emit = defineEmits<{ read: [told: Told], write: [person: Person], close: [] }>()
const data = useDataStore()

const ids = computed(() => new Set(props.unread.map(t => t.story.id)))
const older = computed(() => props.library.filter(t => !ids.value.has(t.story.id)))
// With nothing new, an older story takes the top spot: a different one each day, never one marked private or sad.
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
const names = (list: string[]) => list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list.at(-1)
const tellers = computed(() => names([...new Set(props.unread.map(t => t.story.by?.split(' ')[0]).filter((x): x is string => !!x))]))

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
  <section class="pf fresh news" :class="{ closing }" aria-label="Family stories">
    <div class="pf-in">
      <div class="drawer">
        <div class="nw">
          <header>
            <div>
              <h2>{{ unread.length ? unread.length + (unread.length === 1 ? ' new story' : ' new stories') : 'Family stories' }}</h2>
              <p>{{ unread.length ? (tellers ? 'From ' + tellers : '') : !library.length ? 'Nobody has told one yet.' : 'Nothing new. The last one was added ' + (when(library[0]?.story.date) || 'a while ago') + '.' }}</p>
            </div>
            <button v-if="unread.length" type="button" class="pill nw-all" @click="unread.slice().forEach(t => markRead(t.story.id))">Mark all as read</button>
            <button type="button" class="circle close" aria-label="Close" title="Close" @click="emit('close')"><i class="mdi mdi-close" /></button>
          </header>

          <div class="nw-top" :class="{ single: !rest.length && (!lead || !invite) }">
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

          <template v-if="older.length">
            <h3>{{ unread.length ? 'Earlier' : 'All stories' }}</h3>
            <ul class="nw-shelf">
              <li v-for="t in older" :key="t.story.id">
                <button type="button" class="st-cover" :class="{ pictured: cover(t.story) }" @click="emit('read', t)">
                  <StoryPhoto v-if="cover(t.story)" :id="cover(t.story)!" :owner="t.owner.id" />
                  <span><strong>{{ heading(t.story) }}</strong><small v-if="t.story.by">Told by {{ t.story.by }}</small></span>
                </button>
              </li>
            </ul>
          </template>
        </div>
      </div>
    </div>
  </section>
</template>
