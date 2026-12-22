import { Pressable, StyleSheet, Text, View } from 'react-native'
import { DEFAULT_THEME, PRESETS, useTheme } from '../theme'

export default function ThemePicker() {
  const { theme, colors, setTheme, reset } = useTheme()
  const isDefault = theme.bg === DEFAULT_THEME.bg && theme.fg === DEFAULT_THEME.fg

  return (
    <View style={styles.row}>
      {PRESETS.map((p) => {
        const selected = p.theme.bg === theme.bg && p.theme.fg === theme.fg
        return (
          <Pressable
            key={p.name}
            accessibilityRole="button"
            accessibilityLabel={`${p.name} theme`}
            onPress={() => setTheme(p.theme)}
            style={[
              styles.swatch,
              { backgroundColor: p.theme.bg, borderColor: colors.fg, borderWidth: selected ? 4 : 2 },
            ]}
          >
            <Text style={{ color: p.theme.fg, fontWeight: '700' }}>Aa</Text>
          </Pressable>
        )
      })}
      <Pressable
        accessibilityRole="button"
        disabled={isDefault}
        onPress={reset}
        style={[
          styles.reset,
          { borderColor: colors.fg, backgroundColor: colors.surface, opacity: isDefault ? 0.5 : 1 },
        ]}
      >
        <Text style={{ color: colors.fg }}>Reset</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  swatch: { width: 44, height: 36, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  reset: { paddingHorizontal: 12, paddingVertical: 7, borderWidth: 2, borderRadius: 6 },
})
