import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppTextField } from '@/components/ui/app-text-field';
import { ENTER_OWN_VALUE, MAX_INTEREST_LENGTH, type InterestOption } from '@/constants/onboarding';
import { useJourneyColors } from '@/hooks/use-journey-colors';
import { useTheme } from '@/hooks/use-theme';

type AppSelectProps = {
  options: readonly InterestOption[];
  value: string | null;
  customValue?: string;
  placeholder: string;
  customPlaceholder?: string;
  searchable?: boolean;
  allowCustom?: boolean;
  onChange: (value: string) => void;
  onCustomChange?: (value: string) => void;
};

export function AppSelect({
  options,
  value,
  customValue = '',
  placeholder,
  customPlaceholder = 'Type your own',
  searchable = false,
  allowCustom = true,
  onChange,
  onCustomChange,
}: AppSelectProps) {
  const theme = useTheme();
  const colors = useJourneyColors();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const isCustom = allowCustom && value === ENTER_OWN_VALUE;
  const selectedLabel = isCustom
    ? 'Enter your own'
    : options.find((option) => option.value === value)?.label;
  const filtered = searchable
    ? options.filter((option) => option.label.toLowerCase().includes(query.trim().toLowerCase()))
    : options;

  const select = (next: string) => {
    onChange(next);
    setQuery('');
    setIsOpen(false);
  };

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={selectedLabel ?? placeholder}
        onPress={() => setIsOpen((current) => !current)}
        style={({ pressed }) => [
          styles.trigger,
          {
            backgroundColor: theme.background,
            borderColor: isOpen ? colors.accent : colors.track,
          },
          pressed && styles.pressed,
        ]}>
        <ThemedText style={styles.triggerText} themeColor={selectedLabel ? 'text' : 'textSecondary'}>
          {selectedLabel ?? placeholder}
        </ThemedText>
        <SymbolView
          name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
          size={14}
          tintColor={theme.textSecondary}
          style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}
        />
      </Pressable>

      {isOpen ? (
        <View style={[styles.menu, { backgroundColor: theme.background, borderColor: colors.track }]}>
          {searchable ? (
            <View style={styles.search}>
              <AppTextField
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={setQuery}
                placeholder="Search"
                style={styles.searchInput}
                value={query}
              />
            </View>
          ) : null}
          <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled style={styles.menuScroll}>
            {filtered.map((option) => (
              <Option
                key={option.value}
                label={option.label}
                selected={value === option.value}
                onPress={() => select(option.value)}
              />
            ))}
            {allowCustom ? (
              <Option label="Enter your own" selected={isCustom} onPress={() => select(ENTER_OWN_VALUE)} />
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      {isCustom ? (
        <AppTextField
          autoFocus
          maxLength={MAX_INTEREST_LENGTH}
          onChangeText={(text) => onCustomChange?.(text)}
          placeholder={customPlaceholder}
          value={customValue}
        />
      ) : null}
    </View>
  );
}

function Option({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useJourneyColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        selected && { backgroundColor: colors.accentSoft },
        pressed && styles.pressed,
      ]}>
      <ThemedText
        type={selected ? 'smallBold' : 'small'}
        style={selected ? { color: colors.accent } : undefined}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  trigger: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  triggerText: {
    flex: 1,
    fontSize: 16,
  },
  menu: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuScroll: {
    maxHeight: 220,
  },
  search: {
    padding: 8,
  },
  searchInput: {
    height: 44,
    borderRadius: 10,
  },
  option: {
    minHeight: 46,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
