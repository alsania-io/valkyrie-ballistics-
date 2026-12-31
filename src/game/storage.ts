import {
  DEFAULT_PLAYER_ABOUT,
  DEFAULT_SQUAD,
  INITIAL_CONSUMABLES,
  INITIAL_INVENTORY,
  PLAYSTYLES,
  PORTRAITS,
  sanitizeAgentName,
  sanitizeAvatarUrl,
  sanitizeCallsign,
  sanitizePlayerBio,
  sanitizeTitleTag,
} from '../shared/catalog';
import type {
  ArchetypeId,
  ConsumableCounts,
  MapId,
  MatchReplay,
  OutfitId,
  PlayerAboutInfo,
  PlayerInventory,
  PlaystyleTag,
  QuestProgressState,
  SquadMemberConfig,
  VoiceStyle,
  WeaponId,
} from '../shared/types';
import { createEmptyQuestState, normalizeQuestStateForToday } from '../shared/quests';

const SQUAD_KEY = 'valkyrie_ballistics_squad_v1';
const CALLSIGN_KEY = 'valkyrie_ballistics_callsign_v1';
const LOCAL_STATS_KEY = 'valkyrie_ballistics_local_stats_v1';
const INVENTORY_KEY = 'valkyrie_ballistics_inventory_v1';
const PLAYER_ABOUT_KEY = 'valkyrie_ballistics_about_v1';
const REPLAYS_KEY = 'valkyrie_ballistics_replays_v1';
const QUESTS_KEY = 'valkyrie_ballistics_quests_v1';
const MAX_SAVED_REPLAYS = 10;

export interface LocalStats {
  rating: number;
  wins: number;
  losses: number;
  damageDealt: number;
  claimedRewards: string[];
}

export function loadLocalCallsign(): string {
  try {
    const raw = window.localStorage.getItem(CALLSIGN_KEY);
    return raw ? sanitizeCallsign(raw) : 'Valkyrie';
  } catch {
    return 'Valkyrie';
  }
}

