<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import HangmanFigure from './components/HangmanFigure.vue'
import ColorPickers from './components/ColorPickers.vue'
import { WORDS, MAX_WRONG } from './words'
import { WordSupply } from './urbanWord'
import { loadUrbanOptIn, saveUrbanOptIn } from './urbanOptIn'
import { definitionFor, type Definition } from './definition'
import { playTink, playBuzz, playSadTrombone, playHooray } from './sound'

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('')

// Urban Dictionary words and definitions are opt-in; the local word bank is the default.
const urbanOn = ref(loadUrbanOptIn())
const supply = new WordSupply(WORDS, urbanOn.value)

function toggleUrban(e: MouseEvent): void {
  // Drop focus so Enter still starts the next round instead of pressing this button again.
  if (e.currentTarget instanceof HTMLElement) e.currentTarget.blur()
  urbanOn.value = !urbanOn.value
  saveUrbanOptIn(urbanOn.value)
  supply.setEnabled(urbanOn.value) // takes effect from the next round
}

const word = ref('')
const loading = ref(true)
// The top definition of the word, shown when the round ends: 'loading', null (none found) or the entry.
const definition = ref<Definition | null | 'loading'>('loading')
const guessed = ref(new Set<string>())
const wins = ref(0)
const losses = ref(0)

const wrongCount = computed(
  () => [...guessed.value].filter((l) => !word.value.includes(l)).length
)
const isWon = computed(() => !loading.value && [...word.value].every((l) => guessed.value.has(l)))
const isLost = computed(() => wrongCount.value >= MAX_WRONG)
const isOver = computed(() => isWon.value || isLost.value)

type LetterState = '' | 'correct' | 'wrong'

function newGame(): void {
  word.value = supply.take(word.value)
  guessed.value = new Set()
  if (urbanOn.value) void definitionFor(word.value) // warm the cache so the overlay can show it at once
}

watch(isOver, async (over) => {
  if (!over || !urbanOn.value) return
  const current = word.value
  definition.value = 'loading'
  const result = await definitionFor(current)
  if (word.value === current) definition.value = result
})

function guess(letter: string): void {
  if (loading.value || isOver.value || guessed.value.has(letter)) return
  if (word.value.includes(letter)) playTink()
  else playBuzz()
  guessed.value = new Set(guessed.value).add(letter)
  if (isWon.value) {
    wins.value++
    playHooray()
  }
  else if (isLost.value) {
    losses.value++
    playSadTrombone()
  }
}

function letterState(letter: string): LetterState {
  if (!guessed.value.has(letter)) return ''
  return word.value.includes(letter) ? 'correct' : 'wrong'
}

function onKey(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  // Let form controls (the colour pickers) keep their own keys.
  if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea')) return
  const key = e.key.toLowerCase()
  // Enter on a focused button (such as the Urban Dictionary toggle) activates that button.
  if (key === 'enter' && e.target instanceof HTMLElement && e.target.closest('button')) return
  if (key === 'enter' && isOver.value) newGame()
  else if (/^[a-z]$/.test(key)) guess(key)
}

onMounted(async () => {
  window.addEventListener('keydown', onKey)
  // Give Urban Dictionary a moment to answer; otherwise the first word is local.
  await supply.ready()
  newGame()
  loading.value = false
})
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <main class="game">
    <h1>VueHangman</h1>
    <p class="score">Wins: {{ wins }} · Losses: {{ losses }}</p>

    <HangmanFigure :wrong="wrongCount" />


    <p v-if="loading" class="loading">Finding a word…</p>
    <div v-else class="word">
      <span
        v-for="(letter, i) in word"
        :key="i"
        class="slot"
        :class="{ missed: isLost && !guessed.has(letter) }"
      >
        {{ guessed.has(letter) || isLost ? letter : '' }}
      </span>
    </div>

    <div class="keyboard">
      <button
        v-for="letter in ALPHABET"
        :key="letter"
        class="key"
        :class="letterState(letter)"
        :disabled="guessed.has(letter) || isOver || loading"
        @click="guess(letter)"
      >
        {{ letter }}
      </button>
    </div>

    <ColorPickers />

    <button
      type="button"
      class="urban-toggle"
      :aria-pressed="urbanOn"
      title="Words and definitions from Urban Dictionary, which is unmoderated and can be crude or explicit. Takes effect from the next round."
      @click="toggleUrban"
    >
      Urban Dictionary (unmoderated): {{ urbanOn ? 'On' : 'Off' }}
    </button>

    <div v-if="isOver" class="overlay" role="dialog" aria-modal="true" aria-label="Round over">
      <div class="card">
        <p class="outcome" :class="isWon ? 'won' : 'lost'">{{ isWon ? 'You won! 🎉' : 'You lost.' }}</p>
        <h2 class="def-word">{{ word }}</h2>
        <template v-if="urbanOn">
          <p v-if="definition === 'loading'" class="definition muted">Looking up the definition…</p>
          <p v-else-if="definition === null" class="definition muted">No definition found.</p>
          <template v-else>
            <p class="definition">{{ definition.text }}</p>
            <p class="source">
              Urban Dictionary<template v-if="definition.permalink"> ·
                <a :href="definition.permalink" target="_blank" rel="noopener noreferrer">full entry</a></template>
            </p>
          </template>
        </template>
        <button class="play-again" @click="newGame">Play again (Enter)</button>
      </div>
    </div>
  </main>
