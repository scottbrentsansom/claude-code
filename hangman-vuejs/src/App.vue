<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import HangmanFigure from './components/HangmanFigure.vue'
import { WORDS, MAX_WRONG } from './words'
import { playTink, playBuzz, playSadTrombone } from './sound'

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('')

const word = ref('')
const guessed = ref(new Set<string>())
const wins = ref(0)
const losses = ref(0)

const wrongCount = computed(
  () => [...guessed.value].filter((l) => !word.value.includes(l)).length
)
const isWon = computed(() => [...word.value].every((l) => guessed.value.has(l)))
const isLost = computed(() => wrongCount.value >= MAX_WRONG)
const isOver = computed(() => isWon.value || isLost.value)

type LetterState = '' | 'correct' | 'wrong'

function randomWord(): string {
  return WORDS[Math.floor(Math.random() * WORDS.length)] ?? WORDS[0] ?? ''
}

function newGame(): void {
  let next = randomWord()
  while (next === word.value && WORDS.length > 1) next = randomWord()
  word.value = next
  guessed.value = new Set()
}

function guess(letter: string): void {
  if (isOver.value || guessed.value.has(letter)) return
  if (word.value.includes(letter)) playTink()
  else playBuzz()
  guessed.value = new Set(guessed.value).add(letter)
  if (isWon.value) wins.value++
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
  const key = e.key.toLowerCase()
  if (key === 'enter' && isOver.value) newGame()
  else if (/^[a-z]$/.test(key)) guess(key)
}

onMounted(() => {
  newGame()
  window.addEventListener('keydown', onKey)
})
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <main class="game">
    <h1>SuperHangman</h1>
    <p class="score">Wins: {{ wins }} · Losses: {{ losses }}</p>

    <HangmanFigure :wrong="wrongCount" />

    <p class="lives">Wrong guesses: {{ wrongCount }} / {{ MAX_WRONG }}</p>

    <div class="word">
      <span
        v-for="(letter, i) in word"
        :key="i"
        class="slot"
        :class="{ missed: isLost && !guessed.has(letter) }"
      >
        {{ guessed.has(letter) || isLost ? letter : '' }}
      </span>
    </div>

    <div v-if="isOver" class="result" :class="isWon ? 'won' : 'lost'">
      <p v-if="isWon">You won! 🎉</p>
      <p v-else>You lost. The word was <strong>{{ word }}</strong>.</p>
      <button class="play-again" @click="newGame">Play again (Enter)</button>
    </div>

    <div class="keyboard">
      <button
        v-for="letter in ALPHABET"
        :key="letter"
        class="key"
        :class="letterState(letter)"
        :disabled="guessed.has(letter) || isOver"
        @click="guess(letter)"
      >
        {{ letter }}
      </button>
    </div>
  </main>
</template>

<style scoped>
.game {
  display: flex; flex-direction: column; align-items: center; gap: 0.75rem;
  padding: 2rem; max-width: 640px; text-align: center;
}
h1 { margin: 0; letter-spacing: 0.05em; }
.score, .lives { margin: 0; color: #1b7a2e; opacity: 0.8; }
.word { display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: center; margin: 0.5rem 0; }
.slot {
  width: 2rem; height: 2.5rem; border-bottom: 3px solid currentColor;
  font-size: 1.75rem; font-weight: 600; text-transform: uppercase; line-height: 2.5rem;
}
.slot.missed { color: #c0102f; }
.result p { margin: 0 0 0.5rem; font-size: 1.25rem; }
.result.won { color: #1b7a2e; }
.result.lost { color: #c0102f; }
.play-again {
  padding: 0.6rem 1.4rem; font-size: 1rem; border: 2px solid #1b7a2e; border-radius: 6px;
  background: #1b7a2e; color: #ffe4ea; font-weight: 600; cursor: pointer;
}
.play-again:hover { background: #145c22; border-color: #145c22; }
.keyboard { display: grid; grid-template-columns: repeat(9, 2.6rem); gap: 0.4rem; margin-top: 0.5rem; }
.key {
  height: 2.6rem; border: 2px solid #1b7a2e; border-radius: 6px; background: #ffe4ea; color: #1b7a2e;
  font-size: 1.1rem; font-weight: 600; text-transform: uppercase; cursor: pointer;
}
.key:hover:not(:disabled) { background: #1b7a2e; color: #ffe4ea; }
.key:disabled { cursor: default; }
.key:disabled:not(.correct):not(.wrong) { opacity: 0.5; }
.key.correct { background: #1b7a2e; color: #ffe4ea; }
.key.wrong { background: transparent; border-color: #c0102f; color: #c0102f; text-decoration: line-through; opacity: 0.6; }
</style>
