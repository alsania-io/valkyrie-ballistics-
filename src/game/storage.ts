import { DEFAULT_SQUAD, sanitizeAgentName, sanitizeCallsign } from '../shared/catalog';
import type { SquadMemberConfig } from '../shared/types';

const SQUAD_KEY = 'valkyrie_ballistics_squad_v1';
const CALLSIGN_KEY = 'valkyrie_ballistics_callsign_v1';
const LOCAL_STATS_KEY = 'valkyrie_ballistics_local_stats_v1';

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
      return {
        ...def,
        name: sanitizeAgentName(String(item.name || def.name), def.name),
        outfit: item.outfit || def.outfit,
        primaryColor: typeof item.primaryColor === 'string' ? item.primaryColor : def.primaryColor,
        accentColor: typeof item.accentColor === 'string' ? item.accentColor : def.accentColor,
        hairColor: typeof item.hairColor === 'string' ? item.hairColor : def.hairColor,
        voiceStyle: item.voiceStyle || def.voiceStyle,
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
