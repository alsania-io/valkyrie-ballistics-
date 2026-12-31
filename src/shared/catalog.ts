import type {
  AiDifficulty,
  ArchetypeId,
  ConsumableCounts,
  MapId,
  OutfitId,
  PlayerAboutInfo,
  PlayerInventory,
  PlaystyleTag,
  RankTier,
  SquadMemberConfig,
  TacticalItemId,
  VoiceStyle,
  WeaponId,
  WeatherHazardId,
} from './types';

export const STARTING_TOKENS = 250;
export const BET_TIERS = [0, 50, 100, 200, 400] as const;

export const INITIAL_CONSUMABLES: ConsumableCounts = {
  shield_generator: 0,
  teleport_beacon: 0,
  multi_cluster_airstrike: 0,
};

export const INITIAL_INVENTORY: PlayerInventory = {
  tokens: STARTING_TOKENS,
  unlockedCharacters: ['nova'],
  unlockedOutfits: ['valkyrie'],
  unlockedVoices: ['commander'],
  consumables: { ...INITIAL_CONSUMABLES },
};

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
export const MAX_STORM_WIND = 220;
export const SEASON_ID = 's1' as const;
export const SEASON_NAME = 'Season 1: Emerald Dawn';

export interface WeatherHazardDef {
  id: WeatherHazardId;
  name: string;
  shortLabel: string;
  effectLabel: string;
  accent: string;
  gustAmplitude: number;
  gustSpeed: number;
  visibilityOpacity: number;
}

export const WEATHER_HAZARDS: Record<WeatherHazardId, WeatherHazardDef> = {
  clear: {
    id: 'clear',
    name: 'Clear Skies',
    shortLabel: 'Clear',
    effectLabel: 'Steady wind · Full visibility',
    accent: '#34d399',
    gustAmplitude: 0,
    gustSpeed: 0,
    visibilityOpacity: 0,
  },
  acid_rain: {
    id: 'acid_rain',
    name: 'Acid Rainstorm',
    shortLabel: 'Acid Rain',
    effectLabel: 'Corrodes exposed (-5) · Shifting wind · Mist',
    accent: '#a3e635',
    gustAmplitude: 62,
    gustSpeed: 0.78,
    visibilityOpacity: 0.44,
  },
  sandstorm: {
    id: 'sandstorm',
    name: 'Sandstorm',
    shortLabel: 'Sandstorm',
    effectLabel: 'Shifting crosswinds · Terrain obscured',
    accent: '#f59e0b',
    gustAmplitude: 96,
    gustSpeed: 1.02,
    visibilityOpacity: 0.64,
  },
  ion_storm: {
    id: 'ion_storm',
    name: 'Ion Tempest',
    shortLabel: 'Ion Storm',
    effectLabel: 'Volatile gusts · Lightning · Storm fog',
    accent: '#38bdf8',
    gustAmplitude: 84,
    gustSpeed: 1.12,
    visibilityOpacity: 0.48,
  },
};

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
  {
    id: 'homing_missile',
    name: 'Seraph Homing',
    shortName: 'Homing',
    description: 'Tap target or launch forward; warhead locks and curves toward target.',
    damage: 46,
    blastRadius: 58,
    knockback: 340,
    ammo: 2,
    speed: 680,
    windFactor: 0.25,
    gravityFactor: 0.72,
    requiresTarget: true,
    accent: '#fb7185',
    hotkey: '8',
  },
  {
    id: 'ninja_rope',
    name: 'Valkyrie Grapple',
    shortName: 'Rope',
    description: 'Latch onto overhead rock, swing with A/D, reel W/S, Space to launch.',
    damage: 0,
    blastRadius: 0,
    knockback: 0,
    ammo: 4,
    speed: 0,
    windFactor: 0,
    gravityFactor: 0,
    accent: '#a3e635',
    hotkey: '9',
  },
  {
    id: 'blowtorch',
    name: 'Plasma Blowtorch',
    shortName: 'Torch',
    description: 'Hold Fire to carve glowing tunnels straight through islands.',
    damage: 14,
    blastRadius: 18,
    knockback: 180,
    ammo: 3,
    speed: 0,
    windFactor: 0,
    gravityFactor: 0,
    accent: '#fb923c',
    hotkey: '0',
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
    homing_missile: 2,
    ninja_rope: 4,
    blowtorch: 3,
  };
}

export interface TacticalItemDef {
  id: TacticalItemId;
  name: string;
  shortName: string;
  description: string;
  price: number;
  accent: string;
  endsTurn: boolean;
  requiresTarget: boolean;
}

export const SHIELD_GENERATOR_HP = 50;

