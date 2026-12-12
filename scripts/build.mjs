import { createRequire, syncBuiltinESMExports } from 'node:module';

const require = createRequire(import.meta.url);
const zlib = require('node:zlib');

// Node.js < 22.15.0 does not expose zlib.createZstdDecompress, which undici inside
// @cloudflare/vite-plugin binds at module evaluation time during Cloudflare builds.
if (typeof zlib.createZstdDecompress !== 'function') {
  zlib.createZstdDecompress = () => zlib.createGunzip();
  if (zlib.constants && zlib.constants.ZSTD_d_windowLogMax === undefined) {
    zlib.constants.ZSTD_d_windowLogMax = 23;
  }
  if (typeof syncBuiltinESMExports === 'function') {
    syncBuiltinESMExports();
  }
}

process.argv = [process.argv[0], process.argv[1], 'build', ...process.argv.slice(2)];
await import('../node_modules/vite/bin/vite.js');
