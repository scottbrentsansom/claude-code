# Hangman (three.js)

A Vite + TypeScript Hangman with a 3D gallows rendered by [three.js](https://threejs.org). It uses the same word bank, rules, sounds and colour themes as the Vue and React versions.

```bash
npm install
npm run dev      # start dev server
npm run build    # type-check and build into dist/
```

Click letters or type on your keyboard to guess. Drag the gallows to rotate it. Each wrong guess adds a body part; six and you lose (the figure swings). Win and the gallows does a victory spin. Press Enter to start a new round.
