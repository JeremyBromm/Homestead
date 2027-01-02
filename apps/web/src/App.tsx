import { findTemplate, plotSide, type Id } from '@homestead/sim';
import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { CloudChoiceDialog } from './CloudChoiceDialog';
import { createSession, SIGNED_IN, type SessionStore } from './cloud/session';
import { EventDialog } from './EventDialog';
import { FrameRate } from './FrameRate';
import { Hud } from './Hud';
import type { Point } from './map/camera';
import { MapView } from './map/MapView';
import { NewGameDialog } from './NewGameDialog';
import { AccountSection } from './panes/AccountSection';
import { BuildPane } from './panes/BuildPane';
import { DesignPane, NEW_DESIGN } from './panes/DesignPane';
import { FamilyPane } from './panes/FamilyPane';
import { LogPane } from './panes/LogPane';
import { MarketPane } from './panes/MarketPane';
import { MoneyPane } from './panes/MoneyPane';
import { lookingAt, startSpot, type Camera3D } from './scene/camera3d';
import { loadQuality, QUALITY, saveQuality } from './scene/quality';
import { DEFAULT_HOUR } from './scene/daylight';
import { TimeSlider } from './TimeSlider';
import { SelectionBar } from './SelectionBar';
import { deviceStorage, gameStore } from './store';
import { View3DLoader } from './View3DLoader';

const TABS = {
  build: 'Build',
  design: 'Design',
  family: 'Family',
  money: 'Money',
  market: 'Market',
  log: 'Log',
};

export function App({
  store = gameStore,
  session: given,
}: {
  store?: typeof gameStore;
  session?: SessionStore;
}) {
  const epoch = useStore(store, (s) => s.epoch);
  const [session] = useState(() => given ?? createSession(store, deviceStorage));
  // Someone who signed in before carries on saving without opening the Family tab.
  useEffect(() => {
    if (localStorage.getItem(SIGNED_IN)) session.getState().connect();
  }, [session]);
  const open = useStore(session, (s) => s.open);
  // A shared homestead stands in for this device's own game, which is left as it was.
  return (
    <Screen
      key={open ? open.id : epoch}
      store={open?.store ?? store}
      own={store}
      session={session}
    />
  );
}