export const TACTICAL_ITEMS: TacticalItemDef[] = [
  {
    id: 'shield_generator',
    name: 'Shield Generator',
    shortName: 'Shield',
    description: 'Projects a 50 HP energy barrier that absorbs blast damage and shockwaves without ending your turn.',
    price: 75,
    accent: '#22d3ee',
    endsTurn: false,
    requiresTarget: false,
  },
  {
    id: 'teleport_beacon',
    name: 'Teleport Beacon',
    shortName: 'Teleport',
    description: 'Tap any open spot on the battlefield to quantum-blink your heroine without ending your turn.',
    price: 90,
    accent: '#34d399',
    endsTurn: false,
    requiresTarget: true,
  },
  {
    id: 'multi_cluster_airstrike',
    name: 'Multi-Cluster Airstrike',
    shortName: 'Multi-Strike',
    description: 'Summons 3 orbital warheads that burst mid-air into 12 high-explosive cluster bomblets.',
    price: 140,
    accent: '#fb7185',
    endsTurn: true,
    requiresTarget: true,
  },
];

export const TACTICAL_ITEM_MAP: Record<TacticalItemId, TacticalItemDef> = Object.fromEntries(
  TACTICAL_ITEMS.map((t) => [t.id, t])
) as Record<TacticalItemId, TacticalItemDef>;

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
    soil: '#526873',
    rock: '#3a4d5c',
    rockDeep: '#233240',
    accentTrim: '#34d399',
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
    soil: '#7c534d',
    rock: '#4e3842',
    rockDeep: '#2c1f29',
    accentTrim: '#fbbf24',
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
    soil: '#506c85',
    rock: '#344c63',
    rockDeep: '#1f3042',
    accentTrim: '#2dd4bf',
  },
  {
    id: 'reactor',
    name: 'Crimson Reactor',
    subtitle: 'Stepped magma foundry cores over ember tides',
    skyTop: '#16070d',
    skyMid: '#3a1120',
    skyBottom: '#8c2824',
    grassTop: '#fb7185',
    grassEdge: '#be123c',
    soil: '#57363e',
    rock: '#39232c',
    rockDeep: '#1e1219',
    accentTrim: '#fb923c',
  },
  {
    id: 'sakura',
    name: 'Neon Pagoda',
    subtitle: 'Blossom sanctuary spires in violet starlight',
    skyTop: '#0f0821',
    skyMid: '#2a154b',
    skyBottom: '#7e3078',
    grassTop: '#f9a8d4',
    grassEdge: '#db2777',
    soil: '#4e3f63',
    rock: '#352a47',
    rockDeep: '#1f172e',
    accentTrim: '#f472b6',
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
  kestrel: '/src/assets/images/portrait_kestrel_1798661026039.jpg',
  freya: '/src/assets/images/portrait_freya_1798661026222.jpg',
};

export const HERO_BACKDROP_URL = '/src/assets/images/hero_arena_backdrop_1798583795493.jpg';

export interface CollectibleCharacterDef {
  id: ArchetypeId;
  name: string;
  role: string;
  description: string;
  price: number;
  eyeColor: string;
  defaultOutfit: OutfitId;
  defaultPrimary: string;
  defaultAccent: string;
  defaultHair: string;
  skinTone: string;
  defaultVoice: VoiceStyle;
  portraitUrl: string;
}

