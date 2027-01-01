import { useEffect, useState } from 'react';
import { frameStats } from './scene/frames';

/** For testing on a phone: how fast frames are being drawn, and how many so far. */
export function FrameRate() {
  const [stats, setStats] = useState(() => frameStats());
  useEffect(() => {
    const timer = setInterval(() => setStats(frameStats()), 500);
    return () => clearInterval(timer);
  }, []);
  return (
    <output className="frame-rate" aria-label="Frame rate">
      {stats.fps === null ? 'idle' : `${stats.fps} fps`} · {stats.total} frames
    </output>
  );
}
