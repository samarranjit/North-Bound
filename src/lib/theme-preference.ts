import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Appearance, Platform } from 'react-native';

export type ThemePreference = 'light' | 'dark';

const STORAGE_KEY = 'north-bound-theme';

/** The app is light until the student switches it. The device's own setting is ignored. */
let current: ThemePreference = 'light';
const listeners = new Set<() => void>();

function publish(next: ThemePreference) {
  if (next === current) {
    return;
  }

  current = next;
  // Keeps native system pieces (keyboard, alerts, status bar) in step. Web has no such API.
  if (Platform.OS !== 'web') {
    Appearance.setColorScheme(next);
  }
  listeners.forEach((listener) => listener());
}

function isPreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark';
}

/** Reads the saved choice. Call once when the app starts. Failures leave the light default. */
export async function loadThemePreference() {
  try {
    const saved =
      Platform.OS === 'web'
        ? window.localStorage.getItem(STORAGE_KEY)
        : await SecureStore.getItemAsync(STORAGE_KEY);
    if (isPreference(saved)) {
      publish(saved);
    } else if (Platform.OS !== 'web') {
      Appearance.setColorScheme('light');
    }
  } catch {
    // Storage can be blocked (private browsing). Stay on the default.
  }
}

export function setThemePreference(next: ThemePreference) {
  publish(next);
  try {
    if (Platform.OS === 'web') {
      window.localStorage.setItem(STORAGE_KEY, next);
    } else {
      void SecureStore.setItemAsync(STORAGE_KEY, next);
    }
  } catch {
    // The choice still applies for this visit.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useThemePreference(): ThemePreference {
  // The server render and the first client render are both light, so there is no mismatch.
  return useSyncExternalStore(subscribe, () => current, () => 'light');
}
