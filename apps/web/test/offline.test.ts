// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { worker } from '../plugins/offline';

/** Runs the service worker against a pretend cache store. */
function start(existing: string[]) {
  const stores = new Map(existing.map((name) => [name, [] as string[]]));
  const caches = {
    has: async (name: string) => stores.has(name),
    open: async (name: string) => {
      const files = stores.get(name) ?? [];
      stores.set(name, files);
      return { addAll: async (urls: string[]) => void files.push(...urls) };
    },
  };
  const handlers: Record<string, (event: object) => void> = {};
  const self = {
    addEventListener: (type: string, f: (event: object) => void) => (handlers[type] = f),
  };
  new Function('self', 'caches', worker('homestead-new', ['/app.js'], ['/3d.js']))(self, caches);

  const send = async (type: string, data?: string) => {
    let done: Promise<unknown> | undefined;
    handlers[type]!({ data, waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  };
  return { stores, send };
}

describe('offline worker', () => {
  it('leaves 3D out for someone who has never opened it', async () => {
    const { stores, send } = start([]);
    await send('install');
    expect(stores.get('homestead-new')).toEqual(['/app.js']);
  });

  it('keeps 3D once it is opened', async () => {
    const { stores, send } = start([]);
    await send('install');
    await send('message', 'keep-3d');
    expect(stores.get('homestead-new')).toEqual(['/app.js', '/3d.js']);
    expect(stores.has('keep-3d')).toBe(true);
  });

  it('brings 3D along in a new release for someone who uses it', async () => {
    const { stores, send } = start(['keep-3d']);
    await send('install');
    expect(stores.get('homestead-new')).toEqual(['/app.js', '/3d.js']);
  });
});
