/**
 * Counts the frames the map and 3D draw. Both draw only when something changes, so the
 * rate is worked out from the gaps between frames, not from how many came in a second.
 */

/** A longer gap than this means nothing was changing, not that a frame was slow. */
const IDLE_MS = 500;

const recent: number[] = [];
let total = 0;

export function frameDrawn(now = performance.now()): void {
  total += 1;
  recent.push(now);
  if (recent.length > 60) recent.shift();
}

/** `fps` is null while nothing is being drawn. */
export function frameStats(now = performance.now()): { fps: number | null; total: number } {
  let frames = 0;
  let time = 0;
  // Back from the newest frame, over at most the last second of drawing.
  for (let i = recent.length - 1; i > 0 && time < 1000; i--) {
    const gap = recent[i]! - recent[i - 1]!;
    if (gap > IDLE_MS) break;
    frames += 1;
    time += gap;
  }
  const idle = !time || now - recent.at(-1)! > IDLE_MS;
  return { fps: idle ? null : Math.round((frames * 1000) / time), total };
}
