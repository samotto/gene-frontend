// Speech to text with the browser's own recognition, where it has one. The browser may stop at a pause,
// so this starts it again until the person says they are done.
interface Heard { isFinal: boolean, 0: { transcript: string } }
interface Recognition { lang: string, continuous: boolean, interimResults: boolean, start(): void, stop(): void, abort(): void
  onresult: ((e: { results: ArrayLike<Heard> }) => void) | null, onerror: ((e: { error: string }) => void) | null, onend: (() => void) | null }
type Maker = new () => Recognition
const Maker = () => { const w = window as unknown as { SpeechRecognition?: Maker, webkitSpeechRecognition?: Maker }; return w.SpeechRecognition ?? w.webkitSpeechRecognition }
export const canListen = () => !!Maker()

/** `words` gets everything heard so far. `fail` is called when listening can't go on. */
export function listen(words: (text: string) => void, fail: () => void) {
  const R = Maker()!
  let kept = '', now = '', active = true, quick = 0, began = 0, ear: Recognition | undefined
  let done: (() => void) | undefined
  const join = (...parts: string[]) => parts.map(t => t.trim()).filter(Boolean).join(' ')
  const lost = () => { if (!active) return; active = false; fail() }
  const run = () => {
    const r = ear = new R()
    r.lang = 'en-US'; r.continuous = true; r.interimResults = true
    r.onresult = e => { now = join(...Array.from(e.results, x => x[0].transcript)); words(join(kept, now)) }
    r.onerror = e => { if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported'].includes(e.error)) lost() }
    r.onend = () => {
      kept = join(kept, now); now = ''
      if (done) return done()
      if (!active) return
      quick = Date.now() - began < 700 ? quick + 1 : 0
      if (quick > 3) return lost()
      run()
    }
    began = Date.now()
    try { r.start() } catch { lost() }
  }
  run()
  return {
    /** Stops, waiting briefly for the last words. */
    stop: () => new Promise<string>(resolve => {
      active = false
      const finish = () => { done = undefined; resolve(join(kept, now)) }
      done = finish
      setTimeout(finish, 2000)
      try { ear?.stop() } catch { finish() }
    }),
    drop: () => { active = false; try { ear?.abort() } catch { /* already stopped */ } },
  }
}
