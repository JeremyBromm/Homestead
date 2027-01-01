/** How the 3D view is lit at a time of day. For looks only: the game has no clock. */

export const FIRST_HOUR = 6;
export const LAST_HOUR = 20;
export const DEFAULT_HOUR = 14;

/** Blends two `#rrggbb` colours. `amount` is how much of the second. */
export function mix(from: string, to: string, amount: number): string {
  const part = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  return `#${[1, 3, 5]
    .map((at) => Math.round(part(from, at) + (part(to, at) - part(from, at)) * amount))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`;
}

export function daylight(hour: number) {
  // The sun rises in the east at 6, is due south at noon and sets in the west at 18.
  const angle = ((hour - 6) / 12) * Math.PI;
  const height = Math.sin(angle);
  // 1 with the sun on the horizon or below it, 0 once it is well up.
  const low = 1 - Math.min(1, Math.max(0, height) / 0.7);
  // How far past sunset it is, up to 1 at the last hour.
  const dusk = Math.min(1, Math.max(0, hour - 18) / 2);
  return {
    // East is +x and south is +z. Kept a little above the ground after sunset.
    sun: [Math.cos(angle) * 2, Math.max(0.25, height) * 2, 1] as [number, number, number],
    sunColor: mix('#ffffff', '#ff9a4a', low),
    sunlight: 1.5 * (1 - 0.6 * dusk),
    ambientColor: mix('#ffffff', '#8fa2d8', dusk),
    ambient: 2 - 0.5 * low - 0.6 * dusk,
    sky: mix('#f29a62', '#1c2446', dusk),
    skyAmount: 0.75 * low,
  };
}

/** Such as "6:30 pm". */
export function clockText(hour: number): string {
  const whole = Math.floor(hour);
  const minutes = String(Math.round((hour - whole) * 60)).padStart(2, '0');
  return `${whole % 12 || 12}:${minutes} ${whole < 12 ? 'am' : 'pm'}`;
}
