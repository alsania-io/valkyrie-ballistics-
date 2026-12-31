import type {
  EmotePayload,
  MapId,
  MoveSyncPayload,
  RoomStatePayload,
  RoomSummary,
  ShotPayload,
  SquadMemberConfig,
  TacticalDeployPayload,
  TurnEndPayload,
} from '../shared/types';

type EventMap = {
  connected: { clientId: string; rooms: RoomSummary[] };
  'room:list': RoomSummary[];
  'room:joined': { slot: 0 | 1; state: RoomStatePayload };
  'room:state': RoomStatePayload;
  'room:start': RoomStatePayload;
  'room:rematch_state': { votes: (0 | 1)[] };
  'room:error': { message: string };
  'turn:move': MoveSyncPayload;
  'turn:fire': ShotPayload;
  'turn:tactical': TacticalDeployPayload;
  'turn:end': TurnEndPayload;
  'chat:emote': EmotePayload;
  disconnected: void;
};

type Listener<K extends keyof EventMap> = (data: EventMap[K]) => void;

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private listeners = new Map<string, Set<(data: unknown) => void>>();
  private reconnectTimer: number | null = null;
  private manualClose = false;
  public connected = false;
  public clientId: string | null = null;
  public mySlot: 0 | 1 | null = null;

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.manualClose = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      if (this.reconnectTimer !== null) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.send('room:list', {});
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg?.type === 'connected') {
          this.clientId = msg.payload?.clientId || null;
        }
        if (msg?.type === 'room:joined') {
          this.mySlot = msg.payload?.slot ?? null;
        }
        this.emit(msg?.type, msg?.payload);
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onclose = () => {
      this.connected = false;
      this.ws = null;
      this.emit('disconnected', undefined);
      if (!this.manualClose && this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, 2500);
      }
    };

    ws.onerror = () => {
      // Closed handler triggers reconnect
    };
  }

  disconnect(): void {
    this.manualClose = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.mySlot = null;
  }

  on<K extends keyof EventMap>(event: K, fn: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const wrapped = fn as (data: unknown) => void;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  private emit(event: string, data: unknown): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      fn(data);
    }
  }

  send(type: string, payload: unknown): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type, payload }));
  }

  requestRooms(): void {
    this.send('room:list', {});
  }

  createRoom(params: {
    name: string;
    callsign: string;
    mapId: MapId;
    squadSize: number;
    ranked: boolean;
    tokens: number;
    squad: SquadMemberConfig[];
  }): void {
    this.send('room:create', params);
  }

  joinRoom(params: {
    roomCode: string;
    callsign: string;
    tokens: number;
    squad: SquadMemberConfig[];
  }): void {
    this.send('room:join', params);
  }

  quickMatch(params: {
    callsign: string;
    mapId: MapId;
    squadSize: number;
    ranked: boolean;
    tokens: number;
    squad: SquadMemberConfig[];
  }): void {
    this.send('room:quickmatch', params);
  }

  requestRematch(): void {
    this.send('room:rematch', {});
  }

  proposeBet(amount: number): void {
    this.send('room:bet_propose', { amount });
  }

  acceptBet(): void {
    this.send('room:bet_accept', {});
  }

  declineBet(): void {
    this.send('room:bet_decline', {});
  }

  setReady(ready: boolean): void {
    this.send('room:ready', { ready });
  }

  leaveRoom(): void {
    this.mySlot = null;
    this.send('room:leave', {});
  }

  syncMove(payload: MoveSyncPayload): void {
    this.send('turn:move', payload);
  }

  sendFire(payload: Omit<ShotPayload, 'turnSeq' | 'wind'>): void {
    this.send('turn:fire', payload);
  }

  sendTacticalDeploy(payload: Omit<TacticalDeployPayload, 'turnSeq' | 'wind'>): void {
    this.send('turn:tactical', payload);
  }

  sendTurnEnd(turnSeq: number): void {
    this.send('turn:end', { turnSeq });
  }

  sendMatchOver(): void {
    this.send('match:over', {});
  }

  sendEmote(text: string, unitId?: string): void {
    this.send('chat:emote', { text, unitId });
  }
}

export const mpClient = new MultiplayerClient();
