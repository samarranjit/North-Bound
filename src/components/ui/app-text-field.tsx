import { useState } from 'react';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { useJourneyColors } from '@/hooks/use-journey-colors';
import { useTheme } from '@/hooks/use-theme';

/** A 52 pt field with a thin border that turns to the accent color while it has focus. */
export function AppTextField({ onFocus, onBlur, style, ...props }: TextInputProps) {
  const theme = useTheme();
  const colors = useJourneyColors();
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      placeholderTextColor={theme.textSecondary}
      {...props}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      style={[
        styles.input,
        {
          backgroundColor: theme.background,
          color: theme.text,
          borderColor: focused ? colors.accent : colors.track,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    width: '100%',
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 0,
    fontSize: 16,
  },
});
