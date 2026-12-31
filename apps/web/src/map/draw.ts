/** Top-down drawings in feet, after the prototype's SVG sprites. */
import { createRng, type BuildingTemplate } from '@homestead/sim';

type Fill = string | number | { color: string | number; alpha?: number };
interface Stroke {
  color: string | number;
  width: number;
  alpha?: number;
}

/** The part of Pixi's Graphics these drawings use, so they can also be written out as SVG. */
export interface Pen {
  clear(): unknown;
  rect(x: number, y: number, w: number, h: number): Pen;
  circle(x: number, y: number, r: number): Pen;
  ellipse(x: number, y: number, rx: number, ry: number): Pen;
  moveTo(x: number, y: number): Pen;
  lineTo(x: number, y: number): Pen;
  fill(style: Fill): Pen;
  stroke(style: Stroke): Pen;
}

export const PALETTES = {
  light: { grass: '#77b24f', tuft: '#6aa746', field: '#86bd5c', outside: '#5a8f3c' },
  dark: { grass: '#2f5a2a', tuft: '#28502a', field: '#366532', outside: '#213f22' },
};
export type Palette = (typeof PALETTES)['light'];

const shade = (hex: string, factor = 0.72) => {
  const n = parseInt(hex.slice(1), 16);
  const channel = (s: number) => Math.round(((n >> s) & 255) * factor);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
};

function tree(g: Pen, x: number, y: number, r: number) {
  g.circle(x + r * 0.3, y + r * 0.35, r).fill({ color: '#000', alpha: 0.22 });
  g.circle(x, y, r).fill('#2f6b2c');
  g.circle(x - r * 0.3, y - r * 0.3, r * 0.55).fill('#4f9440');
}

function dashedLine(g: Pen, x0: number, y0: number, x1: number, y1: number, dash: number) {
  const length = Math.hypot(x1 - x0, y1 - y0);
  for (let at = 0; at < length; at += dash * 1.6) {
    const end = Math.min(at + dash, length);
    g.moveTo(x0 + ((x1 - x0) * at) / length, y0 + ((y1 - y0) * at) / length);
    g.lineTo(x0 + ((x1 - x0) * end) / length, y0 + ((y1 - y0) * end) / length);
  }
}

function dashedRect(g: Pen, w: number, h: number, dash: number, color: string, width: number) {
  dashedLine(g, 0, 0, w, 0, dash);
  dashedLine(g, w, 0, w, h, dash);
  dashedLine(g, w, h, 0, h, dash);
  dashedLine(g, 0, h, 0, 0, dash);
  g.stroke({ color, width });
}

function gable(g: Pen, w: number, h: number, roof: string, dim = 0.72, shadow = 3) {
  g.rect(shadow, shadow, w, h).fill({ color: '#000', alpha: 0.25 });
  g.rect(0, 0, w, h / 2).fill(roof);
  g.rect(0, h / 2, w, h / 2).fill(shade(roof, dim));
  g.moveTo(0, h / 2)
    .lineTo(w, h / 2)
    .stroke({ color: '#fff', alpha: 0.35, width: Math.max(0.6, h / 40) });
  g.rect(0, 0, w, h).stroke({ color: '#000', alpha: 0.35, width: 0.8 });
}

