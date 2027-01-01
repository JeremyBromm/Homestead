/** Colours the 2D map and the 3D view share. */
import type { BuildingTemplate } from '@homestead/sim';

export const PALETTES = {
  light: { grass: '#77b24f', tuft: '#6aa746', field: '#86bd5c', outside: '#5a8f3c' },
  dark: { grass: '#2f5a2a', tuft: '#28502a', field: '#366532', outside: '#213f22' },
};
export type Palette = (typeof PALETTES)['light'];

/** The frame round the selected item in 3D. */
export const SELECTED = '#fff3a0';

/** Details that both views draw. */
export const TRIM = { porch: '#c9b08a', chimney: '#6d4c41', cupola: '#eeeeee' };

/** Colours of the things on the land. */
export const LAND = {
  trunk: '#6b4a2e',
  leaves: '#2f6b2c',
  leavesLit: '#4f9440',
  soil: '#8d6e4a',
  soilEdge: '#6b4f2e',
  bed: '#5a3d24',
  crop: '#6cc04a',
  glass: '#dff1f7',
  glasshouseCrop: '#7fbf5f',
  coopYard: '#cdb98a',
  coopFence: '#7a6038',
  coopRoof: '#7a5230',
  hen: '#ffffff',
  hive: '#f2d16b',
  hiveEdge: '#a07c1c',
  pastureFence: '#7a5a35',
  trough: '#8fc7e0',
  cattlePatch: '#eeeeee',
  pondEdge: '#4f8fb0',
  water: '#6fb3d6',
  ripple: '#a6d8ef',
  stone: '#9e9e9e',
  wellWater: '#264653',
  timber: '#7a5230',
  panelBase: '#c8c8c8',
  panel: '#1f3c66',
  panelEdge: '#9bb3d6',
};

const ROOFS = { house: '#9a4a35', cabin: '#8b6a43', barn: '#b23a2e', shop: '#8d969c' };

/** The roof of a building that has one: the designer's choice, or the usual for its kind. */
export const roofColor = (kind: keyof typeof ROOFS, design?: BuildingTemplate['design']): string =>
  design?.roofColor ?? ROOFS[kind];
