import { clockText, FIRST_HOUR, LAST_HOUR } from './scene/daylight';

/** Moves the sun in 3D. */
export function TimeSlider({ hour, onChange }: { hour: number; onChange: (hour: number) => void }) {
  return (
    <label className="time-slider">
      <span>{clockText(hour)}</span>
      <input
        type="range"
        aria-label="Time of day"
        aria-valuetext={clockText(hour)}
        min={FIRST_HOUR}
        max={LAST_HOUR}
        step={0.5}
        value={hour}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
      />
    </label>
  );
}
