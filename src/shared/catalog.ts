import type { MapId, OutfitId, RankTier, SquadMemberConfig, VoiceStyle, WeaponId } from './types';

export const WORLD_WIDTH = 1600;
export const WORLD_HEIGHT = 900;
export const WATER_LEVEL = 828;
export const TURN_DURATION_SECONDS = 35;
export const GRAVITY = 520;
export const UNIT_MAX_HP = 100;
export const UNIT_RADIUS = 13;
export const UNIT_HEIGHT = 40;
export const UNIT_SPEED = 112;
export const MAX_WIND = 140;
export const SEASON_ID = 's1' as const;
export const SEASON_NAME = 'Season 1: Emerald Dawn';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  description: string;
  damage: number;
  blastRadius: number;
  knockback: number;
  ammo: number; // -1 = unlimited
  speed: number;
  windFactor: number;
  gravityFactor: number;
  fuseSeconds?: number;
  restitution?: number;
  requiresTarget?: boolean;
  accent: string;
  hotkey: string;
}

export const WEAPONS: WeaponDef[] = [
  {
    id: 'bazooka',
    name: 'Emerald Bazooka',
    shortName: 'Bazooka',
    description: 'Classic wind-swept rocket with crisp cratering.',
    damage: 38,
    blastRadius: 56,
    knockback: 310,
    ammo: -1,
    speed: 740,
    windFactor: 1.0,
    gravityFactor: 1.0,
    accent: '#34d399',
    hotkey: '1',
  },
  {
    id: 'grenade',
    name: 'Plasma Grenade',
    shortName: 'Grenade',
    description: 'Bouncy 3-second sphere. Great for banking off cliffs.',
    damage: 44,
    blastRadius: 62,
    knockback: 340,
    ammo: -1,
    speed: 600,
    windFactor: 0.25,
    gravityFactor: 1.05,
    fuseSeconds: 2.8,
    restitution: 0.56,
    accent: '#38bdf8',
    hotkey: '2',
  },
  {
    id: 'cluster',
    name: 'Cluster Heels',
    shortName: 'Cluster',
    description: 'Splits mid-arc into 5 sparkling high-explosive bomblets.',
    damage: 24,
    blastRadius: 42,
    knockback: 260,
    ammo: 4,
    speed: 680,
    windFactor: 0.85,
    gravityFactor: 1.0,
    accent: '#f472b6',
    hotkey: '3',
  },
  {
    id: 'sniper',
    name: 'Rail Sniper',
    shortName: 'Railgun',
    description: 'Zero-wind supersonic beam slug with surgical knockback.',
    damage: 42,
    blastRadius: 30,
    knockback: 390,
    ammo: 3,
    speed: 1450,
    windFactor: 0.0,
    gravityFactor: 0.06,
    accent: '#22d3ee',
    hotkey: '4',
  },
  {
    id: 'airstrike',
    name: 'Emerald Airstrike',
    shortName: 'Airstrike',
    description: 'Tap anywhere to summon 4 precision missiles from orbit.',
    damage: 28,
    blastRadius: 48,
    knockback: 250,
    ammo: 2,
    speed: 0,
    windFactor: 0.0,
    gravityFactor: 1.0,
    requiresTarget: true,
    accent: '#fbbf24',
    hotkey: '5',
  },
  {
    id: 'jetpack',
    name: 'Comet Jetpack',
    shortName: 'Jetpack',
    description: 'Glide across chasms and claim high ground mid-turn.',
    damage: 0,
    blastRadius: 0,
    knockback: 0,
    ammo: 3,
    speed: 0,
    windFactor: 0,
    gravityFactor: 0,
    accent: '#a78bfa',
    hotkey: '6',
  },
  {
    id: 'diva_bomb',
    name: 'Holy Diva Bomb',
    shortName: 'Diva Bomb',
    description: 'Dramatic choir blast that erases half an island.',
    damage: 78,
    blastRadius: 112,
    knockback: 540,
    ammo: 1,
    speed: 520,
    windFactor: 0.3,
    gravityFactor: 1.15,
    fuseSeconds: 2.6,
    restitution: 0.42,
    accent: '#fde047',
    hotkey: '7',
  },
];

export const WEAPON_MAP: Record<WeaponId, WeaponDef> = Object.fromEntries(
  WEAPONS.map((w) => [w.id, w])
) as Record<WeaponId, WeaponDef>;

export function createInitialAmmo(): Record<WeaponId, number> {
  return {
    bazooka: -1,
    grenade: -1,
    cluster: 4,
    sniper: 3,
    airstrike: 2,
    jetpack: 3,
    diva_bomb: 1,
  };
}

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  grassTop: string;
  grassEdge: string;
  soil: string;
  rock: string;
  rockDeep: string;
  accentTrim: string;
}

