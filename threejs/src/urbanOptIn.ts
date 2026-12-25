// Whether the player has opted in to Urban Dictionary words and definitions.
// Off unless they switch it on, and remembered in localStorage after that.

const KEY = 'hangman-urban-dictionary'

export function loadUrbanOptIn(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false // storage blocked
  }
}

export function saveUrbanOptIn(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // storage blocked; the choice just won't be remembered
  }
}
