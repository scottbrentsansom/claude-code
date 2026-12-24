import './style.css'
import { WORDS, MAX_WRONG } from './words'
import { playTink, playBuzz, playSadTrombone, playHooray } from './sound'
import { GallowsScene } from './scene'
import { applyTheme, isDefaultTheme, loadTheme, palette, DEFAULT_THEME, type Theme } from './theme'

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('')

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Missing #${id} in index.html`)
  return el as T
}

const els = {
  score: $('score'),
  stage: $('stage'),
  lives: $('lives'),
  word: $('word'),
  result: $('result'),
  resultText: $('result-text'),
  playAgain: $<HTMLButtonElement>('play-again'),
  keyboard: $('keyboard'),
  pickBg: $<HTMLInputElement>('pick-bg'),
  pickFg: $<HTMLInputElement>('pick-fg'),
  reset: $<HTMLButtonElement>('reset'),
}

// ---- theme ----------------------------------------------------------------

let theme: Theme = loadTheme()
const scene = new GallowsScene(els.stage)

function setTheme(next: Theme): void {
  theme = next
  applyTheme(theme)
  scene.setColors(palette(theme))
  els.pickBg.value = theme.bg
  els.pickFg.value = theme.fg
  els.reset.disabled = isDefaultTheme(theme)
}

els.pickBg.addEventListener('input', () => setTheme({ ...theme, bg: els.pickBg.value }))
els.pickFg.addEventListener('input', () => setTheme({ ...theme, fg: els.pickFg.value }))
els.reset.addEventListener('click', () => setTheme({ ...DEFAULT_THEME }))
setTheme(theme)

// ---- game state -----------------------------------------------------------

let word = ''
let guessed = new Set<string>()
let wins = 0
let losses = 0

const wrongCount = () => [...guessed].filter((l) => !word.includes(l)).length
const isWon = () => [...word].every((l) => guessed.has(l))
const isLost = () => wrongCount() >= MAX_WRONG
const isOver = () => isWon() || isLost()

function randomWord(): string {
  return WORDS[Math.floor(Math.random() * WORDS.length)] ?? WORDS[0] ?? ''
}

function newGame(): void {
  let next = randomWord()
  while (next === word && WORDS.length > 1) next = randomWord()
  word = next
  guessed = new Set()
  render()
}

function guess(letter: string): void {
  if (isOver() || guessed.has(letter)) return
  if (word.includes(letter)) playTink()
  else playBuzz()
  guessed = new Set(guessed).add(letter)
  if (isWon()) {
    wins++
    playHooray()
  } else if (isLost()) {
    losses++
    playSadTrombone()
  }
  render()
}

// ---- rendering ------------------------------------------------------------

const keys = new Map<string, HTMLButtonElement>()
for (const letter of ALPHABET) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'key'
  button.textContent = letter
  button.addEventListener('click', () => guess(letter))
  els.keyboard.appendChild(button)
  keys.set(letter, button)
}

function render(): void {
  const wrong = wrongCount()
  const won = isWon()
  const lost = isLost()

  els.score.textContent = `Wins: ${wins} · Losses: ${losses}`
  els.lives.textContent = `Wrong guesses: ${wrong} / ${MAX_WRONG}`

  els.word.replaceChildren(
    ...[...word].map((letter) => {
      const slot = document.createElement('span')
      slot.className = 'slot' + (lost && !guessed.has(letter) ? ' missed' : '')
      slot.textContent = guessed.has(letter) || lost ? letter : ''
      return slot
    }),
  )

  for (const [letter, button] of keys) {
    const used = guessed.has(letter)
    button.disabled = used || isOver()
    button.classList.toggle('correct', used && word.includes(letter))
    button.classList.toggle('wrong', used && !word.includes(letter))
  }

  els.result.hidden = !(won || lost)
  els.result.className = 'result ' + (won ? 'won' : 'lost')
  if (won) {
    els.resultText.textContent = 'You won! 🎉'
  } else if (lost) {
    els.resultText.replaceChildren('You lost. The word was ', Object.assign(document.createElement('strong'), { textContent: word }), '.')
  }

  scene.setWrong(wrong)
  scene.setOutcome(won ? 'won' : lost ? 'lost' : 'playing')
}

els.playAgain.addEventListener('click', newGame)

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  // Let form controls (the colour pickers) keep their own keys.
  if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea')) return
  const key = e.key.toLowerCase()
  if (key === 'enter' && isOver()) newGame()
  else if (/^[a-z]$/.test(key)) guess(key)
})

newGame()
