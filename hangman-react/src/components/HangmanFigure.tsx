interface Props {
  /** Number of wrong guesses so far (a used hint counts as one); one body part is drawn per wrong guess. */
  wrong: number
  /** A used hint always takes a limb: the right leg is drawn at once and wrong letters fill in the other parts. */
  hintLimb?: boolean
}

export default function HangmanFigure({ wrong, hintLimb = false }: Props) {
  // Parts in order: head, torso, left arm, right arm, left leg, right leg (the hint's limb).
  const letters = wrong - (hintLimb ? 1 : 0)
  const shown = (i: number) => i < letters || (hintLimb && i === 5)
  return (
    <svg viewBox="0 0 200 240" className="figure" aria-label="Hangman drawing">
      <g className="gallows">
        <line x1="20" y1="230" x2="140" y2="230" />
        <line x1="60" y1="230" x2="60" y2="20" />
        <line x1="60" y1="20" x2="140" y2="20" />
        <line x1="140" y1="20" x2="140" y2="50" />
      </g>
      <g className="body">
        {shown(0) && <circle cx="140" cy="70" r="20" />}
        {shown(1) && <line x1="140" y1="90" x2="140" y2="150" />}
        {shown(2) && <line x1="140" y1="105" x2="115" y2="130" />}
        {shown(3) && <line x1="140" y1="105" x2="165" y2="130" />}
        {shown(4) && <line x1="140" y1="150" x2="118" y2="190" />}
        {shown(5) && <line x1="140" y1="150" x2="162" y2="190" />}
      </g>
    </svg>
  )
}
