import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  computeTier,
  DEFAULT_PLAYER_ABOUT,
  DEFAULT_SQUAD,
  INITIAL_CONSUMABLES,
  INITIAL_INVENTORY,
  PORTRAITS,
  sanitizeAgentName,
  sanitizeAvatarUrl,
  sanitizeCallsign,
  SEASON_ID,
  SEASON_REWARDS,
} from '../shared/catalog';
import {
  createEmptyQuestState,
  DAILY_ALL_BONUS_CONSUMABLE,
  DAILY_ALL_BONUS_ID,
  DAILY_ALL_BONUS_TOKENS,
  getDailyQuestsForDate,
  getLocalDateKey,
  MISSION_BOUNTIES,
  normalizeQuestStateForToday,
} from '../shared/quests';
import { loadLocalPlayerAbout, loadLocalQuests, sanitizeConsumables, sanitizePlayerAbout } from '../game/storage';
import type {
  ArchetypeId,
  GameMode,
  LeaderboardEntry,
  MapId,
  OutfitId,
  PlayerAboutInfo,
  PlayerProfile,
  QuestProgressState,
  SquadMemberConfig,
  TacticalItemId,
  VoiceStyle,
} from '../shared/types';

function sanitizeSquadForDb(squad: SquadMemberConfig[]): SquadMemberConfig[] {
  return squad.slice(0, 4).map((m, idx) => ({
    ...m,
    slotIndex: idx,
    name: sanitizeAgentName(m.name, DEFAULT_SQUAD[idx]?.name || `Agent ${idx + 1}`),
  }));
}

function buildShowcaseHeroine(
  squad: SquadMemberConfig[],
  featuredIndex: number
): SquadMemberConfig {
  const idx = Math.max(0, Math.min(squad.length - 1, Math.floor(featuredIndex || 0)));
  const m = squad[idx] || DEFAULT_SQUAD[0];
  return {
    id: String(m.id || `unit-${idx}`).slice(0, 32),
    slotIndex: idx,
    name: sanitizeAgentName(m.name, DEFAULT_SQUAD[idx]?.name || 'Nova'),
    archetype: m.archetype,
    outfit: m.outfit,
    primaryColor: m.primaryColor,
    accentColor: m.accentColor,
    hairColor: m.hairColor,
    skinTone: m.skinTone,
    voiceStyle: m.voiceStyle,
    portraitUrl: PORTRAITS[m.archetype] || m.portraitUrl || PORTRAITS.nova,
  };
}

