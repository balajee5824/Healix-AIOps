import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type Theme = 'dark' | 'light';

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme, userKey?: string) => void;
  toggleTheme: () => void;
  syncThemeForUser: (userKey: string | null | undefined, remoteTheme?: Theme | null) => void;
  isLight: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const DEFAULT_THEME_KEY = 'healix_theme_mode';

function userStorageKey(userKey?: string | null): string {
  return userKey ? `healix_theme_mode_${userKey}` : DEFAULT_THEME_KEY;
}

function readStoredTheme(userKey?: string | null): Theme {
  try {
    if (userKey) {
      const perUser = localStorage.getItem(userStorageKey(userKey));
      if (perUser === 'light' || perUser === 'dark') return perUser;
    }
    const fallback = localStorage.getItem(DEFAULT_THEME_KEY);
    if (fallback === 'light' || fallback === 'dark') return fallback;
  } catch {
    // ignore storage read errors
  }
  return 'dark';
}

function applyThemeToDom(next: Theme): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', next);
  if (next === 'light') {
    root.classList.add('light');
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  } else {
    root.classList.add('dark');
    root.classList.remove('light');
    root.style.colorScheme = 'dark';
  }
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeUserKey, setActiveUserKey] = useState<string | null>(null);
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme());

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  const setTheme = useCallback(
    (next: Theme, userKey?: string) => {
      const targetKey = userKey ?? activeUserKey;
      setThemeState(next);
      applyThemeToDom(next);
      try {
        localStorage.setItem(DEFAULT_THEME_KEY, next);
        if (targetKey) {
          localStorage.setItem(userStorageKey(targetKey), next);
        }
      } catch {
        // ignore storage write errors
      }
    },
    [activeUserKey]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  const syncThemeForUser = useCallback(
    (userKey: string | null | undefined, remoteTheme?: Theme | null) => {
      const normalizedKey = userKey || null;
      setActiveUserKey(normalizedKey);
      if (remoteTheme === 'light' || remoteTheme === 'dark') {
        setThemeState(remoteTheme);
        applyThemeToDom(remoteTheme);
        try {
          localStorage.setItem(DEFAULT_THEME_KEY, remoteTheme);
          if (normalizedKey) {
            localStorage.setItem(userStorageKey(normalizedKey), remoteTheme);
          }
        } catch {
          // ignore
        }
        return;
      }
      const stored = readStoredTheme(normalizedKey);
      setThemeState(stored);
      applyThemeToDom(stored);
    },
    []
  );

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        syncThemeForUser,
        isLight: theme === 'light',
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextType {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