export const CHARACTER_CATALOG: CollectibleCharacterDef[] = [
  {
    id: 'nova',
    name: 'Nova',
    role: 'Squad Leader',
    description: 'Poised tactician with razor timing and fearless arcs.',
    price: 0,
    eyeColor: '#d97706',
    defaultOutfit: 'valkyrie',
    defaultPrimary: '#10b981',
    defaultAccent: '#34d399',
    defaultHair: '#1c202c',
    skinTone: '#e8bc9a',
    defaultVoice: 'commander',
    portraitUrl: PORTRAITS.nova,
  },
  {
    id: 'sienna',
    name: 'Sienna',
    role: 'Demolitions',
    description: 'Witty firecracker who lives for huge blast craters.',
    price: 300,
    eyeColor: '#10b981',
    defaultOutfit: 'aviator',
    defaultPrimary: '#f59e0b',
    defaultAccent: '#fbbf24',
    defaultHair: '#c25932',
    skinTone: '#f1c7a7',
    defaultVoice: 'firecracker',
    portraitUrl: PORTRAITS.sienna,
  },
  {
    id: 'lyra',
    name: 'Lyra',
    role: 'Cyber Sniper',
    description: 'Cool precision specialist built for zero-wind shots.',
    price: 450,
    eyeColor: '#06b6d4',
    defaultOutfit: 'cyber_trench',
    defaultPrimary: '#38bdf8',
    defaultAccent: '#2dd4bf',
    defaultHair: '#dbe4f0',
    skinTone: '#f2d3c0',
    defaultVoice: 'deadpan',
    portraitUrl: PORTRAITS.lyra,
  },
  {
    id: 'zara',
    name: 'Zara',
    role: 'Heavy Ace',
    description: 'Show-stopping heavy-ordnance star with Diva flair.',
    price: 600,
    eyeColor: '#b45309',
    defaultOutfit: 'aurora',
    defaultPrimary: '#eab308',
    defaultAccent: '#34d399',
    defaultHair: '#2b1b17',
    skinTone: '#c68a63',
    defaultVoice: 'diva',
    portraitUrl: PORTRAITS.zara,
  },
  {
    id: 'kestrel',
    name: 'Kestrel',
    role: 'Aerial Recon',
    description: 'Acrobatic grapple specialist who rules the upper platforms.',
    price: 500,
    eyeColor: '#f59e0b',
    defaultOutfit: 'aviator',
    defaultPrimary: '#e11d48',
    defaultAccent: '#10b981',
    defaultHair: '#282952',
    skinTone: '#f0c4a8',
    defaultVoice: 'firecracker',
    portraitUrl: PORTRAITS.kestrel,
  },
  {
    id: 'freya',
    name: 'Freya',
    role: 'Cryo Valkyrie',
    description: 'Regal Nordic artillery ace with ice-cold precision.',
    price: 650,
    eyeColor: '#06b6d4',
    defaultOutfit: 'aurora',
    defaultPrimary: '#0284c7',
    defaultAccent: '#2dd4bf',
    defaultHair: '#dbeafe',
    skinTone: '#f3d9ca',
    defaultVoice: 'commander',
    portraitUrl: PORTRAITS.freya,
  },
];

export const CHARACTER_BY_ID: Record<ArchetypeId, CollectibleCharacterDef> = Object.fromEntries(
  CHARACTER_CATALOG.map((c) => [c.id, c])
) as Record<ArchetypeId, CollectibleCharacterDef>;

export interface OutfitStyleDef {
  id: OutfitId;
  label: string;
  description: string;
  price: number;
  seasonalTier?: RankTier;
  bountyLabel?: string;
}

export const OUTFIT_STYLES: OutfitStyleDef[] = [
  { id: 'valkyrie', label: 'Valkyrie Jacket', description: 'Tailored high-collar flight coat', price: 0 },
  { id: 'aviator', label: 'Sunset Aviator', description: 'Cropped vest with goggles strap', price: 180 },
  { id: 'cyber_trench', label: 'Cyber Trench', description: 'Long split-tail tactical coat', price: 260 },
  { id: 'aurora', label: 'Aurora Mantle', description: 'Sleek billowing shoulder cape', price: 340 },
  { id: 'obsidian', label: 'Obsidian Spec', description: 'Streamlined stealth armor suit', price: 420 },
  {
    id: 'neon_kimono',
    label: 'Neon Kimono',
    description: 'Sleek cyber-sash sleeve coat unlocked at Silver tier',
    price: 0,
    seasonalTier: 'Silver',
  },
  {
    id: 'solar_corsair',
    label: 'Solar Corsair',
    description: 'Gilded epaulette jacket unlocked at Gold tier',
    price: 0,
    seasonalTier: 'Gold',
  },
  {
    id: 'celestial_seraph',
    label: 'Celestial Seraph',
    description: 'Luminous Valkyrie winged mantle unlocked at Valkyrie tier',
    price: 0,
    seasonalTier: 'Valkyrie',
  },
  {
    id: 'crimson_valkyrie',
    label: 'Crimson Valkyrie',
    description: 'Rare scarlet combat mantle unlocked from the Elimination Bounty',
    price: 0,
    bountyLabel: 'Combat Bounty',
  },
  {
    id: 'phantom_ace',
    label: 'Phantom Ace',
    description: 'Rare obsidian-cyan stealth cloak unlocked from the Heavy Artillery Bounty',
    price: 0,
    bountyLabel: 'Combat Bounty',
  },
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

export const VOICE_OPTIONS: { id: VoiceStyle; label: string; description: string; price: number }[] = [
  { id: 'commander', label: 'Cool Commander', description: 'Crisp confident squad banter', price: 0 },
  { id: 'firecracker', label: 'Sassy Wildcat', description: 'High-energy explosive chaos', price: 150 },
  { id: 'deadpan', label: 'Deadpan Sniper', description: 'Dry aristocratic sarcasm', price: 220 },
  { id: 'diva', label: 'Dramatic Diva', description: 'Over-the-top glamorous flair', price: 300 },
];

export function computeMatchTokenReward(params: {
  won: boolean;
  isDraw: boolean;
  mode: 'solo_ai' | 'local_versus' | 'online_casual' | 'online_ranked';
  difficulty?: AiDifficulty;
  damageDealt: number;
  betStake: number;
}): { tokensEarned: number; betNet: number } {
  if (params.mode === 'local_versus') {
    return { tokensEarned: 0, betNet: 0 };
  }
  const dmgBonus = Math.min(80, Math.round(params.damageDealt / 10));
  let base = 0;
  if (params.mode === 'solo_ai') {
    const diffMult = params.difficulty === 'apex' ? 140 : params.difficulty === 'veteran' ? 95 : 60;
    base = params.won ? diffMult : params.isDraw ? 35 : 20;
  } else {
    base = params.won ? 120 : params.isDraw ? 45 : 25;
  }
  const stake = Math.max(0, Math.round(params.betStake));
  const betNet = params.isDraw ? 0 : params.won ? stake : -stake;
  return {
    tokensEarned: base + dmgBonus,
    betNet,
  };
}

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
  tokenBonus: number;
  unlockOutfit?: OutfitId;
  grantConsumable?: { id: TacticalItemId; qty: number };
}