function countConsumables(c: Record<string, number> | undefined): number {
  if (!c) return 0;
  return Math.min(
    300,
    Math.max(0, Object.values(c).reduce((sum, n) => sum + (Number(n) || 0), 0))
  );
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutPlayer() {
  return signOut(auth);
}

export async function loadOrCreateProfile(
  userId: string,
  fallbackDisplayName: string | null,
  localSquad: SquadMemberConfig[],
  localCallsign: string,
  fallbackPhotoUrl: string | null = null
): Promise<PlayerProfile> {
  const profileRef = doc(db, 'profiles', userId);
  const leaderRef = doc(db, 'leaderboard', userId);
  let activePath = `profiles/${userId}`;
  let activeOp: OperationType = OperationType.GET;

  try {
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      const data = snap.data();
      const hasInventory = typeof data.tokens === 'number' && Array.isArray(data.unlockedCharacters);
      const hasConsumables = Boolean(data.consumables && typeof data.consumables === 'object');
      const tokens =
        typeof data.tokens === 'number' && Number.isFinite(data.tokens)
          ? Math.max(0, Math.floor(Number(data.tokens)))
          : INITIAL_INVENTORY.tokens;
      const unlockedCharacters = hasInventory
        ? (Array.from(new Set(['nova', ...data.unlockedCharacters.map(String)])) as ArchetypeId[])
        : [...INITIAL_INVENTORY.unlockedCharacters];
      const unlockedOutfits = Array.isArray(data.unlockedOutfits) && data.unlockedOutfits.length > 0
        ? (Array.from(new Set(['valkyrie', ...data.unlockedOutfits.map(String)])) as OutfitId[])
        : [...INITIAL_INVENTORY.unlockedOutfits];
      const unlockedVoices = Array.isArray(data.unlockedVoices) && data.unlockedVoices.length > 0
        ? (Array.from(new Set(['commander', ...data.unlockedVoices.map(String)])) as VoiceStyle[])
        : [...INITIAL_INVENTORY.unlockedVoices];
      const consumables = hasConsumables ? sanitizeConsumables(data.consumables) : { ...INITIAL_CONSUMABLES };

      const hasAbout = typeof data.bio === 'string' && typeof data.playstyle === 'string';
      const hasAvatar = typeof data.avatarUrl === 'string' && data.avatarUrl.length > 0;
      const localAbout = loadLocalPlayerAbout();
      const defaultAvatarFallback = sanitizeAvatarUrl(
        localAbout.avatarUrl !== DEFAULT_PLAYER_ABOUT.avatarUrl
          ? localAbout.avatarUrl
          : fallbackPhotoUrl || localAbout.avatarUrl
      );
      const about = hasAbout
        ? sanitizePlayerAbout({
            avatarUrl: hasAvatar ? data.avatarUrl : defaultAvatarFallback,
            titleTag: data.titleTag,
            bio: data.bio,
            playstyle: data.playstyle,
            favoriteWeapon: data.favoriteWeapon,
            favoriteMap: data.favoriteMap,
            featuredHeroineIndex: data.featuredHeroineIndex,
          })
        : { ...localAbout, avatarUrl: defaultAvatarFallback };

      const loadedSquad = Array.isArray(data.squad) && data.squad.length > 0
        ? data.squad.slice(0, 4).map((m: SquadMemberConfig, idx: number) => ({
            ...DEFAULT_SQUAD[idx % DEFAULT_SQUAD.length],
            ...m,
            portraitUrl: PORTRAITS[m.archetype] || m.portraitUrl || PORTRAITS.nova,
          }))
        : DEFAULT_SQUAD;

      const todayKey = getLocalDateKey();
      const rawQuests = data.quests as Partial<QuestProgressState> | undefined;
      const hasQuestsField = Boolean(
        rawQuests &&
          typeof rawQuests === 'object' &&
          typeof rawQuests.dailyDate === 'string' &&
          rawQuests.dailyProgress &&
          Array.isArray(rawQuests.dailyClaimed) &&
          rawQuests.bountyProgress &&
          Array.isArray(rawQuests.bountyClaimed)
      );
      const quests = normalizeQuestStateForToday(rawQuests, todayKey);
      const hasMatchesPlayed = typeof data.matchesPlayed === 'number' && Number.isFinite(data.matchesPlayed);
      const safeCallsign = sanitizeCallsign(String(data.callsign || 'Valkyrie'));
      const safeFavoriteAgent = String(
        data.favoriteAgent || loadedSquad[about.featuredHeroineIndex]?.name || 'Nova'
      ).slice(0, 24);
      const safeRating = Math.max(0, Math.min(5000, Number(data.rating) || 1000));
      const safeWins = Math.max(0, Number(data.wins) || 0);
      const safeLosses = Math.max(0, Number(data.losses) || 0);
      const safeDamage = Math.max(0, Number(data.damageDealt) || 0);
      const safeMatches = hasMatchesPlayed ? Math.max(0, Math.floor(Number(data.matchesPlayed))) : 0;
      const safeTier = computeTier(safeRating);

      const needsLegacyHydrate =
        !hasInventory || !hasConsumables || !hasAbout || !hasAvatar || !hasMatchesPlayed;
      const needsQuestRollover = !hasQuestsField || rawQuests?.dailyDate !== todayKey;

      if (needsLegacyHydrate) {
        activeOp = OperationType.UPDATE;
        activePath = `profiles/${userId}:legacy-hydrate`;
        await updateDoc(profileRef, {
          tokens,
          unlockedCharacters,
          unlockedOutfits,
          unlockedVoices,
          consumables,
          avatarUrl: about.avatarUrl,
          titleTag: about.titleTag,
          bio: about.bio,
          playstyle: about.playstyle,
          favoriteWeapon: about.favoriteWeapon,
          favoriteMap: about.favoriteMap,
          featuredHeroineIndex: about.featuredHeroineIndex,
          matchesPlayed: safeMatches,
          quests,
          updatedAt: serverTimestamp(),
        });

        activeOp = OperationType.GET;
        activePath = `leaderboard/${userId}:check`;
        const leaderSnap = await getDoc(leaderRef);
        if (leaderSnap.exists()) {
          activeOp = OperationType.UPDATE;
          activePath = `leaderboard/${userId}:legacy-hydrate`;
          await updateDoc(leaderRef, {
            callsign: safeCallsign,
            avatarUrl: about.avatarUrl,
            favoriteAgent: safeFavoriteAgent,
            titleTag: about.titleTag,
            bio: about.bio,
            playstyle: about.playstyle,
            favoriteWeapon: about.favoriteWeapon,
            favoriteMap: about.favoriteMap,
            featuredHeroine: buildShowcaseHeroine(loadedSquad, about.featuredHeroineIndex),
            unlockedCharacters,
            unlockedOutfits,
            unlockedVoices,
            consumableTotal: countConsumables(consumables),
            updatedAt: serverTimestamp(),
          });
        } else {
          activeOp = OperationType.CREATE;
          activePath = `leaderboard/${userId}:backfill`;
          await setDoc(leaderRef, {
            userId,
            callsign: safeCallsign,
            avatarUrl: about.avatarUrl,
            seasonId: SEASON_ID,
            rating: safeRating,
            wins: safeWins,
            losses: safeLosses,
            damageDealt: safeDamage,
            matchesPlayed: safeMatches,
            tier: safeTier,
            favoriteAgent: safeFavoriteAgent,
            titleTag: about.titleTag,
            bio: about.bio,
            playstyle: about.playstyle,
            favoriteWeapon: about.favoriteWeapon,
            favoriteMap: about.favoriteMap,
            featuredHeroine: buildShowcaseHeroine(loadedSquad, about.featuredHeroineIndex),
            unlockedCharacters,
            unlockedOutfits,
            unlockedVoices,
            consumableTotal: countConsumables(consumables),
            updatedAt: serverTimestamp(),
          });
        }
      } else if (needsQuestRollover) {
        activeOp = OperationType.UPDATE;
        activePath = `profiles/${userId}:quest-rollover`;
        await updateDoc(profileRef, {
          quests,
          updatedAt: serverTimestamp(),
        });
      }

      return {
        userId: String(data.userId),
        callsign: safeCallsign,
        seasonId: SEASON_ID,
        rating: safeRating,
        wins: safeWins,
        losses: safeLosses,
        damageDealt: safeDamage,
        matchesPlayed: safeMatches,
        tier: safeTier,
        favoriteAgent: safeFavoriteAgent,
        claimedRewards: Array.isArray(data.claimedRewards) ? data.claimedRewards.map(String) : [],
        tokens,
        unlockedCharacters,
        unlockedOutfits,
        unlockedVoices,
        consumables,
        quests,
        ...about,
        squad: loadedSquad,
      };
    }

    const callsign = sanitizeCallsign(localCallsign || fallbackDisplayName || 'Valkyrie');
    const cleanSquad = sanitizeSquadForDb(localSquad.length > 0 ? localSquad : DEFAULT_SQUAD);
    const localAbout = loadLocalPlayerAbout();
    const initialAvatar = sanitizeAvatarUrl(
      localAbout.avatarUrl !== DEFAULT_PLAYER_ABOUT.avatarUrl
        ? localAbout.avatarUrl
        : fallbackPhotoUrl || localAbout.avatarUrl
    );
    const syncedAbout: PlayerAboutInfo = { ...localAbout, avatarUrl: initialAvatar };
    const featuredHeroine = buildShowcaseHeroine(cleanSquad, syncedAbout.featuredHeroineIndex);
    const favoriteAgent = featuredHeroine.name || 'Nova';
    const initialTier = computeTier(1000);
    const initialQuests = loadLocalQuests() || createEmptyQuestState();

    activeOp = OperationType.WRITE;
    activePath = `profiles/${userId}:create | leaderboard/${userId}:create`;
    const batch = writeBatch(db);
    batch.set(profileRef, {
      userId,
      callsign,
      seasonId: SEASON_ID,
      rating: 1000,
      wins: 0,
      losses: 0,
      damageDealt: 0,
      matchesPlayed: 0,
      tier: initialTier,
      favoriteAgent,
      claimedRewards: [],
      tokens: INITIAL_INVENTORY.tokens,
      unlockedCharacters: [...INITIAL_INVENTORY.unlockedCharacters],
      unlockedOutfits: [...INITIAL_INVENTORY.unlockedOutfits],
      unlockedVoices: [...INITIAL_INVENTORY.unlockedVoices],
      consumables: { ...INITIAL_CONSUMABLES },
      avatarUrl: syncedAbout.avatarUrl,
      titleTag: syncedAbout.titleTag,
      bio: syncedAbout.bio,
      playstyle: syncedAbout.playstyle,
      favoriteWeapon: syncedAbout.favoriteWeapon,
      favoriteMap: syncedAbout.favoriteMap,
      featuredHeroineIndex: syncedAbout.featuredHeroineIndex,
      quests: initialQuests,
      squad: cleanSquad,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(leaderRef, {
      userId,
      callsign,
      avatarUrl: syncedAbout.avatarUrl,
      seasonId: SEASON_ID,
      rating: 1000,
      wins: 0,
      losses: 0,
      damageDealt: 0,
      matchesPlayed: 0,
      tier: initialTier,
      favoriteAgent,
      titleTag: syncedAbout.titleTag,
      bio: syncedAbout.bio,
      playstyle: syncedAbout.playstyle,
      favoriteWeapon: syncedAbout.favoriteWeapon,
      favoriteMap: syncedAbout.favoriteMap,
      featuredHeroine,
      unlockedCharacters: [...INITIAL_INVENTORY.unlockedCharacters],
      unlockedOutfits: [...INITIAL_INVENTORY.unlockedOutfits],
      unlockedVoices: [...INITIAL_INVENTORY.unlockedVoices],
      consumableTotal: 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      userId,
      callsign,
      seasonId: SEASON_ID,
      rating: 1000,
      wins: 0,
      losses: 0,
      damageDealt: 0,
      matchesPlayed: 0,
      tier: initialTier,
      favoriteAgent,
      claimedRewards: [],
      tokens: INITIAL_INVENTORY.tokens,
      unlockedCharacters: [...INITIAL_INVENTORY.unlockedCharacters],
      unlockedOutfits: [...INITIAL_INVENTORY.unlockedOutfits],
      unlockedVoices: [...INITIAL_INVENTORY.unlockedVoices],
      consumables: { ...INITIAL_CONSUMABLES },
      quests: initialQuests,
      ...syncedAbout,
      squad: cleanSquad,
    };
  } catch (error) {
    handleFirestoreError(error, activeOp, activePath);
  }
}

export async function saveSquadCustomization(
  userId: string,
  callsignRaw: string,
  squadRaw: SquadMemberConfig[],
  featuredHeroineIndex = 0
): Promise<{ callsign: string; squad: SquadMemberConfig[]; favoriteAgent: string }> {
  const callsign = sanitizeCallsign(callsignRaw);
  const squad = sanitizeSquadForDb(squadRaw);
  const featuredHeroine = buildShowcaseHeroine(squad, featuredHeroineIndex);
  const favoriteAgent = featuredHeroine.name || 'Nova';
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', userId), {
      callsign,
      squad,
      favoriteAgent,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', userId), {
      callsign,
      favoriteAgent,
      featuredHeroine,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { callsign, squad, favoriteAgent };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${userId}`);
  }
}

export async function savePlayerProfileAbout(
  profile: PlayerProfile,
  callsignRaw: string,
  aboutRaw: Partial<PlayerAboutInfo>
): Promise<PlayerProfile> {
  const callsign = sanitizeCallsign(callsignRaw);
  const about = sanitizePlayerAbout(aboutRaw);
  const featuredHeroine = buildShowcaseHeroine(profile.squad, about.featuredHeroineIndex);
  const favoriteAgent = featuredHeroine.name || profile.favoriteAgent || 'Nova';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', profile.userId), {
      callsign,
      favoriteAgent,
      avatarUrl: about.avatarUrl,
      titleTag: about.titleTag,
      bio: about.bio,
      playstyle: about.playstyle,
      favoriteWeapon: about.favoriteWeapon,
      favoriteMap: about.favoriteMap,
      featuredHeroineIndex: about.featuredHeroineIndex,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', profile.userId), {
      callsign,
      avatarUrl: about.avatarUrl,
      favoriteAgent,
      titleTag: about.titleTag,
      bio: about.bio,
      playstyle: about.playstyle,
      favoriteWeapon: about.favoriteWeapon,
      favoriteMap: about.favoriteMap,
      featuredHeroine,
      unlockedCharacters: profile.unlockedCharacters,
      unlockedOutfits: profile.unlockedOutfits,
      unlockedVoices: profile.unlockedVoices,
      consumableTotal: countConsumables(profile.consumables),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      ...profile,
      callsign,
      favoriteAgent,
      ...about,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${profile.userId}`);
  }
}

export async function claimSeasonReward(
  profile: PlayerProfile,
  rewardId: string
): Promise<PlayerProfile> {
  if (profile.claimedRewards.includes(rewardId)) return profile;
  const rewardDef = SEASON_REWARDS.find((r) => r.id === rewardId);
  if (!rewardDef) return profile;

  const nextClaimed = [...profile.claimedRewards, rewardId].slice(0, 20);
  const nextTokens = Math.min(1000000, profile.tokens + Math.min(800, Math.max(0, rewardDef.tokenBonus)));
  const nextOutfits =
    rewardDef.unlockOutfit && !profile.unlockedOutfits.includes(rewardDef.unlockOutfit)
      ? [...profile.unlockedOutfits, rewardDef.unlockOutfit]
      : [...profile.unlockedOutfits];
  const nextConsumables = { ...profile.consumables };
  if (rewardDef.grantConsumable) {
    const { id, qty } = rewardDef.grantConsumable;
    nextConsumables[id] = Math.min(99, (nextConsumables[id] || 0) + qty);
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', profile.userId), {
      claimedRewards: nextClaimed,
      tokens: nextTokens,
      unlockedOutfits: nextOutfits,
      consumables: nextConsumables,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', profile.userId), {
      unlockedCharacters: profile.unlockedCharacters,
      unlockedOutfits: nextOutfits,
      unlockedVoices: profile.unlockedVoices,
      consumableTotal: countConsumables(nextConsumables),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      ...profile,
      claimedRewards: nextClaimed,
      tokens: nextTokens,
      unlockedOutfits: nextOutfits,
      consumables: nextConsumables,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${profile.userId}`);
  }
}

export async function syncQuestProgress(
  userId: string,
  questsRaw: QuestProgressState
): Promise<QuestProgressState> {
  const quests = normalizeQuestStateForToday(questsRaw);
  try {
    await updateDoc(doc(db, 'profiles', userId), {
      quests,
      updatedAt: serverTimestamp(),
    });
    return quests;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${userId}`);
  }
}

