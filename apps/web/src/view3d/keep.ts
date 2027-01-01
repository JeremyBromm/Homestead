/** Asks the offline worker to keep the 3D files, now that this player uses them. */
export function keepForOffline() {
  void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage('keep-3d'));
}
