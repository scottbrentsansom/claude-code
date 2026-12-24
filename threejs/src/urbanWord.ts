// Random words from Urban Dictionary (https://api.urbandictionary.com/v0/random),
// with the local word bank as a fallback.
//
// Urban Dictionary is user-written and unmoderated, so entries are filtered hard:
// only single plain-letter words of a playable length, minus a small blocklist.
// The blocklist is best-effort, not a guarantee, and it matches substrings, so it
// will also skip a few innocent words.

const ENDPOINT = 'https://api.urbandictionary.com/v0/random'
const MIN_LENGTH = 4
const MAX_LENGTH = 12
const BUFFER_TARGET = 5
const REQUEST_TIMEOUT_MS = 4000
const GIVE_UP_AFTER_FAILURES = 3
const RETRY_AFTER_MS = 60_000

const BLOCKED = [
  'fuck', 'shit', 'cunt', 'dick', 'cock', 'pussy', 'bitch', 'whore', 'slut', 'twat',
  'wank', 'bastard', 'piss', 'porn', 'anal', 'anus', 'penis', 'vagina', 'boob', 'tits',
  'cum', 'jizz', 'semen', 'sperm', 'rape', 'rapist', 'molest', 'pedo', 'nazi', 'hitler',
  'nigg', 'fag', 'dyke', 'tranny', 'retard', 'spic', 'chink', 'kike', 'coon', 'homo',
  'sex', 'nude', 'naked', 'horny', 'dildo', 'orgasm', 'suicide', 'kill',
]

/** The word as a playable lowercase a-z string, or null if it should not be used. */
export function toPlayableWord(raw: string): string | null {
  const word = raw.trim().toLowerCase()
  if (word.length < MIN_LENGTH || word.length > MAX_LENGTH) return null
  if (!/^[a-z]+$/.test(word)) return null
  if (BLOCKED.some((bad) => word.includes(bad))) return null
  return word
}

/** One request: up to 10 random entries, filtered. Resolves to [] on any failure. */
async function fetchBatch(): Promise<{ words: string[]; ok: boolean }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(ENDPOINT, { signal: controller.signal })
    if (!response.ok) return { words: [], ok: false }
    const data: unknown = await response.json()
    const list = (data as { list?: unknown } | null)?.list
    if (!Array.isArray(list)) return { words: [], ok: false }
    const words: string[] = []
    for (const entry of list) {
      const raw = (entry as { word?: unknown } | null)?.word
      const word = typeof raw === 'string' ? toPlayableWord(raw) : null
      if (word) words.push(word)
    }
    return { words, ok: true }
  } catch {
    // Offline, blocked, or timed out.
    return { words: [], ok: false }
  } finally {
    clearTimeout(timer)
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Keeps a small buffer of Urban Dictionary words topped up in the background, so
 * starting a round never waits on the network. When the buffer is empty (still
 * loading, offline, or nothing playable came back) it hands out a local word.
 */
export class WordSupply {
  private buffer: string[] = []
  private inFlight: Promise<void> | null = null
  private failures = 0
  private retryAt = 0

  constructor(private readonly fallback: readonly string[]) {}

  private get givenUp(): boolean {
    return this.failures >= GIVE_UP_AFTER_FAILURES && Date.now() < this.retryAt
  }

  /** Top the buffer up in the background (one request at a time). */
  refill(): Promise<void> {
    if (this.inFlight) return this.inFlight
    if (this.buffer.length >= BUFFER_TARGET || this.givenUp) return Promise.resolve()
    this.inFlight = fetchBatch()
      .then(({ words, ok }) => {
        if (ok) this.failures = 0
        else if (++this.failures >= GIVE_UP_AFTER_FAILURES) this.retryAt = Date.now() + RETRY_AFTER_MS
        for (const word of words) if (!this.buffer.includes(word)) this.buffer.push(word)
      })
      .finally(() => {
        this.inFlight = null
      })
    return this.inFlight
  }

  /** Wait (up to `timeoutMs`) until at least one Urban Dictionary word is buffered. */
  async ready(timeoutMs = 3000): Promise<void> {
    const deadline = Date.now() + timeoutMs
    while (this.buffer.length === 0 && Date.now() < deadline && !this.givenUp) {
      await Promise.race([this.refill(), sleep(deadline - Date.now())])
    }
  }

  /** The next word: a buffered Urban Dictionary one if possible, else a local one. */
  take(avoid = ''): string {
    const i = this.buffer.findIndex((word) => word !== avoid)
    let word: string | undefined = i >= 0 ? this.buffer.splice(i, 1)[0] : undefined
    if (word === undefined) {
      do {
        word = this.fallback[Math.floor(Math.random() * this.fallback.length)] ?? ''
      } while (word === avoid && this.fallback.length > 1)
    }
    void this.refill()
    return word
  }
}
