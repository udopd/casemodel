import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const OUT_DIR = resolve(process.cwd(), 'out');
const PORT = Number(process.env.PORT ?? 4173);
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0] || '/');
  const safe = normalize(clean).replace(/^(\.\.[/\\])+/, '');
  let target = join(OUT_DIR, safe);
  if (existsSync(target) && statSync(target).isDirectory()) {
    target = join(target, 'index.html');
  } else if (!existsSync(target) && !extname(target)) {
    const htmlCandidate = join(OUT_DIR, safe, 'index.html');
    if (existsSync(htmlCandidate)) target = htmlCandidate;
  }
  return target;
}

const server = createServer((req, res) => {
  const requestPath = req.url ?? '/';
  const mounted = requestPath.startsWith(`${BASE_PATH}/`);
  const target = mounted ? resolveFile(requestPath.slice(BASE_PATH.length)) : undefined;
  if (!target || !existsSync(target) || statSync(target).isDirectory()) {
    const fallback = join(OUT_DIR, '404.html');
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    if (existsSync(fallback)) {
      createReadStream(fallback).pipe(res);
    } else {
      res.end('Not found');
    }
    return;
  }
  const ext = extname(target).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
  createReadStream(target).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Serving static output from ${OUT_DIR} at http://127.0.0.1:${PORT}`);
});
