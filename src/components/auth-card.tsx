import { useQuery } from 'convex/react';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppTextField } from '@/components/ui/app-text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { profileSummaryBits } from '@/constants/onboarding';
import { Spacing } from '@/constants/theme';
import { useAppAuth } from '@/hooks/use-app-auth';
import { useJourneyColors } from '@/hooks/use-journey-colors';
import { useLoginWithEmail } from '@/hooks/use-login-with-email';
import { usePhoneLogin } from '@/hooks/use-phone-login';
import { useSocialLogin } from '@/hooks/use-social-login';
import type { SocialProvider } from '@/hooks/use-social-login.types';
import { useTheme } from '@/hooks/use-theme';
import { isConvexConfigured, isPrivyConfigured } from '@/lib/env';
import { api } from '@convex/_generated/api';

export function AuthCard() {
  if (!isPrivyConfigured) {
    return <SetupCard />;
  }

  return <ConfiguredAuthCard />;
}

function SetupCard() {
  const convexStatus = useQuery(api.status.ping, isConvexConfigured ? {} : 'skip');

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">Connect Privy to enable login</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Add EXPO_PUBLIC_PRIVY_APP_ID and EXPO_PUBLIC_PRIVY_CLIENT_ID to .env.local, then run npx
        convex env set PRIVY_APP_ID with the same app ID.
      </ThemedText>
      <ThemedText type="code" themeColor="textSecondary">
        Convex {convexStatus?.ok ? 'connected' : isConvexConfigured ? 'waiting' : 'not configured'}
      </ThemedText>
    </ThemedView>
  );
}

function ConfiguredAuthCard() {
  const { ready, isAuthenticated, displayName, logout } = useAppAuth();
  const convexUser = useQuery(api.users.current, isAuthenticated ? {} : 'skip');

  if (!ready) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="small" themeColor="textSecondary">
          Restoring session…
        </ThemedText>
      </ThemedView>
    );
  }

  if (!isAuthenticated) {
    return <LoginForm />;
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">{displayName ?? 'Signed in'}</ThemedText>
      {convexUser ? <OnboardingSummary user={convexUser} /> : null}
      <AppButton label="Sign out" variant="secondary" onPress={() => void logout()} />
    </ThemedView>
  );
}

function OnboardingSummary({
  user,
}: {
  user: Parameters<typeof profileSummaryBits>[0];
}) {
  const summary = profileSummaryBits(user);

  if (summary.length === 0) {
    return null;
  }

  return (
    <ThemedText type="small" themeColor="textSecondary">
      {summary.join(' · ')}
    </ThemedText>
  );
}

function LoginForm() {
  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailLogin = useLoginWithEmail();
  const phoneLogin = usePhoneLogin();
  const socialLogin = useSocialLogin();
  const identifier = method === 'email' ? email : phone;
  const theme = useTheme();
  const colors = useJourneyColors();

  const run = (action: () => Promise<unknown>) => {
    setError(null);
    void (async () => {
      try {
        setBusy(true);
        await action();
      } catch (loginError) {
        setError(loginError instanceof Error ? loginError.message : 'Login failed');
      } finally {
        setBusy(false);
      }
    })();
  };

  const loginWithSocial = (provider: SocialProvider) => {
    run(() => socialLogin.loginWithProvider(provider));
  };

  const switchMethod = (next: 'email' | 'phone') => {
    setMethod(next);
    setCode('');
    setCodeSent(false);
    setError(null);
  };
  const submitDisabled = busy || identifier.length === 0 || (codeSent && code.length === 0);

  return (
    <View style={styles.form}>
      <View style={[styles.segment, { backgroundColor: theme.backgroundElement }]}>
        <MethodTab label="Email" selected={method === 'email'} onPress={() => switchMethod('email')} />
        <MethodTab label="Phone" selected={method === 'phone'} onPress={() => switchMethod('phone')} />
      </View>

      <AppTextField
        autoCapitalize="none"
        autoComplete={method === 'email' ? 'email' : 'tel'}
        keyboardType={method === 'email' ? 'email-address' : 'phone-pad'}
        onChangeText={method === 'email' ? setEmail : setPhone}
        placeholder={method === 'email' ? 'you@example.com' : '+1 555 555 0100'}
        value={identifier}
      />
      {codeSent ? (
        <AppTextField
          autoComplete="one-time-code"
          keyboardType="number-pad"
          onChangeText={setCode}
          placeholder="6-digit code"
          value={code}
        />
      ) : null}
      {error ? (
        <ThemedText type="small" themeColor="textSecondary">
          {error}
        </ThemedText>
      ) : null}

      <AppButton
        disabled={submitDisabled}
        label={codeSent ? (busy ? 'Signing in…' : 'Verify') : busy ? 'Sending…' : 'Send code'}
        onPress={() => {
          run(async () => {
            if (!codeSent) {
              if (method === 'email') {
                await emailLogin.sendCode({ email });
              } else {
                await phoneLogin.sendCode(phone);
              }
              setCodeSent(true);
              return;
            }

            if (method === 'email') {
              await emailLogin.loginWithCode({ code, email } as { code: string; email: string });
              return;
            }

            await phoneLogin.loginWithCode(code, phone);
          });
        }}
      />

      <View style={styles.dividerRow}>
        <View style={[styles.dividerLine, { backgroundColor: colors.track }]} />
        <ThemedText type="small" themeColor="textSecondary">
          or continue with
        </ThemedText>
        <View style={[styles.dividerLine, { backgroundColor: colors.track }]} />
      </View>

      <View style={styles.socialRow}>
        <View style={styles.socialBtn}>
          <AppButton
            disabled={busy || socialLogin.busy}
            label="Google"
            variant="secondary"
            onPress={() => loginWithSocial('google')}
          />
        </View>
        <View style={styles.socialBtn}>
          <AppButton
            disabled={busy || socialLogin.busy}
            label="Twitter"
            variant="secondary"
            onPress={() => loginWithSocial('twitter')}
          />
        </View>
      </View>
    </View>
  );
}

function MethodTab({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const colors = useJourneyColors();

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.methodPress, pressed && styles.pressed]}>
      <View
        style={[
          styles.methodTab,
          selected && { backgroundColor: theme.background, borderWidth: 1, borderColor: colors.track },
        ]}>
        <ThemedText type="smallBold" themeColor={selected ? 'text' : 'textSecondary'}>
          {label}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Used by the setup and signed-in cards.
  card: {
    alignSelf: 'stretch',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.four,
  },
  form: {
    alignSelf: 'stretch',
    gap: 14,
  },
  segment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
  },
  methodPress: {
    flex: 1,
  },
  methodTab: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  socialRow: {
    flexDirection: 'row',
    gap: 12,
  },
  socialBtn: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});
