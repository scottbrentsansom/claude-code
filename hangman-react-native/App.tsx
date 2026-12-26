import { useCallback, useEffect, useRef, useState } from 'react'
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import AsyncStorage from '@react-native-async-storage/async-storage'
import HangmanFigure from './src/components/HangmanFigure'
import ThemePicker from './src/components/ThemePicker'
import { ThemeProvider, useTheme } from './src/theme'
import { WORDS, MAX_WRONG } from './src/words'
import { WordSupply } from './src/urbanWord'
import { definitionFor, hintFrom, type Definition } from './src/definition'
import { tink, buzz, hooray, sadTrombone } from './src/feedback'
import { BUILD_ID } from './src/build'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('')

// Urban Dictionary words and definitions are opt-in (off until the player switches them on),
// and the choice is remembered. The local word bank is the default.
const URBAN_KEY = 'hangman-urban-dictionary'
const supply = new WordSupply(WORDS)

function Game() {
  const { theme, colors } = useTheme()
  // Empty until the first word arrives (from Urban Dictionary, or the local bank as a fallback).
  const [word, setWord] = useState('')
  const wordRef = useRef(word)
  wordRef.current = word
  const loading = word === ''
  const [guessed, setGuessed] = useState<ReadonlySet<string>>(new Set())
  const [urbanOn, setUrbanOn] = useState(false)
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

  // Read the saved Urban Dictionary choice, then start. If it is on, give Urban Dictionary a
  // moment to answer; otherwise the first word is local.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const stored = await AsyncStorage.getItem(URBAN_KEY).catch(() => null)
      if (cancelled) return
      const on = stored === '1'
      urbanRef.current = on
      setUrbanOn(on)
      supply.setEnabled(on)
      await supply.ready()
      if (!cancelled) newGame()
    })()
    return () => {
      cancelled = true
    }
  }, [newGame])

  const toggleUrban = () => {
    const next = !urbanOn
    setUrbanOn(next)
    supply.setEnabled(next) // takes effect from the next round
    void (next ? AsyncStorage.setItem(URBAN_KEY, '1') : AsyncStorage.removeItem(URBAN_KEY)).catch(() => {})
  }

  // With Urban Dictionary on, the hint is the word's definition (with the word masked);
  // otherwise, or if there is no definition, it reveals one random letter.
  const hint = async () => {
    if (!canHint) return
    const current = word
    setHintBusy(true)
    const entry = urbanOn ? await definitionFor(current) : null
    if (wordRef.current !== current) return // a new round started while we waited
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
    tink()
  }

  const guess = (letter: string) => {
    if (loading || isOver || guessed.has(letter)) return
    const correct = word.includes(letter)
    const next = new Set(guessed).add(letter)
    setGuessed(next)
    if ([...word].every((l) => next.has(l))) {
      setWins((w) => w + 1)
      hooray()
    } else if (!correct && [...next].filter((l) => !word.includes(l)).length + hintCost >= MAX_WRONG) {
      setLosses((n) => n + 1)
      sadTrombone()
    } else if (correct) tink()
    else buzz()
  }

  const dim = { color: colors.fg, opacity: 0.8 }
  // Android draws behind the system navigation bar, so lift the build number above it.
  const insets = useSafeAreaInsets()

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.game}
    >
      <StatusBar style={luminance(theme.bg) > 0.5 ? 'dark' : 'light'} />
      <Text style={[styles.title, { color: colors.fg }]}>ReactNativeHangman</Text>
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

      {hintText !== null && <Text style={[dim, styles.hint]}>Hint: {hintText}</Text>}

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

      <View style={styles.extras}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canHint }}
        accessibilityHint="Reveals a letter, or the word's definition when Urban Dictionary is on. Costs one body part; one hint per round."
        disabled={!canHint}
        onPress={() => void hint()}
        style={[
          styles.urban,
          styles.hintBtn,
          { borderColor: colors.fg, backgroundColor: colors.fg, opacity: canHint ? 1 : 0.5 },
        ]}
      >
        <Text style={{ color: colors.bg, fontSize: 14 }}>{hintBusy ? 'Looking…' : 'Hint (costs a guess)'}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: urbanOn }}
        accessibilityHint="Words and definitions from Urban Dictionary, which is unmoderated and can be crude or explicit. Takes effect from the next round."
        onPress={toggleUrban}
        style={[
          styles.urban,
          { borderColor: colors.fg, backgroundColor: urbanOn ? colors.fg : colors.surface },
        ]}
      >
        <Text style={{ color: urbanOn ? colors.bg : colors.fg, fontSize: 14 }}>
          Urban Dictionary (unmoderated): {urbanOn ? 'On' : 'Off'}
        </Text>
      </Pressable>
      </View>

      {/* End-of-round overlay: the outcome, the word and its top Urban Dictionary definition. */}
      <Modal visible={isOver} transparent animationType="fade" onRequestClose={newGame}>
        <View style={[styles.backdrop, { backgroundColor: colors.bg + 'bf' }]}>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.fg }]}>
            <Text style={[styles.outcome, { color: isWon ? colors.fg : colors.danger }]}>
              {isWon ? 'You won! 🎉' : 'You lost.'}
            </Text>
            <Text style={[styles.defWord, { color: colors.fg }]}>{word.toUpperCase()}</Text>
            {urbanOn && (
              <ScrollView style={styles.defScroll}>
                {definition === 'loading' ? (
                  <Text style={[styles.muted, { color: colors.fg }]}>Looking up the definition…</Text>
                ) : definition === null ? (
                  <Text style={[styles.muted, { color: colors.fg }]}>No definition found.</Text>
                ) : (
                  <Text style={[styles.definition, { color: colors.fg }]}>{definition.text}</Text>
                )}
              </ScrollView>
            )}
            {urbanOn && definition !== null && definition !== 'loading' && (
              <Text style={[styles.source, { color: colors.fg }]}>
                Urban Dictionary
                {definition.permalink !== '' && (
                  <Text style={styles.link} onPress={() => void Linking.openURL(definition.permalink)}>
                    {' · full entry'}
                  </Text>
                )}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={newGame}
              style={[styles.playAgain, { backgroundColor: colors.fg, borderColor: colors.fg }]}
            >
              <Text style={{ color: colors.bg, fontWeight: '600', fontSize: 16 }}>Play again</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
    {/* Pinned to the bottom-right corner so it shows without scrolling, like the web versions. */}
    <Text pointerEvents="none" style={[styles.buildId, { color: colors.fg, bottom: insets.bottom + 6 }]}>
      build {BUILD_ID}
    </Text>
    </View>
  )
}

