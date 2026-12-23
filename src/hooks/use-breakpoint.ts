import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

import {
  DesktopBreakpoint,
  SideRailWidth,
  TabletBreakpoint,
  WideContentWidth,
} from '@/constants/theme';

/**
 * Screen size classes for the web app. Phones and narrow browsers are 'phone'; iPad-sized windows
 * are 'tablet' (two panes); laptops and monitors are 'desktop'. Native builds are always 'phone'.
 */
export type LayoutMode = 'phone' | 'tablet' | 'desktop';

export function useBreakpoint() {
  const { width } = useWindowDimensions();
  const [hasHydrated, setHasHydrated] = useState(Platform.OS !== 'web');

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  const mode: LayoutMode =
    Platform.OS !== 'web' || !hasHydrated
      ? 'phone'
      : width >= DesktopBreakpoint
        ? 'desktop'
        : width >= TabletBreakpoint
          ? 'tablet'
          : 'phone';

  const isWide = mode !== 'phone';
  const isDesktopWeb = mode === 'desktop';
  const isMobileWeb = Platform.OS === 'web' && !isWide;
  const railWidth = mode === 'desktop' ? SideRailWidth.desktop : mode === 'tablet' ? SideRailWidth.tablet : 0;
  // Space left for pages once the side rail is taken out, capped for big monitors.
  const contentWidth = Math.min(width - railWidth, WideContentWidth);

  return { width, mode, isWide, isDesktopWeb, isMobileWeb, railWidth, contentWidth };
}

export function useSurfaceLabel() {
  const { mode } = useBreakpoint();

  if (Platform.OS === 'ios') {
    return 'iOS';
  }

  if (Platform.OS === 'android') {
    return 'Android';
  }

  return mode === 'phone' ? 'Mobile web' : 'Desktop web';
}
