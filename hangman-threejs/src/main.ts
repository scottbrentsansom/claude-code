import './style.css'
import { WORDS, MAX_WRONG } from './words'
import { WordSupply } from './urbanWord'
import { loadUrbanOptIn, saveUrbanOptIn } from './urbanOptIn'
import { definitionFor, hintFrom } from './definition'
import { playTink, playBuzz, playSadTrombone, playHooray, isMuted, setMuted } from './sound'
import { BUILD_ID } from './build'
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
  word: $('word'),
  overlay: $('overlay'),
  outcome: $('outcome'),
  defWord: $('def-word'),
  definition: $('definition'),
  source: $('source'),
  sourceLink: $('source-link'),
  permalink: $<HTMLAnchorElement>('permalink'),
  playAgain: $<HTMLButtonElement>('play-again'),
  keyboard: $('keyboard'),
  pickBg: $<HTMLInputElement>('pick-bg'),
  pickFg: $<HTMLInputElement>('pick-fg'),
  reset: $<HTMLButtonElement>('reset'),
  urban: $<HTMLButtonElement>('urban'),
  sound: $<HTMLButtonElement>('sound'),
  hint: $('hint'),
  hintBtn: $<HTMLButtonElement>('hint-btn'),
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

// Urban Dictionary words and definitions are opt-in; the local word bank is the default.
let urbanOn = loadUrbanOptIn()
const supply = new WordSupply(WORDS, urbanOn)

function renderUrbanToggle(): void {
  els.urban.textContent = `Urban Dictionary (unmoderated): ${urbanOn ? 'On' : 'Off'}`
  els.urban.setAttribute('aria-pressed', String(urbanOn))
}
els.urban.addEventListener('click', () => {
  els.urban.blur() // so Enter still starts the next round instead of pressing this button again
  urbanOn = !urbanOn
  saveUrbanOptIn(urbanOn)
  supply.setEnabled(urbanOn) // takes effect from the next round
  renderUrbanToggle()
})
renderUrbanToggle()

$<HTMLElement>('build-id').textContent = `build ${BUILD_ID}`

// Sound can be muted; the choice is remembered.
function renderSoundToggle(): void {
  els.sound.textContent = `Sound: ${isMuted() ? 'Off' : 'On'}`
  els.sound.setAttribute('aria-pressed', String(!isMuted()))
}
els.sound.addEventListener('click', () => {
  els.sound.blur() // so Enter still starts the next round instead of pressing this button again
  setMuted(!isMuted())
  renderSoundToggle()
})
renderSoundToggle()

// Empty until the first word arrives (from Urban Dictionary, or the local bank as a fallback).
let word = ''
let guessed = new Set<string>()
let wins = 0
let losses = 0

// One hint per round. It costs a body part: `hintCost` counts as a wrong guess.
let hintCost = 0
let hintText: string | null = null
let hintBusy = false

const wrongCount = () => [...guessed].filter((l) => !word.includes(l)).length + hintCost
const isLoading = () => word === ''
const isWon = () => !isLoading() && [...word].every((l) => guessed.has(l))
const isLost = () => wrongCount() >= MAX_WRONG
const isOver = () => isWon() || isLost()
// Distinct letters of the word the player has not guessed yet.
const hiddenLetters = () => [...new Set(word)].filter((l) => !guessed.has(l))
// A hint can never lose the round, and the letter fallback can never win it.
const canHint = () => !isLoading() && !isOver() && hintCost === 0 && !hintBusy && wrongCount() < MAX_WRONG - 1

function newGame(): void {
  word = supply.take(word)
  guessed = new Set()
  hintCost = 0
  hintText = null
  hintBusy = false
  if (urbanOn) void definitionFor(word) // warm the cache so the overlay can show it at once
  render()
}

