import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthCard } from '@/components/auth-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { APP_NAME } from '@/constants/app';
import { Fonts, Spacing } from '@/constants/theme';
import { useJourneyColors } from '@/hooks/use-journey-colors';

export default function SignInScreen() {
  const colors = useJourneyColors();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.container}>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <View style={styles.column}>
              <View style={styles.hero}>
                <View style={[styles.mark, { backgroundColor: colors.accent }]}>
                  <ThemedText style={[styles.markGlyph, { color: colors.onAccent }]}>N</ThemedText>
                </View>
                <ThemedText type="title" style={styles.brand}>
                  {APP_NAME}
                </ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.tagline}>
                  Sign in to start your career path
                </ThemedText>
              </View>
              <AuthCard />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.six,
  },
  column: {
    width: '100%',
    maxWidth: 400,
    gap: 28,
  },
  hero: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  mark: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  markGlyph: {
    fontFamily: Fonts.serif,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: 700,
  },
  brand: {
    fontFamily: Fonts.serif,
    fontSize: 32,
    lineHeight: 38,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
});
