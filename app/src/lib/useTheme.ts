import { useState } from 'react';
import { useMedia } from '../components/useMedia';
import { applyTheme, getTheme, type Theme } from './theme';

/** The current theme and a switch between light and dark, shared by the site header and the workspace sidebar. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(getTheme);
  const systemDark = useMedia('(prefers-color-scheme: dark)');
  const dark = theme === 'dark' || (theme === 'system' && systemDark);
  function toggle() {
    const next: Theme = dark ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
  }
  return { dark, toggle };
}
