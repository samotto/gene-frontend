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
    { id: 'test-story-lunch', title: 'how Dot got married on her lunch break', by: 'Ruth Okonkwo', date: '2026-12-20', with: [samuel], photo: 'test-photo-telephone', event: wedding, pages: [
      { text: 'Samuel was a night porter at the hospital where Dot ran the switchboard.', more: 'Every shift he rang her to ask the time.' },
      { text: 'After a month she went down to his desk. There was a large clock hanging over it.', photo: 'test-photo-telephone' },
      { text: 'On 1 June 1946 she put through her last call at noon. The chapel was two floors down.', more: 'No two of the buttons on her dress matched.' },
      { text: 'She was back in her chair by one.', more: 'Grace says it was ten past.' }] },
    { id: 'test-story-cushion', title: 'the cushion with a sleeve', by: 'Kofi Lindqvist', date: '2026-12-18', with: [kofi], photo: 'test-photo-sewing', pages: [
      { text: 'When I was nine, my grandmother taught me to sew by letting me ruin things.' },
      { text: 'I made her a cushion. It had a sleeve.', more: 'I don’t remember why.' },
      { text: 'She said it was the most useful cushion she’d ever owned, and kept her glasses in the sleeve.' }] },
    { id: 'test-story-coat', title: 'the odd button, third from the top', by: 'Grace Okonkwo', date: '2026-12-12', with: [grace, michael, ruth], photo: 'test-photo-machine', pages: [
      { text: 'Our mother made all three of our winter coats on the Singer by the kitchen window.' },
      { text: 'Every coat had one odd button, third from the top. That’s how you found yours on the pegs at school.' },
      { text: 'Michael’s was an anchor. Ruth’s was plain green.', more: 'She’s still cross about it.' }] },
    { id: 'test-story-whistle', title: 'how Bobby taught Dot to whistle', by: 'Grace Okonkwo', date: '2026-12-10', with: [bobby], pages: [
      { text: 'Their father had told her that girls shouldn’t whistle.' },
      { text: 'So Bobby took her behind the coal shed until she could do it through her fingers.', more: 'He was seven years older and never told on her.' }] },
    { id: 'test-story-tin', title: 'the biscuit tin she wouldn’t leave behind', by: 'Ruth Okonkwo', date: '2026-12-02', with: [ruth, amara], photo: 'test-photo-buttons', pages: [
      { text: 'When her parents split up, Dot was twelve. She left with one suitcase and a biscuit tin.' },
      { text: 'It was full of buttons, cut from clothes that had worn out.', more: 'She could tell you whose coat every one of them came from.', photo: 'test-photo-buttons' },
      { text: 'The evening after her funeral we tipped it out on Amara’s table and guessed whose was whose.', more: 'Nobody got the brass one wrong.' }] },
  ]
  dot.stories = stories
  dot.file_events = { 'test-photo-telephone': wedding }
}
