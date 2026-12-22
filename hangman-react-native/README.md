# Hangman (React Native)

An Expo + React Native port of the React Hangman in `../hangman-react`, with the same word bank, rules and theme defaults.

```bash
npm install
npm start        # Expo dev server; scan the QR code with Expo Go
npm run android  # or: npm run ios
npm run typecheck
```

Tap letters to guess. Six wrong guesses and you lose. Differences from the web versions: haptic feedback instead of synthesised sounds, preset colour themes instead of colour pickers, and no physical-keyboard input.
