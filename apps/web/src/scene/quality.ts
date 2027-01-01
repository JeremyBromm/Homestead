/** How hard the 3D view works. Kept on the device: it suits the phone, not the game. */
export type Quality = 'standard' | 'low';

const KEY = 'homestead-3d-quality';

export const QUALITY = {
  standard: { name: 'Standard', dpr: [1, 2] as [number, number], antialias: true, windows: true },
  // One pixel for each screen point, no edge smoothing, and no windows to draw.
  low: { name: 'Low', dpr: 1, antialias: false, windows: false },
};

export function loadQuality(): Quality {
  try {
    return localStorage.getItem(KEY) === 'low' ? 'low' : 'standard';
  } catch {
    // Storage can be blocked. The choice then lasts only until the app closes.
    return 'standard';
  }
}

export function saveQuality(quality: Quality): void {
  try {
    localStorage.setItem(KEY, quality);
  } catch {
    // Nowhere to keep it.
  }
}