export function saveLocalCallsign(name: string): string {
  const clean = sanitizeCallsign(name);
  try {
    window.localStorage.setItem(CALLSIGN_KEY, clean);
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function loadLocalSquad(): SquadMemberConfig[] {
  try {
    const raw = window.localStorage.getItem(SQUAD_KEY);
    if (!raw) return DEFAULT_SQUAD;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_SQUAD;
    return DEFAULT_SQUAD.map((def, idx) => {
      const item = parsed[idx];
      if (!item) return def;
      const arch: ArchetypeId = VALID_ARCHETYPES.includes(item.archetype) ? item.archetype : def.archetype;
      const outfit: OutfitId = VALID_OUTFITS.includes(item.outfit) ? item.outfit : def.outfit;
      const voiceStyle: VoiceStyle = VALID_VOICES.includes(item.voiceStyle) ? item.voiceStyle : def.voiceStyle;
      return {
        ...def,
        archetype: arch,
        portraitUrl: PORTRAITS[arch] || def.portraitUrl,
        name: sanitizeAgentName(String(item.name || def.name), def.name),
        outfit,
        primaryColor: typeof item.primaryColor === 'string' ? item.primaryColor : def.primaryColor,
        accentColor: typeof item.accentColor === 'string' ? item.accentColor : def.accentColor,
        hairColor: typeof item.hairColor === 'string' ? item.hairColor : def.hairColor,
        voiceStyle,
      };
    });
  } catch {
    return DEFAULT_SQUAD;
  }
}

export function saveLocalSquad(squad: SquadMemberConfig[]): void {
  try {
    window.localStorage.setItem(SQUAD_KEY, JSON.stringify(squad.slice(0, 4)));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalStats(): LocalStats {
  try {
    const raw = window.localStorage.getItem(LOCAL_STATS_KEY);
    if (!raw) return { rating: 1000, wins: 0, losses: 0, damageDealt: 0, claimedRewards: [] };
    const p = JSON.parse(raw);
    return {
      rating: Number(p?.rating) || 1000,
      wins: Number(p?.wins) || 0,
      losses: Number(p?.losses) || 0,
      damageDealt: Number(p?.damageDealt) || 0,
      claimedRewards: Array.isArray(p?.claimedRewards) ? p.claimedRewards.map(String) : [],
    };
  } catch {
    return { rating: 1000, wins: 0, losses: 0, damageDealt: 0, claimedRewards: [] };
  }
}

export function saveLocalStats(stats: LocalStats): void {
  try {
    window.localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

const VALID_ARCHETYPES: ArchetypeId[] = ['nova', 'sienna', 'lyra', 'zara', 'kestrel', 'freya'];
const VALID_OUTFITS: OutfitId[] = [
  'valkyrie',
  'aviator',
  'cyber_trench',
  'aurora',
  'obsidian',
  'neon_kimono',
  'solar_corsair',
  'celestial_seraph',
  'crimson_valkyrie',
  'phantom_ace',
];
const VALID_VOICES: VoiceStyle[] = ['commander', 'firecracker', 'deadpan', 'diva'];

export function sanitizeConsumables(raw: unknown): ConsumableCounts {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const clamp = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(99, Math.floor(Number(v)))) : 0);
  return {
    shield_generator: clamp(c.shield_generator),
    teleport_beacon: clamp(c.teleport_beacon),
    multi_cluster_airstrike: clamp(c.multi_cluster_airstrike),
  };
}

export function loadLocalInventory(): PlayerInventory {
  try {
    const raw = window.localStorage.getItem(INVENTORY_KEY);
    if (!raw) {
      return {
        tokens: INITIAL_INVENTORY.tokens,
        unlockedCharacters: [...INITIAL_INVENTORY.unlockedCharacters],
        unlockedOutfits: [...INITIAL_INVENTORY.unlockedOutfits],
        unlockedVoices: [...INITIAL_INVENTORY.unlockedVoices],
        consumables: { ...INITIAL_CONSUMABLES },
      };
    }
    const p = JSON.parse(raw);
    const chars = Array.isArray(p?.unlockedCharacters)
      ? Array.from(new Set(['nova', ...p.unlockedCharacters.filter((c: string) => VALID_ARCHETYPES.includes(c as ArchetypeId))])) as ArchetypeId[]
      : ['nova' as ArchetypeId];
    const outfits = Array.isArray(p?.unlockedOutfits)
      ? Array.from(new Set(['valkyrie', ...p.unlockedOutfits.filter((o: string) => VALID_OUTFITS.includes(o as OutfitId))])) as OutfitId[]
      : ['valkyrie' as OutfitId];
    const voices = Array.isArray(p?.unlockedVoices)
      ? Array.from(new Set(['commander', ...p.unlockedVoices.filter((v: string) => VALID_VOICES.includes(v as VoiceStyle))])) as VoiceStyle[]
      : ['commander' as VoiceStyle];
    const tokens = Number.isFinite(Number(p?.tokens))
      ? Math.max(0, Math.floor(Number(p.tokens)))
      : INITIAL_INVENTORY.tokens;
    const consumables = sanitizeConsumables(p?.consumables);
    return {
      tokens,
      unlockedCharacters: chars,
      unlockedOutfits: outfits,
      unlockedVoices: voices,
      consumables,
    };
  } catch {
    return {
      tokens: INITIAL_INVENTORY.tokens,
      unlockedCharacters: [...INITIAL_INVENTORY.unlockedCharacters],
      unlockedOutfits: [...INITIAL_INVENTORY.unlockedOutfits],
      unlockedVoices: [...INITIAL_INVENTORY.unlockedVoices],
      consumables: { ...INITIAL_CONSUMABLES },
    };
  }
}

export function saveLocalInventory(inv: PlayerInventory): void {
  try {
    window.localStorage.setItem(INVENTORY_KEY, JSON.stringify(inv));
  } catch {
    // ignore storage errors
  }
}

const VALID_WEAPONS: WeaponId[] = [
  'bazooka',
  'grenade',
  'cluster',
  'sniper',
  'airstrike',
  'jetpack',
  'diva_bomb',
  'homing_missile',
  'ninja_rope',
  'blowtorch',
];
const VALID_MAPS: MapId[] = ['skyport', 'viaduct', 'citadel', 'reactor', 'sakura'];

export function sanitizePlayerAbout(raw: Partial<PlayerAboutInfo> | null | undefined): PlayerAboutInfo {
  const avatarUrl = sanitizeAvatarUrl(raw?.avatarUrl, DEFAULT_PLAYER_ABOUT.avatarUrl);
  const titleTag = sanitizeTitleTag(String(raw?.titleTag ?? DEFAULT_PLAYER_ABOUT.titleTag));
  const bio = sanitizePlayerBio(String(raw?.bio ?? DEFAULT_PLAYER_ABOUT.bio));
  const playstyle: PlaystyleTag = PLAYSTYLES.includes(raw?.playstyle as PlaystyleTag)
    ? (raw?.playstyle as PlaystyleTag)
    : DEFAULT_PLAYER_ABOUT.playstyle;
  const favoriteWeapon: WeaponId = VALID_WEAPONS.includes(raw?.favoriteWeapon as WeaponId)
    ? (raw?.favoriteWeapon as WeaponId)
    : DEFAULT_PLAYER_ABOUT.favoriteWeapon;
  const favoriteMap: MapId = VALID_MAPS.includes(raw?.favoriteMap as MapId)
    ? (raw?.favoriteMap as MapId)
    : DEFAULT_PLAYER_ABOUT.favoriteMap;
  const idx = Number(raw?.featuredHeroineIndex);
  const featuredHeroineIndex = Number.isFinite(idx) ? Math.max(0, Math.min(3, Math.floor(idx))) : 0;
  return {
    avatarUrl,
    titleTag,
    bio,
    playstyle,
    favoriteWeapon,
    favoriteMap,
    featuredHeroineIndex,
  };
}

export function loadLocalPlayerAbout(): PlayerAboutInfo {
  try {
    const raw = window.localStorage.getItem(PLAYER_ABOUT_KEY);
    if (!raw) return { ...DEFAULT_PLAYER_ABOUT };
    return sanitizePlayerAbout(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PLAYER_ABOUT };
  }
}

export function saveLocalPlayerAbout(about: Partial<PlayerAboutInfo>): PlayerAboutInfo {
  const clean = sanitizePlayerAbout(about);
  try {
    window.localStorage.setItem(PLAYER_ABOUT_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
  return clean;
}

function trimReplaysForQuota(list: MatchReplay[], cap: number): MatchReplay[] {
  const starred = list.filter((r) => r.starred).slice(0, Math.min(6, cap));
  const others = list.filter((r) => !r.starred).slice(0, Math.max(0, cap - starred.length));
  return [...starred, ...others].sort(
    (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
  );
}

export function loadSavedReplays(): MatchReplay[] {
  try {
    const raw = window.localStorage.getItem(REPLAYS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is MatchReplay =>
        Boolean(r && typeof r.id === 'string' && Array.isArray(r.turns) && r.turns.length > 0)
    );
  } catch {
    return [];
  }
}

function persistReplays(list: MatchReplay[]): MatchReplay[] {
  let candidate = trimReplaysForQuota(list, MAX_SAVED_REPLAYS);
  while (candidate.length > 0) {
    try {
      window.localStorage.setItem(REPLAYS_KEY, JSON.stringify(candidate));
      return candidate;
    } catch {
      // Remove oldest unstarred replay (or oldest overall if all starred)
      const dropIdx = [...candidate].reverse().findIndex((r) => !r.starred);
      if (dropIdx >= 0) {
        candidate.splice(candidate.length - 1 - dropIdx, 1);
      } else {
        candidate = candidate.slice(0, candidate.length - 1);
      }
    }
  }
  try {
    window.localStorage.setItem(REPLAYS_KEY, '[]');
  } catch {
    // ignore storage error
  }
  return [];
}

export function saveMatchReplay(replay: MatchReplay): MatchReplay[] {
  if (!replay.turns || replay.turns.length === 0) return loadSavedReplays();
  const existing = loadSavedReplays().filter((r) => r.id !== replay.id);
  return persistReplays([replay, ...existing]);
}

export function toggleStarReplay(replayId: string): MatchReplay[] {
  const existing = loadSavedReplays();
  const next = existing.map((r) => (r.id === replayId ? { ...r, starred: !r.starred } : r));
  return persistReplays(next);
}

export function deleteSavedReplay(replayId: string): MatchReplay[] {
  const next = loadSavedReplays().filter((r) => r.id !== replayId);
  return persistReplays(next);
}

export function loadLocalQuests(): QuestProgressState {
  try {
    const raw = window.localStorage.getItem(QUESTS_KEY);
    if (!raw) return createEmptyQuestState();
    return normalizeQuestStateForToday(JSON.parse(raw));
  } catch {
    return createEmptyQuestState();
  }
}

export function saveLocalQuests(state: QuestProgressState): QuestProgressState {
  const clean = normalizeQuestStateForToday(state);
  try {
    window.localStorage.setItem(QUESTS_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
  return clean;
}
