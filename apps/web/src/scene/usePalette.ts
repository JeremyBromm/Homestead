import { useEffect, useState } from 'react';
import { PALETTES, seasonOf, type Palette } from './colors';

/** The colours for a game month, to match the device's light or dark setting. */
export function usePalette(month: number): Palette {
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const change = () => setDark(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return PALETTES[dark ? 'dark' : 'light'][seasonOf(month)];
}
