import { useCallback, useEffect, useRef, useState } from 'react'
import HangmanFigure from './components/HangmanFigure'
import ColorPickers from './components/ColorPickers'
import { WORDS, MAX_WRONG } from './words'
import { WordSupply } from './urbanWord'
import { playTink, playBuzz, playSadTrombone, playHooray } from './sound'

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('')

const supply = new WordSupply(WORDS)

export default function App() {
  // Empty until the first word arrives (from Urban Dictionary, or the local bank as a fallback).
  const [word, setWord] = useState('')
  const wordRef = useRef(word)
  wordRef.current = word
  const loading = word === ''
  const [guessed, setGuessed] = useState<ReadonlySet<string>>(new Set())
  const [wins, setWins] = useState(0)
  const [losses, setLosses] = useState(0)

  const wrongCount = [...guessed].filter((l) => !word.includes(l)).length
  const isWon = !loading && [...word].every((l) => guessed.has(l))
  const isLost = wrongCount >= MAX_WRONG
  const isOver = isWon || isLost

  const newGame = useCallback(() => {
    setWord(supply.take(wordRef.current))
    setGuessed(new Set())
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
      else if (!correct && [...next].filter((l) => !word.includes(l)).length >= MAX_WRONG) {
        setLosses((n) => n + 1)
        playSadTrombone()
      }
    },
    [loading, isOver, guessed, word],
  )

  // Keep the latest handlers reachable from one stable window listener.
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

      {isOver && (
        <div className={'result ' + (isWon ? 'won' : 'lost')}>
          {isWon ? (
            <p>You won! 🎉</p>
          ) : (
            <p>
              You lost. The word was <strong>{word}</strong>.
            </p>
          )}
          <button className="play-again" onClick={newGame}>
            Play again (Enter)
          </button>
        </div>
      )}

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
    </main>
  )
}
