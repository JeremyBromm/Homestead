/**
 * An input that applies what you typed when you leave it or press Enter, so half-typed
 * values never reach the game. A refused value snaps back.
 */
export function Field({
  label,
  value,
  onCommit,
  type = 'text',
  step,
  disabled,
}: {
  label: string;
  value: string | number;
  /** Returns false if the value was refused. */
  onCommit: (value: string) => boolean;
  type?: 'text' | 'number';
  step?: string;
  disabled?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        // A new value from the game replaces the draft.
        key={value}
        type={type}
        inputMode={type === 'number' ? 'decimal' : undefined}
        step={step}
        disabled={disabled}
        defaultValue={value}
        onBlur={(e) => {
          const input = e.target;
          if (input.value === String(value)) return;
          const blank = type === 'number' && !input.value.trim();
          if (blank || !onCommit(input.value)) input.value = String(value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </label>
  );
}
