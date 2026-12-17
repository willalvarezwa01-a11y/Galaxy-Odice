import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const ALLOWED_PLANETS = new Set([
  'mercury',
  'venus',
  'earth',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
]);

const ALLOWED_MODES = new Set(['surface', 'space']);
const ALLOWED_VEHICLES = new Set(['foot', 'rover']);
const ALLOWED_WEAPONS = new Set([
  'plasma_rifle',
  'scatter_blaster',
  'rail_sniper',
  'nova_launcher',
]);
const ALLOWED_STRUCTURES = new Set([
  'solar_panel',
  'habitat_dome',
  'mineral_extractor',
  'bio_greenhouse',
  'defense_turret',
  'comm_relay',
  'warp_beacon',
  'shield_generator',
  'rover_garage',
  'fusion_reactor',
  'missile_battery',
  'med_bay',
]);

const PLAYER_COLORS = [
  '#38bdf8',
  '#fbbf24',
  '#34d399',
  '#f472b6',
  '#a78bfa',
  '#fb7185',
  '#22d3ee',
  '#a3e635',
];

interface PlayerRecord {
  id: string;
  name: string;
  color: string;
  roomCode: string;
  mode: 'surface' | 'space';
  planetId: string;
  vehicleMode: 'foot' | 'rover';
  weapon: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  isMoving: boolean;
  updatedAt: number;
  lastChatAt: number;
  ws: WebSocket;
}

interface RoomStructure {
  id: string;
  type: string;
  planetId: string;
  x: number;
  z: number;
  rotationY: number;
  builtAt: number;
  ownerName?: string;
}

interface RoomChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  color: string;
  text: string;
  timestamp: number;
  system?: boolean;
}

interface RoomState {
  code: string;
  players: Map<string, PlayerRecord>;
  structures: RoomStructure[];
  chat: RoomChatMessage[];
  lastActiveAt: number;
}

const rooms = new Map<string, RoomState>();

function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return 'GALAXIA-1';
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16);
  return cleaned || 'GALAXIA-1';
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Explorador';
  const cleaned = raw
    .replace(/[<>"'`\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 20);
  return cleaned || 'Explorador';
}

function sanitizeChat(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, 160);
}

