import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'ui.theme';

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** The user's pick if they made one, otherwise the phone's setting. */
function initialTheme(): Theme {
  const saved = localStorage.getItem(KEY);
  return saved === 'light' || saved === 'dark' ? saved : systemTheme();
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  // Status bar icons: light icons on a dark app, dark icons on a light app.
  if (Capacitor.isNativePlatform()) {
    SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => apply(theme), [theme]);

  // Until the user picks, keep following the phone when it switches light/dark.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if (!localStorage.getItem(KEY)) setTheme(systemTheme()); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(KEY, next);
    setTheme(next);
  };
  return { theme, toggle };
}