export async function claimDailyQuestReward(
  profile: PlayerProfile,
  questId: string,
  latestQuests?: QuestProgressState
): Promise<PlayerProfile> {
  const quests = normalizeQuestStateForToday(latestQuests || profile.quests);
  if (quests.dailyClaimed.includes(questId)) return profile;

  const dailyQuests = getDailyQuestsForDate(quests.dailyDate);
  let tokenBonus = 0;
  let grantConsumable: { id: TacticalItemId; qty: number } | null = null;

  if (questId === DAILY_ALL_BONUS_ID) {
    const allDone = dailyQuests.every((q) => (quests.dailyProgress[q.id] || 0) >= q.target);
    if (!allDone) return profile;
    tokenBonus = DAILY_ALL_BONUS_TOKENS;
    grantConsumable = DAILY_ALL_BONUS_CONSUMABLE;
  } else {
    const qDef = dailyQuests.find((q) => q.id === questId);
    if (!qDef || (quests.dailyProgress[qDef.id] || 0) < qDef.target) return profile;
    tokenBonus = qDef.tokenReward;
  }

  const nextQuests: QuestProgressState = {
    ...quests,
    dailyClaimed: [...quests.dailyClaimed, questId].slice(0, 8),
  };
  const nextTokens = Math.min(1000000, profile.tokens + Math.min(600, Math.max(0, tokenBonus)));
  const nextOutfits = [...profile.unlockedOutfits];
  const nextConsumables = { ...profile.consumables };
  if (grantConsumable) {
    nextConsumables[grantConsumable.id] = Math.min(
      99,
      (nextConsumables[grantConsumable.id] || 0) + grantConsumable.qty
    );
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', profile.userId), {
      quests: nextQuests,
      tokens: nextTokens,
      unlockedOutfits: nextOutfits,
      consumables: nextConsumables,
      updatedAt: serverTimestamp(),
    });
    if (grantConsumable) {
      batch.update(doc(db, 'leaderboard', profile.userId), {
        unlockedCharacters: profile.unlockedCharacters,
        unlockedOutfits: nextOutfits,
        unlockedVoices: profile.unlockedVoices,
        consumableTotal: countConsumables(nextConsumables),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return {
      ...profile,
      quests: nextQuests,
      tokens: nextTokens,
      unlockedOutfits: nextOutfits,
      consumables: nextConsumables,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${profile.userId}`);
  }
}

export async function claimMissionBountyReward(
  profile: PlayerProfile,
  bountyId: string,
  latestQuests?: QuestProgressState
): Promise<PlayerProfile> {
  const quests = normalizeQuestStateForToday(latestQuests || profile.quests);
  if (quests.bountyClaimed.includes(bountyId)) return profile;

  const bounty = MISSION_BOUNTIES.find((b) => b.id === bountyId);
  if (!bounty || (quests.bountyProgress[bounty.id] || 0) < bounty.target) return profile;

  const nextQuests: QuestProgressState = {
    ...quests,
    bountyClaimed: [...quests.bountyClaimed, bountyId].slice(0, 12),
  };
  const nextTokens = Math.min(1000000, profile.tokens + Math.min(600, Math.max(0, bounty.tokenReward)));
  const nextOutfits =
    bounty.unlockOutfit && !profile.unlockedOutfits.includes(bounty.unlockOutfit)
      ? [...profile.unlockedOutfits, bounty.unlockOutfit]
      : [...profile.unlockedOutfits];
  const nextConsumables = { ...profile.consumables };
  if (bounty.grantConsumable) {
    const { id, qty } = bounty.grantConsumable;
    nextConsumables[id] = Math.min(99, (nextConsumables[id] || 0) + qty);
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', profile.userId), {
      quests: nextQuests,
      tokens: nextTokens,
      unlockedOutfits: nextOutfits,
      consumables: nextConsumables,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', profile.userId), {
      unlockedCharacters: profile.unlockedCharacters,
      unlockedOutfits: nextOutfits,
      unlockedVoices: profile.unlockedVoices,
      consumableTotal: countConsumables(nextConsumables),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      ...profile,
      quests: nextQuests,
      tokens: nextTokens,
      unlockedOutfits: nextOutfits,
      consumables: nextConsumables,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${profile.userId}`);
  }
}

export async function purchaseCollectible(
  profile: PlayerProfile,
  item: {
    kind: 'character' | 'outfit' | 'voice' | 'consumable';
    id: string;
    price: number;
  }
): Promise<PlayerProfile> {
  const price = Math.max(0, Math.floor(item.price));
  if (profile.tokens < price) {
    throw new Error(`Not enough tokens. Need ${price} tokens.`);
  }
  const nextChars = [...profile.unlockedCharacters];
  const nextOutfits = [...profile.unlockedOutfits];
  const nextVoices = [...profile.unlockedVoices];
  const nextConsumables = { ...profile.consumables };

  if (item.kind === 'character') {
    if (nextChars.includes(item.id as ArchetypeId)) return profile;
    nextChars.push(item.id as ArchetypeId);
  } else if (item.kind === 'outfit') {
    if (nextOutfits.includes(item.id as OutfitId)) return profile;
    nextOutfits.push(item.id as OutfitId);
  } else if (item.kind === 'voice') {
    if (nextVoices.includes(item.id as VoiceStyle)) return profile;
    nextVoices.push(item.id as VoiceStyle);
  } else {
    const key = item.id as TacticalItemId;
    if ((nextConsumables[key] || 0) >= 99) return profile;
    nextConsumables[key] = Math.min(99, (nextConsumables[key] || 0) + 1);
  }

  const nextTokens = Math.max(0, profile.tokens - price);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', profile.userId), {
      tokens: nextTokens,
      unlockedCharacters: nextChars,
      unlockedOutfits: nextOutfits,
      unlockedVoices: nextVoices,
      consumables: nextConsumables,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', profile.userId), {
      unlockedCharacters: nextChars,
      unlockedOutfits: nextOutfits,
      unlockedVoices: nextVoices,
      consumableTotal: countConsumables(nextConsumables),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      ...profile,
      tokens: nextTokens,
      unlockedCharacters: nextChars,
      unlockedOutfits: nextOutfits,
      unlockedVoices: nextVoices,
      consumables: nextConsumables,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${profile.userId}`);
  }
}

export async function consumeTacticalItem(
  profile: PlayerProfile,
  itemId: TacticalItemId
): Promise<PlayerProfile> {
  const current = profile.consumables?.[itemId] || 0;
  if (current <= 0) return profile;
  const nextConsumables = {
    ...profile.consumables,
    [itemId]: Math.max(0, current - 1),
  };
  try {
    await updateDoc(doc(db, 'profiles', profile.userId), {
      consumables: nextConsumables,
      updatedAt: serverTimestamp(),
    });
    return {
      ...profile,
      consumables: nextConsumables,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${profile.userId}`);
  }
}

