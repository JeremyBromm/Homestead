import type { GameState } from '@homestead/sim';
import { dateText } from '../format';

export function LogPane({ game }: { game: GameState }) {
  return (
    <section className="card">
      <h2>Log</h2>
      <ul>
        {game.log
          .map((entry, i) => (
            <li key={i}>
              <span>
                <b>{dateText(game, entry.month)}</b> · {entry.text}
              </span>
            </li>
          ))
          .reverse()}
      </ul>
    </section>
  );
}
