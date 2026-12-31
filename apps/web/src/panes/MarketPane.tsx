import type { GameState, MarketKey } from '@homestead/sim';
import type { Dispatch } from './FamilyPane';
import { Field } from './Field';

export function MarketPane({ game, dispatch }: { game: GameState; dispatch: Dispatch }) {
  return (
    <section className="card form">
      <h2>Market prices</h2>
      <p className="muted">
        These drive what you earn and what you pay to build. Starting values are rough US estimates;
        edit them to match your area.
      </p>
      {Object.entries(game.market).map(([key, m]) => (
        <Field
          key={key}
          label={`${m.label} ($ per ${m.unit})`}
          type="number"
          step="0.01"
          value={m.price / 100}
          onCommit={(v) =>
            dispatch({
              type: 'setMarketPrice',
              key: key as MarketKey,
              price: Math.round(Number(v) * 100),
            }) !== null
          }
        />
      ))}
    </section>
  );
}
