import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
const current = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

/** The theme set by public/nexus-theme.js, for code that needs real colour values (Monaco, three.js). */
export function useTheme(): Theme {
  const [theme, setTheme] = useState(current);
  useEffect(() => {
    const update = () => setTheme(current());
    document.addEventListener('nx-theme', update);
    return () => document.removeEventListener('nx-theme', update);
  }, []);
  return theme;
}
