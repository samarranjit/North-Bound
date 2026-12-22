import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { SkillLevel } from '@/constants/onboarding';
import { useJourneyColors } from '@/hooks/use-journey-colors';
import { useTheme } from '@/hooks/use-theme';

const LEVELS: SkillLevel[] = [1, 2, 3, 4, 5];

/** Five equal cells, 1 to 5. The chosen one is solid accent, the rest are outlined. */
export function LevelPicker({
  value,
  onChange,
}: {
  value: SkillLevel | null;
  onChange: (level: SkillLevel) => void;
}) {
  const theme = useTheme();
  const colors = useJourneyColors();

  return (
    <View style={styles.row}>
      {LEVELS.map((level) => {
        const selected = value === level;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Level ${level}`}
            accessibilityState={{ selected }}
            key={level}
            onPress={() => onChange(level)}
            style={({ pressed }) => [styles.press, pressed && styles.pressed]}>
            <View
              style={[
                styles.level,
                selected
                  ? { backgroundColor: colors.accent, borderColor: colors.accent }
                  : { backgroundColor: theme.background, borderColor: colors.track },
              ]}>
              <ThemedText
                type="smallBold"
                style={{ color: selected ? colors.onAccent : theme.textSecondary }}>
                {level}
              </ThemedText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 6,
  },
  press: {
    flex: 1,
  },
  level: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
