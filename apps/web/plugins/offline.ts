import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Writes sw.js, a service worker that keeps the whole built app on the device. The cache is
 * named after the files' contents, so each release gets its own.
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
        for (const file of Object.values(bundle)) {
          // Every current browser reads woff2, so the older woff copies stay behind.
          if (file.fileName.endsWith('.woff')) continue;
          urls.push(`/${file.fileName}`);
          hash.update(file.fileName).update(file.type === 'chunk' ? file.code : file.source);
        }
        for (const name of readdirSync(publicDir)) {
          urls.push(`/${name}`);
          hash.update(name).update(readFileSync(join(publicDir, name)));
        }
        const cache = `homestead-${hash.digest('hex').slice(0, 12)}`;
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker(cache, urls.sort()) });
      },
    },
  };
}

// A new release waits until every tab of the old one has closed, so files never mix.
const worker = (cache: string, urls: string[]) => `const CACHE = ${JSON.stringify(cache)};
const FILES = ${JSON.stringify(urls)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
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