export const MAPS: MapDef[] = [
  {
    id: 'skyport',
    name: 'Emerald Skyport',
    subtitle: 'Floating coastal decks under aurora skies',
    skyTop: '#061221',
    skyMid: '#0d2e42',
    skyBottom: '#1f4f5c',
    grassTop: '#34d399',
    grassEdge: '#059669',
    soil: '#27434f',
    rock: '#1b2c3b',
    rockDeep: '#101c28',
    accentTrim: '#10b981',
  },
  {
    id: 'viaduct',
    name: 'Sunset Viaduct',
    subtitle: 'Amber cliffs and broken concrete skybridges',
    skyTop: '#16142e',
    skyMid: '#462847',
    skyBottom: '#c96f4d',
    grassTop: '#fbbf24',
    grassEdge: '#b45309',
    soil: '#523438',
    rock: '#2e2230',
    rockDeep: '#1c1520',
    accentTrim: '#f59e0b',
  },
  {
    id: 'citadel',
    name: 'Aurora Citadel',
    subtitle: 'Twin glacial monoliths linked by steel spans',
    skyTop: '#050d1a',
    skyMid: '#0e243e',
    skyBottom: '#155068',
    grassTop: '#5eead4',
    grassEdge: '#0d9488',
    soil: '#283d52',
    rock: '#1a2738',
    rockDeep: '#0d1624',
    accentTrim: '#2dd4bf',
  },
];

export const MAP_BY_ID: Record<MapId, MapDef> = Object.fromEntries(
  MAPS.map((m) => [m.id, m])
) as Record<MapId, MapDef>;

export const PORTRAITS: Record<SquadMemberConfig['archetype'], string> = {
  nova: '/src/assets/images/portrait_nova_1798583795376.jpg',
  sienna: '/src/assets/images/portrait_sienna_1798583797296.jpg',
  lyra: '/src/assets/images/portrait_lyra_1798583798120.jpg',
  zara: '/src/assets/images/portrait_zara_1798583796305.jpg',
};

export const HERO_BACKDROP_URL = '/src/assets/images/hero_arena_backdrop_1798583795493.jpg';

export const OUTFIT_STYLES: { id: OutfitId; label: string; description: string }[] = [
  { id: 'valkyrie', label: 'Valkyrie Jacket', description: 'Tailored high-collar flight coat' },
  { id: 'cyber_trench', label: 'Cyber Trench', description: 'Long split-tail tactical coat' },
  { id: 'aviator', label: 'Sunset Aviator', description: 'Cropped vest with goggles strap' },
  { id: 'aurora', label: 'Aurora Mantle', description: 'Sleek shoulder-cape ensemble' },
  { id: 'obsidian', label: 'Obsidian Spec', description: 'Streamlined midnight combat suit' },
];

export const COLOR_SWATCHES = [
  { label: 'Emerald', value: '#10b981' },
  { label: 'Mint', value: '#34d399' },
  { label: 'Cobalt', value: '#38bdf8' },
  { label: 'Amber', value: '#f59e0b' },
  { label: 'Rose', value: '#f43f5e' },
  { label: 'Violet', value: '#a78bfa' },
  { label: 'Ivory', value: '#e2e8f0' },
  { label: 'Obsidian', value: '#1e293b' },
];

export const HAIR_SWATCHES = [
  { label: 'Raven', value: '#1c202c' },
  { label: 'Copper', value: '#c25932' },
  { label: 'Platinum', value: '#dbe4f0' },
  { label: 'Espresso', value: '#3b241c' },
  { label: 'Auburn', value: '#7c2d2e' },
  { label: 'Jade', value: '#108d72' },
];

export const VOICE_OPTIONS: { id: VoiceStyle; label: string }[] = [
  { id: 'commander', label: 'Cool Commander' },
  { id: 'firecracker', label: 'Sassy Wildcat' },
  { id: 'deadpan', label: 'Deadpan Sniper' },
  { id: 'diva', label: 'Dramatic Diva' },
];

