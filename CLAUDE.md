# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

The repo holds five independent versions of Hangman:

- `hangman-java/` — Java Swing desktop version
- `hangman-vuejs/` — Vue 3 + Vite + TypeScript browser version ("VueHangman"), deployed to GitHub Pages at `/vue/`
- `hangman-react/` — React 19 + Vite + TypeScript port of the Vue version, deployed at `/react/` on the same Pages site
- `hangman-threejs/` — Vite + TypeScript + three.js version ("UrbanHangman") with a 3D gallows you can drag to rotate, deployed at `/threejs/` on the same Pages site
- `hangman-react-native/` — Expo + React Native (TypeScript) port of the React version, mobile only, not deployed

They share no code. The word bank and the 6-wrong-guess limit are duplicated, so change them all if they should stay in sync.

Urban Dictionary is **opt-in** in every version: it starts off, and a button below the colour pickers (`Urban Dictionary (unmoderated): Off/On`; in the Java app a toggle next to New Game) switches it on. While it is off the game uses only the local word bank, shows no definitions and makes no Urban Dictionary requests. The choice is remembered (`localStorage` key `hangman-urban-dictionary` in the web versions via `src/urbanOptIn.ts`, which is an identical copy in `hangman-vuejs`, `hangman-react` and `hangman-threejs`; AsyncStorage with the same key in React Native; `java.util.prefs` in Java) and takes effect from the next round. Focus is dropped from the web toggle after a click, and the global `keydown` handlers ignore Enter aimed at a button, so Enter still starts the next round.

When it is on, every version picks its words from Urban Dictionary (`https://api.urbandictionary.com/v0/random`) and falls back to the local word bank when that is slow, offline or returns nothing playable. Urban Dictionary is unmoderated and nothing is filtered for content (deliberately); entries are only kept if they are a single plain-letter word of 4–12 letters, so offensive words can come up. The word-fetching code is duplicated: `src/urbanWord.ts` is an identical copy in `hangman-vuejs`, `hangman-react`, `hangman-react-native` and `hangman-threejs` (`WordSupply` keeps a small background-filled buffer so starting a round never waits on the network; it is constructed off and switched with `setEnabled`, and while off it never fetches and only hands out local words), and `hangman-java/Hangman.java` has its own port; keep the length limits in step in all of them.

At the end of a round every version shows an overlay (a dialog in the Java app, a `Modal` in React Native) with the outcome and the word, plus, when Urban Dictionary is on, its top Urban Dictionary definition, fetched from `https://api.urbandictionary.com/v0/define?term=<word>` and picked by most thumbs up. `src/definition.ts` (an identical copy in the same four TypeScript projects) fetches and cleans it (strips `[link]` brackets, collapses whitespace, caps at 400 characters, only keeps `urbandictionary.com` permalinks) and caches per word; each round warms the cache when it starts so the overlay usually shows the definition at once. Shows "Looking up the definition…", then "No definition found." if the lookup fails or is empty. The three.js overlay deliberately shows no "You lost" text on a loss (just the word). In Java the fetching and parsing are `fetchTopDefinition` / `parseTopDefinition` in `Hangman.java`; keep the 400-character cap in step.

Every version has a **Hint** button (`Hint (costs a guess)`), one use per round. It costs a body part: using it counts as one wrong guess (`hintCost` in the TypeScript versions, an extra `wrongGuesses++` in Java), so with a hint six wrong guesses become five letters plus the hint. It is disabled once five body parts are used (a hint can never lose the round) and cannot be used while a round is loading or over. With Urban Dictionary on, the hint is the word's definition: `hintFrom` in `src/definition.ts` caps it at 160 characters and `maskWord` replaces every occurrence of the word with `•` so it does not give the word away (Java: `maskWord` / `capText`). Otherwise, or if there is no definition, it reveals one random unguessed letter, but only when at least two distinct letters are still hidden (so the fallback can never win the round); if not, it says "No hint available for this word." and charges nothing. Starting a new round resets it. The button's colours are flipped relative to the other buttons: filled with the text colour and drawn in the background colour at rest (in the web versions the normal outline look appears on hover). Java's buttons use fixed colours rather than the theme, so it is unchanged. The definition hint is shown in a `.hint` line under the word (floating over the bottom of the 3D scene in `hangman-threejs/`, so the page does not grow; a text area under the status labels in Java).

