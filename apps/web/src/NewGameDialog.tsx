import type { GameState, NewGameOptions } from '@homestead/sim';
import { useState, type FormEvent } from 'react';
import { shrinkPhoto } from './map/photo';

export type NewGameForm = Omit<NewGameOptions, 'seed' | 'startYear' | 'from' | 'photo'>;

export function NewGameDialog({
  game,
  onStart,
  onCancel,
}: {
  /** The game being replaced: its name, size and settings are the starting values. */
  game: GameState;
  onStart: (options: NewGameForm, photo: string | null) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(game.name);
  const [acres, setAcres] = useState(String(game.plot.acres));
  const [cash, setCash] = useState('50000');
  const [mode, setMode] = useState(game.mode);
  const [difficulty, setDifficulty] = useState(game.difficulty);
  const [moneyMode, setMoneyMode] = useState(game.moneyMode);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    let photo: string | null = null;
    if (file) {
      try {
        photo = await shrinkPhoto(file);
      } catch {
        setProblem('Can’t read that image. Choose another, or none.');
        setBusy(false);
        return;
      }
    }
    await onStart(
      {
        name,
        acres: Number(acres),
        cash: Math.max(0, Math.round(Number(cash) * 100) || 0),
        mode,
        difficulty,
        moneyMode,
      },
      photo,
    );
    setBusy(false);
  }

  return (
    <div className="overlay" onKeyDown={(e) => e.key === 'Escape' && onCancel()}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-title"
        onSubmit={(e) => void submit(e)}
      >
        <h2 id="new-title">New homestead</h2>
        <label>
          Homestead name
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="pair">
          <label>
            Plot size (acres)
            <input
              type="number"
              inputMode="decimal"
              min="0.5"
              max="1000"
              step="any"
              required
              value={acres}
              onChange={(e) => setAcres(e.target.value)}
            />
          </label>
          <label>
            Starting cash ($)
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max="1000000000"
              step="any"
              required
              value={cash}
              onChange={(e) => setCash(e.target.value)}
            />
          </label>
        </div>
        <label>
          Aerial photo (optional)
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files![0] ?? null)}
          />
        </label>
        <div className="pair">
          <label>
            Mode
            <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              <option value="plan">Planning (sandbox)</option>
              <option value="challenge">Challenge</option>
            </select>
          </label>
          <label>
            Difficulty
            <select
              value={difficulty}
              disabled={mode === 'plan'}
              onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
            >
              <option value="easy">Easy</option>
              <option value="normal">Normal</option>
              <option value="hard">Hard</option>
            </select>
          </label>
        </div>
        <label>
          Money
          <select
            value={moneyMode}
            onChange={(e) => setMoneyMode(e.target.value as typeof moneyMode)}
          >
            <option value="mixed">Mixed: common fund and household wallets</option>
            <option value="common">All in one common fund</option>
            <option value="household">Each household keeps its own</option>
          </select>
        </label>
        <p className="muted">
          This replaces your current homestead. Your family, their incomes, your designs and your
          market prices carry over.
        </p>
        {problem && (
          <p className="bad" role="alert">
            {problem}
          </p>
        )}
        <div className="row">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            Replace and start
          </button>
        </div>
      </form>
    </div>
  );
}