export function drawBuilding(g: Pen, t: BuildingTemplate, palette: Palette) {
  const { w, h } = t.footprint;
  const roof = t.design?.roofColor;
  g.clear();
  switch (t.kind) {
    case 'house':
    case 'cabin': {
      gable(g, w, h, roof ?? (t.kind === 'cabin' ? '#8b6a43' : '#9a4a35'));
      const chimney = Math.max(2, w * 0.06);
      g.rect(w * 0.7, h * 0.12, chimney, chimney).fill('#6d4c41');
      if (t.kind === 'house') g.rect(w * 0.15, h, w * 0.7, h * 0.18).fill('#c9b08a');
      break;
    }
    case 'barn': {
      const color = roof ?? '#b23a2e';
      gable(g, w, h, color);
      g.rect(w / 2 - 3, h / 2 - 3, 6, 6).fill('#eee');
      break;
    }
    case 'shop':
      gable(g, w, h, roof ?? '#8d969c', 0.82);
      for (let x = 2; x < w; x += 2.5) g.moveTo(x, 0).lineTo(x, h);
      g.stroke({ color: '#fff', alpha: 0.18, width: 0.5 });
      break;
    case 'green':
      g.rect(2, 2, w, h).fill({ color: '#000', alpha: 0.15 });
      g.rect(0, 0, w, h).fill('#dff1f7').stroke({ color: '#fff', width: 1 });
      for (let y = 3; y < h - 2; y += 4) {
        g.rect(3, y, w - 6, 2).fill({ color: '#7fbf5f', alpha: 0.7 });
      }
      for (let x = 4; x < w; x += 4) g.moveTo(x, 0).lineTo(x, h);
      g.stroke({ color: '#fff', width: 0.6 });
      break;
    case 'garden':
      g.rect(0, 0, w, h).fill('#8d6e4a').stroke({ color: '#6b4f2e', width: 1 });
      for (let y = 2; y < h - 2; y += 5) {
        g.rect(2, y, w - 4, 3).fill('#5a3d24');
        for (let x = 4; x < w - 3; x += 3) g.circle(x, y + 1.5, 1.3).fill('#6cc04a');
      }
      break;
    case 'orchard':
      g.rect(0, 0, w, h).fill({ color: palette.field, alpha: 0.7 });
      for (let y = 8; y < h; y += 15) for (let x = 8; x < w; x += 15) tree(g, x, y, 5);
      break;
    case 'coop': {
      g.rect(0, 0, w, h).fill('#cdb98a');
      dashedRect(g, w, h, 2, '#7a6038', 0.8);
      gable(g, w * 0.4, h * 0.6, '#7a5230', 0.76, 1);
      const rng = createRng(7);
      for (let i = 0; i < 9; i++) {
        g.circle(w * 0.5 + rng.next() * w * 0.45, 2 + rng.next() * (h - 4), 0.9).fill('#fff');
      }
      break;
    }
    case 'bees':
      for (let i = 0; i < 4; i++) {
        g.rect(1 + i * 3.8, 3, 3, 4)
          .fill('#f2d16b')
          .stroke({ color: '#a07c1c', width: 0.4 });
      }
      dashedRect(g, w, h, 1, '#ffffff', 0.4);
      break;
    case 'cattle':
      g.rect(0, 0, w, h).fill(palette.field);
      dashedRect(g, w, h, 6, '#7a5a35', 2);
      g.rect(10, 10, 20, 6).fill('#8fc7e0');
      (
        [
          [80, 70, '#2d2d2d'],
          [120, 110, '#5a3a28'],
        ] as const
      ).forEach(([x, y, hide]) => {
        g.ellipse(x + 1, y + 1, 7, 3.6).fill({ color: '#000', alpha: 0.25 });
        g.ellipse(x, y, 7, 3.6).fill(hide);
        g.circle(x + 7, y, 2).fill(hide);
        g.circle(x - 2, y - 1, 1.6).fill('#eee');
      });
      break;
    case 'pond':
      g.ellipse(w / 2, h / 2, w / 2, h / 2).fill('#4f8fb0');
      g.ellipse(w / 2, h / 2, w / 2 - 4, h / 2 - 4).fill('#6fb3d6');
      g.ellipse(w * 0.4, h * 0.38, w * 0.15, h * 0.08).fill({ color: '#a6d8ef', alpha: 0.7 });
      break;
    case 'well':
      g.circle(5.6, 5.6, 5).fill({ color: '#000', alpha: 0.25 });
      g.circle(5, 5, 5).fill('#9e9e9e');
      g.circle(5, 5, 3).fill('#264653');
      g.rect(0, 4, 10, 2).fill('#7a5230');
      break;
    case 'solar':
      g.rect(0, 0, w, h).fill('#c8c8c8');
      for (let y = 1; y < h; y += 6.5) {
        g.rect(1, y, w - 2, 5)
          .fill('#1f3c66')
          .stroke({ color: '#9bb3d6', width: 0.3 });
      }
      break;
  }
}

/** Grass, and trees beyond the fence line. */
export function drawGround(g: Pen, side: number, palette: Palette) {
  g.clear();
  g.rect(-side * 3, -side * 3, side * 7, side * 7).fill(palette.outside);
  const rng = createRng(11);
  for (let i = 0; i < 70; i++) {
    const x = -side * 0.6 + rng.next() * side * 2.2;
    const y = -side * 0.6 + rng.next() * side * 2.2;
    const r = 6 + rng.next() * 6;
    if (!(x > -12 && x < side + 12 && y > -12 && y < side + 12)) tree(g, x, y, r);
  }
  g.rect(0, 0, side, side).fill(palette.grass);
  for (let y = 0; y + 24 <= side; y += 24) {
    for (let x = 0; x + 24 <= side; x += 24) {
      g.moveTo(x + 4, y + 8)
        .lineTo(x + 5, y + 5)
        .lineTo(x + 6, y + 8);
      g.moveTo(x + 15, y + 19)
        .lineTo(x + 16, y + 16)
        .lineTo(x + 17, y + 19);
    }
  }
  g.stroke({ color: palette.tuft, width: 1 });
}

/** The grid, fence line, corners and scale bar, drawn over any photo. */
export function drawSurvey(g: Pen, side: number) {
  g.clear();
  for (let at = 50; at < side; at += 50)
    g.moveTo(at, 0).lineTo(at, side).moveTo(0, at).lineTo(side, at);
  g.stroke({ color: '#fff', alpha: 0.12, width: 1 });
  dashedRect(g, side, side, 10, '#ffffff', 2);
  for (const [x, y] of [
    [0, 0],
    [side, 0],
    [0, side],
    [side, side],
  ] as const) {
    g.circle(x, y, 3).fill('#f2b632').stroke({ color: '#fff', width: 1 });
  }
  g.rect(10, side + 18, 100, 5).fill('#fff');
  g.rect(10, side + 18, 50, 5).fill('#1f3326');
}

export function drawOutline(g: Pen, w: number, h: number) {
  dashedRect(g, w, h, 5, '#f2b632', 2);
}