/** Rough perceived brightness (0–1) of a #rrggbb colour, to pick the status bar style. */
function luminance(hex: string): number {
  const c = (i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255
  return 0.299 * c(0) + 0.587 * c(1) + 0.114 * c(2)
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Game />
      </ThemeProvider>
    </SafeAreaProvider>
  )
}

const KEY = 38
const styles = StyleSheet.create({
  game: { alignItems: 'center', gap: 12, paddingTop: 64, paddingBottom: 40, paddingHorizontal: 16 },
  buildId: { position: 'absolute', right: 10, fontSize: 12, opacity: 0.6 },
  title: { fontSize: 32, fontWeight: '700', letterSpacing: 1.6 },
  loading: { marginVertical: 8, height: 42, lineHeight: 42 },
  // Up to 12 letters always fit on one line: the slots shrink to the width available
  // and the letters scale down with them (adjustsFontSizeToFit), instead of wrapping.
  word: { flexDirection: 'row', flexWrap: 'nowrap', justifyContent: 'center', width: '100%', gap: 6, marginVertical: 8 },
  slot: { flexGrow: 0, flexShrink: 1, flexBasis: 32, minWidth: 0, height: 42, borderBottomWidth: 3, justifyContent: 'flex-end' },
  slotText: { fontSize: 28, fontWeight: '600', textAlign: 'center' },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 448, maxHeight: '85%', padding: 20, borderWidth: 2, borderRadius: 10, alignItems: 'center', gap: 8 },
  outcome: { fontSize: 18 },
  defWord: { fontSize: 28, fontWeight: '700', letterSpacing: 1.4 },
  defScroll: { flexGrow: 0, alignSelf: 'stretch' },
  definition: { fontSize: 16, lineHeight: 23 },
  muted: { fontSize: 16, opacity: 0.7, textAlign: 'center' },
  source: { fontSize: 12, opacity: 0.7 },
  link: { textDecorationLine: 'underline' },
  hint: { fontSize: 14, lineHeight: 19, textAlign: 'center', maxWidth: '100%' },
  extras: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 12, maxWidth: '100%' },
  hintBtn: { marginTop: 0 },
  urban: { marginTop: 0, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 2, borderRadius: 6, maxWidth: '100%' },
  playAgain: { paddingHorizontal: 22, paddingVertical: 10, borderWidth: 2, borderRadius: 6 },
  keyboard: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, maxWidth: 9 * (KEY + 6) },
  key: { width: KEY, height: KEY, borderWidth: 2, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 18, fontWeight: '600' },
})
