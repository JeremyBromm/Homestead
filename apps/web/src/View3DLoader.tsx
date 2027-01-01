import { Component, Suspense, lazy, type ReactNode } from 'react';
import type { GameState } from '@homestead/sim';

const View3D = lazy(() => import('./view3d/View3D'));

/** Catches a failed download, or a device that can't draw 3D. */
class Fallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p className="view3d-message" role="alert">
        Couldn’t open 3D. Check your connection, then close the app and open it again.
      </p>
    );
  }
}

export function View3DLoader(props: { game: GameState; photo: string | null }) {
  return (
    <div className="map view3d">
      <Fallback>
        <Suspense fallback={<p className="view3d-message">Loading 3D…</p>}>
          <View3D {...props} />
        </Suspense>
      </Fallback>
    </div>
  );
}
