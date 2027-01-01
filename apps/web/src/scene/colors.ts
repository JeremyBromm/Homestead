/** Colours the 2D map and the 3D view share. */
import type { BuildingTemplate } from '@homestead/sim';

export const PALETTES = {
  light: { grass: '#77b24f', tuft: '#6aa746', field: '#86bd5c', outside: '#5a8f3c' },
  dark: { grass: '#2f5a2a', tuft: '#28502a', field: '#366532', outside: '#213f22' },
};
export type Palette = (typeof PALETTES)['light'];

/** Details that both views draw. */
export const TRIM = { porch: '#c9b08a', chimney: '#6d4c41', cupola: '#eeeeee' };

const ROOFS = { house: '#9a4a35', cabin: '#8b6a43', barn: '#b23a2e', shop: '#8d969c' };

/** The roof of a building that has one: the designer's choice, or the usual for its kind. */
export const roofColor = (kind: keyof typeof ROOFS, design?: BuildingTemplate['design']): string =>
  design?.roofColor ?? ROOFS[kind];
