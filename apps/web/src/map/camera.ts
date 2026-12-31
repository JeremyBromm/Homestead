/** Screen position = world position (feet) × scale + (x, y). */
export interface Camera {
  scale: number;
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The narrowest view, in feet. The widest is three plots across. */
const CLOSEST_FEET = 40;

export function clampScale(scale: number, side: number, view: Size): number {
  return Math.min(Math.max(scale, view.width / (side * 3)), view.width / CLOSEST_FEET);
}

/** Centres `box` in the view with a small margin. */
export function fitBox(box: Box, view: Size): Camera {
  const pad = Math.max(box.w, box.h) * 0.08;
  const scale = Math.min(view.width / (box.w + pad * 2), view.height / (box.h + pad * 2));
  return {
    scale,
    x: view.width / 2 - (box.x + box.w / 2) * scale,
    y: view.height / 2 - (box.y + box.h / 2) * scale,
  };
}

/** The area around what has been built, or the whole plot when it is empty. */
export function builtArea(items: Box[], side: number): Box {
  if (!items.length) return { x: 0, y: 0, w: side, h: side };
  const x0 = Math.min(...items.map((b) => b.x));
  const y0 = Math.min(...items.map((b) => b.y));
  const x1 = Math.max(...items.map((b) => b.x + b.w));
  const y1 = Math.max(...items.map((b) => b.y + b.h));
  // Never closer than 180 ft, so one small building doesn't fill the screen.
  const w = Math.max(x1 - x0, 180);
  const h = Math.max(y1 - y0, 180);
  return { x: (x0 + x1 - w) / 2, y: (y0 + y1 - h) / 2, w, h };
}

/** Zooms by `factor`, keeping the screen point `at` over the same spot on the ground. */
export function zoomAt(
  camera: Camera,
  factor: number,
  at: Point,
  side: number,
  view: Size,
): Camera {
  const scale = clampScale(camera.scale * factor, side, view);
  const k = scale / camera.scale;
  return { scale, x: at.x - (at.x - camera.x) * k, y: at.y - (at.y - camera.y) * k };
}

export const pan = (camera: Camera, dx: number, dy: number): Camera => ({
  ...camera,
  x: camera.x + dx,
  y: camera.y + dy,
});

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Point, b: Point) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));

/** Two fingers moving from `before` to `after`: zoom by their spread, follow their middle. */
export function pinch(
  camera: Camera,
  before: [Point, Point],
  after: [Point, Point],
  side: number,
  view: Size,
): Camera {
  const from = middle(...before);
  const to = middle(...after);
  const zoomed = zoomAt(camera, distance(...after) / distance(...before), from, side, view);
  return pan(zoomed, to.x - from.x, to.y - from.y);
}
