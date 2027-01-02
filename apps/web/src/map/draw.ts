/** Top-down drawings in feet, after the prototype's SVG sprites. */
import { RULES, type BuildingTemplate } from '@homestead/sim';
import { LAND, TRIM, roofColor, type Palette } from '../scene/colors';
import {
  CATTLE,
  HIVES,
  ORCHARD_TREE_RADIUS,
  TROUGH,
  gardenPlants,
  gardenRows,
  greenhouseBeds,
  hens,
  orchardTrees,
  solarRows,
  surroundingTrees,
} from '../scene/layout';
import { hasPorch } from '../scene/model';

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

const shade = (hex: string, factor = 0.72) => {
  const n = parseInt(hex.slice(1), 16);
  const channel = (s: number) => Math.round(((n >> s) & 255) * factor);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
};

function tree(g: Pen, x: number, y: number, r: number, palette: Palette) {
  g.circle(x + r * 0.3, y + r * 0.35, r).fill({ color: '#000', alpha: 0.22 });
  g.circle(x, y, r).fill(palette.leaves);
  g.circle(x - r * 0.3, y - r * 0.3, r * 0.55).fill(palette.leavesLit);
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

/** Four slopes meeting at a ridge along the longer side. */
function hip(g: Pen, w: number, h: number, roof: string) {
  const r = Math.min(w, h) / 2;
  const line = Math.max(0.6, h / 40);
  g.rect(3, 3, w, h).fill({ color: '#000', alpha: 0.25 });
  g.rect(0, 0, w, h).fill(roof);
  // The south and east slopes are in shade.
  g.moveTo(0, h)
    .lineTo(w, h)
    .lineTo(w - r, h - r)
    .lineTo(r, h - r)
    .fill(shade(roof));
  g.moveTo(w, 0)
    .lineTo(w, h)
    .lineTo(w - r, h - r)
    .lineTo(w - r, r)
    .fill(shade(roof, 0.86));
  g.moveTo(0, 0)
    .lineTo(r, r)
    .lineTo(w - r, h - r)
    .lineTo(w, h)
    .moveTo(w, 0)
    .lineTo(w - r, r)
    .moveTo(0, h)
    .lineTo(r, h - r)
    .stroke({ color: '#fff', alpha: 0.35, width: line });
  g.rect(0, 0, w, h).stroke({ color: '#000', alpha: 0.35, width: 0.8 });
}

function flat(g: Pen, w: number, h: number, roof: string) {
  g.rect(3, 3, w, h).fill({ color: '#000', alpha: 0.25 });
  g.rect(0, 0, w, h).fill(roof).stroke({ color: '#000', alpha: 0.35, width: 0.8 });
  g.rect(2, 2, w - 4, h - 4).stroke({ color: '#fff', alpha: 0.35, width: 1 });
}

/** The roof of a building in the designer's styles, with its walls showing at the edge. */
function roofed(g: Pen, t: BuildingTemplate, roof: string, dim?: number) {
  const { w, h } = t.footprint;
  const style = t.design?.roofStyle;
  if (style === 'hip') hip(g, w, h, roof);
  else if (style === 'flat') flat(g, w, h, roof);
  else gable(g, w, h, roof, dim);
  if (t.design?.siding) {
    g.rect(-1, -1, w + 2, h + 2).stroke({ color: t.design.siding, width: 2 });
  }
}

export function drawBuilding(g: Pen, t: BuildingTemplate, palette: Palette) {
  const { w, h } = t.footprint;
  g.clear();
  switch (t.kind) {
    case 'house':
    case 'cabin': {
      roofed(g, t, roofColor(t.kind, t.design));
      const chimney = Math.max(2, w * 0.06);
      g.rect(w * 0.7, h * 0.12, chimney, chimney).fill(TRIM.chimney);
      if (hasPorch(t)) {
        const { widthShare, depthShare } = RULES.design.porch;
        g.rect((w * (1 - widthShare)) / 2, h, w * widthShare, h * depthShare).fill(TRIM.porch);
      }
      break;
    }
    case 'barn':
      roofed(g, t, roofColor(t.kind, t.design));
      g.rect(w / 2 - 3, h / 2 - 3, 6, 6).fill(TRIM.cupola);
      break;
    case 'shop':
      roofed(g, t, roofColor(t.kind, t.design), 0.82);
      // The ribs of a metal roof.
      for (let x = 2; x < w; x += 2.5) g.moveTo(x, 0).lineTo(x, h);
      g.stroke({ color: '#fff', alpha: 0.18, width: 0.5 });
      break;
    case 'green':
      g.rect(2, 2, w, h).fill({ color: '#000', alpha: 0.15 });
      g.rect(0, 0, w, h).fill(LAND.glass).stroke({ color: '#fff', width: 1 });
      for (const y of greenhouseBeds(h)) {
        g.rect(3, y, w - 6, 2).fill({ color: LAND.glasshouseCrop, alpha: 0.7 });
      }
      for (let x = 4; x < w; x += 4) g.moveTo(x, 0).lineTo(x, h);
      g.stroke({ color: '#fff', width: 0.6 });
      break;
    case 'garden':
      g.rect(0, 0, w, h).fill(LAND.soil).stroke({ color: LAND.soilEdge, width: 1 });
      for (const y of gardenRows(h)) {
        g.rect(2, y, w - 4, 3).fill(LAND.bed);
        if (!palette.crops) continue;
        for (const x of gardenPlants(w)) g.circle(x, y + 1.5, 1.3).fill(LAND.crop);
      }
      break;
    case 'orchard':
      g.rect(0, 0, w, h).fill({ color: palette.field, alpha: 0.7 });
      for (const { x, y } of orchardTrees(w, h)) tree(g, x, y, ORCHARD_TREE_RADIUS, palette);
      break;
    case 'coop':
      g.rect(0, 0, w, h).fill(LAND.coopYard);
      dashedRect(g, w, h, 2, LAND.coopFence, 0.8);
      gable(g, w * 0.4, h * 0.6, LAND.coopRoof, 0.76, 1);
      for (const { x, y } of hens(w, h)) g.circle(x, y, 0.9).fill(LAND.hen);
      break;
    case 'bees':
      for (const x of HIVES) {
        g.rect(x, 3, 3, 4).fill(LAND.hive).stroke({ color: LAND.hiveEdge, width: 0.4 });
      }
      dashedRect(g, w, h, 1, '#ffffff', 0.4);
      break;
    case 'cattle':
      g.rect(0, 0, w, h).fill(palette.field);
      dashedRect(g, w, h, 6, LAND.pastureFence, 2);
      g.rect(TROUGH.x, TROUGH.y, TROUGH.w, TROUGH.h).fill(LAND.trough);
      for (const { x, y, hide } of CATTLE) {
        g.ellipse(x + 1, y + 1, 7, 3.6).fill({ color: '#000', alpha: 0.25 });
        g.ellipse(x, y, 7, 3.6).fill(hide);
        g.circle(x + 7, y, 2).fill(hide);
        g.circle(x - 2, y - 1, 1.6).fill(LAND.cattlePatch);
      }
      break;
    case 'pond':
      g.ellipse(w / 2, h / 2, w / 2, h / 2).fill(LAND.pondEdge);
      g.ellipse(w / 2, h / 2, w / 2 - 4, h / 2 - 4).fill(LAND.water);
      g.ellipse(w * 0.4, h * 0.38, w * 0.15, h * 0.08).fill({ color: LAND.ripple, alpha: 0.7 });
      break;
    case 'well':
      g.circle(5.6, 5.6, 5).fill({ color: '#000', alpha: 0.25 });
      g.circle(5, 5, 5).fill(LAND.stone);
      g.circle(5, 5, 3).fill(LAND.wellWater);
      g.rect(0, 4, 10, 2).fill(LAND.timber);
      break;
    case 'solar':
      g.rect(0, 0, w, h).fill(LAND.panelBase);
      for (const y of solarRows(h)) {
        g.rect(1, y, w - 2, 5)
          .fill(LAND.panel)
          .stroke({ color: LAND.panelEdge, width: 0.3 });
      }
      break;
  }
}

/** Grass, and trees beyond the fence line. */
export function drawGround(g: Pen, side: number, palette: Palette) {
  g.clear();
  g.rect(-side * 3, -side * 3, side * 7, side * 7).fill(palette.outside);
  for (const { x, y, r } of surroundingTrees(side)) tree(g, x, y, r, palette);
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