</template>

<style scoped>
.game {
  display: flex; flex-direction: column; align-items: center; gap: 0.75rem;
  padding: 0.75rem 2rem 2rem; width: 100%; max-width: 640px; text-align: center;
}
h1 { margin: 0; letter-spacing: 0.05em; font-size: min(2rem, 8vw); /* shrink on very narrow screens so the page never scrolls sideways */ }
.score { margin: 0; color: var(--fg); opacity: 0.8; }
.loading { margin: 0.5rem 0; min-height: 2.5rem; line-height: 2.5rem; opacity: 0.8; }
/* Up to 12 letters always fit on one line: the slots, and the letters in them,
   shrink to the width available instead of wrapping. (11 gaps of 0.4rem = 4.4rem.) */
.word {
  container-type: inline-size;
  display: flex; gap: 0.4rem; flex-wrap: nowrap; justify-content: center;
  width: 100%; margin: 0.5rem 0;
}
.slot {
  flex: 0 1 2rem; min-width: 0; height: 2.5rem; border-bottom: 3px solid currentColor;
  font-size: min(1.75rem, calc((100cqw - 4.4rem) / 13.5)); font-weight: 600; text-transform: uppercase; line-height: 2.5rem;
}
.slot.missed { color: var(--danger); }
/* End-of-round overlay: the outcome, the word and its top Urban Dictionary definition. */
.overlay {
  position: fixed; inset: 0; z-index: 10; display: grid; place-items: center; padding: 1rem;
  background: color-mix(in srgb, var(--bg) 75%, transparent);
  backdrop-filter: blur(3px);
  animation: fade-in 0.25s ease-out;
}
.overlay .card {
  width: 100%; max-width: 28rem; max-height: 85vh; overflow-y: auto;
  padding: 1.25rem; border: 2px solid var(--fg); border-radius: 10px;
  background: var(--surface); color: var(--fg); text-align: center;
}
.overlay .outcome { margin: 0; font-size: 1.1rem; }
.overlay .outcome.lost { color: var(--danger); }
.overlay .def-word { margin: 0.25rem 0 0.75rem; font-size: 1.75rem; letter-spacing: 0.05em; text-transform: uppercase; }
.overlay .definition { margin: 0 0 0.5rem; line-height: 1.45; text-align: left; }
.overlay .definition.muted { opacity: 0.7; text-align: center; }
.overlay .source { margin: 0 0 1rem; font-size: 0.8rem; opacity: 0.7; }
.overlay .source a { color: inherit; }
@keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
.play-again {
  padding: 0.6rem 1.4rem; font-size: 1rem; border: 2px solid var(--fg); border-radius: 6px;
  background: var(--fg); color: var(--bg); font-weight: 600; cursor: pointer;
}
.play-again:hover { background: var(--fg-strong); border-color: var(--fg-strong); }
.urban-toggle {
  padding: 0.3rem 0.8rem; font-size: 0.9rem; cursor: pointer; max-width: 100%;
  border: 2px solid var(--fg); border-radius: 6px; background: var(--surface); color: var(--fg);
}
.urban-toggle:hover { background: var(--fg); color: var(--bg); }
.urban-toggle[aria-pressed='true'] { background: var(--fg); color: var(--bg); }
.urban-toggle[aria-pressed='true']:hover { background: var(--fg-strong); border-color: var(--fg-strong); }
.keyboard {
  display: grid; grid-template-columns: repeat(9, minmax(0, 2.6rem)); gap: 0.4rem; margin-top: 0.5rem;
  width: 100%; max-width: 26.6rem; /* shrink the keys on narrow screens instead of overflowing */
}
.key {
  height: 2.6rem; border: 2px solid var(--fg); border-radius: 6px; background: var(--surface); color: var(--fg);
  font-size: 1.1rem; font-weight: 600; text-transform: uppercase; cursor: pointer;
}
.key:hover:not(:disabled) { background: var(--fg); color: var(--bg); }
.key:disabled { cursor: default; }
.key:disabled:not(.correct):not(.wrong) { opacity: 0.5; }
.key.correct { background: var(--fg); color: var(--bg); }
.key.wrong { background: transparent; border-color: var(--danger); color: var(--danger); text-decoration: line-through; opacity: 0.6; }
</style>
