import { Component, Suspense, lazy, type ReactNode } from 'react';
import type { Preview3DProps } from './view3d/Preview3D';
import type { View3DProps } from './view3d/View3D';

const View3D = lazy(() => import('./view3d/View3D'));
const Preview3D = lazy(() => import('./view3d/View3D').then((m) => ({ default: m.Preview3D })));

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

/** Shows a message while 3D downloads, and if it can't be shown. */
function Loading3D({ children }: { children: ReactNode }) {
  return (
    <div className="map view3d">
      <Fallback>
        <Suspense fallback={<p className="view3d-message">Loading 3D…</p>}>{children}</Suspense>
      </Fallback>
    </div>
  );
}

export const View3DLoader = (props: View3DProps) => (
  <Loading3D>
    <View3D {...props} />
  </Loading3D>
);

export const Preview3DLoader = (props: Preview3DProps) => (
  <Loading3D>
    <Preview3D {...props} />
  </Loading3D>
);
