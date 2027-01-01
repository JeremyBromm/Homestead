/** Colours the 2D map and the 3D view share. */
import type { BuildingTemplate } from '@homestead/sim';

export type Season = 'spring' | 'summer' | 'fall' | 'winter';

/** The season of a game month. Month 0 is a January. */
export const seasonOf = (month: number): Season =>
  (['winter', 'spring', 'summer', 'fall'] as const)[Math.floor(((month + 1) % 12) / 3)]!;

/** What changes on the land with the season and the device's light or dark setting. */
export interface Palette {
  grass: string;
  tuft: string;
  field: string;
  outside: string;
  leaves: string;
  leavesLit: string;
  /** Whether there is anything growing in the garden beds. */
  crops: boolean;
}

// Winter grass stays fairly dark, so the white survey lines still show on it.
export const PALETTES: Record<'light' | 'dark', Record<Season, Palette>> = {
  light: {
    spring: {
      grass: '#83c254',
      tuft: '#72b548',
      field: '#94cc63',
      outside: '#639c40',
      leaves: '#4b8f35',
      leavesLit: '#86c25a',
      crops: true,
    },
    summer: {
      grass: '#77b24f',
      tuft: '#6aa746',
      field: '#86bd5c',
      outside: '#5a8f3c',
      leaves: '#2f6b2c',
      leavesLit: '#4f9440',
      crops: true,
    },
    fall: {
      grass: '#a3a14e',
      tuft: '#938f42',
      field: '#b2ab59',
      outside: '#7f7c39',
      leaves: '#b4561f',
      leavesLit: '#dc9a2c',
      crops: true,
    },
    winter: {
      grass: '#a9b8ad',
      tuft: '#97a79b',
      field: '#b7c4bb',
      outside: '#8b9a90',
      leaves: '#5f7268',
      leavesLit: '#dfe8e4',
      crops: false,
    },
  },
  dark: {
    spring: {
      grass: '#356630',
      tuft: '#2d5b2c',
      field: '#3d7238',
      outside: '#264825',
      leaves: '#3a6e2b',
      leavesLit: '#5d9242',
      crops: true,
    },
    summer: {
      grass: '#2f5a2a',
      tuft: '#28502a',
      field: '#366532',
      outside: '#213f22',
      leaves: '#2f6b2c',
      leavesLit: '#4f9440',
      crops: true,
    },
    fall: {
      grass: '#585628',
      tuft: '#4c4a22',
      field: '#63602e',
      outside: '#3e3c1d',
      leaves: '#8a4219',
      leavesLit: '#a87420',
      crops: true,
    },
    winter: {
      grass: '#56655c',
      tuft: '#4a5850',
      field: '#617067',
      outside: '#3c4841',
      leaves: '#43524a',
      leavesLit: '#9aaaa2',
      crops: false,
    },
  },
};

/** The frame round the selected item in 3D. */
export const SELECTED = '#fff3a0';

/** Details that both views draw. */
export const TRIM = { porch: '#c9b08a', chimney: '#6d4c41', cupola: '#eeeeee' };

/** Colours of the things on the land. */
export const LAND = {
  trunk: '#6b4a2e',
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
