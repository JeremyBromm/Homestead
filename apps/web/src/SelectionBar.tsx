import { buildCost, findTemplate, removalRefund, type GameState, type Id } from '@homestead/sim';
import { useState } from 'react';
import { money, walletName } from './format';

export function SelectionBar({
  game,
  itemId,
  onRotate,
  onDuplicate,
  onRemove,
  onOwner,
}: {
  game: GameState;
  itemId: Id;
  onRotate: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onOwner: (walletId: Id) => void;
}) {
  // Tearing down at a loss takes a second tap.
  const [confirming, setConfirming] = useState(false);
  const item = game.items.find((i) => i.id === itemId);
  const refund = removalRefund(game, itemId);
  if (!item || !refund) return null;
  const t = findTemplate(game, item.templateId);

  return (
    <div className="selection" role="group" aria-label={`Selected: ${t.name}`}>
      <div className="selection-text">
        <b>{t.name}</b>
        <span>
          {t.footprint.w}×{t.footprint.h} ft · {money(buildCost(game, t))}
          {t.hoursPerWeek > 0 && ` · ${t.hoursPerWeek} h/wk`}
        </span>
      </div>
      <div className="selection-actions">
        <label>
          <span className="visually-hidden">Owner</span>
          <select value={item.ownerWalletId} onChange={(e) => onOwner(e.target.value)}>
            {game.wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {walletName(game, w)}
              </option>
            ))}
          </select>
        </label>
        <button aria-label="Rotate" onClick={onRotate}>
          ⟳
        </button>
        <button aria-label="Duplicate" onClick={onDuplicate}>
          ⧉
        </button>
        <button
          aria-label={`Remove, ${money(refund.total)} back`}
          className={confirming ? 'danger' : ''}
          onClick={() => (refund.salvage && !confirming ? setConfirming(true) : onRemove())}
        >
          {confirming ? `Remove? ${money(refund.total)} back` : '✕'}
        </button>
      </div>
    </div>
  );
}
