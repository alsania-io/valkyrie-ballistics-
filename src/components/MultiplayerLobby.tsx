import { useEffect, useState } from 'react';
import { Copy, Plus, RefreshCw, Users, X } from 'lucide-react';
import { MAPS } from '../shared/catalog';
import type { MapId, RoomStatePayload, RoomSummary, SquadMemberConfig } from '../shared/types';
import { mpClient } from '../net/multiplayer';
import { HeroineAvatar } from './HeroineAvatar';

interface MultiplayerLobbyProps {
  callsign: string;
  squad: SquadMemberConfig[];
  selectedMap: MapId;
  squadSize: number;
  onStartOnlineMatch: (state: RoomStatePayload, mySlot: 0 | 1) => void;
  onClose: () => void;
}

export function MultiplayerLobby({
  callsign,
  squad,
  selectedMap,
  squadSize,
  onStartOnlineMatch,
  onClose,
}: MultiplayerLobbyProps) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomStatePayload | null>(null);
  const [mySlot, setMySlot] = useState<0 | 1 | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [roomName, setRoomName] = useState(`${callsign}'s Arena`);
  const [mapId, setMapId] = useState<MapId>(selectedMap);
  const [size, setSize] = useState(squadSize);
  const [ranked, setRanked] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    mpClient.connect();
    const unsubs = [
      mpClient.on('connected', (data) => {
        setRooms(data.rooms || []);
      }),
      mpClient.on('room:list', (list) => {
        setRooms(list || []);
      }),
      mpClient.on('room:joined', (data) => {
        setErrorMsg(null);
        setMySlot(data.slot);
        setActiveRoom(data.state);
      }),
      mpClient.on('room:state', (state) => {
        setActiveRoom(state);
      }),
      mpClient.on('room:start', (state) => {
        if (mpClient.mySlot !== null) {
          onStartOnlineMatch(state, mpClient.mySlot);
        }
      }),
      mpClient.on('room:error', (err) => {
        setErrorMsg(err.message);
      }),
    ];
    mpClient.requestRooms();
    return () => {
      for (const u of unsubs) u();
    };
  }, [onStartOnlineMatch]);

  const handleCreate = () => {
    setErrorMsg(null);
    mpClient.createRoom({
      name: roomName,
      callsign,
      mapId,
      squadSize: size,
      ranked,
      squad,
    });
  };

  const handleJoin = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setErrorMsg(null);
    mpClient.joinRoom({ roomCode: clean, callsign, squad });
  };

  const handleLeaveRoom = () => {
    mpClient.leaveRoom();
    setActiveRoom(null);
    setMySlot(null);
    mpClient.requestRooms();
  };

  const handleToggleReady = () => {
    if (!activeRoom || mySlot === null) return;
    const me = activeRoom.members.find((m) => m.slot === mySlot);
    mpClient.setReady(!me?.ready);
  };

  const handleCopyCode = async () => {
    if (!activeRoom) return;
    try {
      await navigator.clipboard.writeText(activeRoom.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const me = activeRoom?.members.find((m) => m.slot === mySlot);
  const opponent = activeRoom?.members.find((m) => m.slot !== mySlot);

  return (
    <div className="fixed inset-0 z-40 bg-[#050b14]/88 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl bg-[#0c192b] border border-slate-700/80 rounded-2xl overflow-hidden shadow-2xl my-auto">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-700/70">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="font-[var(--font-display)] text-xl font-bold text-white">
                Online Multiplayer
              </h2>
              <p className="text-xs text-slate-400">
                Real-time WebSocket rooms with deterministic physics sync.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (activeRoom) handleLeaveRoom();
              onClose();
            }}
            aria-label="Close Multiplayer Lobby"
            className="h-10 w-10 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 max-h-[75vh] overflow-y-auto">
          {errorMsg && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {activeRoom ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#081322] border border-slate-700/70 rounded-xl p-4">
                <div>
                  <div className="text-xs text-emerald-300 font-semibold">
                    {activeRoom.ranked ? 'Ranked Duel' : 'Casual Duel'} · {activeRoom.squadSize}v{activeRoom.squadSize} · {MAPS.find((m) => m.id === activeRoom.mapId)?.name}
                  </div>
                  <div className="font-[var(--font-display)] text-xl font-bold text-white mt-0.5">
                    {activeRoom.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="h-10 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-[var(--font-mono)] text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <span>{activeRoom.roomCode}</span>
                  <Copy className="w-3.5 h-3.5 text-emerald-300" />
                  {copied && <span className="text-[11px] font-sans text-emerald-300">Copied</span>}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[0, 1].map((slot) => {
                  const member = activeRoom.members.find((m) => m.slot === slot);
                  return (
                    <div
                      key={slot}
                      className={`p-4 rounded-xl border ${
                        member
                          ? slot === 0
                            ? 'bg-emerald-500/10 border-emerald-500/40'
                            : 'bg-rose-500/10 border-rose-500/40'
                          : 'bg-[#081322] border-dashed border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-400">
                          Team {slot + 1}
                        </span>
                        <span className="text-xs font-bold text-emerald-300">
                          {member ? (member.ready ? 'Ready' : 'Not Ready') : 'Waiting…'}
                        </span>
                      </div>
                      {member ? (
                        <>
                          <div className="mt-1 font-[var(--font-display)] text-lg font-bold text-white">
                            {member.callsign}
                          </div>
                          <div className="mt-3 flex items-center gap-2">
                            {member.squad.slice(0, activeRoom.squadSize).map((sq) => (
                              <HeroineAvatar key={sq.id} member={sq} size="md" />
                            ))}
                          </div>
                        </>
                      ) : (
                        <div className="py-6 text-sm text-slate-400 text-center">
                          Share code <span className="font-[var(--font-mono)] text-white font-bold">{activeRoom.roomCode}</span> with a friend to start.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  className="h-11 px-4 rounded-lg border border-slate-600 text-slate-200 hover:bg-slate-800 text-sm font-medium cursor-pointer"
                >
                  Leave Room
                </button>
                <button
                  type="button"
                  onClick={handleToggleReady}
                  className={`h-11 px-7 rounded-lg font-[var(--font-display)] font-bold text-sm cursor-pointer ${
                    me?.ready
                      ? 'bg-slate-700 hover:bg-slate-600 text-white'
                      : 'bg-emerald-400 hover:bg-emerald-300 text-[#07101c]'
                  }`}
                >
                  {me?.ready
                    ? opponent
                      ? 'Cancel Ready'
                      : 'Waiting for opponent…'
                    : 'Ready Up'}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Create Room */}
              <div className="md:col-span-5 space-y-4">
                <h3 className="text-sm font-bold text-white">Create Match</h3>
                <label className="block">
                  <span className="text-xs text-slate-400">Room Name</span>
                  <input
                    type="text"
                    maxLength={28}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="mt-1 w-full h-10 px-3 rounded-lg bg-[#07101c] border border-slate-600 text-white text-sm focus:border-emerald-400 focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs text-slate-400">Arena</span>
                    <select
                      value={mapId}
                      onChange={(e) => setMapId(e.target.value as MapId)}
                      className="mt-1 w-full h-10 px-2.5 rounded-lg bg-[#07101c] border border-slate-600 text-white text-sm"
                    >
                      {MAPS.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs text-slate-400">Squad Size</span>
                    <select
                      value={size}
                      onChange={(e) => setSize(Number(e.target.value))}
                      className="mt-1 w-full h-10 px-2.5 rounded-lg bg-[#07101c] border border-slate-600 text-white text-sm"
                    >
                      <option value={2}>2 vs 2</option>
                      <option value={3}>3 vs 3</option>
                      <option value={4}>4 vs 4</option>
                    </select>
                  </label>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ranked}
                    onChange={(e) => setRanked(e.target.checked)}
                    className="accent-emerald-400 w-4 h-4"
                  />
                  <span>Ranked seasonal match (+MMR)</span>
                </label>

                <button
                  type="button"
                  onClick={handleCreate}
                  className="w-full h-11 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#07101c] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Room</span>
                </button>
              </div>

              {/* Join Room by Code + Public Lobby List */}
              <div className="md:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Join Room</h3>
                  <button
                    type="button"
                    onClick={() => mpClient.requestRooms()}
                    className="text-xs text-emerald-300 hover:text-emerald-200 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Enter 5-letter code"
                    className="flex-1 h-10 px-3 rounded-lg bg-[#07101c] border border-slate-600 text-white font-[var(--font-mono)] text-sm uppercase focus:border-emerald-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleJoin(joinCode)}
                    className="h-10 px-5 rounded-lg bg-slate-200 hover:bg-white text-[#07101c] font-semibold text-sm cursor-pointer"
                  >
                    Join
                  </button>
                </div>

                <div className="divide-y divide-slate-800 border border-slate-700/70 rounded-xl bg-[#081322] max-h-60 overflow-y-auto">
                  {rooms.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      No open rooms right now. Create a room and share its code to play a friend live.
                    </div>
                  ) : (
                    rooms.map((r) => (
                      <div key={r.roomCode} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{r.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {r.hostCallsign} · {r.squadSize}v{r.squadSize} · {MAPS.find((m) => m.id === r.mapId)?.name} · {r.ranked ? 'Ranked' : 'Casual'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={r.playerCount >= 2}
                          onClick={() => handleJoin(r.roomCode)}
                          className="h-9 px-3.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-xs font-semibold cursor-pointer disabled:opacity-40 shrink-0"
                        >
                          {r.playerCount >= 2 ? 'Full' : `Join ${r.roomCode}`}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
