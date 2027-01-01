import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin, Rolldown } from 'vite';

/** Loaded only when asked for, so it and what only it needs are not downloaded up front. */
const ON_DEMAND = '/src/view3d/View3D.tsx';

/** The chunks reachable from the app without opening an on-demand part. */
function onDemandOnly(bundle: Rolldown.OutputBundle): Set<string> {
  const chunks = Object.values(bundle).filter((f) => f.type === 'chunk');
  const upFront = new Set<string>();
  const queue = chunks.filter((c) => c.isEntry);
  for (let chunk = queue.pop(); chunk; chunk = queue.pop()) {
    if (upFront.has(chunk.fileName)) continue;
    upFront.add(chunk.fileName);
    for (const name of [...chunk.imports, ...chunk.dynamicImports]) {
      const next = bundle[name];
      if (next?.type === 'chunk' && !next.facadeModuleId?.endsWith(ON_DEMAND)) queue.push(next);
    }
  }
  return new Set(chunks.map((c) => c.fileName).filter((name) => !upFront.has(name)));
}

/**
 * Writes sw.js, a service worker that keeps the built app on the device. The 3D files join
 * it once 3D has been opened. The cache is named after the files' contents, so each release
 * gets its own.
 */
export function offline(): Plugin {
  let publicDir = '';
  return {
    name: 'homestead-offline',
    apply: 'build',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle: {
      // After index.html has been added to the bundle.
      order: 'post',
      handler(_, bundle) {
        const hash = createHash('sha256');
        const urls: string[] = [];
        const later: string[] = [];
        const onDemand = onDemandOnly(bundle);
        if (!onDemand.size) this.error(`Nothing is loaded on demand. Did ${ON_DEMAND} move?`);
        for (const file of Object.values(bundle)) {
          // Every current browser reads woff2, so the older woff copies stay behind.
          if (file.fileName.endsWith('.woff')) continue;
          (onDemand.has(file.fileName) ? later : urls).push(`/${file.fileName}`);
          hash.update(file.fileName).update(file.type === 'chunk' ? file.code : file.source);
        }
        for (const name of readdirSync(publicDir)) {
          urls.push(`/${name}`);
          hash.update(name).update(readFileSync(join(publicDir, name)));
        }
        const cache = `homestead-${hash.digest('hex').slice(0, 12)}`;
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: worker(cache, urls.sort(), later.sort()),
        });
      },
    },
  };
}

// A new release waits until every tab of the old one has closed, so files never mix.
// The empty 'keep-3d' cache remembers, across releases, that this player uses 3D.
export const worker = (
  cache: string,
  urls: string[],
  later: string[],
) => `const CACHE = ${JSON.stringify(cache)};
const FILES = ${JSON.stringify(urls)};
const LATER = ${JSON.stringify(later)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .has('keep-3d')
      .then((keep) =>
        caches.open(CACHE).then((c) => c.addAll(keep ? FILES.concat(LATER) : FILES)),
      ),
  );
});

self.addEventListener('message', (event) => {
  if (event.data !== 'keep-3d') return;
  event.waitUntil(
    Promise.all([caches.open('keep-3d'), caches.open(CACHE).then((c) => c.addAll(LATER))]),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('homestead-') && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const wanted = request.mode === 'navigate' ? '/index.html' : request;
  event.respondWith(
    caches
      .open(CACHE)
      .then((c) => c.match(wanted, { ignoreVary: true }))
      .then((hit) => hit ?? fetch(request)),
  );
});
`;