function guess(letter: string): void {
  if (isLoading() || isOver() || guessed.has(letter)) return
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

// With Urban Dictionary on, the hint is the word's definition (with the word masked);
// otherwise, or if there is no definition, it reveals one random letter.
async function hint(): Promise<void> {
  els.hintBtn.blur() // so Enter still starts the next round instead of pressing this button again
  if (!canHint()) return
  const current = word
  hintBusy = true
  render()
  const entry = urbanOn ? await definitionFor(current) : null
  if (word !== current || isOver()) return // the round ended while we waited
  hintBusy = false
  const letters = hiddenLetters()
  if (entry) {
    hintText = hintFrom(entry, current)
  } else if (letters.length >= 2) {
    const pick = letters[Math.floor(Math.random() * letters.length)]
    if (pick === undefined) return
    guessed = new Set(guessed).add(pick)
  } else {
    hintText = 'No hint available for this word.'
    render()
    return // nothing was given, so nothing is charged
  }
  hintCost = 1
  playTink()
  render()
}
els.hintBtn.addEventListener('click', () => void hint())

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

/** The word whose definition the overlay is currently showing (so a slow lookup can't land on a new round). */
let overlayWord = ''

/**
 * End-of-round overlay: the outcome, the word and its top Urban Dictionary definition.
 * A win says so; a loss shows just the word.
 */
function showOverlay(won: boolean, lost: boolean): void {
  if (!(won || lost)) {
    els.overlay.hidden = true
    overlayWord = ''
    return
  }
  if (overlayWord === word) return // already showing this round's overlay
  overlayWord = word
  const current = word
  els.overlay.hidden = false
  els.outcome.textContent = won ? 'You won! 🎉' : ''
  els.outcome.hidden = !won
  els.defWord.textContent = word
  // Definitions come from Urban Dictionary, so they only show to players who opted in.
  els.definition.hidden = !urbanOn
  if (!urbanOn) {
    els.source.hidden = true
    return
  }
  els.definition.textContent = 'Looking up the definition…'
  els.definition.className = 'definition muted'
  els.source.hidden = true
  void definitionFor(current).then((result) => {
    if (overlayWord !== current) return
    if (result === null) {
      els.definition.textContent = 'No definition found.'
      return
    }
    els.definition.textContent = result.text
    els.definition.className = 'definition'
    els.source.hidden = false
    els.sourceLink.hidden = result.permalink === ''
    if (result.permalink) els.permalink.href = result.permalink
  })
}

function render(): void {
  const wrong = wrongCount()
  const won = isWon()
  const lost = isLost()

  els.score.textContent = `Wins: ${wins} · Losses: ${losses}`

  els.word.replaceChildren(
    ...(isLoading() ? [Object.assign(document.createElement('span'), { className: 'loading', textContent: 'Finding a word…' })] : []),
    ...[...word].map((letter) => {
      const slot = document.createElement('span')
      slot.className = 'slot' + (lost && !guessed.has(letter) ? ' missed' : '')
      slot.textContent = guessed.has(letter) || lost ? letter : ''
      return slot
    }),
  )

  for (const [letter, button] of keys) {
    const used = guessed.has(letter)
    button.disabled = used || isOver() || isLoading()
    button.classList.toggle('correct', used && word.includes(letter))
    button.classList.toggle('wrong', used && !word.includes(letter))
  }

  els.hint.hidden = hintText === null
  els.hint.textContent = hintText === null ? '' : `Hint: ${hintText}`
  els.hintBtn.disabled = !canHint()
  els.hintBtn.textContent = hintBusy ? 'Looking…' : 'Hint (costs a guess)'

  showOverlay(won, lost)

  scene.setWrong(wrong)
  scene.setOutcome(won ? 'won' : lost ? 'lost' : 'playing')
}

els.playAgain.addEventListener('click', newGame)

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  // Let form controls (the colour pickers) keep their own keys.
  if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea')) return
  const key = e.key.toLowerCase()
  // Enter on a focused button (such as the Urban Dictionary toggle) activates that button.
  if (key === 'enter' && e.target instanceof HTMLElement && e.target.closest('button')) return
  if (key === 'enter' && isOver()) newGame()
  else if (/^[a-z]$/.test(key)) guess(key)
})

// Give Urban Dictionary a moment to answer; otherwise the first word is local.
render()
void supply.ready().then(newGame)
