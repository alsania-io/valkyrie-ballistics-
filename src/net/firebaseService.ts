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
  DEFAULT_SQUAD,
  sanitizeAgentName,
  sanitizeCallsign,
  SEASON_ID,
} from '../shared/catalog';
import type {
  GameMode,
  LeaderboardEntry,
  MapId,
  PlayerProfile,
  SquadMemberConfig,
} from '../shared/types';

function sanitizeSquadForDb(squad: SquadMemberConfig[]): SquadMemberConfig[] {
  return squad.slice(0, 4).map((m, idx) => ({
    ...m,
    slotIndex: idx,
    name: sanitizeAgentName(m.name, DEFAULT_SQUAD[idx]?.name || `Agent ${idx + 1}`),
  }));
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
  localCallsign: string
): Promise<PlayerProfile> {
  const profilePath = `profiles/${userId}`;
  const leaderPath = `leaderboard/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'profiles', userId));
    if (snap.exists()) {
      const data = snap.data();
      return {
        userId: String(data.userId),
        callsign: String(data.callsign),
        seasonId: SEASON_ID,
        rating: Number(data.rating) || 1000,
        wins: Number(data.wins) || 0,
        losses: Number(data.losses) || 0,
        damageDealt: Number(data.damageDealt) || 0,
        matchesPlayed: Number(data.matchesPlayed) || 0,
        tier: computeTier(Number(data.rating) || 1000),
        favoriteAgent: String(data.favoriteAgent || 'Nova'),
        claimedRewards: Array.isArray(data.claimedRewards) ? data.claimedRewards.map(String) : [],
        squad: Array.isArray(data.squad) && data.squad.length > 0 ? data.squad : DEFAULT_SQUAD,
      };
    }

    const callsign = sanitizeCallsign(localCallsign || fallbackDisplayName || 'Valkyrie');
    const cleanSquad = sanitizeSquadForDb(localSquad.length > 0 ? localSquad : DEFAULT_SQUAD);
    const favoriteAgent = cleanSquad[0]?.name || 'Nova';
    const initialTier = computeTier(1000);

    const batch = writeBatch(db);
    batch.set(doc(db, 'profiles', userId), {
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
      squad: cleanSquad,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'leaderboard', userId), {
      userId,
      callsign,
      seasonId: SEASON_ID,
      rating: 1000,
      wins: 0,
      losses: 0,
      damageDealt: 0,
      tier: initialTier,
      favoriteAgent,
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
      squad: cleanSquad,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${profilePath} | ${leaderPath}`);
  }
}

export async function saveSquadCustomization(
  userId: string,
  callsignRaw: string,
  squadRaw: SquadMemberConfig[]
): Promise<{ callsign: string; squad: SquadMemberConfig[]; favoriteAgent: string }> {
  const callsign = sanitizeCallsign(callsignRaw);
  const squad = sanitizeSquadForDb(squadRaw);
  const favoriteAgent = squad[0]?.name || 'Nova';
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
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { callsign, squad, favoriteAgent };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${userId}`);
  }
}

export async function claimSeasonReward(
  userId: string,
  rewardId: string,
  currentClaimed: string[]
): Promise<string[]> {
  if (currentClaimed.includes(rewardId)) return currentClaimed;
  const nextClaimed = [...currentClaimed, rewardId].slice(0, 20);
  try {
    await updateDoc(doc(db, 'profiles', userId), {
      claimedRewards: nextClaimed,
      updatedAt: serverTimestamp(),
    });
    return nextClaimed;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${userId}`);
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
  }
): Promise<PlayerProfile> {
  const clampedDelta = Math.max(-80, Math.min(80, Math.round(params.ratingDelta)));
  const clampedDamage = Math.max(0, Math.min(50000, Math.round(params.damageDealt)));
  const nextRating = Math.max(0, Math.min(5000, profile.rating + clampedDelta));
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
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', profile.userId), {
      callsign: profile.callsign,
      rating: nextRating,
      wins: nextWins,
      losses: nextLosses,
      damageDealt: nextDamage,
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
        seasonId: SEASON_ID,
        rating: Number(data.rating) || 1000,
        wins: Number(data.wins) || 0,
        losses: Number(data.losses) || 0,
        damageDealt: Number(data.damageDealt) || 0,
        tier: computeTier(Number(data.rating) || 1000),
        favoriteAgent: String(data.favoriteAgent || 'Nova'),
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
            seasonId: SEASON_ID,
            rating: Number(data.rating) || 1000,
            wins: Number(data.wins) || 0,
            losses: Number(data.losses) || 0,
            damageDealt: Number(data.damageDealt) || 0,
            tier: computeTier(Number(data.rating) || 1000),
            favoriteAgent: String(data.favoriteAgent || 'Nova'),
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
