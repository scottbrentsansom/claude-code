# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Compile
javac hangman/Hangman.java

# Run
java -cp hangman Hangman
# (opens a Swing GUI window)
```

There is no build tool (Maven/Gradle), test framework, or linter configured.

## Structure

Single-file Java console application in `hangman/Hangman.java`. All game logic lives in one class:

- `main` — game loop with play-again prompt
- `playGame` — single round: word selection, letter guessing, win/loss detection
- `WORDS` — hardcoded word bank (programming terms)
- `HANGMAN_STAGES` — 7-stage ASCII art array indexed by wrong-guess count
