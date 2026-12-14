/**
 * Serves the on-device cutout model from this app's own site instead of a third-party CDN.
 * Copies only what the app uses (the "medium" model and the CPU WebAssembly runtimes)
 * from @imgly/background-removal-data into `cutout-model/` of the build.
 */
import { createReadStream, existsSync, mkdirSync, readFileSync, copyFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

const SRC = resolve('node_modules/@imgly/background-removal-data/dist');
const KEEP = [
  '/models/medium',
  '/onnxruntime-web/ort-wasm.wasm',
  '/onnxruntime-web/ort-wasm-simd.wasm',
  '/onnxruntime-web/ort-wasm-threaded.wasm',
  '/onnxruntime-web/ort-wasm-simd-threaded.wasm',
];
export const MODEL_DIR = 'cutout-model';

type Resource = { chunks: { hash: string }[] } & Record<string, unknown>;

// Chunks are served as `<hash>.bin`: some hosts alter files that have no extension.
const EXT = '.bin';

function manifest(): Record<string, Resource> {
  const all = JSON.parse(readFileSync(join(SRC, 'resources.json'), 'utf8')) as Record<string, Resource>;
  return Object.fromEntries(KEEP.map((k) => [k, { ...all[k], chunks: all[k].chunks.map((c) => ({ ...c, hash: c.hash + EXT })) }]));
}

export function cutoutModel(): Plugin {
  let outDir = 'dist';
  return {
    name: 'cutout-model',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use(`/${MODEL_DIR}/`, (req, res, next) => {
        const name = (req.url ?? '').replace(/^\//, '').split('?')[0];
        if (name === 'resources.json') {
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify(manifest()));
        }
        const hash = name.slice(0, -EXT.length);
        const file = join(SRC, hash);
        if (!name.endsWith(EXT) || !/^[0-9a-f]{64}$/.test(hash) || !existsSync(file)) return next();
        res.setHeader('Content-Type', 'application/octet-stream');
        createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      const dest = resolve(outDir, MODEL_DIR);
      mkdirSync(dest, { recursive: true });
      const m = manifest();
      writeFileSync(join(dest, 'resources.json'), JSON.stringify(m));
      for (const r of Object.values(m)) for (const c of r.chunks) copyFileSync(join(SRC, c.hash.slice(0, -EXT.length)), join(dest, c.hash));
    },
  };
}