The three web versions (Vue, React, three.js) also have a **Sound** toggle button (`Sound: On/Off`, next to the Urban Dictionary toggle). It lives in `src/sound.ts` (an identical copy in all three): `isMuted()` / `setMuted()`, remembered in `localStorage` under `hangman-muted`. While muted every `play*` function returns before it creates an `AudioContext` or schedules a note, and muting closes the context so a sound still playing (such as the sad trombone) is cut off. Like the Urban toggle it drops focus after a click so Enter still starts the next round. React Native has only haptics (no sound) and the Java version has no sound at all, so neither has the toggle.

Every version shows a small, faint **build number** in a corner: `build <commit count>_<short hash>` (for example `build 75_6ab875e`), computed in CI from `git rev-list --count HEAD` and `git rev-parse --short HEAD` (so the checkout uses `fetch-depth: 0`), which makes it the same in all five versions built from one commit. Local runs show `build dev`. The web versions read `VITE_BUILD_ID` through `src/build.ts` (an identical copy in `hangman-vuejs`, `hangman-react` and `hangman-threejs`) and show it in a fixed `.build-id` span in the bottom-right corner, which takes no layout space. React Native reads `EXPO_PUBLIC_BUILD_ID` (`src/build.ts`) and shows it at the bottom of the scroll view. Java reads `build=` from a `build.properties` file that `build-java.yml` writes into the jar (`Hangman.buildId()`) and shows it in the window's bottom-right corner. A PR build uses the merge commit GitHub makes for it, so its hash is not a commit on any branch.

## Java version (`hangman-java/`)

### Commands

```bash
# Compile
javac hangman-java/Hangman.java

# Run
java -cp hangman-java Hangman
# (opens a Swing GUI window)
```

There is no build tool (Maven/Gradle), test framework, or linter configured.

`.github/workflows/build-java.yml` compiles it in CI (JDK 17, `javac -Xlint:all`, which only warns), packages a runnable `Hangman.jar` (`java -jar Hangman.jar`) and uploads it as the `hangman-java-jar` artifact. It runs on pushes to `master` and PRs that touch `hangman-java/`, or by hand. CI cannot open the Swing window, so it only proves the code compiles and packages.

### Structure

Single-file Swing GUI in `hangman-java/Hangman.java`. The `Hangman` class extends `JFrame` and holds both game state and UI; it is event-driven, with no game loop.

- `main` — creates the window on the Swing event thread (`SwingUtilities.invokeLater`)
- `WORDS` / `MAX_WRONG` — hardcoded word bank (programming terms) and the 6-wrong-guess limit
- Game state fields — `word`, `display` (`char[]` with `_` for unrevealed letters), `guessed` (`Set<Character>`), `wrongGuesses`
- `buildUI` / `buildKeyboard` — lay out the window: drawing on the left; word, status and guessed-letters labels, a QWERTY grid of 26 letter buttons, and a "New Game" button on the right. `letterButtons` is indexed by `c - 'a'`, not keyboard position
- `startNewGame` — picks a random word, resets state and re-enables the letter buttons
- `handleGuess` — called by each letter button: reveals matches or counts a miss, colours the button green or red and disables it, then checks for a win (`isWordSolved`) or loss
- `endGame` — disables the keyboard and shows the win message, or reveals the word on a loss
- `refresh` — redraws the labels and the drawing from current state; call it after any state change
- `HangmanCanvas` — nested `JPanel` that paints the gallows and one body part per wrong guess (stages 0–6) with `Graphics2D`; `setStage` then `repaint` to update it

Input is mouse-only: the letter buttons are the only way to guess, with no physical-keyboard handling. `buildKeyboard` declares two unused locals (`rows`, `rowLengths`).

## Vue version (`hangman-vuejs/`)

### Commands

Run these from `hangman-vuejs/`:

```bash
npm install
npm run dev      # dev server at http://localhost:5173
npm run build    # type-check (vue-tsc) then production build into dist/
npm run typecheck # type-check only
npm run preview  # serve the production build
```

There is no test framework or linter configured. Type-checking via `vue-tsc` (run by `npm run build`) is the only automated check, and the build fails on type errors. `tsconfig.json` extends `@vue/tsconfig` with `strict` and `noUncheckedIndexedAccess` on, so array indexing yields `T | undefined`.

