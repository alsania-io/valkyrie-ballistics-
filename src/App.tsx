import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { BarChart3, Coins, Crosshair, Film, Flame, Home, Play, RotateCcw, Trophy } from 'lucide-react';
import { auth } from './firebase';
import {
  claimDailyQuestReward,
  claimMissionBountyReward,
  claimSeasonReward,
  consumeTacticalItem,
  loadOrCreateProfile,
  purchaseCollectible,
  recordMatchResult,
  savePlayerProfileAbout,
  saveSquadCustomization,
  signInWithGoogle,
  signOutPlayer,
  syncQuestProgress,
} from './net/firebaseService';
import { mpClient } from './net/multiplayer';
import { computeTier, INITIAL_CONSUMABLES, MAPS, OUTFIT_STYLES, RIVAL_SQUAD, SEASON_REWARDS } from './shared/catalog';
import {
  applyCombatEventToQuestState,
  countReadyQuestsAndBounties,
  DAILY_ALL_BONUS_CONSUMABLE,
  DAILY_ALL_BONUS_ID,
  DAILY_ALL_BONUS_TOKENS,
  getDailyQuestsForDate,
  MISSION_BOUNTIES,
  normalizeQuestStateForToday,
} from './shared/quests';
import type {
  AiDifficulty,
  AppScreen,
  ArchetypeId,
  CombatQuestEvent,
  HudSnapshot,
  LeaderboardEntry,
  MapId,
  MatchReplay,
  MatchSummary,
  OutfitId,
  PlayerAboutInfo,
  PlayerInventory,
  PlayerProfile,
  QuestProgressState,
  RoomStatePayload,
  SquadMemberConfig,
  TacticalItemId,
  VoiceStyle,
} from './shared/types';
import { ValkyrieGameEngine } from './game/engine';
import {
  deleteSavedReplay,
  loadLocalCallsign,
  loadLocalInventory,
  loadLocalPlayerAbout,
  loadLocalQuests,
  loadLocalSquad,
  loadLocalStats,
  loadSavedReplays,
  saveLocalCallsign,
  saveLocalInventory,
  saveLocalPlayerAbout,
  saveLocalQuests,
  saveLocalSquad,
  saveLocalStats,
  saveMatchReplay,
  toggleStarReplay,
} from './game/storage';
import { gameAudio } from './game/voice';
import { TitleScreen } from './components/TitleScreen';
import { GameHud } from './components/GameHud';
import { ReplayHud } from './components/ReplayHud';
import { ReplaysModal } from './components/ReplaysModal';
import { MatchBreakdownModal } from './components/MatchBreakdownModal';
import { ArmoryModal } from './components/ArmoryModal';
import { ShopModal } from './components/ShopModal';
import { QuestsModal } from './components/QuestsModal';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { LeaderboardModal } from './components/LeaderboardModal';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { HeroineAvatar } from './components/HeroineAvatar';