function Screen({
  store,
  own,
  session,
}: {
  store: typeof gameStore;
  own: typeof gameStore;
  session: SessionStore;
}) {
  const sync = useStore(session, (s) => s.sync);
  const shared = store !== own;
  const ownGame = useStore(own, (s) => s.game);
  const { game, photo, notice, load, dispatch, setPhoto, newGame, dismissNotice } = useStore(store);
  const [starting, setStarting] = useState(false);
  const [tab, setTab] = useState<keyof typeof TABS>('build');
  const [selectedId, setSelectedId] = useState<Id | null>(null);
  const [buyer, setBuyer] = useState<Id>('');
  const [design, setDesign] = useState(NEW_DESIGN);
  // The middle of the 2D map, and where the 3D camera is. Each view keeps its own.
  const centreRef = useRef<Point | null>(null);
  const camera3dRef = useRef<Camera3D | null>(null);
  const [in3d, setIn3d] = useState(false);
  const [flying, setFlying] = useState(false);
  const [quality, setQuality] = useState(loadQuality);
  // Only how it looks: never part of the game or its save.
  const [hour, setHour] = useState(DEFAULT_HOUR);
  const [showFps] = useState(() => new URLSearchParams(location.search).has('fps'));

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(dismissNotice, 4000);
    return () => clearTimeout(timer);
  }, [notice, dismissNotice]);

  // This device's own game loads even while a shared one is showing.
  useEffect(() => {
    void own.getState().load();
  }, [own]);

  if (!game) {
    return (
      <div className="loading">
        <p>{shared ? 'Opening the shared homestead…' : 'Loading…'}</p>
        {shared && (
          <button onClick={() => session.getState().leaveHome()}>Back to my own game</button>
        )}
      </div>
    );
  }

  const selected = game.items.find((i) => i.id === selectedId);
  const otherQuality = quality === 'low' ? 'standard' : 'low';
  // A closed wallet falls back to the common fund.
  const buyerId = (game.wallets.find((w) => w.id === buyer) ?? game.wallets[0]!).id;

  function place(templateId: Id, at?: Point, ownerWalletId = buyerId) {
    // The store's copy, so a design added a moment ago is found.
    const current = store.getState().game!;
    const { w, h } = findTemplate(current, templateId).footprint;
    const side = plotSide(current.plot.acres);
    // The middle of whichever view is showing. 3D may still be loading.
    const seen = in3d
      ? camera3dRef.current
        ? lookingAt(camera3dRef.current, side)
        : startSpot(current)
      : centreRef.current;
    const centre = seen ?? { x: side / 2, y: side / 2 };
    const events = dispatch({
      type: 'place',
      templateId,
      ownerWalletId,
      ...(at ?? { x: centre.x - w / 2, y: centre.y - h / 2 }),
    });
    for (const e of events ?? []) if (e.type === 'itemPlaced') setSelectedId(e.itemId);
  }

  return (
    <>
      <Hud
        game={game}
        shared={shared}
        onNew={shared ? undefined : () => setStarting(true)}
        onNextMonth={() => dispatch({ type: 'advanceMonth' })}
      />
      <div className="map-area">
        <div className="views">
          {/* The 2D map stays put behind 3D, so it comes back where you left it. */}
          <MapView
            hidden={in3d}
            game={game}
            photo={photo}
            onPhoto={(dataUrl) => void setPhoto(dataUrl)}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onMove={(itemId, x, y) => dispatch({ type: 'move', itemId, x, y })}
            centreRef={centreRef}
          />
          {in3d && (
            <View3DLoader
              game={game}
              photo={photo}
              selectedId={selectedId}
              onSelect={setSelectedId}
              camera={camera3dRef}
              quality={quality}
              hour={hour}
              flying={flying}
              onStopFlying={() => setFlying(false)}
            />
          )}
          <button
            className="view-toggle"
            onClick={() => {
              setIn3d(!in3d);
              setFlying(false);
            }}
          >
            {in3d ? '2D' : '3D'}
          </button>
          {in3d && (
            <button className="fly-toggle" onClick={() => setFlying(!flying)}>
              {flying ? 'Stop' : 'Fly over'}
            </button>
          )}
          {in3d && (
            <button
              className="quality-toggle"
              onClick={() => {
                setQuality(otherQuality);
                saveQuality(otherQuality);
              }}
            >
              Quality: {QUALITY[quality].name}
            </button>
          )}
          {in3d && <TimeSlider hour={hour} onChange={setHour} />}
          {showFps && <FrameRate />}
        </div>
        {selected && (
          <SelectionBar
            key={selected.id}
            game={game}
            itemId={selected.id}
            onRotate={() => dispatch({ type: 'rotate', itemId: selected.id })}
            onDuplicate={() =>
              place(
                selected.templateId,
                { x: selected.x + 12, y: selected.y + 12 },
                selected.ownerWalletId,
              )
            }
            onRemove={() => dispatch({ type: 'remove', itemId: selected.id })}
            onOwner={(ownerWalletId) =>
              dispatch({ type: 'setPayer', itemId: selected.id, ownerWalletId })
            }
          />
        )}
      </div>
      <main>
        <nav className="tabs" role="tablist">
          {(Object.keys(TABS) as (keyof typeof TABS)[]).map((key) => (
            <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
              {TABS[key]}
            </button>
          ))}
        </nav>
        {/* Keyed, so each tab starts at its top. */}
        <div key={tab} className="pane" role="tabpanel">
          {tab === 'build' && (
            <BuildPane
              game={game}
              buyerId={buyerId}
              onBuyer={setBuyer}
              onPlace={(id) => place(id)}
            />
          )}
          {tab === 'design' && (
            <DesignPane
              game={game}
              form={design}
              onChange={setDesign}
              onAdd={(action) => {
                const events = dispatch(action);
                for (const e of events ?? []) {
                  if (e.type === 'buildingDesigned') place(e.templateId);
                }
              }}
            />
          )}
          {tab === 'family' && (
            <>
              <FamilyPane game={game} dispatch={dispatch} />
              <AccountSection session={session} />
            </>
          )}
          {tab === 'money' && <MoneyPane game={game} dispatch={dispatch} />}
          {tab === 'market' && <MarketPane game={game} dispatch={dispatch} />}
          {tab === 'log' && <LogPane game={game} />}
        </div>
      </main>
      <div className="toast" role="status">
        {notice && <span>{notice}</span>}
      </div>
      {starting && (
        <NewGameDialog
          game={game}
          onCancel={() => setStarting(false)}
          // A new game remounts the screen, which closes this.
          onStart={async (options, picture) => void (await newGame(options, picture))}
        />
      )}
      {sync.status === 'choose' && ownGame && (
        <CloudChoiceDialog
          device={ownGame}
          cloud={sync.cloud}
          onChoose={(which) => session.getState().choose(which)}
        />
      )}
      <EventDialog game={game} onChoose={(choice) => dispatch({ type: 'resolveEvent', choice })} />
    </>
  );
}
