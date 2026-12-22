import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useJourneyColors } from '@/hooks/use-journey-colors';
import { useTheme } from '@/hooks/use-theme';

type AppButtonProps = PressableProps & {
  label: string;
  variant?: 'primary' | 'secondary';
};

/** Primary is a solid accent button; secondary is outlined. Both are 50 pt tall with 14 pt corners. */
export function AppButton({ label, variant = 'primary', disabled, ...props }: AppButtonProps) {
  const theme = useTheme();
  const colors = useJourneyColors();
  const primary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      style={({ pressed }) => pressed && styles.pressed}
      {...props}>
      <View
        style={[
          styles.button,
          primary
            ? { backgroundColor: colors.accent }
            : { borderWidth: 1, borderColor: colors.track, backgroundColor: theme.background },
          disabled && styles.disabled,
        ]}>
        <ThemedText type="smallBold" style={{ color: primary ? colors.onAccent : theme.text }}>
          {label}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.75,
  },
});
