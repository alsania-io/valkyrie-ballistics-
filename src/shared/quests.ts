import type {
  CombatQuestEvent,
  OutfitId,
  QuestProgressState,
  TacticalItemId,
  WeaponId,
} from './types';

export interface QuestDefinition {
  id: string;
  title: string;
  description: string;
  target: number;
  tokenReward: number;
  accent: string;
}

export interface BountyDefinition {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  target: number;
  tokenReward: number;
  unlockOutfit?: OutfitId;
  grantConsumable?: { id: TacticalItemId; qty: number };
  accent: string;
}

export const DAILY_ALL_BONUS_ID = 'daily_all_bonus';
export const DAILY_ALL_BONUS_TOKENS = 180;
export const DAILY_ALL_BONUS_CONSUMABLE: { id: TacticalItemId; qty: number } = {
  id: 'shield_generator',
  qty: 1,
};

const SPECIALTY_WEAPONS = new Set<WeaponId | TacticalItemId>([
  'cluster',
  'sniper',
  'airstrike',
  'diva_bomb',
  'homing_missile',
  'multi_cluster_airstrike',
]);

export const DAILY_QUEST_POOL: QuestDefinition[] = [
  {
    id: 'dq_damage_180',
    title: 'Precision Bombardment',
    description: 'Deal 180 total combat damage across matches today.',
    target: 180,
    tokenReward: 120,
    accent: '#34d399',
  },
  {
    id: 'dq_ko_2',
    title: 'Knockout Specialist',
    description: 'Score 2 enemy eliminations (KOs or ring-outs) today.',
    target: 2,
    tokenReward: 140,
    accent: '#fb7185',
  },
  {
    id: 'dq_specialty_hits_3',
    title: 'Ordnance Tactician',
    description: 'Land 3 damaging hits using Cluster, Sniper, Airstrike, Homing, or Diva Bomb.',
    target: 3,
    tokenReward: 130,
    accent: '#38bdf8',
  },
  {
    id: 'dq_win_1',
    title: 'Emerald Victor',
    description: 'Win 1 match against AI or an online opponent today.',
    target: 1,
    tokenReward: 150,
    accent: '#fbbf24',
  },
  {
    id: 'dq_crates_2',
    title: 'Supply Scavenger',
    description: 'Collect 2 battlefield supply crates with your squad.',
    target: 2,
    tokenReward: 110,
    accent: '#2dd4bf',
  },
  {
    id: 'dq_storm_dmg_80',
    title: 'Storm Chaser',
    description: 'Deal 80 combat damage during Acid Rain, Sandstorm, or Ion Tempest.',
    target: 80,
    tokenReward: 160,
    accent: '#a3e635',
  },
  {
    id: 'dq_tactical_1',
    title: 'Field Engineer',
    description: 'Deploy 1 tactical gear item (Shield, Teleport, or Multi-Strike) in battle.',
    target: 1,
    tokenReward: 125,
    accent: '#22d3ee',
  },
  {
    id: 'dq_matches_2',
    title: 'Vanguard Duty',
    description: 'Complete 2 full matches today.',
    target: 2,
    tokenReward: 115,
    accent: '#a78bfa',
  },
];

export const MISSION_BOUNTIES: BountyDefinition[] = [
  {
    id: 'bounty_crimson_valkyrie',
    title: 'Crimson Valkyrie Contract',
    subtitle: 'Elimination Bounty',
    description: 'Score 3 enemy eliminations across Solo AI or Online matches.',
    target: 3,
    tokenReward: 220,
    unlockOutfit: 'crimson_valkyrie',
    accent: '#f43f5e',
  },
  {
    id: 'bounty_phantom_ace',
    title: 'Phantom Ace Contract',
    subtitle: 'Heavy Artillery Bounty',
    description: 'Deal 450 cumulative combat damage to opposing squads.',
    target: 450,
    tokenReward: 300,
    unlockOutfit: 'phantom_ace',
    accent: '#22d3ee',
  },
  {
    id: 'bounty_tactical_surge',
    title: 'Ordnance Master Contract',
    subtitle: 'Arsenal Bounty',
    description: 'Win 3 matches while commanding your squad.',
    target: 3,
    tokenReward: 320,
    grantConsumable: { id: 'multi_cluster_airstrike', qty: 2 },
    accent: '#fbbf24',
  },
];

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyQuestsForDate(dateKey: string): QuestDefinition[] {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const indices: number[] = [];
  let cursor = Math.abs(hash);
  while (indices.length < 3) {
    const pick = cursor % DAILY_QUEST_POOL.length;
    if (!indices.includes(pick)) {
      indices.push(pick);
    }
    cursor = Math.abs(Math.imul(cursor + 17, 1103515245) + 12345);
  }
  return indices.map((idx) => DAILY_QUEST_POOL[idx]);
}

export function createEmptyQuestState(dateKey: string = getLocalDateKey()): QuestProgressState {
  return {
    dailyDate: dateKey,
    dailyProgress: {},
    dailyClaimed: [],
    bountyProgress: {},
    bountyClaimed: [],
  };
}

