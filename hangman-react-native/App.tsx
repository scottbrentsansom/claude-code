import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import HangmanFigure from './src/components/HangmanFigure'
import ThemePicker from './src/components/ThemePicker'
import { ThemeProvider, useTheme } from './src/theme'
import { WORDS, MAX_WRONG } from './src/words'
import { WordSupply } from './src/urbanWord'
import { tink, buzz, hooray, sadTrombone } from './src/feedback'

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('')

const supply = new WordSupply(WORDS)

function Game() {
  const { theme, colors } = useTheme()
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

  const guess = (letter: string) => {
    if (loading || isOver || guessed.has(letter)) return
    const correct = word.includes(letter)
    const next = new Set(guessed).add(letter)
    setGuessed(next)
    if ([...word].every((l) => next.has(l))) {
      setWins((w) => w + 1)
      hooray()
    } else if (!correct && [...next].filter((l) => !word.includes(l)).length >= MAX_WRONG) {
      setLosses((n) => n + 1)
      sadTrombone()
    } else if (correct) tink()
    else buzz()
  }

  const dim = { color: colors.fg, opacity: 0.8 }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.game}
    >
      <StatusBar style={luminance(theme.bg) > 0.5 ? 'dark' : 'light'} />
      <Text style={[styles.title, { color: colors.fg }]}>SuperNativeHangman</Text>
      <Text style={dim}>Wins: {wins} · Losses: {losses}</Text>

      <HangmanFigure wrong={wrongCount} />


      {loading && <Text style={[dim, styles.loading]}>Finding a word…</Text>}
      <View style={styles.word}>
        {[...word].map((letter, i) => {
          const missed = isLost && !guessed.has(letter)
          return (
            <View key={i} style={[styles.slot, { borderBottomColor: colors.fg }]}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.4}
                style={[styles.slotText, { color: missed ? colors.danger : colors.fg }]}
              >
                {guessed.has(letter) || isLost ? letter.toUpperCase() : ' '}
              </Text>
            </View>
          )
        })}
      </View>

      {isOver && (
        <View style={styles.result}>
          <Text style={[styles.resultText, { color: isWon ? colors.fg : colors.danger }]}>
            {isWon ? 'You won! 🎉' : `You lost. The word was ${word}.`}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={newGame}
            style={[styles.playAgain, { backgroundColor: colors.fg, borderColor: colors.fg }]}
          >
            <Text style={{ color: colors.bg, fontWeight: '600', fontSize: 16 }}>Play again</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.keyboard}>
        {ALPHABET.map((letter) => {
          const used = guessed.has(letter)
          const correct = used && word.includes(letter)
          const wrong = used && !correct
          return (
            <Pressable
              key={letter}
              accessibilityRole="button"
              accessibilityLabel={`Guess ${letter}`}
              disabled={used || isOver || loading}
              onPress={() => guess(letter)}
              style={[
                styles.key,
                {
                  borderColor: wrong ? colors.danger : colors.fg,
                  backgroundColor: correct ? colors.fg : wrong ? 'transparent' : colors.surface,
                  opacity: wrong ? 0.6 : !used && isOver ? 0.5 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.keyText,
                  {
                    color: correct ? colors.bg : wrong ? colors.danger : colors.fg,
                    textDecorationLine: wrong ? 'line-through' : 'none',
                  },
                ]}
              >
                {letter.toUpperCase()}
              </Text>
            </Pressable>
          )
        })}
      </View>

      <ThemePicker />
    </ScrollView>
  )
}

/** Rough perceived brightness (0–1) of a #rrggbb colour, to pick the status bar style. */
function luminance(hex: string): number {
  const c = (i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255
  return 0.299 * c(0) + 0.587 * c(1) + 0.114 * c(2)
}

export default function App() {
  return (
    <ThemeProvider>
      <Game />
    </ThemeProvider>
  )
}

const KEY = 38
const styles = StyleSheet.create({
  game: { alignItems: 'center', gap: 12, paddingTop: 64, paddingBottom: 40, paddingHorizontal: 16 },
  title: { fontSize: 32, fontWeight: '700', letterSpacing: 1.6 },
  loading: { marginVertical: 8, height: 42, lineHeight: 42 },
  // Up to 12 letters always fit on one line: the slots shrink to the width available
  // and the letters scale down with them (adjustsFontSizeToFit), instead of wrapping.
  word: { flexDirection: 'row', flexWrap: 'nowrap', justifyContent: 'center', width: '100%', gap: 6, marginVertical: 8 },
  slot: { flexGrow: 0, flexShrink: 1, flexBasis: 32, minWidth: 0, height: 42, borderBottomWidth: 3, justifyContent: 'flex-end' },
  slotText: { fontSize: 28, fontWeight: '600', textAlign: 'center' },
  result: { alignItems: 'center', gap: 8 },
  resultText: { fontSize: 20, textAlign: 'center' },
  playAgain: { paddingHorizontal: 22, paddingVertical: 10, borderWidth: 2, borderRadius: 6 },
  keyboard: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, maxWidth: 9 * (KEY + 6) },
  key: { width: KEY, height: KEY, borderWidth: 2, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 18, fontWeight: '600' },
})