function buildDeployableSquad(
  squad: SquadMemberConfig[],
  inventory: PlayerInventory
): SquadMemberConfig[] {
  const lead =
    squad.find((m) => inventory.unlockedCharacters.includes(m.archetype)) || {
      ...squad[0],
      archetype: 'nova' as ArchetypeId,
    };
  return squad.map((m, idx) => {
    const useOwn = inventory.unlockedCharacters.includes(m.archetype);
    const base = useOwn ? m : { ...lead, id: `deploy-${idx}`, slotIndex: idx, name: `${lead.name} ${idx + 1}` };
    return {
      ...base,
      outfit: inventory.unlockedOutfits.includes(base.outfit) ? base.outfit : 'valkyrie',
      voiceStyle: inventory.unlockedVoices.includes(base.voiceStyle) ? base.voiceStyle : 'commander',
    };
  });
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ValkyrieGameEngine | null>(null);

  const [screen, setScreen] = useState<AppScreen>('TITLE_MENU');
  const [selectedMap, setSelectedMap] = useState<MapId>('skyport');
  const [squadSize, setSquadSize] = useState<number>(1);
  const [difficulty, setDifficulty] = useState<AiDifficulty>('veteran');
  const [aiBetStake, setAiBetStake] = useState<number>(0);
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
  const [localInventory, setLocalInventory] = useState<PlayerInventory>(() => loadLocalInventory());
  const [localAbout, setLocalAbout] = useState<PlayerAboutInfo>(() => loadLocalPlayerAbout());
  const [localQuests, setLocalQuests] = useState<QuestProgressState>(() => loadLocalQuests());
  const [savingSquad, setSavingSquad] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [inspectedPlayer, setInspectedPlayer] = useState<LeaderboardEntry | null>(null);
  const [shopBusyId, setShopBusyId] = useState<string | null>(null);
  const [questBusyId, setQuestBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [autoQuickMatch, setAutoQuickMatch] = useState(false);
  const [rematchVotes, setRematchVotes] = useState<(0 | 1)[]>([]);
  const [savedReplays, setSavedReplays] = useState<MatchReplay[]>(() => loadSavedReplays());
  const [latestReplayId, setLatestReplayId] = useState<string | null>(null);
  const [replayReturnScreen, setReplayReturnScreen] = useState<AppScreen>('REPLAYS');
  const [questReturnScreen, setQuestReturnScreen] = useState<AppScreen>('TITLE_MENU');
  const [activeReplayMapName, setActiveReplayMapName] = useState<string>('Skyport');

  const activeCallsign = profile?.callsign || localCallsign;
  const activeSquad = profile?.squad || localSquad;
  const activeInventory: PlayerInventory = profile
    ? {
        tokens: profile.tokens,
        unlockedCharacters: profile.unlockedCharacters,
        unlockedOutfits: profile.unlockedOutfits,
        unlockedVoices: profile.unlockedVoices,
        consumables: profile.consumables || { ...INITIAL_CONSUMABLES },
      }
    : localInventory;
  const activeAbout: PlayerAboutInfo = profile
    ? {
        avatarUrl: profile.avatarUrl,
        titleTag: profile.titleTag,
        bio: profile.bio,
        playstyle: profile.playstyle,
        favoriteWeapon: profile.favoriteWeapon,
        favoriteMap: profile.favoriteMap,
        featuredHeroineIndex: profile.featuredHeroineIndex,
      }
    : localAbout;
  const activeQuests: QuestProgressState = normalizeQuestStateForToday(profile?.quests || localQuests);
  const readyQuestCount = countReadyQuestsAndBounties(activeQuests);
  const activeRating = profile?.rating ?? localStats.rating;
  const activeWins = profile?.wins ?? localStats.wins;
  const activeLosses = profile?.losses ?? localStats.losses;
  const activeDamage = profile?.damageDealt ?? localStats.damageDealt;
  const activeTier = computeTier(activeRating);
  const activeClaimed = profile?.claimedRewards ?? localStats.claimedRewards;

  const profileRef = useRef<PlayerProfile | null>(null);
  profileRef.current = profile;

  const activeQuestsRef = useRef<QuestProgressState>(activeQuests);
  activeQuestsRef.current = activeQuests;

  const questSyncTimerRef = useRef<number | null>(null);

  const screenRef = useRef<AppScreen>(screen);
  screenRef.current = screen;

  const replayReturnScreenRef = useRef<AppScreen>(replayReturnScreen);
  replayReturnScreenRef.current = replayReturnScreen;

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
          loadLocalCallsign(),
          user.photoURL
        );
        setProfile(loaded);
        setLocalCallsign(loaded.callsign);
        setLocalSquad(loaded.squad);
        const syncedInv: PlayerInventory = {
          tokens: loaded.tokens,
          unlockedCharacters: loaded.unlockedCharacters,
          unlockedOutfits: loaded.unlockedOutfits,
          unlockedVoices: loaded.unlockedVoices,
          consumables: loaded.consumables || { ...INITIAL_CONSUMABLES },
        };
        setLocalInventory(syncedInv);
        saveLocalCallsign(loaded.callsign);
        saveLocalSquad(loaded.squad);
        saveLocalInventory(syncedInv);
        const syncedAbout = saveLocalPlayerAbout({
          avatarUrl: loaded.avatarUrl,
          titleTag: loaded.titleTag,
          bio: loaded.bio,
          playstyle: loaded.playstyle,
          favoriteWeapon: loaded.favoriteWeapon,
          favoriteMap: loaded.favoriteMap,
          featuredHeroineIndex: loaded.featuredHeroineIndex,
        });
        setLocalAbout(syncedAbout);
        const syncedQuests = normalizeQuestStateForToday(loaded.quests);
        saveLocalQuests(syncedQuests);
        setLocalQuests(syncedQuests);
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
        const tokenDelta = summary.tokensEarned + summary.betNet;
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

        const curInv = loadLocalInventory();
        const nextInv: PlayerInventory = {
          ...curInv,
          tokens: Math.max(0, curInv.tokens + tokenDelta),
        };
        setLocalInventory(nextInv);
        saveLocalInventory(nextInv);
        setAiBetStake((prev) => (prev > nextInv.tokens ? 0 : prev));

        const activeProfile = profileRef.current;
        if (activeProfile && summary.mode !== 'local_versus') {
          void recordMatchResult(activeProfile, {
            mode: summary.mode,
            mapId: summary.mapId,
            won: summary.won,
            damageDealt: dmg,
            ratingDelta: delta,
            tokenDelta,
          })
            .then((updated) =>
              setProfile((prev) => ({
                ...updated,
                quests: prev?.quests ?? activeQuestsRef.current,
              }))
            )
            .catch((err) => {
              console.error('Match record error:', err);
            });
        }
      },
      onPauseToggle: () => {
        setScreen((prev) => {
          if (prev === 'REPLAY') {
            engine.stopReplay();
            return replayReturnScreenRef.current;
          }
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
      onReplayReady: (replay: MatchReplay) => {
        const updatedList = saveMatchReplay(replay);
        setSavedReplays(updatedList);
        setLatestReplayId(replay.id);
      },
      onConsumableUsed: (itemId: TacticalItemId) => {
        const curInv = loadLocalInventory();
        const nextConsumables = {
          ...curInv.consumables,
          [itemId]: Math.max(0, (curInv.consumables[itemId] || 0) - 1),
        };
        const nextInv: PlayerInventory = {
          ...curInv,
          consumables: nextConsumables,
        };
        setLocalInventory(nextInv);
        saveLocalInventory(nextInv);

        const activeProfile = profileRef.current;
        if (activeProfile) {
          void consumeTacticalItem(activeProfile, itemId)
            .then((updated) => setProfile(updated))
            .catch((err) => {
              console.error('Consumable deduct sync error:', err);
            });
        }
      },
      onQuestEvent: (event: CombatQuestEvent) => {
        const res = applyCombatEventToQuestState(activeQuestsRef.current, event);
        if (!res.changed && res.newlyCompletedLabels.length === 0) return;

        activeQuestsRef.current = res.nextState;
        setLocalQuests(res.nextState);
        saveLocalQuests(res.nextState);

        if (profileRef.current) {
          setProfile((prev) => (prev ? { ...prev, quests: res.nextState } : prev));
        }

        if (res.newlyCompletedLabels.length > 0) {
          showToast(`Quest Complete: ${res.newlyCompletedLabels[0]}`);
        }

        const activeProfile = profileRef.current;
        if (activeProfile) {
          if (questSyncTimerRef.current !== null) {
            window.clearTimeout(questSyncTimerRef.current);
            questSyncTimerRef.current = null;
          }
          const uid = activeProfile.userId;
          if (event.kind === 'match_complete') {
            void syncQuestProgress(uid, res.nextState).catch((err) => {
              console.error('Quest sync error:', err);
            });
          } else {
            questSyncTimerRef.current = window.setTimeout(() => {
              questSyncTimerRef.current = null;
              void syncQuestProgress(uid, activeQuestsRef.current).catch((err) => {
                console.error('Quest sync error:', err);
              });
            }, 900);
          }
        }
      },
    });
    engineRef.current = engine;
    return () => {
      if (questSyncTimerRef.current !== null) {
        window.clearTimeout(questSyncTimerRef.current);
        questSyncTimerRef.current = null;
      }
      engine.destroy();
      engineRef.current = null;
    };
  }, [showToast]);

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
    const stake = aiBetStake <= activeInventory.tokens ? aiBetStake : 0;
    const deploySquad = buildDeployableSquad(activeSquad, activeInventory);
    setMatchSummary(null);
    setScreen('PLAYING');
    engineRef.current?.startMatch({
      mode: 'solo_ai',
      mapId: selectedMap,
      squadSize,
      difficulty,
      betStake: stake,
      consumables: activeInventory.consumables,
      team0Squad: deploySquad,
      team1Squad: RIVAL_SQUAD,
      team0Label: activeCallsign,
      team1Label: `${difficulty[0].toUpperCase()}${difficulty.slice(1)} AI`,
    });
  }, [selectedMap, squadSize, difficulty, aiBetStake, activeInventory, activeSquad, activeCallsign]);

  const startLocalVersus = useCallback(() => {
    gameAudio.unlock();
    const deploySquad = buildDeployableSquad(activeSquad, activeInventory);
    setMatchSummary(null);
    setScreen('PLAYING');
    engineRef.current?.startMatch({
      mode: 'local_versus',
      mapId: selectedMap,
      squadSize,
      betStake: 0,
      consumables: activeInventory.consumables,
      team0Squad: deploySquad,
      team1Squad: RIVAL_SQUAD,
      team0Label: activeCallsign,
      team1Label: 'Player 2',
    });
  }, [selectedMap, squadSize, activeInventory, activeSquad, activeCallsign]);

  const startOnlineMatch = useCallback((state: RoomStatePayload, mySlot: 0 | 1) => {
    gameAudio.unlock();
    const m0 = state.members.find((m) => m.slot === 0);
    const m1 = state.members.find((m) => m.slot === 1);
    const deployFallback = buildDeployableSquad(activeSquad, activeInventory);
    setRematchVotes([]);
    setMatchSummary(null);
    setScreen('PLAYING');
    engineRef.current?.startMatch({
      mode: state.ranked ? 'online_ranked' : 'online_casual',
      mapId: state.mapId,
      squadSize: state.squadSize,
      seed: state.seed,
      initialWind: state.wind,
      betStake: state.agreedBet || 0,
      consumables: activeInventory.consumables,
      myOnlineSlot: mySlot,
      onlineRoomCode: state.roomCode,
      team0Squad: m0?.squad?.length ? m0.squad : deployFallback,
      team1Squad: m1?.squad?.length ? m1.squad : RIVAL_SQUAD,
      team0Label: m0?.callsign || 'Team 1',
      team1Label: m1?.callsign || 'Team 2',
    });
  }, [activeSquad, activeInventory]);

  // Listen for online rematch votes and auto-restart when both players agree
  useEffect(() => {
    const unsubVotes = mpClient.on('room:rematch_state', (data) => {
      setRematchVotes(data.votes || []);
    });
    const unsubStart = mpClient.on('room:start', (state) => {
      if (
        mpClient.mySlot !== null &&
        (screenRef.current === 'GAME_OVER' ||
          screenRef.current === 'MATCH_BREAKDOWN' ||
          screenRef.current === 'PLAYING' ||
          screenRef.current === 'PAUSED')
      ) {
        startOnlineMatch(state, mpClient.mySlot);
      }
    });
    return () => {
      unsubVotes();
      unsubStart();
    };
  }, [startOnlineMatch]);

  const handlePurchase = async (item: {
    kind: 'character' | 'outfit' | 'voice' | 'consumable';
    id: string;
    label: string;
    price: number;
  }) => {
    const key = `${item.kind}:${item.id}`;
    setShopBusyId(key);
    try {
      if (activeInventory.tokens < item.price) {
        showToast(`Need ${item.price} tokens for ${item.label}.`);
        return;
      }
      if (profile && authUser) {
        const updated = await purchaseCollectible(profile, {
          kind: item.kind,
          id: item.id,
          price: item.price,
        });
        setProfile(updated);
        const syncedInv: PlayerInventory = {
          tokens: updated.tokens,
          unlockedCharacters: updated.unlockedCharacters,
          unlockedOutfits: updated.unlockedOutfits,
          unlockedVoices: updated.unlockedVoices,
          consumables: updated.consumables || { ...INITIAL_CONSUMABLES },
        };
        setLocalInventory(syncedInv);
        saveLocalInventory(syncedInv);
      } else {
        const nextChars = [...activeInventory.unlockedCharacters];
        const nextOutfits = [...activeInventory.unlockedOutfits];
        const nextVoices = [...activeInventory.unlockedVoices];
        const nextConsumables = { ...activeInventory.consumables };
        if (item.kind === 'character' && !nextChars.includes(item.id as ArchetypeId)) {
          nextChars.push(item.id as ArchetypeId);
        } else if (item.kind === 'outfit' && !nextOutfits.includes(item.id as OutfitId)) {
          nextOutfits.push(item.id as OutfitId);
        } else if (item.kind === 'voice' && !nextVoices.includes(item.id as VoiceStyle)) {
          nextVoices.push(item.id as VoiceStyle);
        } else if (item.kind === 'consumable') {
          const cid = item.id as TacticalItemId;
          nextConsumables[cid] = Math.min(99, (nextConsumables[cid] || 0) + 1);
        }
        const nextInv: PlayerInventory = {
          tokens: Math.max(0, activeInventory.tokens - item.price),
          unlockedCharacters: nextChars,
          unlockedOutfits: nextOutfits,
          unlockedVoices: nextVoices,
          consumables: nextConsumables,
        };
        setLocalInventory(nextInv);
        saveLocalInventory(nextInv);
      }
      showToast(item.kind === 'consumable' ? `Purchased +1 ${item.label}!` : `Unlocked ${item.label}!`);
    } catch (err) {
      console.error('Purchase failed:', err);
      showToast('Could not complete purchase.');
    } finally {
      setShopBusyId(null);
    }
  };

  const handleSaveSquad = async (newCallsign: string, newSquad: SquadMemberConfig[]) => {
    setSavingSquad(true);
    try {
      const cleanCs = saveLocalCallsign(newCallsign);
      saveLocalSquad(newSquad);
      setLocalCallsign(cleanCs);
      setLocalSquad(newSquad);

      if (profile && authUser) {
        const res = await saveSquadCustomization(
          authUser.uid,
          cleanCs,
          newSquad,
          activeAbout.featuredHeroineIndex
        );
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

  const handleSaveProfile = async (newCallsign: string, newAbout: PlayerAboutInfo) => {
    setSavingProfile(true);
    try {
      const cleanCs = saveLocalCallsign(newCallsign);
      const cleanAbout = saveLocalPlayerAbout(newAbout);
      setLocalCallsign(cleanCs);
      setLocalAbout(cleanAbout);

      if (profile && authUser) {
        const updated = await savePlayerProfileAbout(profile, cleanCs, cleanAbout);
        setProfile(updated);
      }
      showToast('Player profile updated!');
    } catch (err) {
      console.error('Save profile error:', err);
      showToast('Saved profile locally; cloud sync encountered an error.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleClaimReward = async (rewardId: string) => {
    const rewardDef = SEASON_REWARDS.find((r) => r.id === rewardId);
    if (!rewardDef) return;

    if (profile && authUser) {
      const updated = await claimSeasonReward(profile, rewardId);
      setProfile(updated);
      const syncedInv: PlayerInventory = {
        tokens: updated.tokens,
        unlockedCharacters: updated.unlockedCharacters,
        unlockedOutfits: updated.unlockedOutfits,
        unlockedVoices: updated.unlockedVoices,
        consumables: updated.consumables || { ...INITIAL_CONSUMABLES },
      };
      setLocalInventory(syncedInv);
      saveLocalInventory(syncedInv);
      const nextStats = { ...loadLocalStats(), claimedRewards: updated.claimedRewards };
      saveLocalStats(nextStats);
      setLocalStats(nextStats);
      showToast(`Claimed ${rewardDef.title}: ${rewardDef.reward}!`);
    } else {
      const cur = loadLocalStats();
      if (!cur.claimedRewards.includes(rewardId)) {
        const nextStats = { ...cur, claimedRewards: [...cur.claimedRewards, rewardId] };
        saveLocalStats(nextStats);
        setLocalStats(nextStats);

        const curInv = loadLocalInventory();
        const nextOutfits =
          rewardDef.unlockOutfit && !curInv.unlockedOutfits.includes(rewardDef.unlockOutfit)
            ? [...curInv.unlockedOutfits, rewardDef.unlockOutfit]
            : curInv.unlockedOutfits;
        const nextConsumables = { ...curInv.consumables };
        if (rewardDef.grantConsumable) {
          const cid = rewardDef.grantConsumable.id;
          nextConsumables[cid] = Math.min(99, (nextConsumables[cid] || 0) + rewardDef.grantConsumable.qty);
        }
        const nextInv: PlayerInventory = {
          ...curInv,
          tokens: curInv.tokens + rewardDef.tokenBonus,
          unlockedOutfits: nextOutfits,
          consumables: nextConsumables,
        };
        setLocalInventory(nextInv);
        saveLocalInventory(nextInv);
        showToast(`Claimed ${rewardDef.title}: ${rewardDef.reward}!`);
      }
    }
  };

  const handleClaimDailyQuest = async (questId: string) => {
    setQuestBusyId(questId);
    try {
      const currentQuests = normalizeQuestStateForToday(activeQuests);
      if (currentQuests.dailyClaimed.includes(questId)) return;

      const dailyList = getDailyQuestsForDate(currentQuests.dailyDate);
      let tokenBonus = 0;
      let label = '';
      let grantConsumable: { id: TacticalItemId; qty: number } | null = null;

      if (questId === DAILY_ALL_BONUS_ID) {
        const allDone = dailyList.every((q) => (currentQuests.dailyProgress[q.id] || 0) >= q.target);
        if (!allDone) return;
        tokenBonus = DAILY_ALL_BONUS_TOKENS;
        grantConsumable = DAILY_ALL_BONUS_CONSUMABLE;
        label = 'Daily Full-Clear Bonus';
      } else {
        const qDef = dailyList.find((q) => q.id === questId);
        if (!qDef || (currentQuests.dailyProgress[qDef.id] || 0) < qDef.target) return;
        tokenBonus = qDef.tokenReward;
        label = qDef.title;
      }

      if (profile && authUser) {
        const updated = await claimDailyQuestReward(profile, questId, currentQuests);
        setProfile(updated);
        const syncedQuests = normalizeQuestStateForToday(updated.quests);
        activeQuestsRef.current = syncedQuests;
        setLocalQuests(syncedQuests);
        saveLocalQuests(syncedQuests);
        const syncedInv: PlayerInventory = {
          tokens: updated.tokens,
          unlockedCharacters: updated.unlockedCharacters,
          unlockedOutfits: updated.unlockedOutfits,
          unlockedVoices: updated.unlockedVoices,
          consumables: updated.consumables || { ...INITIAL_CONSUMABLES },
        };
        setLocalInventory(syncedInv);
        saveLocalInventory(syncedInv);
      } else {
        const nextQuests: QuestProgressState = {
          ...currentQuests,
          dailyClaimed: [...currentQuests.dailyClaimed, questId],
        };
        activeQuestsRef.current = nextQuests;
        setLocalQuests(nextQuests);
        saveLocalQuests(nextQuests);

        const curInv = loadLocalInventory();
        const nextConsumables = { ...curInv.consumables };
        if (grantConsumable) {
          nextConsumables[grantConsumable.id] = Math.min(
            99,
            (nextConsumables[grantConsumable.id] || 0) + grantConsumable.qty
          );
        }
        const nextInv: PlayerInventory = {
          ...curInv,
          tokens: curInv.tokens + tokenBonus,
          consumables: nextConsumables,
        };
        setLocalInventory(nextInv);
        saveLocalInventory(nextInv);
      }
      showToast(`Claimed ${label}: +${tokenBonus} TKN${grantConsumable ? ' & +1 Shield Generator' : ''}!`);
    } catch (err) {
      console.error('Claim daily quest error:', err);
      showToast('Could not claim daily quest reward.');
    } finally {
      setQuestBusyId(null);
    }
  };

  const handleClaimBounty = async (bountyId: string) => {
    setQuestBusyId(bountyId);
    try {
      const currentQuests = normalizeQuestStateForToday(activeQuests);
      if (currentQuests.bountyClaimed.includes(bountyId)) return;

      const bounty = MISSION_BOUNTIES.find((b) => b.id === bountyId);
      if (!bounty || (currentQuests.bountyProgress[bounty.id] || 0) < bounty.target) return;

      if (profile && authUser) {
        const updated = await claimMissionBountyReward(profile, bountyId, currentQuests);
        setProfile(updated);
        const syncedQuests = normalizeQuestStateForToday(updated.quests);
        activeQuestsRef.current = syncedQuests;
        setLocalQuests(syncedQuests);
        saveLocalQuests(syncedQuests);
        const syncedInv: PlayerInventory = {
          tokens: updated.tokens,
          unlockedCharacters: updated.unlockedCharacters,
          unlockedOutfits: updated.unlockedOutfits,
          unlockedVoices: updated.unlockedVoices,
          consumables: updated.consumables || { ...INITIAL_CONSUMABLES },
        };
        setLocalInventory(syncedInv);
        saveLocalInventory(syncedInv);
      } else {
        const nextQuests: QuestProgressState = {
          ...currentQuests,
          bountyClaimed: [...currentQuests.bountyClaimed, bountyId],
        };
        activeQuestsRef.current = nextQuests;
        setLocalQuests(nextQuests);
        saveLocalQuests(nextQuests);

        const curInv = loadLocalInventory();
        const nextOutfits =
          bounty.unlockOutfit && !curInv.unlockedOutfits.includes(bounty.unlockOutfit)
            ? [...curInv.unlockedOutfits, bounty.unlockOutfit]
            : curInv.unlockedOutfits;
        const nextConsumables = { ...curInv.consumables };
        if (bounty.grantConsumable) {
          const cid = bounty.grantConsumable.id;
          nextConsumables[cid] = Math.min(99, (nextConsumables[cid] || 0) + bounty.grantConsumable.qty);
        }
        const nextInv: PlayerInventory = {
          ...curInv,
          tokens: curInv.tokens + bounty.tokenReward,
          unlockedOutfits: nextOutfits,
          consumables: nextConsumables,
        };
        setLocalInventory(nextInv);
        saveLocalInventory(nextInv);
      }

      const outfitName = bounty.unlockOutfit
        ? OUTFIT_STYLES.find((o) => o.id === bounty.unlockOutfit)?.label
        : null;
      showToast(
        `Bounty Completed! +${bounty.tokenReward} TKN${outfitName ? ` & ${outfitName} Outfit Unlocked` : ''}!`
      );
    } catch (err) {
      console.error('Claim bounty error:', err);
      showToast('Could not claim mission bounty.');
    } finally {
      setQuestBusyId(null);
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
    setRematchVotes([]);
    setAutoQuickMatch(false);
    setMatchSummary(null);
    setScreen('TITLE_MENU');
  };

  const handleStartReplay = (
    replay: MatchReplay,
    startTurnIndex = 0,
    returnTo: AppScreen = 'REPLAYS'
  ) => {
    gameAudio.unlock();
    const mapLabel = MAPS.find((m) => m.id === replay.mapId)?.name || replay.mapId;
    setActiveReplayMapName(mapLabel);
    setReplayReturnScreen(returnTo);
    setScreen('REPLAY');
    engineRef.current?.startReplay(replay, startTurnIndex);
  };

  const handleExitReplay = () => {
    engineRef.current?.stopReplay();
    setScreen(replayReturnScreen);
  };

  const handleToggleStarReplay = (replayId: string) => {
    setSavedReplays(toggleStarReplay(replayId));
  };

  const handleDeleteReplay = (replayId: string) => {
    setSavedReplays(deleteSavedReplay(replayId));
  };

  const isInMatch =
    screen === 'PLAYING' ||
    screen === 'PAUSED' ||
    screen === 'GAME_OVER' ||
    screen === 'MATCH_BREAKDOWN' ||
    screen === 'REPLAY';
  const latestReplay =
    (latestReplayId ? savedReplays.find((r) => r.id === latestReplayId) : savedReplays[0]) || null;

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
          avatarUrl={activeAbout.avatarUrl}
          rating={activeRating}
          tier={activeTier}
          tokens={activeInventory.tokens}
          squad={buildDeployableSquad(activeSquad, activeInventory)}
          selectedMap={selectedMap}
          squadSize={squadSize}
          difficulty={difficulty}
          aiBetStake={aiBetStake}
          isSignedIn={Boolean(authUser)}
          isMuted={isMuted}
          authBusy={authBusy}
          replayCount={savedReplays.length}
          readyQuestCount={readyQuestCount}
          onSelectMap={setSelectedMap}
          onSelectSquadSize={setSquadSize}
          onSelectDifficulty={setDifficulty}
          onSelectAiBetStake={setAiBetStake}
          onQuickPlay={startSoloAi}
          onQuickMatch={() => {
            setAutoQuickMatch(true);
            setScreen('LOBBY');
          }}
          onLocalVersus={startLocalVersus}
          onOpenMultiplayer={() => {
            setAutoQuickMatch(false);
            setScreen('LOBBY');
          }}
          onOpenArmory={() => setScreen('ARMORY')}
          onOpenShop={() => setScreen('SHOP')}
          onOpenQuests={() => {
            setQuestReturnScreen('TITLE_MENU');
            setScreen('QUESTS');
          }}
          onOpenProfile={() => {
            setInspectedPlayer(null);
            setScreen('PROFILE');
          }}
          onOpenLeaderboard={() => setScreen('LEADERBOARD')}
          onOpenReplays={() => setScreen('REPLAYS')}
          onToggleMute={handleToggleMute}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
        />
      )}

      {screen === 'ARMORY' && (
        <ArmoryModal
          callsign={activeCallsign}
          squad={activeSquad}
          inventory={activeInventory}
          saving={savingSquad}
          isSignedIn={Boolean(authUser)}
          onSave={handleSaveSquad}
          onOpenShop={() => setScreen('SHOP')}
          onOpenLeaderboard={() => setScreen('LEADERBOARD')}
          onOpenQuests={() => {
            setQuestReturnScreen('TITLE_MENU');
            setScreen('QUESTS');
          }}
          onClose={() => setScreen('TITLE_MENU')}
        />
      )}

      {screen === 'SHOP' && (
        <ShopModal
          inventory={activeInventory}
          leadHeroine={buildDeployableSquad(activeSquad, activeInventory)[0]}
          busyId={shopBusyId}
          onPurchase={handlePurchase}
          onOpenArmory={() => setScreen('ARMORY')}
          onOpenLeaderboard={() => setScreen('LEADERBOARD')}
          onOpenQuests={() => {
            setQuestReturnScreen('TITLE_MENU');
            setScreen('QUESTS');
          }}
          onClose={() => setScreen('TITLE_MENU')}
        />
      )}

      {screen === 'QUESTS' && (
        <QuestsModal
          quests={activeQuests}
          tokens={activeInventory.tokens}
          unlockedOutfits={activeInventory.unlockedOutfits}
          leadHeroine={buildDeployableSquad(activeSquad, activeInventory)[0]}
          busyId={questBusyId}
          onClaimDaily={handleClaimDailyQuest}
          onClaimBounty={handleClaimBounty}
          onOpenArmory={() => setScreen('ARMORY')}
          onOpenShop={() => setScreen('SHOP')}
          onClose={() => setScreen(questReturnScreen)}
        />
      )}

      {screen === 'LOBBY' && (
        <MultiplayerLobby
          callsign={activeCallsign}
          squad={buildDeployableSquad(activeSquad, activeInventory)}
          tokens={activeInventory.tokens}
          selectedMap={selectedMap}
          squadSize={squadSize}
          autoQuickMatch={autoQuickMatch}
          onClearAutoQuickMatch={() => setAutoQuickMatch(false)}
          onStartOnlineMatch={startOnlineMatch}
          onClose={() => {
            setAutoQuickMatch(false);
            setScreen('TITLE_MENU');
          }}
        />
      )}

      {screen === 'LEADERBOARD' && (
        <LeaderboardModal
          currentUserId={authUser?.uid ?? null}
          callsign={activeCallsign}
          avatarUrl={activeAbout.avatarUrl}
          rating={activeRating}
          wins={activeWins}
          losses={activeLosses}
          tier={activeTier}
          claimedRewards={activeClaimed}
          isSignedIn={Boolean(authUser)}
          onClaimReward={handleClaimReward}
          onInspectPlayer={(entry) => setInspectedPlayer(entry)}
          onSignIn={handleSignIn}
          onClose={() => setScreen('TITLE_MENU')}
        />
      )}

      {(screen === 'PROFILE' || inspectedPlayer !== null) && (
        <PlayerProfileModal
          mode={inspectedPlayer && inspectedPlayer.userId !== authUser?.uid ? 'inspect' : 'self'}
          inspectEntry={inspectedPlayer}
          callsign={activeCallsign}
          rating={activeRating}
          wins={activeWins}
          losses={activeLosses}
          damageDealt={activeDamage}
          tier={activeTier}
          claimedRewards={activeClaimed}
          squad={buildDeployableSquad(activeSquad, activeInventory)}
          inventory={activeInventory}
          about={activeAbout}
          googlePhotoUrl={authUser?.photoURL ?? null}
          savedReplays={savedReplays}
          isSignedIn={Boolean(authUser)}
          saving={savingProfile}
          onSaveProfile={handleSaveProfile}
          onOpenArmory={() => {
            setInspectedPlayer(null);
            setScreen('ARMORY');
          }}
          onOpenShop={() => {
            setInspectedPlayer(null);
            setScreen('SHOP');
          }}
          onClose={() => {
            if (inspectedPlayer) {
              setInspectedPlayer(null);
            } else {
              setScreen('TITLE_MENU');
            }
          }}
        />
      )}

      {screen === 'REPLAYS' && (
        <ReplaysModal
          replays={savedReplays}
          onWatchReplay={(replay, turnIdx = 0) => handleStartReplay(replay, turnIdx, 'REPLAYS')}
          onToggleStar={handleToggleStarReplay}
          onDeleteReplay={handleDeleteReplay}
          onClose={() => setScreen('TITLE_MENU')}
        />
      )}

      {/* Low-occlusion active HUD */}
      {screen === 'PLAYING' && hud && (
        <GameHud hud={hud} engine={engineRef.current} onPause={handlePause} />
      )}

      {/* Theater Replay HUD */}
      {screen === 'REPLAY' && hud?.replay && (
        <ReplayHud
          hud={hud}
          engine={engineRef.current}
          mapName={activeReplayMapName}
          onExitReplay={handleExitReplay}
        />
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

            {matchSummary.mode !== 'local_versus' && (
              <div className="flex items-center justify-between gap-3 bg-amber-500/10 border border-amber-400/35 rounded-xl px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-amber-200 font-semibold">
                  <Coins className="w-4 h-4 text-amber-300" />
                  <span>Match Reward: +{matchSummary.tokensEarned} TKN</span>
                </div>
                {matchSummary.betStake > 0 ? (
                  <div
                    className={`font-[var(--font-mono)] font-bold tabular-nums ${
                      matchSummary.betNet > 0
                        ? 'text-emerald-300'
                        : matchSummary.betNet < 0
                        ? 'text-rose-300'
                        : 'text-slate-300'
                    }`}
                  >
                    Bet {matchSummary.betNet > 0 ? `+${matchSummary.betNet}` : matchSummary.betNet} TKN
                  </div>
                ) : (
                  <div className="font-[var(--font-mono)] font-bold text-amber-100 tabular-nums">
                    Bal: {activeInventory.tokens}
                  </div>
                )}
              </div>
            )}

            {latestReplay && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#081322] border border-slate-700/70 rounded-xl px-3.5 py-2.5 text-left">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 shrink-0" />
                    <span>Match Replay Saved</span>
                  </div>
                  {latestReplay.bestShotSummary && (
                    <div className="text-[11px] text-slate-300 truncate mt-0.5">
                      {latestReplay.bestShotSummary}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {latestReplay.bestShotSummary && (
                    <button
                      type="button"
                      onClick={() =>
                        handleStartReplay(latestReplay, latestReplay.bestTurnIndex, 'GAME_OVER')
                      }
                      className="h-9 px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#07101c] font-bold text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      <span>Best Shot</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleStartReplay(latestReplay, 0, 'GAME_OVER')}
                    className="h-9 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-emerald-400/50 text-emerald-200 font-bold text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Watch</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setScreen('MATCH_BREAKDOWN')}
                className="flex-1 h-11 rounded-lg bg-[#0b192c] hover:bg-[#132944] border border-emerald-400/50 text-emerald-200 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 text-emerald-300" />
                <span>Breakdown</span>
              </button>
              {matchSummary.mode !== 'local_versus' && (
                <button
                  type="button"
                  onClick={() => {
                    setQuestReturnScreen('GAME_OVER');
                    setScreen('QUESTS');
                  }}
                  className={`flex-1 h-11 rounded-lg border font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer ${
                    readyQuestCount > 0
                      ? 'bg-amber-400/15 hover:bg-amber-400/25 border-amber-400/70 text-amber-200'
                      : 'bg-[#0b192c] hover:bg-[#132944] border-slate-700/80 text-slate-200'
                  }`}
                >
                  <Crosshair className="w-4 h-4 text-amber-300" />
                  <span>
                    {readyQuestCount > 0 ? `Claim Quests (${readyQuestCount})` : 'Combat Quests'}
                  </span>
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              {matchSummary.mode === 'online_casual' || matchSummary.mode === 'online_ranked' ? (
                <button
                  type="button"
                  disabled={mpClient.mySlot !== null && rematchVotes.includes(mpClient.mySlot)}
                  onClick={() => mpClient.requestRematch()}
                  className="flex-1 h-11 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:bg-slate-700 disabled:text-emerald-200 text-[#07101c] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-default"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>
                    {mpClient.mySlot !== null && rematchVotes.includes(mpClient.mySlot)
                      ? `Waiting for Opponent (${rematchVotes.length}/2)`
                      : rematchVotes.length > 0
                      ? `Accept Rematch (${rematchVotes.length}/2)`
                      : 'Online Rematch'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="flex-1 h-11 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#07101c] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Play Again</span>
                </button>
              )}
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

      {/* Post-Match Combat Breakdown Screen with Interactive Recharts Chart */}
      {screen === 'MATCH_BREAKDOWN' && matchSummary && (
        <MatchBreakdownModal
          summary={matchSummary}
          latestReplay={latestReplay}
          isOnlineMode={
            matchSummary.mode === 'online_casual' || matchSummary.mode === 'online_ranked'
          }
          rematchLabel={
            mpClient.mySlot !== null && rematchVotes.includes(mpClient.mySlot)
              ? `Waiting for Opponent (${rematchVotes.length}/2)`
              : rematchVotes.length > 0
              ? `Accept Rematch (${rematchVotes.length}/2)`
              : 'Online Rematch'
          }
          rematchDisabled={
            (matchSummary.mode === 'online_casual' || matchSummary.mode === 'online_ranked') &&
            mpClient.mySlot !== null &&
            rematchVotes.includes(mpClient.mySlot)
          }
          onBackToSummary={() => setScreen('GAME_OVER')}
          onWatchReplay={() => {
            if (latestReplay) handleStartReplay(latestReplay, 0, 'MATCH_BREAKDOWN');
          }}
          onPlayAgain={() => {
            if (matchSummary.mode === 'online_casual' || matchSummary.mode === 'online_ranked') {
              mpClient.requestRematch();
            } else {
              handleRestart();
            }
          }}
          onReturnHome={handleReturnHome}
        />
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
