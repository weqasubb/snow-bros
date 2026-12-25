// Zero-dependency HTTP + WebSocket Server for Classic Snow Bros Online Co-op
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { acceptWebSocketUpgrade } from './ws.js';
import { RoomManager } from './rooms.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const SHARED_DIR = path.join(ROOT, 'shared');

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const roomManager = new RoomManager();
const wsClients = new Set();

function safeServe(baseDir, relPath, res) {
  const normalized = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(baseDir, normalized);
  if (!fullPath.startsWith(baseDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  if (pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ ok: true, ...roomManager.getStats() }));
    return;
  }

  if (pathname.startsWith('/shared/')) {
    safeServe(SHARED_DIR, pathname.slice('/shared/'.length), res);
    return;
  }

  const target = pathname === '/' ? 'index.html' : pathname.slice(1);
  safeServe(PUBLIC_DIR, target, res);
});

server.on('upgrade', (req, socket) => {
  const ws = acceptWebSocketUpgrade(req, socket);
  if (!ws) return;
  wsClients.add(ws);
  ws.on('close', () => wsClients.delete(ws));
  roomManager.attach(ws);
});

// Keepalive ping sweep every 20s
const keepalive = setInterval(() => {
  for (const ws of wsClients) {
    if (!ws.alive) {
      ws.close();
      wsClients.delete(ws);
      continue;
    }
    ws.alive = false;
    ws.ping();
  }
}, 20000);
keepalive.unref();

server.listen(PORT, HOST, () => {
  console.log(`Snow Bros Arcade server listening on http://${HOST}:${PORT}`);
  console.log(`WebSocket endpoint: ws://${HOST}:${PORT}/ws`);
});
