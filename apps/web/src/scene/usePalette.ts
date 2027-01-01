import { useEffect, useState } from 'react';
import { PALETTES, type Palette } from './colors';

/** The ground colours that match the device's light or dark setting. */
export function usePalette(): Palette {
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const change = () => setDark(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return dark ? PALETTES.dark : PALETTES.light;
}