export const DEFAULT_SQUAD: SquadMemberConfig[] = [
  {
    id: 'ally-0',
    slotIndex: 0,
    name: 'Nova',
    archetype: 'nova',
    outfit: 'valkyrie',
    primaryColor: '#10b981',
    accentColor: '#34d399',
    hairColor: '#1c202c',
    skinTone: '#e8bc9a',
    voiceStyle: 'commander',
    portraitUrl: PORTRAITS.nova,
  },
  {
    id: 'ally-1',
    slotIndex: 1,
    name: 'Sienna',
    archetype: 'sienna',
    outfit: 'aviator',
    primaryColor: '#f59e0b',
    accentColor: '#fbbf24',
    hairColor: '#c25932',
    skinTone: '#f1c7a7',
    voiceStyle: 'firecracker',
    portraitUrl: PORTRAITS.sienna,
  },
  {
    id: 'ally-2',
    slotIndex: 2,
    name: 'Lyra',
    archetype: 'lyra',
    outfit: 'cyber_trench',
    primaryColor: '#38bdf8',
    accentColor: '#2dd4bf',
    hairColor: '#dbe4f0',
    skinTone: '#f2d3c0',
    voiceStyle: 'deadpan',
    portraitUrl: PORTRAITS.lyra,
  },
  {
    id: 'ally-3',
    slotIndex: 3,
    name: 'Zara',
    archetype: 'zara',
    outfit: 'aurora',
    primaryColor: '#eab308',
    accentColor: '#34d399',
    hairColor: '#2b1b17',
    skinTone: '#c68a63',
    voiceStyle: 'diva',
    portraitUrl: PORTRAITS.zara,
  },
];

export const RIVAL_SQUAD: SquadMemberConfig[] = [
  {
    id: 'rival-0',
    slotIndex: 0,
    name: 'Vesper',
    archetype: 'nova',
    outfit: 'obsidian',
    primaryColor: '#f43f5e',
    accentColor: '#fb7185',
    hairColor: '#181822',
    skinTone: '#ecc4a8',
    voiceStyle: 'deadpan',
    portraitUrl: PORTRAITS.nova,
  },
  {
    id: 'rival-1',
    slotIndex: 1,
    name: 'Blaze',
    archetype: 'sienna',
    outfit: 'aviator',
    primaryColor: '#e11d48',
    accentColor: '#fb923c',
    hairColor: '#9f2a2b',
    skinTone: '#f0c5a5',
    voiceStyle: 'firecracker',
    portraitUrl: PORTRAITS.sienna,
  },
  {
    id: 'rival-2',
    slotIndex: 2,
    name: 'Frost',
    archetype: 'lyra',
    outfit: 'cyber_trench',
    primaryColor: '#ec4899',
    accentColor: '#f9a8d4',
    hairColor: '#e2e8f0',
    skinTone: '#f3d4c3',
    voiceStyle: 'commander',
    portraitUrl: PORTRAITS.lyra,
  },
  {
    id: 'rival-3',
    slotIndex: 3,
    name: 'Roxy',
    archetype: 'zara',
    outfit: 'aurora',
    primaryColor: '#fb7185',
    accentColor: '#fde047',
    hairColor: '#3a1f1e',
    skinTone: '#c2835e',
    voiceStyle: 'diva',
    portraitUrl: PORTRAITS.zara,
  },
];

export interface SeasonRewardDef {
  id: string;
  tier: RankTier;
  minRating: number;
  title: string;
  reward: string;
  accent: string;
}

export const SEASON_REWARDS: SeasonRewardDef[] = [
  {
    id: 's1_bronze',
    tier: 'Bronze',
    minRating: 900,
    title: 'Bronze Contender',
    reward: 'Emerald Callsign Frame & Skyport Emblem',
    accent: '#d97706',
  },
  {
    id: 's1_silver',
    tier: 'Silver',
    minRating: 1100,
    title: 'Silver Tactician',
    reward: 'Chrome Missile Trail & Aviator Trim',
    accent: '#94a3b8',
  },
  {
    id: 's1_gold',
    tier: 'Gold',
    minRating: 1250,
    title: 'Gold Bombardier',
    reward: 'Solar Flare Outfit Accent & Victory Horn',
    accent: '#fbbf24',
  },
  {
    id: 's1_emerald',
    tier: 'Emerald',
    minRating: 1400,
    title: 'Emerald Sovereign',
    reward: 'Aurora Coat Style & Plasma Shell FX',
    accent: '#34d399',
  },
  {
    id: 's1_valkyrie',
    tier: 'Valkyrie',
    minRating: 1600,
    title: 'Valkyrie Apex',
    reward: 'Gilded Crown Emblem & Diva Finale Choir',
    accent: '#2dd4bf',
  },
];

export function computeTier(rating: number): RankTier {
  if (rating >= 1600) return 'Valkyrie';
  if (rating >= 1400) return 'Emerald';
  if (rating >= 1250) return 'Gold';
  if (rating >= 1100) return 'Silver';
  return 'Bronze';
}

export function sanitizeCallsign(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 _\-]/g, '').trim().slice(0, 20);
  return cleaned.length >= 2 ? cleaned : 'Valkyrie';
}

export function sanitizeAgentName(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 _\-]/g, '').trim().slice(0, 14);
  return cleaned.length >= 1 ? cleaned : fallback;
}

export const QUICK_EMOTES = [
  'Watch this shot!',
  'Oops, wind got me!',
  'Is that all you got?',
  'Run away, darling!',
  'Direct hit, gorgeous!',
];
