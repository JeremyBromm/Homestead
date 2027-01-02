import type { GameState } from '@homestead/sim';
import { dateText, money } from './format';

const describe = (game: GameState) =>
  `${game.name}, ${dateText(game)}, ${money(game.wallets.reduce((a, w) => a + w.balance, 0))} cash`;

/** Both this device and the cloud have changed; the player picks which one to keep. */
export function CloudChoiceDialog({
  device,
  cloud,
  onChoose,
}: {
  device: GameState;
  cloud: GameState;
  onChoose: (which: 'cloud' | 'device') => void;
}) {
  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="choice-title">
        <h2 id="choice-title">Which game do you want to keep?</h2>
        <p>
          <b>In the cloud:</b> {describe(cloud)}
        </p>
        <p>
          <b>On this device:</b> {describe(device)}
        </p>
        <p className="muted">The other one is replaced and can’t be brought back.</p>
        <div className="row">
          <button onClick={() => onChoose('cloud')}>Use the cloud game</button>
          <button onClick={() => onChoose('device')}>Keep this device’s</button>
        </div>
      </div>
    </div>
  );
}
