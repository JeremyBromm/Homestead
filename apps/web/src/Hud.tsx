import { calcMonth, type GameState } from '@homestead/sim';
import { dateText, money, signedMoney } from './format';

export function Hud({
  game,
  shared,
  onNew,
  onNextMonth,
}: {
  game: GameState;
  shared?: boolean;
  /** Left out where a new game can't be started. */
  onNew?: () => void;
  onNextMonth: () => void;
}) {
  const { net, hoursNeeded, hoursAvailable } = calcMonth(game);
  const cash = game.wallets.reduce((a, w) => a + w.balance, 0);
  const short = hoursNeeded > hoursAvailable;
  const load = Math.min(100, (hoursNeeded / Math.max(1, hoursAvailable)) * 100);
  const mode =
    game.mode === 'plan'
      ? 'Planning'
      : `Challenge · ${game.difficulty[0]!.toUpperCase()}${game.difficulty.slice(1)}`;

  return (
    <header className="hud">
      <div className="hud-top">
        <div className="hud-name">
          <h1>{game.name}</h1>
          <span>
            {dateText(game)} · {mode}
            {shared && ' · Shared'}
          </span>
        </div>
        {onNew && (
          <button className="ghost" onClick={onNew}>
            New
          </button>
        )}
        <button className="primary" onClick={onNextMonth} disabled={!!game.pendingEvent}>
          Next month ▸
        </button>
      </div>
      <dl className="stats">
        <div>
          <dt>Cash</dt>
          <dd className={cash < 0 ? 'cash bad' : 'cash'}>{money(cash)}</dd>
        </div>
        <div>
          <dt>Net per month</dt>
          <dd className={net < 0 ? 'bad' : 'good'}>{signedMoney(net)}</dd>
        </div>
        <div>
          <dt>Labor</dt>
          <dd>
            {hoursNeeded}/{Math.round(hoursAvailable)} h
            <span className="labor" aria-hidden="true">
              <i className={short ? 'over' : ''} style={{ width: `${load}%` }} />
            </span>
          </dd>
        </div>
      </dl>
    </header>
  );
}