### Structure

- All code is TypeScript: `.ts` files and `<script setup lang="ts">` in components
- `src/App.vue` — all game state and logic (Composition API, `<script setup>`): word selection, guessed-letter set, computed win/loss/wrong-count, win/loss tally, on-screen keyboard, and a global `keydown` listener (letters guess, Enter starts a new round after a game ends)
- `src/components/HangmanFigure.vue` — SVG gallows; takes a typed `wrong: number` prop and reveals one body part per wrong guess
- `src/words.ts` — `WORDS` word bank (the offline fallback) and `MAX_WRONG`; `src/urbanWord.ts` — `WordSupply`, the Urban Dictionary word source
- `src/sound.ts` — game sounds synthesised with the Web Audio API (no audio files): `playTink` (correct guess), `playBuzz` (wrong guess), `playSadTrombone` (round lost), `playHooray` (round won). Share one lazily created `AudioContext` via `audio()`
- `src/env.d.ts` — Vite client type references
- `src/style.css` — page-level styles and theme CSS variables on `:root`: `--bg` (default black `#000000`) and `--fg` (default white `#ffffff`), plus `--surface`, `--fg-strong` and `--gallows` derived from them with `color-mix()`, and a fixed `--danger` red. Text on filled `--fg` buttons uses `--bg` Components should use these variables, not hard-coded colours
- `src/theme.ts` — `useTheme()`: reactive `{ bg, fg }` applied as `--bg`/`--fg` on `<html>` and saved to `localStorage` (`superhangman-theme-v2`) only when they differ from `DEFAULT_THEME`, which must match the CSS defaults. Bump the key suffix when changing the defaults, so colours saved under the old defaults are ignored
- `src/components/ColorPickers.vue` — background/text `<input type="color">` pickers and a Reset button, shown below the keyboard. The global `keydown` handler in `App.vue` ignores keys aimed at inputs
- `index.html` — Vite entry; holds the browser tab `<title>`

The heading "VueHangman" is in `App.vue`; the tab title is in `index.html`. Keep them in step.

### Gotchas

- The repo lives on the Windows drive (`/mnt/c`) and is run under WSL, where file-change events don't reach Linux. `vite.config.ts` sets `server.watch.usePolling: true` so hot reload works; don't remove it. If edits don't show up, restart `npm run dev`. Also restart it after editing or renaming `vite.config.ts`: its automatic restart can come back without the Vue plugin, giving "Failed to parse source for import analysis" on `.vue` files.
- `vite.config.ts` sets `base: './'` so the build works under the GitHub Pages sub-path. `.github/workflows/deploy-hangman.yml` builds all three browser versions and deploys on pushes to `master` that touch `hangman-vuejs/`, `hangman-react/`, `hangman-threejs/` or `site/`. The Pages site is assembled as `site/index.html` (a landing page linking all three) at the root, Vue at `/vue/`, React at `/react/` and three.js at `/threejs/`.
- `node_modules/` and `dist/` are git-ignored.

## React version (`hangman-react/`)

A port of the Vue version with the same look, word bank, sounds and theme behaviour. Run from `hangman-react/`: `npm install`, `npm run dev`, `npm run build` (type-check with `tsc`, then build), `npm run typecheck`, `npm run preview`. No test framework or linter; `strict` and `noUncheckedIndexedAccess` are on.

- `src/App.tsx` — game state and logic (hooks), on-screen keyboard, global `keydown` listener (kept via a ref so one stable listener sees current state)
- `src/components/HangmanFigure.tsx`, `src/components/ColorPickers.tsx` — same roles as the Vue components
- `src/words.ts`, `src/sound.ts`, `src/style.css` — copies of the Vue files; keep them in step. `src/game.css` holds the component styles (global, not scoped)
- `src/theme.ts` — `useTheme()` hook with the same `superhangman-theme-v2` key and defaults as the Vue version
- Same WSL gotcha: `vite.config.ts` sets `usePolling: true` and `base: './'`; don't remove them

## React Native version (`hangman-react-native/`)

