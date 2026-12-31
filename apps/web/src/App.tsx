import { useEffect } from 'react';
import { useStore } from 'zustand';
import { EventDialog } from './EventDialog';
import { Hud } from './Hud';
import { MapView } from './map/MapView';
import { Overview } from './Overview';
import { gameStore } from './store';

export function App({ store = gameStore }: { store?: typeof gameStore }) {
  const { game, photo, notice, load, dispatch, setPhoto, dismissNotice } = useStore(store);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(dismissNotice, 4000);
    return () => clearTimeout(timer);
  }, [notice, dismissNotice]);

  if (!game) return <p className="loading">Loading…</p>;

  return (
    <>
      <Hud game={game} onNextMonth={() => dispatch({ type: 'advanceMonth' })} />
      <MapView game={game} photo={photo} onPhoto={(dataUrl) => void setPhoto(dataUrl)} />
      <main>
        <Overview game={game} />
      </main>
      <div className="toast" role="status">
        {notice && <span>{notice}</span>}
      </div>
      <EventDialog game={game} onChoose={(choice) => dispatch({ type: 'resolveEvent', choice })} />
    </>
  );
}
