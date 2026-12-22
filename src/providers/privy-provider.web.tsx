import { PrivyProvider } from '@privy-io/react-auth';
import type { ReactNode } from 'react';

import { env } from '@/lib/env';

export function PlatformPrivyProvider({ children }: { children: ReactNode }) {
  return (
    <PrivyProvider
      appId={env.privyAppId}
      // No clientId on web: ours is a phone client (it only allows app identifiers), and Privy
      // rejects it from a browser with "invalid native app ID". The browser is checked against
      // the app's Allowed origins instead.
      config={{
        loginMethods: ['email', 'sms', 'google', 'twitter'],
        intl: {
          defaultCountry: 'US',
        },
      }}>
      {children}
    </PrivyProvider>
  );
}
