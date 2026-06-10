import http from 'http';
import { readFile, stat } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.FRONTEND_PORT || 5173);
const apiTarget = process.env.API_TARGET || 'http://127.0.0.1:5199';

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

async function proxyApi(req, res) {
  const target = new URL(req.url, apiTarget);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const upstream = await fetch(target, {
    method: req.method,
    headers: {
      'content-type': req.headers['content-type'] || 'application/json',
      'accept': req.headers.accept || 'application/json'
    },
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks)
  });
  res.writeHead(upstream.status, {
    'content-type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'cache-control': upstream.headers.get('cache-control') || 'no-cache'
  });
  if (upstream.body && (upstream.headers.get('content-type') || '').includes('text/event-stream')) {
    for await (const chunk of upstream.body) res.write(Buffer.from(chunk));
    res.end();
    return;
  }
  const body = Buffer.from(await upstream.arrayBuffer());
  res.end(body);
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const relative = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  const file = path.normalize(path.join(__dirname, relative));
  if (!file.startsWith(__dirname)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  try {
    const info = await stat(file);
    const finalFile = info.isDirectory() ? path.join(file, 'index.html') : file;
    const ext = path.extname(finalFile);
    res.writeHead(200, { 'content-type': mime[ext] || 'application/octet-stream' });
    res.end(await readFile(finalFile));
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' });
      res.end(); return;
    }
    if (req.url.startsWith('/api/')) return proxyApi(req, res);
    return serveStatic(req, res);
  } catch (error) {
    res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: error.message }));
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Frontend dev server: http://127.0.0.1:${port}`);
  console.log(`Proxy /api -> ${apiTarget}`);
});
