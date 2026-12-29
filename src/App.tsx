import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Home, Play, RotateCcw, Trophy } from 'lucide-react';
import { auth } from './firebase';
import {
  claimSeasonReward,
  loadOrCreateProfile,
  recordMatchResult,
  saveSquadCustomization,
  signInWithGoogle,
  signOutPlayer,
} from './net/firebaseService';
import { mpClient } from './net/multiplayer';
import { computeTier, RIVAL_SQUAD } from './shared/catalog';
import type {
  AiDifficulty,
  AppScreen,
  HudSnapshot,
  MapId,
  MatchSummary,
  PlayerProfile,
  RoomStatePayload,
  SquadMemberConfig,
} from './shared/types';
import { ValkyrieGameEngine } from './game/engine';
import {
  loadLocalCallsign,
  loadLocalSquad,
  loadLocalStats,
  saveLocalCallsign,
  saveLocalSquad,
  saveLocalStats,
} from './game/storage';
import { gameAudio } from './game/voice';
import { TitleScreen } from './components/TitleScreen';
import { GameHud } from './components/GameHud';
import { ArmoryModal } from './components/ArmoryModal';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { LeaderboardModal } from './components/LeaderboardModal';
import { HeroineAvatar } from './components/HeroineAvatar';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ValkyrieGameEngine | null>(null);

  const [screen, setScreen] = useState<AppScreen>('TITLE_MENU');
  const [selectedMap, setSelectedMap] = useState<MapId>('skyport');
  const [squadSize, setSquadSize] = useState<number>(3);
  const [difficulty, setDifficulty] = useState<AiDifficulty>('veteran');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);
  const [isMuted, setIsMuted] = useState(false);

  // Player state (cloud profile when signed in, seamless localStorage fallback for guests)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [localCallsign, setLocalCallsign] = useState<string>(() => loadLocalCallsign());
  const [localSquad, setLocalSquad] = useState<SquadMemberConfig[]>(() => loadLocalSquad());
  const [localStats, setLocalStats] = useState(() => loadLocalStats());
  const [savingSquad, setSavingSquad] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const activeCallsign = profile?.callsign || localCallsign;
  const activeSquad = profile?.squad || localSquad;
  const activeRating = profile?.rating ?? localStats.rating;
  const activeWins = profile?.wins ?? localStats.wins;
  const activeLosses = profile?.losses ?? localStats.losses;
  const activeTier = computeTier(activeRating);
  const activeClaimed = profile?.claimedRewards ?? localStats.claimedRewards;

  const profileRef = useRef<PlayerProfile | null>(null);
  profileRef.current = profile;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  // Auth readiness gate + Firestore profile sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setProfile(null);
        return;
      }
      try {
        const loaded = await loadOrCreateProfile(
          user.uid,
          user.displayName,
          loadLocalSquad(),
          loadLocalCallsign()
        );
        setProfile(loaded);
        setLocalCallsign(loaded.callsign);
        setLocalSquad(loaded.squad);
        saveLocalCallsign(loaded.callsign);
        saveLocalSquad(loaded.squad);
      } catch (err) {
        console.error('Profile sync failed:', err);
        showToast('Could not sync cloud profile. Playing with local squad.');
      }
    });
    return () => unsub();
  }, [showToast]);

  // Mount isolated 60 FPS canvas engine once
  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new ValkyrieGameEngine(canvasRef.current, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onMatchOver: (summary) => {
        setMatchSummary(summary);
        setScreen('GAME_OVER');

        // Persist match result to Firestore (when signed in) AND localStorage
        const dmg = summary.team0Damage;
        const delta = summary.ratingDelta;
        const curLocal = loadLocalStats();
        const nextLocal = {
          ...curLocal,
          rating: Math.max(0, curLocal.rating + delta),
          wins: curLocal.wins + (summary.won ? 1 : 0),
          losses: curLocal.losses + (summary.won ? 0 : 1),
          damageDealt: curLocal.damageDealt + dmg,
        };
        setLocalStats(nextLocal);
        saveLocalStats(nextLocal);

        const activeProfile = profileRef.current;
        if (activeProfile && summary.mode !== 'local_versus') {
          void recordMatchResult(activeProfile, {
            mode: summary.mode,
            mapId: summary.mapId,
            won: summary.won,
            damageDealt: dmg,
            ratingDelta: delta,
          })
            .then((updated) => setProfile(updated))
            .catch((err) => {
              console.error('Match record error:', err);
            });
        }
      },
      onPauseToggle: () => {
        setScreen((prev) => {
          if (prev === 'PLAYING') {
            engine.setPaused(true);
            return 'PAUSED';
          }
          if (prev === 'PAUSED') {
            engine.setPaused(false);
            return 'PLAYING';
          }
          return prev;
        });
      },
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      showToast('Signed in! Squad and rankings synced.');
    } catch (err) {
      console.error('Sign in failed:', err);
      showToast('Sign-in was cancelled or blocked.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutPlayer();
    setProfile(null);
    showToast('Signed out. Local squad remains saved.');
  };

  const handleToggleMute = () => {
    const next = gameAudio.toggleMute();
    setIsMuted(next);
  };

  const startSoloAi = useCallback(() => {
    gameAudio.unlock();
    setMatchSummary(null);
    setScreen('PLAYING');
    engineRef.current?.startMatch({
      mode: 'solo_ai',
      mapId: selectedMap,
      squadSize,
      difficulty,
      team0Squad: activeSquad,
      team1Squad: RIVAL_SQUAD,
      team0Label: activeCallsign,
      team1Label: `${difficulty[0].toUpperCase()}${difficulty.slice(1)} AI`,
    });
  }, [selectedMap, squadSize, difficulty, activeSquad, activeCallsign]);

  const startLocalVersus = useCallback(() => {
    gameAudio.unlock();
    setMatchSummary(null);
    setScreen('PLAYING');
    engineRef.current?.startMatch({
      mode: 'local_versus',
      mapId: selectedMap,
      squadSize,
      team0Squad: activeSquad,
      team1Squad: RIVAL_SQUAD,
      team0Label: activeCallsign,
      team1Label: 'Player 2',
    });
  }, [selectedMap, squadSize, activeSquad, activeCallsign]);

  const startOnlineMatch = useCallback((state: RoomStatePayload, mySlot: 0 | 1) => {
    gameAudio.unlock();
    const m0 = state.members.find((m) => m.slot === 0);
    const m1 = state.members.find((m) => m.slot === 1);
    setMatchSummary(null);
    setScreen('PLAYING');
    engineRef.current?.startMatch({
      mode: state.ranked ? 'online_ranked' : 'online_casual',
      mapId: state.mapId,
      squadSize: state.squadSize,
      seed: state.seed,
      initialWind: state.wind,
      myOnlineSlot: mySlot,
      onlineRoomCode: state.roomCode,
      team0Squad: m0?.squad?.length ? m0.squad : activeSquad,
      team1Squad: m1?.squad?.length ? m1.squad : RIVAL_SQUAD,
      team0Label: m0?.callsign || 'Team 1',
      team1Label: m1?.callsign || 'Team 2',
    });
  }, [activeSquad]);

  const handleSaveSquad = async (newCallsign: string, newSquad: SquadMemberConfig[]) => {
    setSavingSquad(true);
    try {
      const cleanCs = saveLocalCallsign(newCallsign);
      saveLocalSquad(newSquad);
      setLocalCallsign(cleanCs);
      setLocalSquad(newSquad);

      if (profile && authUser) {
        const res = await saveSquadCustomization(authUser.uid, cleanCs, newSquad);
        setProfile({
          ...profile,
          callsign: res.callsign,
          squad: res.squad,
          favoriteAgent: res.favoriteAgent,
        });
      }
    } catch (err) {
      console.error('Save squad error:', err);
      showToast('Saved locally; cloud sync encountered an error.');
    } finally {
      setSavingSquad(false);
    }
  };

  const handleClaimReward = async (rewardId: string) => {
    if (profile && authUser) {
      const next = await claimSeasonReward(authUser.uid, rewardId, profile.claimedRewards);
      setProfile({ ...profile, claimedRewards: next });
      showToast('Seasonal reward claimed!');
    } else {
      const cur = loadLocalStats();
      if (!cur.claimedRewards.includes(rewardId)) {
        const next = { ...cur, claimedRewards: [...cur.claimedRewards, rewardId] };
        saveLocalStats(next);
        setLocalStats(next);
        showToast('Reward claimed locally!');
      }
    }
  };

  const handlePause = () => {
    engineRef.current?.setPaused(true);
    setScreen('PAUSED');
  };

  const handleResume = () => {
    engineRef.current?.setPaused(false);
    setScreen('PLAYING');
  };

  const handleRestart = () => {
    setMatchSummary(null);
    setScreen('PLAYING');
    engineRef.current?.restartMatch();
  };

  const handleReturnHome = () => {
    engineRef.current?.setPaused(true);
    mpClient.leaveRoom();
    setMatchSummary(null);
    setScreen('TITLE_MENU');
  };

  const isInMatch = screen === 'PLAYING' || screen === 'PAUSED' || screen === 'GAME_OVER';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#07101c]">
      {/* Isolated persistent 60 FPS canvas viewport */}
      <div className={`absolute inset-0 ${isInMatch ? 'block' : 'hidden'}`}>
        <canvas ref={canvasRef} className="block w-full h-full touch-none cursor-crosshair" />
      </div>

      {/* Title Screen & Sub-modals */}
      {!isInMatch && (
        <TitleScreen
          callsign={activeCallsign}
          rating={activeRating}
          tier={activeTier}
          squad={activeSquad}
          selectedMap={selectedMap}
          squadSize={squadSize}
          difficulty={difficulty}
          isSignedIn={Boolean(authUser)}
          isMuted={isMuted}
          authBusy={authBusy}
          onSelectMap={setSelectedMap}
          onSelectSquadSize={setSquadSize}
          onSelectDifficulty={setDifficulty}
          onQuickPlay={startSoloAi}
          onLocalVersus={startLocalVersus}
          onOpenMultiplayer={() => setScreen('LOBBY')}
          onOpenArmory={() => setScreen('ARMORY')}
          onOpenLeaderboard={() => setScreen('LEADERBOARD')}
          onToggleMute={handleToggleMute}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
        />
      )}

      {screen === 'ARMORY' && (
        <ArmoryModal
          callsign={activeCallsign}
          squad={activeSquad}
          saving={savingSquad}
          isSignedIn={Boolean(authUser)}
          onSave={handleSaveSquad}
          onClose={() => setScreen('TITLE_MENU')}
        />
      )}

      {screen === 'LOBBY' && (
        <MultiplayerLobby
          callsign={activeCallsign}
          squad={activeSquad}
          selectedMap={selectedMap}
          squadSize={squadSize}
          onStartOnlineMatch={startOnlineMatch}
          onClose={() => setScreen('TITLE_MENU')}
        />
      )}

      {screen === 'LEADERBOARD' && (
        <LeaderboardModal
          currentUserId={authUser?.uid ?? null}
          callsign={activeCallsign}
          rating={activeRating}
          wins={activeWins}
          losses={activeLosses}
          tier={activeTier}
          claimedRewards={activeClaimed}
          isSignedIn={Boolean(authUser)}
          onClaimReward={handleClaimReward}
          onSignIn={handleSignIn}
          onClose={() => setScreen('TITLE_MENU')}
        />
      )}

      {/* Low-occlusion active HUD */}
      {screen === 'PLAYING' && hud && (
        <GameHud hud={hud} engine={engineRef.current} onPause={handlePause} />
      )}

      {/* Pause Modal */}
      {screen === 'PAUSED' && (
        <div className="fixed inset-0 z-30 bg-[#050b14]/78 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0c192b] border border-slate-700/80 rounded-2xl p-6 text-center space-y-5 shadow-2xl">
            <h2 className="font-[var(--font-display)] text-2xl font-bold text-white">Paused</h2>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleResume}
                className="h-11 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#07101c] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume Match</span>
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="h-11 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Match</span>
              </button>
              <button
                type="button"
                onClick={handleReturnHome}
                className="h-11 rounded-lg border border-slate-600/80 hover:bg-slate-800 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Exit to Menu</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Match Victory / Game Over Modal */}
      {screen === 'GAME_OVER' && matchSummary && (
        <div className="fixed inset-0 z-30 bg-[#050b14]/82 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0c192b] border border-slate-700/80 rounded-2xl p-6 text-center space-y-5 shadow-2xl">
            <div>
              <div className={`text-xs font-semibold tracking-wide ${matchSummary.won ? 'text-emerald-300' : 'text-rose-300'}`}>
                {matchSummary.winnerTeam === 'draw' ? 'Match Drawn' : matchSummary.won ? 'Victory' : 'Defeat'}
              </div>
              <h2 className="font-[var(--font-display)] text-3xl font-extrabold text-white mt-1">
                {matchSummary.won ? 'Flawless Victory' : 'Round Complete'}
              </h2>
            </div>

            <div className="flex items-center justify-center gap-3 bg-[#081322] border border-slate-700/70 rounded-xl p-3.5">
              <HeroineAvatar
                member={matchSummary.mvpConfig}
                size="lg"
                pose={matchSummary.won ? 'victory' : 'crit'}
              />
              <div className="text-left">
                <div className="text-xs text-amber-300 font-semibold">Match MVP</div>
                <div className="text-sm font-bold text-white">
                  {matchSummary.mvpName}
                  <span className="ml-2 font-[var(--font-mono)] text-xs text-slate-300 tabular-nums">
                    {matchSummary.mvpDamage} DMG
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="bg-[#081322] rounded-lg p-2.5 border border-slate-700/60">
                <div className="text-[11px] text-slate-400">Turns</div>
                <div className="font-[var(--font-mono)] text-lg font-bold text-white tabular-nums">
                  {matchSummary.turnsPlayed}
                </div>
              </div>
              <div className="bg-[#081322] rounded-lg p-2.5 border border-slate-700/60">
                <div className="text-[11px] text-slate-400">Damage</div>
                <div className="font-[var(--font-mono)] text-lg font-bold text-emerald-300 tabular-nums">
                  {matchSummary.team0Damage}
                </div>
              </div>
              <div className="bg-[#081322] rounded-lg p-2.5 border border-slate-700/60">
                <div className="text-[11px] text-slate-400">Rating</div>
                <div className={`font-[var(--font-mono)] text-lg font-bold tabular-nums ${matchSummary.ratingDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {matchSummary.ratingDelta >= 0 ? `+${matchSummary.ratingDelta}` : matchSummary.ratingDelta}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleRestart}
                className="flex-1 h-11 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#07101c] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => setScreen('LEADERBOARD')}
                className="h-11 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                <span>Rankings</span>
              </button>
              <button
                type="button"
                onClick={handleReturnHome}
                className="h-11 px-4 rounded-lg border border-slate-600 hover:bg-slate-800 text-slate-200 font-semibold text-sm cursor-pointer"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle transient feedback toast */}
      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-[#0c192b] border border-emerald-400/50 text-emerald-100 text-xs font-medium px-4 py-2 rounded-lg shadow-xl pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
