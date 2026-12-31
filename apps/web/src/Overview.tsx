import { calcMonth, type GameState } from '@homestead/sim';
import { dateText, money, signedMoney, walletName } from './format';

/** Balances and the coming month, until the map and tabs arrive. */
export function Overview({ game }: { game: GameState }) {
  const { lines, laborFactor } = calcMonth(game);
  // One row per item, however many wallets share it.
  const rows = new Map<string, number>();
  for (const l of lines) rows.set(l.label, (rows.get(l.label) ?? 0) + l.amount);

  return (
    <>
      <section className="card">
        <h2>Wallets</h2>
        <ul>
          {game.wallets.map((w) => (
            <li key={w.id}>
              <span>{walletName(game, w)}</span>
              <b className={w.balance < 0 ? 'bad' : ''}>{money(w.balance)}</b>
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h2>Coming up: {dateText(game)}</h2>
        <ul>
          {[...rows].map(([label, amount]) => (
            <li key={label}>
              <span>{label}</span>
              <b className={amount < 0 ? 'bad' : 'good'}>{signedMoney(amount)}</b>
            </li>
          ))}
        </ul>
        {laborFactor < 1 && (
          <p className="bad">Short of hands: farm output at {Math.round(laborFactor * 100)}%.</p>
        )}
      </section>
      <section className="card">
        <h2>Recent</h2>
        <ul>
          {game.log
            .slice(-5)
            .reverse()
            .map((entry, i) => (
              <li key={game.log.length - i}>
                <span>
                  <b>{dateText(game, entry.month)}</b> · {entry.text}
                </span>
              </li>
            ))}
        </ul>
      </section>
    </>
  );
}
