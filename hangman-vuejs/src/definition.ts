// The top Urban Dictionary definition of a word, shown in the end-of-round overlay.
// Urban Dictionary is user-written and unmoderated, and nothing is filtered for content.

const ENDPOINT = 'https://api.urbandictionary.com/v0/define'
const TIMEOUT_MS = 4000
const MAX_CHARS = 400
const HINT_CHARS = 160
const PERMALINK_PREFIX = 'https://www.urbandictionary.com/'

export interface Definition {
  text: string
  /** Link to the entry on urbandictionary.com. */
  permalink: string
}

/** Drop Urban Dictionary's [link] brackets, collapse whitespace and cap the length. */
export function cleanText(raw: string, max = MAX_CHARS): string {
  const text = raw.replace(/\[([^\]]*)\]/g, '$1').replace(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max / 2)).trimEnd() + '…'
}

/** Hide every occurrence of `word` in `text` (so a definition used as a hint does not give the word away). */
export function maskWord(text: string, word: string): string {
  if (word === '') return text
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return text.replace(new RegExp(escaped, 'gi'), (match) => '•'.repeat(match.length))
}

/** A short, spoiler-free hint from a definition: capped at `max` characters, with the word masked. */
export function hintFrom(definition: Definition, word: string, max = HINT_CHARS): string {
  return maskWord(cleanText(definition.text, max), word)
}

/** The entry with the most thumbs up (the first one on a tie), as a Definition. */
export function pickTop(list: unknown): Definition | null {
  if (!Array.isArray(list)) return null
  let best: { definition: string; permalink: string; up: number } | null = null
  for (const entry of list) {
    const e = entry as { definition?: unknown; permalink?: unknown; thumbs_up?: unknown } | null
    if (typeof e?.definition !== 'string' || e.definition.trim() === '') continue
    const up = typeof e.thumbs_up === 'number' ? e.thumbs_up : 0
    if (best === null || up > best.up) {
      best = { definition: e.definition, permalink: typeof e.permalink === 'string' ? e.permalink : '', up }
    }
  }
  if (best === null) return null
  const text = cleanText(best.definition)
  if (text === '') return null
  // Only link to urbandictionary.com, whatever the response says.
  const permalink = best.permalink.startsWith(PERMALINK_PREFIX) ? best.permalink : ''
  return { text, permalink }
}

async function request(word: string): Promise<Definition | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(`${ENDPOINT}?term=${encodeURIComponent(word)}`, { signal: controller.signal })
    if (!response.ok) return null
    const data: unknown = await response.json()
    return pickTop((data as { list?: unknown } | null)?.list)
  } catch {
    // Offline, blocked or timed out.
    return null
  } finally {
    clearTimeout(timer)
  }
}

const cache = new Map<string, Promise<Definition | null>>()

/**
 * The top definition of `word`, or null if there is none or the lookup failed.
 * Calling it when a round starts warms the cache, so the overlay can show it at once.
 */
export function definitionFor(word: string): Promise<Definition | null> {
  let result = cache.get(word)
  if (!result) {
    result = request(word).then((definition) => {
      if (definition === null) cache.delete(word) // let a later round try again
      return definition
    })
    cache.set(word, result)
  }
  return result
}