export const SEASON_REWARDS: SeasonRewardDef[] = [
  {
    id: 's1_bronze',
    tier: 'Bronze',
    minRating: 900,
    title: 'Bronze Contender',
    reward: '+120 Tokens & 1 Shield Generator',
    accent: '#d97706',
    tokenBonus: 120,
    grantConsumable: { id: 'shield_generator', qty: 1 },
  },
  {
    id: 's1_silver',
    tier: 'Silver',
    minRating: 1100,
    title: 'Silver Tactician',
    reward: '+200 Tokens & Neon Kimono Outfit',
    accent: '#94a3b8',
    tokenBonus: 200,
    unlockOutfit: 'neon_kimono',
  },
  {
    id: 's1_gold',
    tier: 'Gold',
    minRating: 1250,
    title: 'Gold Bombardier',
    reward: '+320 Tokens, Solar Corsair Outfit & Teleport Beacon',
    accent: '#fbbf24',
    tokenBonus: 320,
    unlockOutfit: 'solar_corsair',
    grantConsumable: { id: 'teleport_beacon', qty: 1 },
  },
  {
    id: 's1_emerald',
    tier: 'Emerald',
    minRating: 1400,
    title: 'Emerald Sovereign',
    reward: '+480 Tokens & 2 Multi-Cluster Strikes',
    accent: '#34d399',
    tokenBonus: 480,
    grantConsumable: { id: 'multi_cluster_airstrike', qty: 2 },
  },
  {
    id: 's1_valkyrie',
    tier: 'Valkyrie',
    minRating: 1600,
    title: 'Valkyrie Apex',
    reward: '+750 Tokens, Celestial Seraph Outfit & 2 Multi-Cluster Strikes',
    accent: '#2dd4bf',
    tokenBonus: 750,
    unlockOutfit: 'celestial_seraph',
    grantConsumable: { id: 'multi_cluster_airstrike', qty: 2 },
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

export const PLAYSTYLES: PlaystyleTag[] = [
  'Artillery Ace',
  'Grapple Diver',
  'Tunnel Raider',
  'Precision Sniper',
  'Support Strategist',
];

export const MAX_AVATAR_URL_LENGTH = 28000;

export function sanitizeAvatarUrl(raw: unknown, fallback: string = PORTRAITS.nova): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_AVATAR_URL_LENGTH) return fallback;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_.-]+\.(jpg|png|webp)$/.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.length <= 512 && /^https:\/\/[^\s"'<>]+$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export const DEFAULT_PLAYER_ABOUT: PlayerAboutInfo = {
  avatarUrl: PORTRAITS.nova,
  titleTag: 'Emerald Dawn Vanguard',
  bio: 'Calculating wind arcs, collecting Valkyrie outfits, and dropping craters from above.',
  playstyle: 'Artillery Ace',
  favoriteWeapon: 'bazooka',
  favoriteMap: 'skyport',
  featuredHeroineIndex: 0,
};

export function sanitizeTitleTag(raw: string): string {
  const cleaned = raw.replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  return cleaned;
}

export function sanitizePlayerBio(raw: string): string {
  const cleaned = raw.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 180);
  return cleaned;
}

export const QUICK_EMOTES = [
  'Watch this shot!',
  'Oops, wind got me!',
  'Is that all you got?',
  'Run away, darling!',
  'Direct hit, gorgeous!',
];