Expo app ported from the React version. Run from `hangman-react-native/`: `npm install`, `npm start` (open in Expo Go), `npm run typecheck`. No test framework or linter; no web target (`react-native-web` isn't installed). Use `npx expo install` to add packages so versions match the Expo SDK.

- `App.tsx` — game state and logic plus the on-screen keyboard; touch only, no physical-keyboard handling
- `src/theme.tsx` — `ThemeProvider`/`useTheme()` with the same defaults and `superhangman-theme-v2` key, persisted via AsyncStorage. RN has no `color-mix()`, so `derive()` computes `surface`, `fgStrong` and `gallows` in JS; keep its ratios in step with `src/style.css` in the web versions
- `src/components/ThemePicker.tsx` — preset colour pairs plus Reset (no native colour picker)
- `src/components/HangmanFigure.tsx` — SVG gallows via `react-native-svg`
- `src/feedback.ts` — haptics replace the web versions' Web Audio sounds
- `src/words.ts` — copy of the web word bank; keep it in step
- `.github/workflows/build-android-apk.yml` builds a release APK in CI (`expo prebuild` then Gradle, debug-signed) and uploads it as the `hangman-react-native-apk` artifact on the workflow run; no Expo account needed. Nearly all of its time is the Gradle step, so it builds only the `arm64-v8a` architecture (`-PreactNativeArchitectures=arm64-v8a`: the APK won't run on x86 emulators or old 32-bit phones; drop the flag for all four). Release lint (`lintVitalRelease` and its report/analyze tasks) is skipped with `-x`. Caching Gradle between runs (`gradle/actions/setup-gradle`) and ccache for the native compile were tried and saved nothing, so neither is used. `eas.json` is for cloud builds with `eas build`

## Three.js version (`hangman-threejs/`)

Vanilla TypeScript (no UI framework) with a 3D gallows rendered by three.js. Run from `hangman-threejs/`: `npm install`, `npm run dev`, `npm run build` (type-check with `tsc`, then build), `npm run typecheck`, `npm run preview`. No test framework or linter; `strict` and `noUncheckedIndexedAccess` are on. Same WSL gotcha: `vite.config.ts` sets `usePolling: true` and `base: './'`; don't remove them.

- `index.html` — static page structure (score, `#stage` canvas container, word, keyboard, colour pickers); there is deliberately no visible heading, the 3D scene is the title, and only the browser tab title says "UrbanHangman"
- `src/main.ts` — game state and logic, DOM rendering, keyboard handling, colour pickers; calls `scene.setWrong` / `scene.setOutcome` from `render()`
- `src/scene.ts` — `GallowsScene`: the three.js scene. The gallows is *drawn* piece by piece at the start of every round (base, post, brace, beam, rope, about 1.2s; it redraws when a new round starts) and the six figure parts (head, torso, arms, legs) are drawn as each wrong guess earns one: the head pops in and every limb grows outwards from the joint it hangs from, via `growBar` (a pivot at the start point whose y scale goes 0 to 1). A part earned while the gallows is still being drawn waits for it to finish, so nothing floats. With `prefers-reduced-motion` everything appears at once. While a round is in progress and one more wrong guess would lose it (5 of 6 body parts drawn, hint included) the head **sweats**: four blue teardrops (`SweatDrop`, `updateSweat`) take turns swelling on the temples, sliding down the cheek and falling past the body, fading out, and looping until the round ends or a new one starts (with `prefers-reduced-motion` they sit still, one per temple). They are real 3D meshes, not part of the face texture. The figure swings on a loss and the gallows spins once on a win. Transparent canvas so the page background shows; drag to orbit (zoom/pan off)
- `src/face.ts` — draws the head's face on a canvas texture: a mood per wrong guess (calm, uneasy, worried, scared, panic); the panic face has no sweat of its own, because `scene.ts` drips it in 3D, X eyes on a loss, a smile on a win. `GallowsScene` redraws it only when the mood or colours change; features use the page background colour so they stay readable in any theme. The face is centred at u = 0.25 of the texture because that is the sphere's +z (camera-facing) side
- `src/theme.ts` — same defaults and `superhangman-theme-v2` key as the other web versions; also derives the scene `palette` in JS (three.js can't read `color-mix()`), so keep its ratios in step with `src/style.css`
- `src/words.ts`, `src/sound.ts` — copies of the Vue files; keep them in step