function clampFinite(val: unknown, min: number, max: number, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function getOrCreateRoom(code: string): RoomState {
  let room = rooms.get(code);
  if (!room) {
    room = {
      code,
      players: new Map(),
      structures: [],
      chat: [],
      lastActiveAt: Date.now(),
    };
    rooms.set(code, room);
  }
  room.lastActiveAt = Date.now();
  return room;
}

function serializePlayer(p: PlayerRecord) {
  return {
    id: p.id,
    name: p.name,
    color: p.color,
    mode: p.mode,
    planetId: p.planetId,
    vehicleMode: p.vehicleMode,
    weapon: p.weapon,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    speed: p.speed,
    isMoving: p.isMoving,
    updatedAt: p.updatedAt,
  };
}

function broadcastRoom(room: RoomState, payload: Record<string, unknown>, excludeId?: string) {
  const encoded = JSON.stringify(payload);
  for (const [pid, player] of room.players) {
    if (excludeId && pid === excludeId) continue;
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(encoded);
    }
  }
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));

  // CORS headers for cross-origin APK / hosted GitHub client access on public endpoints
  app.use('/api', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    next();
  });

  app.get('/api/health', (_req, res) => {
    let totalPlayers = 0;
    for (const r of rooms.values()) {
      totalPlayers += r.players.size;
    }
    res.json({
      ok: true,
      game: 'Odisea Solar 3D',
      rooms: rooms.size,
      players: totalPlayers,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    const list: { code: string; playersCount: number; structuresCount: number }[] = [];
    for (const r of rooms.values()) {
      if (r.players.size > 0 || r.code === 'GALAXIA-1') {
        list.push({
          code: r.code,
          playersCount: r.players.size,
          structuresCount: r.structures.length,
        });
      }
    }
    if (!rooms.has('GALAXIA-1')) {
      list.unshift({ code: 'GALAXIA-1', playersCount: 0, structuresCount: 0 });
    }
    res.json({ rooms: list.slice(0, 20) });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 32 * 1024,
  });

  server.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (url.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  const aliveSockets = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws) => {
    aliveSockets.set(ws, true);
    let currentPlayer: PlayerRecord | null = null;

    ws.on('pong', () => {
      aliveSockets.set(ws, true);
    });

    const leaveCurrentRoom = () => {
      if (!currentPlayer) return;
      const room = rooms.get(currentPlayer.roomCode);
      if (room) {
        room.players.delete(currentPlayer.id);
        room.lastActiveAt = Date.now();
        broadcastRoom(room, {
          type: 'player:left',
          playerId: currentPlayer.id,
        });
        const leaveMsg: RoomChatMessage = {
          id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          playerId: 'system',
          playerName: 'Sistema',
          color: '#94a3b8',
          text: `${currentPlayer.name} salió de la galaxia`,
          timestamp: Date.now(),
          system: true,
        };
        room.chat.push(leaveMsg);
        if (room.chat.length > 40) room.chat.shift();
        broadcastRoom(room, { type: 'chat:message', message: leaveMsg });
      }
      currentPlayer = null;
    };

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'join') {
        leaveCurrentRoom();

        const roomCode = sanitizeRoomCode(msg.roomCode);
        const room = getOrCreateRoom(roomCode);
        if (room.players.size >= 32) {
          sendJson(ws, { type: 'error', message: 'Sala llena (máx. 32 jugadores)' });
          return;
        }

        const playerId = crypto.randomUUID().slice(0, 12);
        const color = PLAYER_COLORS[room.players.size % PLAYER_COLORS.length];
        const name = sanitizeName(msg.name);
        const planetId =
          typeof msg.planetId === 'string' && ALLOWED_PLANETS.has(msg.planetId)
            ? msg.planetId
            : 'earth';
        const mode =
          typeof msg.mode === 'string' && ALLOWED_MODES.has(msg.mode)
            ? (msg.mode as 'surface' | 'space')
            : 'surface';
        const vehicleMode =
          typeof msg.vehicleMode === 'string' && ALLOWED_VEHICLES.has(msg.vehicleMode)
            ? (msg.vehicleMode as 'foot' | 'rover')
            : 'foot';
        const weapon =
          typeof msg.weapon === 'string' && ALLOWED_WEAPONS.has(msg.weapon)
            ? msg.weapon
            : 'plasma_rifle';

        currentPlayer = {
          id: playerId,
          name,
          color,
          roomCode,
          mode,
          planetId,
          vehicleMode,
          weapon,
          x: clampFinite(msg.x, -4000, 4000, 0),
          y: clampFinite(msg.y, -500, 2000, 4),
          z: clampFinite(msg.z, -4000, 4000, 12),
          yaw: clampFinite(msg.yaw, -100, 100, Math.PI),
          pitch: clampFinite(msg.pitch, -3.2, 3.2, 0),
          speed: clampFinite(msg.speed, 0, 1500, 0),
          isMoving: Boolean(msg.isMoving),
          updatedAt: Date.now(),
          lastChatAt: 0,
          ws,
        };

        room.players.set(playerId, currentPlayer);

        // Merge client's initial structures idempotently if room was just created empty
        if (Array.isArray(msg.structures) && room.structures.length < 150) {
          for (const rawStruct of msg.structures.slice(0, 40)) {
            if (!rawStruct || typeof rawStruct !== 'object') continue;
            const st = rawStruct as Record<string, unknown>;
            if (
              typeof st.id !== 'string' ||
              typeof st.type !== 'string' ||
              !ALLOWED_STRUCTURES.has(st.type) ||
              typeof st.planetId !== 'string' ||
              !ALLOWED_PLANETS.has(st.planetId)
            ) {
              continue;
            }
            const cleanId = st.id.slice(0, 48);
            if (!room.structures.some((existing) => existing.id === cleanId)) {
              room.structures.push({
                id: cleanId,
                type: st.type,
                planetId: st.planetId,
                x: clampFinite(st.x, -420, 420, 0),
                z: clampFinite(st.z, -420, 420, 0),
                rotationY: clampFinite(st.rotationY, -Math.PI * 4, Math.PI * 4, 0),
                builtAt: clampFinite(st.builtAt, 0, Date.now() + 60000, Date.now()),
                ownerName: name,
              });
            }
          }
        }

        const otherPlayers = [];
        for (const [pid, p] of room.players) {
          if (pid !== playerId) otherPlayers.push(serializePlayer(p));
        }

        sendJson(ws, {
          type: 'welcome',
          playerId,
          roomCode,
          color,
          players: otherPlayers,
          structures: room.structures,
          chat: room.chat,
        });

        broadcastRoom(
          room,
          {
            type: 'player:joined',
            player: serializePlayer(currentPlayer),
          },
          playerId,
        );

        const joinMsg: RoomChatMessage = {
          id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          playerId: 'system',
          playerName: 'Sistema',
          color: '#38bdf8',
          text: `${name} aterrizó en ${roomCode}`,
          timestamp: Date.now(),
          system: true,
        };
        room.chat.push(joinMsg);
        if (room.chat.length > 40) room.chat.shift();
        broadcastRoom(room, { type: 'chat:message', message: joinMsg });
        return;
      }

      if (!currentPlayer) return;
      const room = rooms.get(currentPlayer.roomCode);
      if (!room) return;
      room.lastActiveAt = Date.now();

      if (msg.type === 'state') {
        if (typeof msg.mode === 'string' && ALLOWED_MODES.has(msg.mode)) {
          currentPlayer.mode = msg.mode as 'surface' | 'space';
        }
        if (typeof msg.planetId === 'string' && ALLOWED_PLANETS.has(msg.planetId)) {
          currentPlayer.planetId = msg.planetId;
        }
        if (typeof msg.vehicleMode === 'string' && ALLOWED_VEHICLES.has(msg.vehicleMode)) {
          currentPlayer.vehicleMode = msg.vehicleMode as 'foot' | 'rover';
        }
        if (typeof msg.weapon === 'string' && ALLOWED_WEAPONS.has(msg.weapon)) {
          currentPlayer.weapon = msg.weapon;
        }
        currentPlayer.x = clampFinite(msg.x, -4000, 4000, currentPlayer.x);
        currentPlayer.y = clampFinite(msg.y, -500, 2000, currentPlayer.y);
        currentPlayer.z = clampFinite(msg.z, -4000, 4000, currentPlayer.z);
        currentPlayer.yaw = clampFinite(msg.yaw, -100, 100, currentPlayer.yaw);
        currentPlayer.pitch = clampFinite(msg.pitch, -3.2, 3.2, currentPlayer.pitch);
        currentPlayer.speed = clampFinite(msg.speed, 0, 1500, 0);
        currentPlayer.isMoving = Boolean(msg.isMoving);
        currentPlayer.updatedAt = Date.now();

        broadcastRoom(
          room,
          {
            type: 'player:state',
            player: serializePlayer(currentPlayer),
          },
          currentPlayer.id,
        );
      } else if (msg.type === 'fire') {
        const planetId =
          typeof msg.planetId === 'string' && ALLOWED_PLANETS.has(msg.planetId)
            ? msg.planetId
            : currentPlayer.planetId;
        const mode =
          typeof msg.mode === 'string' && ALLOWED_MODES.has(msg.mode)
            ? msg.mode
            : currentPlayer.mode;
        broadcastRoom(
          room,
          {
            type: 'player:fire',
            playerId: currentPlayer.id,
            mode,
            planetId,
            weapon:
              typeof msg.weapon === 'string' && ALLOWED_WEAPONS.has(msg.weapon)
                ? msg.weapon
                : currentPlayer.weapon,
            ox: clampFinite(msg.ox, -4000, 4000, currentPlayer.x),
            oy: clampFinite(msg.oy, -500, 2000, currentPlayer.y + 1.4),
            oz: clampFinite(msg.oz, -4000, 4000, currentPlayer.z),
            dx: clampFinite(msg.dx, -1, 1, 0),
            dy: clampFinite(msg.dy, -1, 1, 0),
            dz: clampFinite(msg.dz, -1, 1, 1),
          },
          currentPlayer.id,
        );
      } else if (msg.type === 'structure:place') {
        const st = msg.structure as Record<string, unknown> | undefined;
        if (!st || typeof st !== 'object') return;
        if (
          typeof st.id !== 'string' ||
          typeof st.type !== 'string' ||
          !ALLOWED_STRUCTURES.has(st.type) ||
          typeof st.planetId !== 'string' ||
          !ALLOWED_PLANETS.has(st.planetId)
        ) {
          return;
        }
        const cleanId = st.id.slice(0, 48);
        if (room.structures.some((s) => s.id === cleanId)) return;
        if (room.structures.length >= 250) {
          room.structures.shift();
        }
        const placed: RoomStructure = {
          id: cleanId,
          type: st.type,
          planetId: st.planetId,
          x: clampFinite(st.x, -420, 420, 0),
          z: clampFinite(st.z, -420, 420, 0),
          rotationY: clampFinite(st.rotationY, -Math.PI * 4, Math.PI * 4, 0),
          builtAt: Date.now(),
          ownerName: currentPlayer.name,
        };
        room.structures.push(placed);
        broadcastRoom(room, {
          type: 'structure:placed',
          structure: placed,
          builderName: currentPlayer.name,
        });
      } else if (msg.type === 'chat') {
        const now = Date.now();
        if (now - currentPlayer.lastChatAt < 600) return;
        const text = sanitizeChat(msg.text);
        if (!text) return;
        currentPlayer.lastChatAt = now;
        const chatMsg: RoomChatMessage = {
          id: `msg_${now}_${Math.random().toString(36).slice(2, 6)}`,
          playerId: currentPlayer.id,
          playerName: currentPlayer.name,
          color: currentPlayer.color,
          text,
          timestamp: now,
        };
        room.chat.push(chatMsg);
        if (room.chat.length > 40) room.chat.shift();
        broadcastRoom(room, { type: 'chat:message', message: chatMsg });
      }
    });

    ws.on('close', leaveCurrentRoom);
    ws.on('error', leaveCurrentRoom);
  });

  // Heartbeat & idle room cleanup
  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      if (aliveSockets.get(client) === false) {
        client.terminate();
        continue;
      }
      aliveSockets.set(client, false);
      client.ping();
    }
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (code !== 'GALAXIA-1' && room.players.size === 0 && now - room.lastActiveAt > 30 * 60 * 1000) {
        rooms.delete(code);
      }
    }
  }, 25000);

  wss.on('close', () => clearInterval(heartbeat));

  const distDir = path.resolve(import.meta.dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start';

  if (isProd && fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(express.static(distDir));
    app.get('/{*path}', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const viteMod = await import('vite');
    const vite = await viteMod.createServer({
      server: {
        middlewareMode: true,
        hmr: {
          server,
          path: '/vite-hmr',
        },
        ws: {
          server,
          path: '/vite-hmr',
        },
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, HOST, () => {
    console.log(`Odisea Solar 3D Multiplayer Server running on http://${HOST}:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start Odisea Solar 3D server:', err);
  process.exit(1);
});
