// Short metallic "tink", synthesised with the Web Audio API (no audio files).
let ctx

export function playTink() {
  // Browsers only allow audio after a user gesture, so create the context lazily.
  ctx ??= new (window.AudioContext || window.webkitAudioContext)()
  if (ctx.state === 'suspended') ctx.resume()

  const now = ctx.currentTime
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.25, now + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25)
  gain.connect(ctx.destination)

  // A high fundamental plus an inharmonic overtone gives a bell-like ping.
  for (const [freq, level] of [[1800, 1], [4950, 0.35]]) {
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
