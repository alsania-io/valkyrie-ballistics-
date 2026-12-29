import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import type {
  EmotePayload,
  MapId,
  MoveSyncPayload,
  RoomMemberInfo,
  RoomStatePayload,
  RoomSummary,
  ShotPayload,
  SquadMemberConfig,
  TurnEndPayload,
} from './src/shared/types';
import { MAX_WIND } from './src/shared/catalog';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  slot: 0 | 1 | null;
  callsign: string;
}

interface RoomRecord {
  roomCode: string;
  name: string;
  mapId: MapId;
  squadSize: number;
  ranked: boolean;
  status: 'waiting' | 'playing' | 'finished';
  seed: number;
  activeTeam: 0 | 1;
  wind: number;
  turnSeq: number;
  createdAt: number;
  slots: [
    (RoomMemberInfo & { clientId: string | null }) | null,
    (RoomMemberInfo & { clientId: string | null }) | null
  ];
}

const rooms = new Map<string, RoomRecord>();
const clients = new Map<string, ConnectedClient>();

const VALID_MAPS = new Set<MapId>(['skyport', 'viaduct', 'citadel']);

function makeId(len = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function makeRoomCode(): string {
  let code = makeId(5);
  while (rooms.has(code)) {
    code = makeId(5);
  }
  return code;
}

function randomWind(): number {
  return Math.round((Math.random() * 2 - 1) * MAX_WIND);
}

function sanitizeText(input: unknown, fallback: string, maxLen: number): string {
  if (typeof input !== 'string') return fallback;
  const cleaned = input.replace(/[^\w \-.!?']/g, '').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeSquad(raw: unknown): SquadMemberConfig[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 4).map((m, idx) => ({
    id: sanitizeText(m?.id, `unit-${idx}`, 24),
    slotIndex: idx,
    name: sanitizeText(m?.name, `Agent ${idx + 1}`, 14),
    archetype: ['nova', 'sienna', 'lyra', 'zara'].includes(m?.archetype)
      ? m.archetype
      : (['nova', 'sienna', 'lyra', 'zara'][idx] as SquadMemberConfig['archetype']),
    outfit: ['valkyrie', 'cyber_trench', 'aviator', 'aurora', 'obsidian'].includes(m?.outfit)
      ? m.outfit
      : 'valkyrie',
    primaryColor: typeof m?.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.primaryColor)
      ? m.primaryColor
      : '#10b981',
    accentColor: typeof m?.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.accentColor)
      ? m.accentColor
      : '#34d399',
    hairColor: typeof m?.hairColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.hairColor)
      ? m.hairColor
      : '#1c202c',
    skinTone: typeof m?.skinTone === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.skinTone)
      ? m.skinTone
      : '#e8bc9a',
    voiceStyle: ['commander', 'firecracker', 'deadpan', 'diva'].includes(m?.voiceStyle)
      ? m.voiceStyle
      : 'commander',
    portraitUrl: typeof m?.portraitUrl === 'string' && m.portraitUrl.startsWith('/src/assets/images/')
      ? m.portraitUrl
      : '/src/assets/images/portrait_nova_1798583795376.jpg',
  }));
}

function send(ws: WebSocket | undefined | null, type: string, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type, payload }));
}

function serializeRoom(room: RoomRecord): RoomStatePayload {
  const members: RoomMemberInfo[] = room.slots
    .filter((s): s is RoomMemberInfo & { clientId: string | null } => s !== null)
    .map(({ clientId: _cid, ...rest }) => rest);

  return {
    roomCode: room.roomCode,
    name: room.name,
    mapId: room.mapId,
    squadSize: room.squadSize,
    ranked: room.ranked,
    status: room.status,
    seed: room.seed,
    members,
    activeTeam: room.activeTeam,
    wind: room.wind,
  };
}

function broadcastRoom(room: RoomRecord, type: string, payload: unknown, exceptClientId?: string): void {
  for (const slot of room.slots) {
    if (!slot?.clientId || slot.clientId === exceptClientId) continue;
    const client = clients.get(slot.clientId);
    if (client) send(client.ws, type, payload);
  }
}

function getRoomSummaries(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const room of rooms.values()) {
    if (room.status === 'finished') continue;
    const count = room.slots.filter((s) => s !== null && s.connected).length;
    if (count === 0) continue;
    list.push({
      roomCode: room.roomCode,
      name: room.name,
      hostCallsign: room.slots[0]?.callsign || 'Host',
      mapId: room.mapId,
      squadSize: room.squadSize,
      ranked: room.ranked,
      playerCount: count,
      status: room.status === 'playing' ? 'playing' : 'waiting',
    });
  }
  return list.slice(0, 30);
}

