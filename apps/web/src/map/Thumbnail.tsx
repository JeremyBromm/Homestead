/** A building drawn as SVG, from the same code that draws it on the map. */
import type { BuildingTemplate } from '@homestead/sim';
import { PALETTES } from '../scene/colors';
import { drawBuilding, type Pen } from './draw';

interface Shape {
  d: string;
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  strokeWidth?: number;
  strokeOpacity?: number;
}

const color = (c: string | number) =>
  typeof c === 'number' ? `#${c.toString(16).padStart(6, '0')}` : c;

export function svgShapes(template: BuildingTemplate): Shape[] {
  const shapes: Shape[] = [];
  let path = '';
  // The shape just painted, so a stroke straight after a fill outlines the same path.
  let painted: Shape | null = null;
  const add = (d: string) => {
    if (painted) path = '';
    painted = null;
    path += d;
    return pen;
  };
  const current = () => {
    if (!painted) shapes.push((painted = { d: path }));
    return painted;
  };
  const oval = (x: number, y: number, rx: number, ry: number) =>
    add(`M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`);

  const pen: Pen = {
    clear: () => (shapes.length = 0),
    rect: (x, y, w, h) => add(`M${x} ${y}h${w}v${h}h${-w}Z`),
    circle: (x, y, r) => oval(x, y, r, r),
    ellipse: oval,
    moveTo: (x, y) => add(`M${x} ${y}`),
    lineTo: (x, y) => add(`L${x} ${y}`),
    fill(style) {
      const s = typeof style === 'object' ? style : { color: style };
      Object.assign(current(), { fill: color(s.color), fillOpacity: s.alpha });
      return pen;
    },
    stroke(s) {
      Object.assign(current(), {
        stroke: color(s.color),
        strokeWidth: s.width,
        strokeOpacity: s.alpha,
      });
      return pen;
    },
  };
  drawBuilding(pen, template, PALETTES.light.summer);
  return shapes;
}

export function Thumbnail({ template }: { template: BuildingTemplate }) {
  const { w, h } = template.footprint;
  return (
    <svg className="thumb" viewBox={`-6 -6 ${w + 12} ${h + 12}`} aria-hidden="true">
      {svgShapes(template).map(({ d, fill = 'none', ...paint }, i) => (
        <path key={i} d={d} fill={fill} {...paint} />
      ))}
    </svg>
  );
}
