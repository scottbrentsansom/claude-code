import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import HangmanFigure from './components/HangmanFigure'
import ColorPickers from './components/ColorPickers'
import { WORDS, MAX_WRONG } from './words'
import { WordSupply } from './urbanWord'
import { loadUrbanOptIn, saveUrbanOptIn } from './urbanOptIn'
import { definitionFor, hintFrom, type Definition } from './definition'
import { playTink, playBuzz, playSadTrombone, playHooray, isMuted, setMuted } from './sound'
import { BUILD_ID } from './build'

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('')

// Urban Dictionary words and definitions are opt-in; the local word bank is the default.
const initialUrban = loadUrbanOptIn()
const supply = new WordSupply(WORDS, initialUrban)

export default function App() {
  // Empty until the first word arrives (from Urban Dictionary, or the local bank as a fallback).
  const [word, setWord] = useState('')
  const wordRef = useRef(word)
  wordRef.current = word
  const loading = word === ''
  const [guessed, setGuessed] = useState<ReadonlySet<string>>(new Set())
  const [urbanOn, setUrbanOn] = useState(initialUrban)
  const urbanRef = useRef(urbanOn)
  urbanRef.current = urbanOn
  const [wins, setWins] = useState(0)
  const [losses, setLosses] = useState(0)

  // One hint per round. It costs a body part: `hintCost` counts as a wrong guess.
  const [hintCost, setHintCost] = useState(0)
  const [hintText, setHintText] = useState<string | null>(null)
  const [hintBusy, setHintBusy] = useState(false)

  const wrongCount = [...guessed].filter((l) => !word.includes(l)).length + hintCost
  const isWon = !loading && [...word].every((l) => guessed.has(l))
  const isLost = wrongCount >= MAX_WRONG
  const isOver = isWon || isLost
  // Distinct letters of the word the player has not guessed yet.
  const hiddenLetters = [...new Set(word)].filter((l) => !guessed.has(l))
  // A hint can never lose the round, and the letter fallback can never win it.
  const canHint = !loading && !isOver && hintCost === 0 && !hintBusy && wrongCount < MAX_WRONG - 1

  const newGame = useCallback(() => {
    const next = supply.take(wordRef.current)
    setWord(next)
    setGuessed(new Set())
    setHintCost(0)
    setHintText(null)
    setHintBusy(false)
    if (urbanRef.current) void definitionFor(next) // warm the cache so the overlay can show it at once
  }, [])

  const guess = useCallback(
    (letter: string) => {
      if (loading || isOver || guessed.has(letter)) return
      const correct = word.includes(letter)
      if (correct) playTink()
      else playBuzz()
      const next = new Set(guessed).add(letter)
      setGuessed(next)
      if ([...word].every((l) => next.has(l))) {
        setWins((w) => w + 1)
        playHooray()
      }
      else if (!correct && [...next].filter((l) => !word.includes(l)).length + hintCost >= MAX_WRONG) {
        setLosses((n) => n + 1)
        playSadTrombone()
      }
    },
    [loading, isOver, guessed, word, hintCost],
  )

  // Keep the latest handlers reachable from one stable window listener.
  // The top definition of the word, shown when the round ends: 'loading', null (none found) or the entry.
  const [definition, setDefinition] = useState<Definition | null | 'loading'>('loading')
  useEffect(() => {
    if (!isOver || !urbanOn) return
    let cancelled = false
    setDefinition('loading')
    void definitionFor(word).then((result) => {
      if (!cancelled) setDefinition(result)
    })
    return () => {
      cancelled = true
    }
  }, [isOver, word, urbanOn])

  // With Urban Dictionary on, the hint is the word's definition (with the word masked);
  // otherwise, or if there is no definition, it reveals one random letter.
  async function hint(e: MouseEvent<HTMLButtonElement>) {
    // Drop focus so Enter still starts the next round instead of pressing this button again.
    e.currentTarget.blur()
    if (!canHint) return
    const current = word
    setHintBusy(true)
    const entry = urbanOn ? await definitionFor(current) : null
    if (wordRef.current !== current || handlers.current.isOver) return // the round ended while we waited
    setHintBusy(false)
    if (entry) {
      setHintText(hintFrom(entry, current))
    } else if (hiddenLetters.length >= 2) {
      const pick = hiddenLetters[Math.floor(Math.random() * hiddenLetters.length)]
      if (pick === undefined) return
      setGuessed((g) => new Set(g).add(pick))
    } else {
      setHintText('No hint available for this word.')
      return // nothing was given, so nothing is charged
    }
    setHintCost(1)
    playTink()
  }

  // Sound can be muted; the choice is remembered.
  const [soundOn, setSoundOn] = useState(() => !isMuted())

  function toggleSound(e: MouseEvent<HTMLButtonElement>) {
    // Drop focus so Enter still starts the next round instead of pressing this button again.
    e.currentTarget.blur()
    const next = !soundOn
    setSoundOn(next)
    setMuted(!next)
  }

  function toggleUrban(e: MouseEvent<HTMLButtonElement>) {
    // Drop focus so Enter still starts the next round instead of pressing this button again.
    e.currentTarget.blur()
    const next = !urbanOn
    setUrbanOn(next)
    saveUrbanOptIn(next)
    supply.setEnabled(next) // takes effect from the next round
  }

  const handlers = useRef({ guess, newGame, isOver })
  handlers.current = { guess, newGame, isOver }

  // Give Urban Dictionary a moment to answer; otherwise the first word is local.
  useEffect(() => {
    let cancelled = false
    void supply.ready().then(() => {
      if (!cancelled) newGame()
    })
    return () => {
      cancelled = true
    }
  }, [newGame])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      // Let form controls (the colour pickers) keep their own keys.
      if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea')) return
      const key = e.key.toLowerCase()
      // Enter on a focused button (such as the Urban Dictionary toggle) activates that button.
      if (key === 'enter' && e.target instanceof HTMLElement && e.target.closest('button')) return
      const h = handlers.current
      if (key === 'enter' && h.isOver) h.newGame()
      else if (/^[a-z]$/.test(key)) h.guess(key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <main className="game">
      <h1>ReactHangman</h1>
      <p className="score">Wins: {wins} · Losses: {losses}</p>

      <HangmanFigure wrong={wrongCount} />


      {loading && <p className="loading">Finding a word…</p>}
      <div className="word">
        {[...word].map((letter, i) => (
          <span key={i} className={'slot' + (isLost && !guessed.has(letter) ? ' missed' : '')}>
            {guessed.has(letter) || isLost ? letter : ''}
          </span>
        ))}
      </div>

      {hintText && <p className="hint">Hint: {hintText}</p>}

      <div className="keyboard">
        {ALPHABET.map((letter) => {
          const state = !guessed.has(letter) ? '' : word.includes(letter) ? ' correct' : ' wrong'
          return (
            <button
              key={letter}
              className={'key' + state}
              disabled={guessed.has(letter) || isOver || loading}
              onClick={() => guess(letter)}
            >
              {letter}
            </button>
          )
        })}
      </div>

      <ColorPickers />

      <div className="extras">
      <button
        type="button"
        className="hint-btn"
        disabled={!canHint}
        title="Reveals a letter, or the word's definition when Urban Dictionary is on. Costs one body part; one hint per round."
        onClick={hint}
      >
        {hintBusy ? 'Looking…' : 'Hint (costs a guess)'}
      </button>
      <button
        type="button"
        className="urban-toggle"
        aria-pressed={urbanOn}
        title="Words and definitions from Urban Dictionary, which is unmoderated and can be crude or explicit. Takes effect from the next round."
        onClick={toggleUrban}
      >
        Urban Dictionary (unmoderated): {urbanOn ? 'On' : 'Off'}
      </button>
      <button
        type="button"
        className="sound-toggle"
        aria-pressed={soundOn}
        title="Turn the game sounds on or off."
        onClick={toggleSound}
      >
        Sound: {soundOn ? 'On' : 'Off'}
      </button>
      </div>

      {isOver && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Round over">
          <div className="card">
            <p className={'outcome ' + (isWon ? 'won' : 'lost')}>{isWon ? 'You won! 🎉' : 'You lost.'}</p>
            <h2 className="def-word">{word}</h2>
            {!urbanOn ? null : definition === 'loading' ? (
              <p className="definition muted">Looking up the definition…</p>
            ) : definition === null ? (
              <p className="definition muted">No definition found.</p>
            ) : (
              <>
                <p className="definition">{definition.text}</p>
                <p className="source">
                  Urban Dictionary
                  {definition.permalink && (
                    <>
                      {' · '}
                      <a href={definition.permalink} target="_blank" rel="noopener noreferrer">
                        full entry
                      </a>
                    </>
                  )}
                </p>
              </>
            )}
            <button className="play-again" onClick={newGame}>
              Play again (Enter)
            </button>
          </div>
        </div>
      )}
      <span className="build-id">build {BUILD_ID}</span>
    </main>
  )
}
