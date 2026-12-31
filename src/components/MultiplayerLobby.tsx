import { useCallback, useEffect, useRef, useState } from 'react';
import { Coins, Copy, Plus, RefreshCw, Users, X, Zap } from 'lucide-react';
import { BET_TIERS, MAPS } from '../shared/catalog';
import type { MapId, RoomStatePayload, RoomSummary, SquadMemberConfig } from '../shared/types';
import { mpClient } from '../net/multiplayer';
import { HeroineAvatar } from './HeroineAvatar';

interface MultiplayerLobbyProps {
  callsign: string;
  squad: SquadMemberConfig[];
  tokens: number;
  selectedMap: MapId;
  squadSize: number;
  autoQuickMatch?: boolean;
  onClearAutoQuickMatch?: () => void;
  onStartOnlineMatch: (state: RoomStatePayload, mySlot: 0 | 1) => void;
  onClose: () => void;
}

export function MultiplayerLobby({
  callsign,
  squad,
  tokens,
  selectedMap,
  squadSize,
  autoQuickMatch,
  onClearAutoQuickMatch,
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
  const quickMatchDispatchedRef = useRef(false);

  const triggerQuickMatch = useCallback(() => {
    setErrorMsg(null);
    mpClient.quickMatch({
      callsign,
      mapId,
      squadSize: size,
      ranked,
      tokens,
      squad,
    });
  }, [callsign, mapId, size, ranked, tokens, squad]);

  useEffect(() => {
    mpClient.connect();
    const unsubs = [
      mpClient.on('connected', (data) => {
        setRooms(data.rooms || []);
        if (autoQuickMatch && !quickMatchDispatchedRef.current) {
          quickMatchDispatchedRef.current = true;
          triggerQuickMatch();
          onClearAutoQuickMatch?.();
        }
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
    if (autoQuickMatch && mpClient.connected && !quickMatchDispatchedRef.current) {
      quickMatchDispatchedRef.current = true;
      triggerQuickMatch();
      onClearAutoQuickMatch?.();
    }
    return () => {
      for (const u of unsubs) u();
    };
  }, [onStartOnlineMatch, autoQuickMatch, onClearAutoQuickMatch, triggerQuickMatch]);

  const handleCreate = () => {
    setErrorMsg(null);
    mpClient.createRoom({
      name: roomName,
      callsign,
      mapId,
      squadSize: size,
      ranked,
      tokens,
      squad,
    });
  };

  const handleJoin = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setErrorMsg(null);
    mpClient.joinRoom({ roomCode: clean, callsign, tokens, squad });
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

              {!opponent && me?.ready && activeRoom.name.startsWith('Quick Match') && (
                <div className="px-4 py-2.5 rounded-lg bg-amber-500/12 border border-amber-400/45 text-xs text-amber-100 flex items-center justify-between gap-3">
                  <span>Searching for a challenger… The next Quick Match player will auto-launch this duel.</span>
                  <span className="font-[var(--font-mono)] text-amber-300 font-bold shrink-0">AUTO-READY</span>
                </div>
              )}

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
                          <div className="mt-1 flex items-baseline justify-between gap-2">
                            <span className="font-[var(--font-display)] text-lg font-bold text-white truncate">
                              {member.callsign}
                            </span>
                            <span className="font-[var(--font-mono)] text-xs font-bold text-amber-300 tabular-nums shrink-0">
                              {member.tokens} TKN
                            </span>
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

              {/* Mutual Winner-Takes-All Wager Negotiation Panel */}
              <div className="p-4 rounded-xl bg-[#081322] border border-amber-400/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-amber-200">
                    <Coins className="w-4 h-4 text-amber-300" />
                    <span>Winner-Takes-All Token Bet</span>
                  </div>
                  <div className="font-[var(--font-mono)] text-xs font-bold text-white tabular-nums">
                    {activeRoom.agreedBet > 0
                      ? `Locked Pot: ${activeRoom.agreedBet * 2} TKN (${activeRoom.agreedBet} each)`
                      : 'No active wager'}
                  </div>
                </div>

                {activeRoom.betProposal && (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-amber-500/12 border border-amber-400/50">
                    <div className="text-xs text-amber-100">
                      <span className="font-bold">
                        {activeRoom.members.find((m) => m.slot === activeRoom.betProposal?.proposedBy)?.callsign || 'Opponent'}
                      </span>{' '}
                      proposed a <span className="font-[var(--font-mono)] font-bold text-white">{activeRoom.betProposal.amount} TKN</span> bet
                      {activeRoom.betProposal.amount > 0 ? ` (Pot: ${activeRoom.betProposal.amount * 2} TKN)` : ' (Friendly match)'}.
                    </div>
                    {mySlot !== null && !activeRoom.betProposal.acceptedBy.includes(mySlot) ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => mpClient.acceptBet()}
                          className="h-9 px-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#07101c] text-xs font-bold cursor-pointer"
                        >
                          Accept Bet
                        </button>
                        <button
                          type="button"
                          onClick={() => mpClient.declineBet()}
                          className="h-9 px-3.5 rounded-lg border border-slate-600 text-slate-200 hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] font-semibold text-amber-300">
                        Waiting for opponent to agree…
                      </span>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-slate-400 mr-1">Propose stake:</span>
                  {BET_TIERS.map((amt) => {
                    const maxAllowed = opponent ? Math.min(tokens, opponent.tokens) : tokens;
                    const disabled = amt > maxAllowed;
                    const isAgreed = activeRoom.agreedBet === amt && !activeRoom.betProposal;
                    return (
                      <button
                        key={amt}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          setErrorMsg(null);
                          mpClient.proposeBet(amt);
                        }}
                        className={`h-8 px-3 rounded-md font-[var(--font-mono)] text-xs font-bold border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed tabular-nums ${
                          isAgreed
                            ? 'bg-amber-400 text-[#07101c] border-amber-300'
                            : 'bg-[#0c192b] border-slate-600 text-slate-200 hover:border-amber-400'
                        }`}
                      >
                        {amt === 0 ? 'No Bet' : `${amt} TKN`}
                      </button>
                    );
                  })}
                </div>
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
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-400/40">
                <div>
                  <div className="text-sm font-bold text-white">One-Tap Quick Match</div>
                  <div className="text-xs text-slate-300">
                    Instantly join an open room or host an auto-ready duel with your selected arena and squad.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={triggerQuickMatch}
                  className="h-10 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#07101c] font-[var(--font-display)] font-extrabold text-sm flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <Zap className="w-4 h-4 fill-current" />
                  <span>Quick Match Now</span>
                </button>
              </div>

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
                      <option value={1}>1 vs 1</option>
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
                            {r.agreedBet > 0 ? ` · Pot ${r.agreedBet * 2} TKN` : ''}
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
