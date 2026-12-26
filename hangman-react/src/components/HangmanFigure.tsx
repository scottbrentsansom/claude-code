interface Props {
  /** Number of wrong guesses so far; one body part is drawn per wrong guess. */
  wrong: number
}

export default function HangmanFigure({ wrong }: Props) {
  return (
    <svg viewBox="0 0 200 240" className="figure" aria-label="Hangman drawing">
      <g className="gallows">
        <line x1="20" y1="230" x2="140" y2="230" />
        <line x1="60" y1="230" x2="60" y2="20" />
        <line x1="60" y1="20" x2="140" y2="20" />
        <line x1="140" y1="20" x2="140" y2="50" />
      </g>
      <g className="body">
        {wrong > 0 && <circle cx="140" cy="70" r="20" />}
        {wrong > 1 && <line x1="140" y1="90" x2="140" y2="150" />}
        {wrong > 2 && <line x1="140" y1="105" x2="115" y2="130" />}
        {wrong > 3 && <line x1="140" y1="105" x2="165" y2="130" />}
        {wrong > 4 && <line x1="140" y1="150" x2="118" y2="190" />}
        {wrong > 5 && <line x1="140" y1="150" x2="162" y2="190" />}
      </g>
    </svg>
  )
}
