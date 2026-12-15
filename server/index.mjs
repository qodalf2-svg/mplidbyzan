import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const LB_FILE = path.join(DATA_DIR, 'leaderboard.json');

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';

fs.mkdirSync(DATA_DIR, { recursive: true });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function readLeaderboard() {
  try {
    if (!fs.existsSync(LB_FILE)) return [];
    const raw = fs.readFileSync(LB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLeaderboard(entries) {
  const tmp = `${LB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(entries.slice(0, 300), null, 2), 'utf8');
  fs.renameSync(tmp, LB_FILE);
}

function sortLeaderboard(entries) {
  return [...entries].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.netGameWin !== a.netGameWin) return b.netGameWin - a.netGameWin;
    return b.finalRating - a.finalRating;
  });
}

// In-memory Room Mabar store (auto-pruned after 6h)
const rooms = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let tries = 0; tries < 20; tries++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars[crypto.randomInt(chars.length)];
    }
    const code = `MP${suffix}`;
    if (!rooms.has(code)) return code;
  }
  return `MP${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function pruneOldRooms() {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    if (new Date(room.createdAt).getTime() < cutoff) {
      rooms.delete(code);
    }
  }
}

setInterval(pruneOldRooms, 15 * 60 * 1000).unref();

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload terlalu besar'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON tidak valid'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Build frontend belum tersedia. Jalankan npm run build terlebih dahulu.');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isAsset = pathname.startsWith('/assets/');
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const { pathname, searchParams } = urlObj;
  const method = req.method || 'GET';

  try {
    // Health endpoint
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        service: 'mpl-id-16-0',
        activeRooms: rooms.size,
      });
    }

    // Leaderboard GET
    if (pathname === '/api/leaderboard' && method === 'GET') {
      const mode = searchParams.get('mode');
      const dateKey = searchParams.get('dateKey');
      let entries = readLeaderboard();
      if (mode === 'solo' || mode === 'daily') {
        entries = entries.filter((e) => e.mode === mode);
      }
      if (dateKey) {
        entries = entries.filter((e) => e.dateKey === dateKey);
      }
      return sendJson(res, 200, {
        entries: sortLeaderboard(entries).slice(0, 50),
      });
    }

    // Leaderboard POST
    if (pathname === '/api/leaderboard' && method === 'POST') {
      const body = await readBody(req);
      const playerName = String(body.playerName || '').trim().slice(0, 24);
      const teamTag = String(body.teamTag || 'MPL').trim().toUpperCase().slice(0, 4);
      const mode = body.mode === 'daily' ? 'daily' : 'solo';
      const era = ['all', 'classic', 'golden', 'modern'].includes(body.era)
        ? body.era
        : 'all';
      const wins = Math.max(0, Math.min(16, Number(body.wins) || 0));
      const losses = Math.max(0, Math.min(16, Number(body.losses) || 0));
      const netGameWin = Math.max(-32, Math.min(32, Number(body.netGameWin) || 0));
      const finalRating = Math.max(50, Math.min(110, Number(body.finalRating) || 80));
      const roster = Array.isArray(body.roster) ? body.roster.slice(0, 5) : [];

      if (!playerName || roster.length !== 5) {
        return sendJson(res, 400, { error: 'Data leaderboard tidak lengkap.' });
      }

      const entry = {
        id: `lb-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        playerName,
        teamTag,
        mode,
        dateKey: mode === 'daily' ? String(body.dateKey || '') : undefined,
        era,
        wins,
        losses,
        netGameWin,
        finalRating,
        roster,
        createdAt: new Date().toISOString(),
      };

      const existing = readLeaderboard();
      writeLeaderboard(sortLeaderboard([entry, ...existing]));
      return sendJson(res, 201, { entry });
    }

    // Room Mabar: Create
    if (pathname === '/api/rooms' && method === 'POST') {
      const body = await readBody(req);
      const hostName = String(body.hostName || '').trim().slice(0, 20);
      const teamTag = String(body.teamTag || 'MPL').trim().toUpperCase().slice(0, 4);
      const era = ['all', 'classic', 'golden', 'modern'].includes(body.era)
        ? body.era
        : 'all';
      if (!hostName) {
        return sendJson(res, 400, { error: 'Nama host wajib diisi.' });
      }
      const code = generateRoomCode();
      const playerId = `p-${crypto.randomBytes(4).toString('hex')}`;
      const room = {
        code,
        hostName,
        era,
        seed: `room-${code}-${crypto.randomBytes(4).toString('hex')}`,
        status: 'lobby',
        players: [
          {
            id: playerId,
            name: hostName,
            teamTag,
            ready: true,
            submitted: false,
          },
        ],
        createdAt: new Date().toISOString(),
      };
      rooms.set(code, room);
      return sendJson(res, 201, { room, playerId });
    }

    // Room Mabar: Dynamic routes /api/rooms/:code[/action]
    const roomMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)(?:\/(join|start|submit))?$/);
    if (roomMatch) {
      const code = roomMatch[1].toUpperCase();
      const action = roomMatch[2];
      const room = rooms.get(code);
      if (!room) {
        return sendJson(res, 404, { error: `Room ${code} tidak ditemukan atau sudah expired.` });
      }

      if (!action && method === 'GET') {
        return sendJson(res, 200, { room });
      }

      if (action === 'join' && method === 'POST') {
        if (room.players.length >= 16) {
          return sendJson(res, 400, { error: 'Room sudah penuh (maksimal 16 pemain).' });
        }
        const body = await readBody(req);
        const playerName = String(body.playerName || '').trim().slice(0, 20);
        const teamTag = String(body.teamTag || 'MPL').trim().toUpperCase().slice(0, 4);
        if (!playerName) {
          return sendJson(res, 400, { error: 'Nama pemain wajib diisi.' });
        }
        const playerId = `p-${crypto.randomBytes(4).toString('hex')}`;
        room.players.push({
          id: playerId,
          name: playerName,
          teamTag,
          ready: true,
          submitted: false,
        });
        return sendJson(res, 200, { room, playerId });
      }

      if (action === 'start' && method === 'POST') {
        const body = await readBody(req);
        if (room.players[0]?.id !== body.playerId) {
          return sendJson(res, 403, { error: 'Hanya host yang bisa memulai draft.' });
        }
        room.status = 'drafting';
        return sendJson(res, 200, { room });
      }

      if (action === 'submit' && method === 'POST') {
        const body = await readBody(req);
        const player = room.players.find((p) => p.id === body.playerId);
        if (!player) {
          return sendJson(res, 404, { error: 'Pemain tidak ditemukan di room ini.' });
        }
        player.submitted = true;
        player.wins = Math.max(0, Math.min(16, Number(body.wins) || 0));
        player.losses = Math.max(0, Math.min(16, Number(body.losses) || 0));
        player.netGameWin = Math.max(-32, Math.min(32, Number(body.netGameWin) || 0));
        player.finalRating = Math.max(50, Math.min(110, Number(body.finalRating) || 80));
        player.roster = Array.isArray(body.roster) ? body.roster.slice(0, 5) : [];

        if (room.players.every((p) => p.submitted)) {
          room.status = 'finished';
        }
        return sendJson(res, 200, { room });
      }
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'Endpoint tidak ditemukan.' });
    }

    return serveStatic(req, res, pathname);
  } catch (err) {
    return sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Internal server error',
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[MPL ID 16-0] Server running at http://${HOST}:${PORT}`);
});