function broadcastRoomList(): void {
  const summary = getRoomSummaries();
  for (const client of clients.values()) {
    if (!client.roomCode) {
      send(client.ws, 'room:list', summary);
    }
  }
}

function detachClientFromRoom(client: ConnectedClient): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  const slotIdx = client.slot;
  client.roomCode = null;
  client.slot = null;
  if (!room || slotIdx === null) return;

  const entry = room.slots[slotIdx];
  if (entry && entry.clientId === client.id) {
    if (room.status === 'waiting') {
      room.slots[slotIdx] = null;
      // Promote slot 1 to slot 0 if host left before start
      if (slotIdx === 0 && room.slots[1]) {
        room.slots[0] = { ...room.slots[1], slot: 0 };
        room.slots[1] = null;
        const promoted = room.slots[0].clientId ? clients.get(room.slots[0].clientId) : null;
        if (promoted) promoted.slot = 0;
      }
    } else {
      entry.connected = false;
      entry.clientId = null;
    }
  }

  const anyConnected = room.slots.some((s) => s && s.connected);
  if (!anyConnected) {
    rooms.delete(room.roomCode);
  } else {
    broadcastRoom(room, 'room:state', serializeRoom(room));
  }
  broadcastRoomList();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size, connectedPlayers: clients.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const client: ConnectedClient = {
      id: makeId(12),
      ws,
      roomCode: null,
      slot: null,
      callsign: 'Valkyrie',
    };
    clients.set(client.id, client);
    send(ws, 'connected', { clientId: client.id, rooms: getRoomSummaries() });

    ws.on('message', (rawBuf) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(rawBuf.toString());
      } catch {
        return;
      }
      const type = msg?.type;
      const p = msg?.payload || {};

      switch (type) {
        case 'room:list': {
          send(ws, 'room:list', getRoomSummaries());
          break;
        }

        case 'room:create': {
          detachClientFromRoom(client);
          const roomCode = makeRoomCode();
          const mapId: MapId = VALID_MAPS.has(p.mapId as MapId) ? (p.mapId as MapId) : 'skyport';
          const squadSize = Math.min(4, Math.max(2, Number(p.squadSize) || 3));
          const callsign = sanitizeText(p.callsign, 'Commander', 20);
          const name = sanitizeText(p.name, `${callsign}'s Match`, 28);
          const ranked = Boolean(p.ranked);
          const squad = sanitizeSquad(p.squad);
          client.callsign = callsign;

          const room: RoomRecord = {
            roomCode,
            name,
            mapId,
            squadSize,
            ranked,
            status: 'waiting',
            seed: Math.floor(Math.random() * 1_000_000),
            activeTeam: 0,
            wind: randomWind(),
            turnSeq: 0,
            createdAt: Date.now(),
            slots: [
              {
                slot: 0,
                callsign,
                ready: true,
                connected: true,
                squad,
                clientId: client.id,
              },
              null,
            ],
          };
          rooms.set(roomCode, room);
          client.roomCode = roomCode;
          client.slot = 0;
          send(ws, 'room:joined', { slot: 0, state: serializeRoom(room) });
          broadcastRoomList();
          break;
        }

        case 'room:join': {
          const code = sanitizeText(p.roomCode, '', 8).toUpperCase();
          const room = rooms.get(code);
          if (!room) {
            send(ws, 'room:error', { message: `Room "${code}" not found.` });
            return;
          }
          detachClientFromRoom(client);

          const callsign = sanitizeText(p.callsign, 'Challenger', 20);
          const squad = sanitizeSquad(p.squad);
          client.callsign = callsign;

          let targetSlot: 0 | 1 | null = null;
          if (!room.slots[0] || !room.slots[0].connected) targetSlot = 0;
          else if (!room.slots[1] || !room.slots[1].connected) targetSlot = 1;

          if (targetSlot === null) {
            send(ws, 'room:error', { message: 'This room is already full.' });
            return;
          }

          room.slots[targetSlot] = {
            slot: targetSlot,
            callsign,
            ready: false,
            connected: true,
            squad,
            clientId: client.id,
          };
          client.roomCode = room.roomCode;
          client.slot = targetSlot;

          send(ws, 'room:joined', { slot: targetSlot, state: serializeRoom(room) });
          broadcastRoom(room, 'room:state', serializeRoom(room), client.id);
          broadcastRoomList();
          break;
        }

        case 'room:ready': {
          if (!client.roomCode || client.slot === null) return;
          const room = rooms.get(client.roomCode);
          if (!room) return;
          const member = room.slots[client.slot];
          if (!member) return;
          member.ready = Boolean(p.ready);
          broadcastRoom(room, 'room:state', serializeRoom(room));

          // Auto-start when both slots are occupied and ready
          if (room.status === 'waiting' && room.slots[0]?.ready && room.slots[1]?.ready) {
            room.status = 'playing';
            room.seed = Math.floor(Math.random() * 1_000_000);
            room.activeTeam = 0;
            room.wind = randomWind();
            room.turnSeq = 1;
            broadcastRoom(room, 'room:start', serializeRoom(room));
            broadcastRoomList();
          }
          break;
        }

        case 'room:leave': {
          detachClientFromRoom(client);
          break;
        }

        case 'turn:move': {
          if (!client.roomCode || client.slot === null) return;
          const room = rooms.get(client.roomCode);
          if (!room || room.status !== 'playing' || room.activeTeam !== client.slot) return;
          const payload: MoveSyncPayload = {
            team: client.slot,
            unitId: sanitizeText(p.unitId, '', 32),
            x: Math.max(0, Math.min(1600, Number(p.x) || 0)),
            y: Math.max(-200, Math.min(1000, Number(p.y) || 0)),
            facing: p.facing === -1 ? -1 : 1,
            aimAngle: Number.isFinite(Number(p.aimAngle)) ? Number(p.aimAngle) : 0,
            weaponId: (typeof p.weaponId === 'string' ? p.weaponId : 'bazooka') as MoveSyncPayload['weaponId'],
          };
          broadcastRoom(room, 'turn:move', payload, client.id);
          break;
        }

        case 'turn:fire': {
          if (!client.roomCode || client.slot === null) return;
          const room = rooms.get(client.roomCode);
          if (!room || room.status !== 'playing' || room.activeTeam !== client.slot) return;
          const shot: ShotPayload = {
            turnSeq: room.turnSeq,
            team: client.slot,
            unitId: sanitizeText(p.unitId, '', 32),
            weaponId: (typeof p.weaponId === 'string' ? p.weaponId : 'bazooka') as ShotPayload['weaponId'],
            x: Math.max(0, Math.min(1600, Number(p.x) || 0)),
            y: Math.max(-200, Math.min(1000, Number(p.y) || 0)),
            aimAngle: Number.isFinite(Number(p.aimAngle)) ? Number(p.aimAngle) : 0,
            facing: p.facing === -1 ? -1 : 1,
            power: Math.max(0.08, Math.min(1, Number(p.power) || 0.5)),
            targetX: typeof p.targetX === 'number' ? p.targetX : undefined,
            targetY: typeof p.targetY === 'number' ? p.targetY : undefined,
            wind: room.wind,
          };
          broadcastRoom(room, 'turn:fire', shot);
          break;
        }

        case 'turn:end': {
          if (!client.roomCode || client.slot === null) return;
          const room = rooms.get(client.roomCode);
          if (!room || room.status !== 'playing') return;
          // Guard idempotency: ignore duplicate turn:end for an old turnSeq
          const reportedSeq = Number(p.turnSeq);
          if (Number.isFinite(reportedSeq) && reportedSeq < room.turnSeq) return;
          room.activeTeam = room.activeTeam === 0 ? 1 : 0;
          room.wind = randomWind();
          room.turnSeq += 1;
          const payload: TurnEndPayload = {
            nextTeam: room.activeTeam,
            nextWind: room.wind,
            turnSeq: room.turnSeq,
          };
          broadcastRoom(room, 'turn:end', payload);
          break;
        }

        case 'match:over': {
          if (!client.roomCode || client.slot === null) return;
          const room = rooms.get(client.roomCode);
          if (!room) return;
          room.status = 'finished';
          broadcastRoomList();
          break;
        }

        case 'chat:emote': {
          if (!client.roomCode || client.slot === null) return;
          const room = rooms.get(client.roomCode);
          if (!room) return;
          const emote: EmotePayload = {
            team: client.slot,
            unitId: typeof p.unitId === 'string' ? sanitizeText(p.unitId, '', 32) : undefined,
            text: sanitizeText(p.text, 'Nice shot!', 60),
            callsign: client.callsign,
          };
          broadcastRoom(room, 'chat:emote', emote);
          break;
        }
      }
    });

    ws.on('close', () => {
      detachClientFromRoom(client);
      clients.delete(client.id);
    });

    ws.on('error', () => {
      detachClientFromRoom(client);
      clients.delete(client.id);
    });
  });

  // Periodic stale room cleanup
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      const anyConnected = room.slots.some((s) => s && s.connected);
      if (!anyConnected || now - room.createdAt > 1000 * 60 * 120) {
        rooms.delete(code);
      }
    }
  }, 60_000);

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Valkyrie Ballistics server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