export function normalizeQuestStateForToday(
  raw: Partial<QuestProgressState> | null | undefined,
  todayKey: string = getLocalDateKey()
): QuestProgressState {
  const sameDay = raw?.dailyDate === todayKey;
  const cleanMap = (m: unknown, cap: number): Record<string, number> => {
    if (!m || typeof m !== 'object') return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(m as Record<string, unknown>).slice(0, 12)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) {
        out[String(k).slice(0, 40)] = Math.min(cap, Math.floor(n));
      }
    }
    return out;
  };
  const cleanList = (arr: unknown, maxLen: number): string[] => {
    if (!Array.isArray(arr)) return [];
    return Array.from(new Set(arr.map((v) => String(v).slice(0, 40)))).slice(0, maxLen);
  };

  return {
    dailyDate: todayKey,
    dailyProgress: sameDay ? cleanMap(raw?.dailyProgress, 10000) : {},
    dailyClaimed: sameDay ? cleanList(raw?.dailyClaimed, 8) : [],
    bountyProgress: cleanMap(raw?.bountyProgress, 100000),
    bountyClaimed: cleanList(raw?.bountyClaimed, 12),
  };
}

export function applyCombatEventToQuestState(
  prevState: QuestProgressState,
  event: CombatQuestEvent
): {
  nextState: QuestProgressState;
  newlyCompletedLabels: string[];
  changed: boolean;
} {
  const todayKey = getLocalDateKey();
  const base = normalizeQuestStateForToday(prevState, todayKey);
  const dailyQuests = getDailyQuestsForDate(todayKey);

  const nextDaily = { ...base.dailyProgress };
  const nextBounty = { ...base.bountyProgress };
  let changed = base.dailyDate !== prevState.dailyDate;

  const bumpDaily = (id: string, delta: number, cap: number) => {
    if (delta <= 0) return;
    const before = nextDaily[id] || 0;
    const after = Math.min(cap, before + delta);
    if (after !== before) {
      nextDaily[id] = after;
      changed = true;
    }
  };

  const bumpBounty = (id: string, delta: number, cap: number) => {
    if (delta <= 0) return;
    const before = nextBounty[id] || 0;
    const after = Math.min(cap, before + delta);
    if (after !== before) {
      nextBounty[id] = after;
      changed = true;
    }
  };

  if (event.kind === 'damage') {
    const amt = Math.max(0, Math.round(event.amount));
    if (amt > 0) {
      bumpDaily('dq_damage_180', amt, 180);
      if (event.weaponId && SPECIALTY_WEAPONS.has(event.weaponId)) {
        bumpDaily('dq_specialty_hits_3', 1, 3);
      }
      if (event.weather !== 'clear') {
        bumpDaily('dq_storm_dmg_80', amt, 80);
      }
      bumpBounty('bounty_phantom_ace', amt, 450);
    }
  } else if (event.kind === 'elimination') {
    bumpDaily('dq_ko_2', 1, 2);
    bumpBounty('bounty_crimson_valkyrie', 1, 3);
  } else if (event.kind === 'crate') {
    bumpDaily('dq_crates_2', 1, 2);
  } else if (event.kind === 'tactical') {
    bumpDaily('dq_tactical_1', 1, 1);
  } else if (event.kind === 'match_complete') {
    bumpDaily('dq_matches_2', 1, 2);
    if (event.won) {
      bumpDaily('dq_win_1', 1, 1);
      bumpBounty('bounty_tactical_surge', 1, 3);
    }
  }

  const newlyCompletedLabels: string[] = [];
  for (const dq of dailyQuests) {
    const before = base.dailyProgress[dq.id] || 0;
    const after = nextDaily[dq.id] || 0;
    if (before < dq.target && after >= dq.target && !base.dailyClaimed.includes(dq.id)) {
      newlyCompletedLabels.push(`${dq.title} (+${dq.tokenReward} TKN)`);
    }
  }
  for (const b of MISSION_BOUNTIES) {
    const before = base.bountyProgress[b.id] || 0;
    const after = nextBounty[b.id] || 0;
    if (before < b.target && after >= b.target && !base.bountyClaimed.includes(b.id)) {
      newlyCompletedLabels.push(`${b.title} Ready!`);
    }
  }

  return {
    nextState: {
      ...base,
      dailyProgress: nextDaily,
      bountyProgress: nextBounty,
    },
    newlyCompletedLabels,
    changed,
  };
}

export function countReadyQuestsAndBounties(state: QuestProgressState): number {
  const normalized = normalizeQuestStateForToday(state);
  const dailyQuests = getDailyQuestsForDate(normalized.dailyDate);
  let ready = 0;
  let allDailyComplete = true;
  for (const q of dailyQuests) {
    const prog = normalized.dailyProgress[q.id] || 0;
    const done = prog >= q.target;
    if (!done) allDailyComplete = false;
    if (done && !normalized.dailyClaimed.includes(q.id)) ready += 1;
  }
  if (allDailyComplete && !normalized.dailyClaimed.includes(DAILY_ALL_BONUS_ID)) {
    ready += 1;
  }
  for (const b of MISSION_BOUNTIES) {
    const prog = normalized.bountyProgress[b.id] || 0;
    if (prog >= b.target && !normalized.bountyClaimed.includes(b.id)) {
      ready += 1;
    }
  }
  return ready;
}
