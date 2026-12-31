import { CATALOG, buildCost, type GameState, type Id } from '@homestead/sim';
import { money, walletName } from '../format';
import { Thumbnail } from '../map/Thumbnail';

export function BuildPane({
  game,
  buyerId,
  onBuyer,
  onPlace,
}: {
  game: GameState;
  buyerId: Id;
  onBuyer: (walletId: Id) => void;
  onPlace: (templateId: Id) => void;
}) {
  return (
    <>
      <p className="muted">Tap to place it in the middle of the map, then drag it into position.</p>
      <label>
        Bought and owned by
        <select value={buyerId} onChange={(e) => onBuyer(e.target.value)}>
          {game.wallets.map((w) => (
            <option key={w.id} value={w.id}>
              {walletName(game, w)} ({money(w.balance)})
            </option>
          ))}
        </select>
      </label>
      <div className="cards">
        {/* Your own designs first, newest first. */}
        {[...[...game.customTemplates].reverse(), ...CATALOG].map((t) => (
          <button key={t.id} className="catalog-card" onClick={() => onPlace(t.id)}>
            <Thumbnail template={t} />
            <b>{t.name}</b>
            <span>
              {money(buildCost(game, t))} · {t.desc}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
