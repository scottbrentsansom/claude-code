import Svg, { Circle, G, Line } from 'react-native-svg'
import { useTheme } from '../theme'

interface Props {
  /** Number of wrong guesses so far; one body part is drawn per wrong guess. */
  wrong: number
}

export default function HangmanFigure({ wrong }: Props) {
  const { colors } = useTheme()
  const gallows = { stroke: colors.gallows, strokeWidth: 5, strokeLinecap: 'round' } as const
  const body = { stroke: colors.fg, strokeWidth: 4, strokeLinecap: 'round' } as const

  return (
    <Svg width={200} height={240} viewBox="0 0 200 240" accessibilityLabel="Hangman drawing">
      <G>
        <Line x1="20" y1="230" x2="140" y2="230" {...gallows} />
        <Line x1="60" y1="230" x2="60" y2="20" {...gallows} />
        <Line x1="60" y1="20" x2="140" y2="20" {...gallows} />
        <Line x1="140" y1="20" x2="140" y2="50" {...gallows} />
      </G>
      <G>
        {wrong > 0 && <Circle cx="140" cy="70" r="20" fill="none" {...body} />}
        {wrong > 1 && <Line x1="140" y1="90" x2="140" y2="150" {...body} />}
        {wrong > 2 && <Line x1="140" y1="105" x2="115" y2="130" {...body} />}
        {wrong > 3 && <Line x1="140" y1="105" x2="165" y2="130" {...body} />}
        {wrong > 4 && <Line x1="140" y1="150" x2="118" y2="190" {...body} />}
        {wrong > 5 && <Line x1="140" y1="150" x2="162" y2="190" {...body} />}
      </G>
    </Svg>
  )
}