export async function recordMatchResult(
  profile: PlayerProfile,
  params: {
    mode: GameMode;
    mapId: MapId;
    won: boolean;
    damageDealt: number;
    ratingDelta: number;
    tokenDelta: number;
  }
): Promise<PlayerProfile> {
  const clampedDelta = Math.max(-80, Math.min(80, Math.round(params.ratingDelta)));
  const clampedDamage = Math.max(0, Math.min(50000, Math.round(params.damageDealt)));
  const clampedTokenDelta = Math.max(-1000, Math.min(2000, Math.round(params.tokenDelta)));
  const nextRating = Math.max(0, Math.min(5000, profile.rating + clampedDelta));
  const nextTokens = Math.max(0, Math.min(1000000, profile.tokens + clampedTokenDelta));
  const nextWins = profile.wins + (params.won ? 1 : 0);
  const nextLosses = profile.losses + (params.won ? 0 : 1);
  const nextMatches = profile.matchesPlayed + 1;
  const nextDamage = profile.damageDealt + clampedDamage;
  const nextTier = computeTier(nextRating);
  const matchId = `m_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', profile.userId), {
      rating: nextRating,
      wins: nextWins,
      losses: nextLosses,
      damageDealt: nextDamage,
      matchesPlayed: nextMatches,
      tier: nextTier,
      tokens: nextTokens,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', profile.userId), {
      callsign: profile.callsign,
      rating: nextRating,
      wins: nextWins,
      losses: nextLosses,
      damageDealt: nextDamage,
      matchesPlayed: nextMatches,
      tier: nextTier,
      favoriteAgent: profile.favoriteAgent,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'profiles', profile.userId, 'matches', matchId), {
      matchId,
      ownerId: profile.userId,
      mode: params.mode,
      mapId: params.mapId,
      won: params.won,
      damageDealt: clampedDamage,
      ratingDelta: clampedDelta,
      seasonId: SEASON_ID,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      ...profile,
      rating: nextRating,
      wins: nextWins,
      losses: nextLosses,
      damageDealt: nextDamage,
      matchesPlayed: nextMatches,
      tier: nextTier,
      tokens: nextTokens,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `profiles/${profile.userId}/matches/${matchId}`);
  }
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('seasonId', '==', SEASON_ID),
      orderBy('rating', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        userId: String(data.userId),
        callsign: String(data.callsign),
        avatarUrl: typeof data.avatarUrl === 'string' ? sanitizeAvatarUrl(data.avatarUrl) : undefined,
        seasonId: SEASON_ID,
        rating: Number(data.rating) || 1000,
        wins: Number(data.wins) || 0,
        losses: Number(data.losses) || 0,
        damageDealt: Number(data.damageDealt) || 0,
        matchesPlayed: typeof data.matchesPlayed === 'number' ? data.matchesPlayed : undefined,
        tier: computeTier(Number(data.rating) || 1000),
        favoriteAgent: String(data.favoriteAgent || 'Nova'),
        titleTag: typeof data.titleTag === 'string' ? data.titleTag : DEFAULT_PLAYER_ABOUT.titleTag,
        bio: typeof data.bio === 'string' ? data.bio : undefined,
        playstyle: typeof data.playstyle === 'string' ? (data.playstyle as LeaderboardEntry['playstyle']) : undefined,
        favoriteWeapon: typeof data.favoriteWeapon === 'string' ? (data.favoriteWeapon as LeaderboardEntry['favoriteWeapon']) : undefined,
        favoriteMap: typeof data.favoriteMap === 'string' ? (data.favoriteMap as LeaderboardEntry['favoriteMap']) : undefined,
        featuredHeroine: data.featuredHeroine && typeof data.featuredHeroine === 'object' ? (data.featuredHeroine as SquadMemberConfig) : undefined,
        unlockedCharacters: Array.isArray(data.unlockedCharacters) ? (data.unlockedCharacters.map(String) as ArchetypeId[]) : undefined,
        unlockedOutfits: Array.isArray(data.unlockedOutfits) ? (data.unlockedOutfits.map(String) as OutfitId[]) : undefined,
        unlockedVoices: Array.isArray(data.unlockedVoices) ? (data.unlockedVoices.map(String) as VoiceStyle[]) : undefined,
        consumableTotal: typeof data.consumableTotal === 'number' ? data.consumableTotal : undefined,
      };
    });
  } catch (error) {
    // Attempt unordered fallback if composite index is still building
    try {
      const fallbackQ = query(
        collection(db, 'leaderboard'),
        where('seasonId', '==', SEASON_ID),
        limit(25)
      );
      const snap = await getDocs(fallbackQ);
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            userId: String(data.userId),
            callsign: String(data.callsign),
            avatarUrl: typeof data.avatarUrl === 'string' ? sanitizeAvatarUrl(data.avatarUrl) : undefined,
            seasonId: SEASON_ID,
            rating: Number(data.rating) || 1000,
            wins: Number(data.wins) || 0,
            losses: Number(data.losses) || 0,
            damageDealt: Number(data.damageDealt) || 0,
            matchesPlayed: typeof data.matchesPlayed === 'number' ? data.matchesPlayed : undefined,
            tier: computeTier(Number(data.rating) || 1000),
            favoriteAgent: String(data.favoriteAgent || 'Nova'),
            titleTag: typeof data.titleTag === 'string' ? data.titleTag : DEFAULT_PLAYER_ABOUT.titleTag,
            bio: typeof data.bio === 'string' ? data.bio : undefined,
            playstyle: typeof data.playstyle === 'string' ? (data.playstyle as LeaderboardEntry['playstyle']) : undefined,
            favoriteWeapon: typeof data.favoriteWeapon === 'string' ? (data.favoriteWeapon as LeaderboardEntry['favoriteWeapon']) : undefined,
            favoriteMap: typeof data.favoriteMap === 'string' ? (data.favoriteMap as LeaderboardEntry['favoriteMap']) : undefined,
            featuredHeroine: data.featuredHeroine && typeof data.featuredHeroine === 'object' ? (data.featuredHeroine as SquadMemberConfig) : undefined,
            unlockedCharacters: Array.isArray(data.unlockedCharacters) ? (data.unlockedCharacters.map(String) as ArchetypeId[]) : undefined,
            unlockedOutfits: Array.isArray(data.unlockedOutfits) ? (data.unlockedOutfits.map(String) as OutfitId[]) : undefined,
            unlockedVoices: Array.isArray(data.unlockedVoices) ? (data.unlockedVoices.map(String) as VoiceStyle[]) : undefined,
            consumableTotal: typeof data.consumableTotal === 'number' ? data.consumableTotal : undefined,
          };
        })
        .sort((a, b) => b.rating - a.rating);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'leaderboard');
    }
  }
}

export async function ensureDocReadableCheck(userId: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'profiles', userId));
    return snap.exists();
  } catch {
    return false;
  }
}
