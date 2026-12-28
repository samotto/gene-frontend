// Made-up stories and stand-in photos for Dorothy "Dot" Ashgrove and her family. Photo credits: photos/CREDITS.md.
import type { Event, Person } from '../../src/types/models'
import type { Story } from '../stories'
import buttons from './photos/buttons.jpg'
import machine from './photos/sewing-machine.jpg'
import sewing from './photos/sewing.jpg'
import telephone from './photos/telephone.jpg'

export const demoPhotos = [
  { id: 'test-photo-buttons', filename: 'Buttons.jpg', url: buttons, comment: 'Some of the buttons. Photo: Linda Hartley, CC BY 2.0' },
  { id: 'test-photo-machine', filename: 'The Singer.jpg', url: machine, comment: 'The sewing machine by the kitchen window. Photo: Blacren, CC BY 2.0' },
  { id: 'test-photo-sewing', filename: 'Learning to sew.jpg', url: sewing, comment: 'Dot showing Kofi how. Photo: Steffen Zahn, CC BY 2.0' },
  { id: 'test-photo-telephone', filename: 'Porters’ telephone.jpg', url: telephone, comment: 'At Lakeview Hospital. Photo: Glenn Dettwiler, CC BY 2.0' },
]

export function addStories(persons: Person[], events: Event[]) {
  const who = (first: string, last: string, born?: string) => persons.find(p => p.first_name === first && p.last_name === last && (!born || p.dob?.startsWith(born)))!.id
  const dot = persons.find(p => p.nickname === 'Dot')!
  const samuel = who('Samuel', 'Okonkwo'), grace = who('Grace', 'Okonkwo'), michael = who('Michael', 'Okonkwo'), ruth = who('Ruth', 'Okonkwo')
  const kofi = who('Kofi', 'Lindqvist'), amara = who('Amara', 'Lindqvist'), bobby = who('Robert', 'Ashgrove', '1916')
  const wedding = events.find(e => e.type === 'Marriage' && e.pId === dot.id && e.oId === samuel)!.id
  const stories: Story[] = [
    { id: 'test-story-lunch', title: 'how Dot got married on her lunch break', by: 'Ruth Okonkwo', date: '2026-12-20', with: [samuel], photos: ['test-photo-telephone'], event: wedding, text: [
      'Samuel was a night porter at the hospital where Dot ran the switchboard. Every shift he rang her to ask the time.',
      'After a month she went down to his desk. There was a large clock hanging over it.',
      'On 1 June 1946 she put through her last call at noon. The chapel was two floors down. No two of the buttons on her dress matched.',
      'She was back in her chair by one. Grace says it was ten past.'].join('\n\n') },
    { id: 'test-story-cushion', title: 'the cushion with a sleeve', by: 'Kofi Lindqvist', date: '2026-12-18', with: [kofi], photos: ['test-photo-sewing'], text: [
      'When I was nine, my grandmother taught me to sew by letting me ruin things.',
      'I made her a cushion. It had a sleeve. I don’t remember why.',
      'She said it was the most useful cushion she’d ever owned, and kept her glasses in the sleeve.'].join('\n\n') },
    { id: 'test-story-coat', title: 'the odd button, third from the top', by: 'Grace Okonkwo', date: '2026-12-12', with: [grace, michael, ruth], photos: ['test-photo-machine'], text: [
      'Our mother made all three of our winter coats on the Singer by the kitchen window.',
      'Every coat had one odd button, third from the top. That’s how you found yours on the pegs at school.',
      'Michael’s was an anchor. Ruth’s was plain green. She’s still cross about it.'].join('\n\n') },
    { id: 'test-story-whistle', title: 'how Bobby taught Dot to whistle', by: 'Grace Okonkwo', date: '2026-12-10', with: [bobby], text: [
      'Their father had told her that girls shouldn’t whistle.',
      'So Bobby took her behind the coal shed until she could do it through her fingers. He was seven years older and never told on her.'].join('\n\n') },
    { id: 'test-story-tin', title: 'the biscuit tin she wouldn’t leave behind', by: 'Ruth Okonkwo', date: '2026-12-02', with: [ruth, amara], photos: ['test-photo-buttons'], text: [
      'When her parents split up, Dot was twelve. She left with one suitcase and a biscuit tin.',
      'It was full of buttons, cut from clothes that had worn out. She could tell you whose coat every one of them came from.',
      'The evening after her funeral we tipped it out on Amara’s table and guessed whose was whose. Nobody got the brass one wrong.'].join('\n\n') },
  ]
  dot.stories = stories
  dot.file_events = { 'test-photo-telephone': wedding }
}

/** Things added lately, so the New page has something to show. Also put into a test family saved before that page existed. */
export function addNews({ persons, events }: { persons: Person[], events: Event[] }) {
  const named = (first: string, last: string, born: string) => persons.find(p => (p.first_name ?? '') === first && p.last_name === last && p.dob?.startsWith(born))
  const mark = (item: Person | Event | undefined, by: string, day: string) => { if (item && !item.added) item.added = { by, at: day + 'T18:00:00.000Z' } }
  const grace = named('Grace', 'Okonkwo', '1948'), peter = named('Peter', 'Lindqvist', '1945'), dot = named('Dorothy', 'Ashgrove', '1923'), signe = named('Signe', 'Lindqvist', '1981')
  mark(named('', 'Reyes-Wu', '2025'), 'Sofia Reyes', '2026-12-26')
  mark(events.find(e => e.type === 'Marriage' && e.pId === signe?.id), 'Ben Carter', '2026-12-23')
  for (const [first, born] of [['Hiroshi', '1845'], ['Kenji', '1875'], ['Sakura', '1878'], ['Hana', '1922']]) mark(named(first, 'Nakamura', born), 'Kofi Lindqvist', '2026-12-21')
  if (dot && !dot.files_added) dot.files_added = Object.fromEntries(['test-photo-buttons', 'test-photo-machine', 'test-photo-sewing'].map(id => [id, { by: 'Ruth Okonkwo', at: '2026-12-27T20:00:00.000Z' }]))
  if (grace && peter && !grace.stories) grace.stories = [
    { id: 'test-story-library', title: 'how Grace met Peter', by: 'Grace Okonkwo', date: '2026-12-27', with: [peter.id], asked: { by: 'Amara Lindqvist', question: 'How did you meet Dad?' }, text: [
      'I was taking back a library book that was eleven days late. Peter was behind the desk and let me off the fine.',
      'The next week I kept one late on purpose. That time I was charged for it.',
      'Peter says it was obvious. The receipt is still in a drawer somewhere.'].join('\n\n') },
  ] satisfies Story[]
}
