import {
  RULES,
  buildCost,
  designTemplate,
  type DesignBuildingAction,
  type GameState,
} from '@homestead/sim';
import { useState } from 'react';
import { money } from '../format';
import { Thumbnail } from '../map/Thumbnail';
import { PreviewDialog } from '../PreviewDialog';

const { finishBps, roofColors, minFeet, maxFeet } = RULES.design;
const title = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export interface DesignForm {
  name: string;
  kind: DesignBuildingAction['kind'];
  stories: DesignBuildingAction['stories'];
  width: string;
  depth: string;
  finishBps: number;
  roofColor: string;
}

export const NEW_DESIGN: DesignForm = {
  name: 'Our dream home',
  kind: 'house',
  stories: 2,
  width: '44',
  depth: '32',
  finishBps: finishBps.standard,
  roofColor: roofColors.clay,
};

export function DesignPane({
  game,
  form,
  onChange,
  onAdd,
  can3d,
}: {
  game: GameState;
  /** Held by the app, so switching tabs keeps what you typed. */
  form: DesignForm;
  onChange: (form: DesignForm) => void;
  onAdd: (design: DesignBuildingAction) => void;
  /** Whether to offer the 3D preview. */
  can3d: boolean;
}) {
  const [added, setAdded] = useState(false);
  const [seeing, setSeeing] = useState(false);
  const design: DesignBuildingAction = {
    ...form,
    type: 'designBuilding',
    width: Number(form.width),
    depth: Number(form.depth),
  };
  const preview = designTemplate(design, 'preview');
  const set = (change: Partial<DesignForm>) => {
    setAdded(false);
    onChange({ ...form, ...change });
  };

  return (
    <div className="card form">
      <h2>Design a building</h2>
      <label>
        Name
        <input value={form.name} onChange={(e) => set({ name: e.target.value })} />
      </label>
      <div className="pair">
        <label>
          Type
          <select
            value={form.kind}
            onChange={(e) => set({ kind: e.target.value as DesignForm['kind'] })}
          >
            <option value="house">Home</option>
            <option value="cabin">Cabin</option>
            <option value="barn">Barn</option>
            <option value="shop">Shop / garage</option>
          </select>
        </label>
        <label>
          Stories
          <select
            value={form.stories}
            onChange={(e) => set({ stories: Number(e.target.value) as DesignForm['stories'] })}
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
            <option value={3}>3</option>
          </select>
        </label>
      </div>
      <div className="pair">
        {(['width', 'depth'] as const).map((side) => (
          <label key={side}>
            {title(side)} (ft)
            <input
              type="number"
              inputMode="numeric"
              min={minFeet}
              max={maxFeet}
              value={form[side]}
              onChange={(e) => set({ [side]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <label>
        Finish level
        <select value={form.finishBps} onChange={(e) => set({ finishBps: Number(e.target.value) })}>
          {Object.entries(finishBps).map(([name, bps]) => (
            <option key={name} value={bps}>
              {title(name)}
            </option>
          ))}
        </select>
      </label>
      <div className="chips" role="group" aria-label="Roof color">
        {Object.entries(roofColors).map(([name, color]) => (
          <button
            key={name}
            className="chip"
            aria-pressed={form.roofColor === color}
            onClick={() => set({ roofColor: color })}
          >
            <i style={{ background: color }} />
            {title(name)}
          </button>
        ))}
      </div>
      <div className="preview">
        <Thumbnail template={preview} />
        <div>
          <b>{money(buildCost(game, preview))}</b>
          <span>
            {preview.desc} · {preview.footprint.w}×{preview.footprint.h} ft · upkeep{' '}
            {money(preview.upkeep)}/mo
          </span>
        </div>
      </div>
      {can3d && <button onClick={() => setSeeing(true)}>See in 3D</button>}
      {seeing && (
        <PreviewDialog template={preview} month={game.month} onClose={() => setSeeing(false)} />
      )}
      <button
        className="primary"
        onClick={() => {
          setAdded(true);
          onAdd(design);
        }}
      >
        Add to Build list and place
      </button>
      {added && <p className="muted">Saved. It’s first in the Build list.</p>}
    </div>
  );
}
