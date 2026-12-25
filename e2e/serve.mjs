// Serves the built web app (dist/) on this machine only. Unknown paths get index.html,
// like the _redirects rule on the live site.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../dist', import.meta.url));
const PORT = Number(process.env.PORT ?? 4173);

const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wav': 'audio/wav',
};

if (!existsSync(join(ROOT, 'index.html'))) {
  console.error('dist/ is missing. Run `npm run build:web` first.');
  process.exit(1);
}

createServer((req, res) => {
  let path = '/';
  try {
    path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    // A malformed address gets the app, like any other unknown path.
  }
  let file = normalize(join(ROOT, path));
  const inside = file.startsWith(ROOT + sep);
  if (!inside || !existsSync(file) || !statSync(file).isFile()) {
    // A missing script or image is a real 404, not a page.
    if (inside && extname(file)) {
      res.writeHead(404).end();
      return;
    }
    file = join(ROOT, 'index.html');
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`Gawain on http://127.0.0.1:${PORT}`));
