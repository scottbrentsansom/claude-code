// Game sounds, synthesised with the Web Audio API (no audio files).

type Note = [frequency: number, seconds: number]

let ctx: AudioContext | undefined

// Mute switch, remembered in localStorage. While muted no sound is scheduled and no
// AudioContext is created, and muting cuts off anything still playing.
const MUTE_KEY = 'hangman-muted'

function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false // storage blocked
  }
}

let muted = loadMuted()

export function isMuted(): boolean {
  return muted
}

export function setMuted(on: boolean): void {
  muted = on
  try {
    if (on) localStorage.setItem(MUTE_KEY, '1')
    else localStorage.removeItem(MUTE_KEY)
  } catch {
    // storage blocked; the choice just won't be remembered
  }
  if (on && ctx) {
    // Closing the context stops notes already scheduled, such as the sad trombone.
    void ctx.close().catch(() => {})
    ctx = undefined
  }
}

// Browsers only allow audio after a user gesture, so create the context lazily
// on the first sound. Older Safari only has the prefixed constructor.
function audio(): AudioContext {
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx = new Ctor()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

// Short metallic "tink" for a correct guess.

export function playTink(): void {
  if (muted) return
  const ctx = audio()

  const now = ctx.currentTime
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.25, now + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25)
  gain.connect(ctx.destination)

  // A high fundamental plus an inharmonic overtone gives a bell-like ping.
  const partials: [frequency: number, level: number][] = [[1800, 1], [4950, 0.35]]
  for (const [freq, level] of partials) {
    const osc = ctx.createOscillator()
    const oscGain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    oscGain.gain.value = level
    osc.connect(oscGain).connect(gain)
    osc.start(now)
    osc.stop(now + 0.3)
  }
}

// Short low "bzzt" for a wrong guess: two slightly detuned square waves
// through a low-pass filter, so it buzzes without being harsh.
export function playBuzz(): void {
  if (muted) return
  const ctx = audio()

  const now = ctx.currentTime
  const duration = 0.22

  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 900

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.01)
  gain.gain.setValueAtTime(0.12, now + duration - 0.05)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  filter.connect(gain).connect(ctx.destination)

  for (const freq of [110, 116]) {
    const osc = ctx.createOscillator()
    osc.type = 'square'
    osc.frequency.value = freq
    osc.connect(filter)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  }
}

// "Wah wah wah waaaaaaaah" for a lost round: four descending trombone-ish
// notes (sawtooth through a sweeping low-pass filter for the "wah"), with
// the last note held and wobbling. `delay` lets the final buzzer finish first.
export function playSadTrombone(delay = 0.3): void {
  if (muted) return
  const ctx = audio()

  const notes: Note[] = [
    [233.08, 0.38], // B♭3  wah
    [220.0, 0.38],  // A3   wah
    [207.65, 0.38], // A♭3  wah
    [196.0, 1.4],   // G3   waaaaaaaah
  ]

  let t = ctx.currentTime + delay
  notes.forEach(([freq, length], i) => {
    const isLast = i === notes.length - 1

    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(freq, t)

    if (isLast) {
      // Slow wobble on the held note, fading in after it starts.
      const lfo = ctx.createOscillator()
      const lfoDepth = ctx.createGain()
      lfo.frequency.value = 5
      lfoDepth.gain.setValueAtTime(0, t)
      lfoDepth.gain.linearRampToValueAtTime(5, t + 0.4)
      lfo.connect(lfoDepth).connect(osc.frequency)
      lfo.start(t)
      lfo.stop(t + length)
    }

    // The "wah": filter opens then closes over each note.
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = 6
    filter.frequency.setValueAtTime(300, t)
    filter.frequency.exponentialRampToValueAtTime(1400, t + 0.12)
    filter.frequency.exponentialRampToValueAtTime(isLast ? 700 : 400, t + length)

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.04)
    gain.gain.setValueAtTime(0.18, t + length * 0.7)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)

    osc.connect(filter).connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + length + 0.02)

    t += length + 0.04
  })
}

// "Hooray!" for a won round: a bright rising fanfare (C major arpeggio ending
// on a held, sparkling chord) over a short burst of filtered noise for applause.
// `delay` lets the correct-guess tink finish first.
export function playHooray(delay = 0.25): void {
  if (muted) return
  const ctx = audio()
  const start = ctx.currentTime + delay

  const notes: Note[] = [
    [523.25, 0.12], // C5
    [659.25, 0.12], // E5
    [783.99, 0.12], // G5
    [1046.5, 0.12], // C6
  ]

  let t = start
  for (const [freq, length] of notes) {
    tone(ctx, freq, t, length + 0.05, 0.14)
    t += length
  }
  // Held final chord: C6 + E6 + G6.
  for (const freq of [1046.5, 1318.5, 1568.0]) tone(ctx, freq, t, 0.7, 0.1)

  // Applause: band-passed noise that swells and fades.
  const length = 1.1
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 3000
  filter.Q.value = 0.8
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t - 0.1)
  gain.gain.exponentialRampToValueAtTime(0.12, t + 0.1)
  gain.gain.exponentialRampToValueAtTime(0.0001, t - 0.1 + length)
  noise.connect(filter).connect(gain).connect(ctx.destination)
  noise.start(t - 0.1)
}

// One fanfare note: a triangle wave with a quick attack and a decaying tail.
function tone(ctx: AudioContext, freq: number, at: number, length: number, level: number): void {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(level, at + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + length + 0.02)
}
