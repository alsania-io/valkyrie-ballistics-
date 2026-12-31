export type MapId = 'skyport' | 'viaduct' | 'citadel' | 'reactor' | 'sakura';

export type WeaponId =
  | 'bazooka'
  | 'grenade'
  | 'cluster'
  | 'sniper'
  | 'airstrike'
  | 'jetpack'
  | 'diva_bomb'
  | 'homing_missile'
  | 'ninja_rope'
  | 'blowtorch';

export type TacticalItemId =
  | 'shield_generator'
  | 'teleport_beacon'
  | 'multi_cluster_airstrike';

export type ConsumableCounts = Record<TacticalItemId, number>;

export type ArchetypeId = 'nova' | 'sienna' | 'lyra' | 'zara' | 'kestrel' | 'freya';

export type OutfitId =
  | 'valkyrie'
  | 'cyber_trench'
  | 'aviator'
  | 'aurora'
  | 'obsidian'
  | 'neon_kimono'
  | 'solar_corsair'
  | 'celestial_seraph'
  | 'crimson_valkyrie'
  | 'phantom_ace';

export type VoiceStyle = 'commander' | 'firecracker' | 'deadpan' | 'diva';

export type HeroinePose = 'idle' | 'crit' | 'victory' | 'hit';

export type SupplyCrateKind = 'medkit' | 'ammo' | 'tactical';

export type WeatherHazardId = 'clear' | 'acid_rain' | 'sandstorm' | 'ion_storm';

export interface LastShotMarker {
  aimAngle: number;
  power: number;
  weaponId: WeaponId;
}

export interface ReactionEvent {
  id: number;
  type: 'crit' | 'ko' | 'victory';
  team: 0 | 1;
  line: string;
  member: SquadMemberConfig;
  damage?: number;
}

export type RankTier = 'Bronze' | 'Silver' | 'Gold' | 'Emerald' | 'Valkyrie';

export type PlaystyleTag =
  | 'Artillery Ace'
  | 'Grapple Diver'
  | 'Tunnel Raider'
  | 'Precision Sniper'
  | 'Support Strategist';

export interface PlayerAboutInfo {
  avatarUrl: string;
  titleTag: string;
  bio: string;
  playstyle: PlaystyleTag;
  favoriteWeapon: WeaponId;
  favoriteMap: MapId;
  featuredHeroineIndex: number;
}

export type GameMode = 'solo_ai' | 'local_versus' | 'online_casual' | 'online_ranked';

export type AiDifficulty = 'rookie' | 'veteran' | 'apex';

export type AppScreen =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER'
  | 'ARMORY'
  | 'SHOP'
  | 'LOBBY'
  | 'LEADERBOARD'
  | 'PROFILE'
  | 'REPLAY'
  | 'REPLAYS'
  | 'MATCH_BREAKDOWN'
  | 'QUESTS';

export interface SquadMemberConfig {
  id: string;
  slotIndex: number;
  name: string;
  archetype: ArchetypeId;
  outfit: OutfitId;
  primaryColor: string;
  accentColor: string;
  hairColor: string;
  skinTone: string;
  voiceStyle: VoiceStyle;
  portraitUrl: string;
}

export interface PlayerInventory {
  tokens: number;
  unlockedCharacters: ArchetypeId[];
  unlockedOutfits: OutfitId[];
  unlockedVoices: VoiceStyle[];
  consumables: ConsumableCounts;
}

export interface QuestProgressState {
  dailyDate: string;
  dailyProgress: Record<string, number>;
  dailyClaimed: string[];
  bountyProgress: Record<string, number>;
  bountyClaimed: string[];
}

export type CombatQuestEvent =
  | {
      kind: 'damage';
      amount: number;
      weaponId: WeaponId | TacticalItemId | null;
      weather: WeatherHazardId;
    }
  | {
      kind: 'elimination';
      weaponId: WeaponId | TacticalItemId | null;
      cause: 'knockout' | 'water';
    }
  | {
      kind: 'crate';
      crateKind: SupplyCrateKind;
    }
  | {
      kind: 'tactical';
      itemId: TacticalItemId;
    }
  | {
      kind: 'match_complete';
      won: boolean;
      mode: GameMode;
      damageDealt: number;
    };

export interface PlayerProfile extends PlayerInventory, PlayerAboutInfo {
  userId: string;
  callsign: string;
  seasonId: 's1';
  rating: number;
  wins: number;
  losses: number;
  damageDealt: number;
  matchesPlayed: number;
  tier: RankTier;
  favoriteAgent: string;
  claimedRewards: string[];
  quests?: QuestProgressState;
  squad: SquadMemberConfig[];
}

export interface LeaderboardEntry {
  userId: string;
  callsign: string;
  avatarUrl?: string;
  seasonId: 's1';
  rating: number;
  wins: number;
  losses: number;
  damageDealt: number;
  matchesPlayed?: number;
  tier: RankTier;
  favoriteAgent: string;
  titleTag?: string;
  bio?: string;
  playstyle?: PlaystyleTag;
  favoriteWeapon?: WeaponId;
  favoriteMap?: MapId;
  featuredHeroine?: SquadMemberConfig;
  unlockedCharacters?: ArchetypeId[];
  unlockedOutfits?: OutfitId[];
  unlockedVoices?: VoiceStyle[];
  consumableTotal?: number;
}

export interface HeroineMatchStat {
  id: string;
  team: 0 | 1;
  teamLabel: string;
  name: string;
  config: SquadMemberConfig;
  damageDealt: number;
  shotsFired: number;
  shotsHit: number;
  accuracy: number;
  eliminations: number;
  alive: boolean;
  hpRemaining: number;
}

export interface MatchSummary {
  won: boolean;
  winnerTeam: 0 | 1 | 'draw';
  mode: GameMode;
  mapId: MapId;
  turnsPlayed: number;
  team0Label: string;
  team1Label: string;
  team0Damage: number;
  team1Damage: number;
  team0Alive: number;
  team1Alive: number;
  ratingDelta: number;
  tokensEarned: number;
  betStake: number;
  betNet: number;
  mvpName: string;
  mvpPortrait: string;
  mvpDamage: number;
  mvpConfig: SquadMemberConfig;
  heroineStats: HeroineMatchStat[];
}

export interface RoomSummary {
  roomCode: string;
  name: string;
  hostCallsign: string;
  mapId: MapId;
  squadSize: number;
  ranked: boolean;
  playerCount: number;
  status: 'waiting' | 'playing';
  agreedBet: number;
}

export interface RoomMemberInfo {
  slot: 0 | 1;
  callsign: string;
  ready: boolean;
  connected: boolean;
  tokens: number;
  squad: SquadMemberConfig[];
}

export interface BetProposal {
  amount: number;
  proposedBy: 0 | 1;
  acceptedBy: (0 | 1)[];
}

export interface RoomStatePayload {
  roomCode: string;
  name: string;
  mapId: MapId;
  squadSize: number;
  ranked: boolean;
  status: 'waiting' | 'playing' | 'finished';
  seed: number;
  members: RoomMemberInfo[];
  activeTeam: 0 | 1;
  wind: number;
  agreedBet: number;
  betProposal: BetProposal | null;
}

export interface ShotPayload {
  turnSeq: number;
  team: 0 | 1;
  unitId: string;
  weaponId: WeaponId;
  x: number;
  y: number;
  aimAngle: number;
  facing: 1 | -1;
  power: number;
  targetX?: number;
  targetY?: number;
  wind: number;
}

export interface TacticalDeployPayload {
  turnSeq: number;
  team: 0 | 1;
  unitId: string;
  itemId: TacticalItemId;
  targetX?: number;
  targetY?: number;
  wind: number;
}

export interface MoveSyncPayload {
  team: 0 | 1;
  unitId: string;
  x: number;
  y: number;
  facing: 1 | -1;
  aimAngle: number;
  weaponId: WeaponId;
}

export interface TurnEndPayload {
  nextTeam: 0 | 1;
  nextWind: number;
  turnSeq: number;
}

export interface EmotePayload {
  team: 0 | 1;
  unitId?: string;
  text: string;
  callsign: string;
}

export interface HudSnapshot {
  turnNumber: number;
  activeTeam: 0 | 1;
  activeUnitName: string;
  activeUnitPortrait: string;
  activeUnitConfig: SquadMemberConfig | null;
  activeUnitHp: number;
  activeUnitMaxHp: number;
  activeUnitShieldHp: number;
  activeWeaponId: WeaponId;
  activeTacticalItem: TacticalItemId | null;
  weaponAmmo: Record<WeaponId, number>;
  consumables: ConsumableCounts;
  wind: number;
  turnTimer: number;
  phase: 'aiming' | 'firing' | 'settling' | 'ai_thinking' | 'remote_turn' | 'finished';
  team0HpTotal: number;
  team0MaxTotal: number;
  team1HpTotal: number;
  team1MaxTotal: number;
  team0Alive: number;
  team1Alive: number;
  team0Label: string;
  team1Label: string;
  powerPercent: number;
  isCharging: boolean;
  jetpackFuel: number;
  torchFuel: number;
  ropeActive: boolean;
  needsTargetClick: boolean;
  lastShot: LastShotMarker | null;
  suddenDeath: boolean;
  waterRaise: number;
  crateCount: number;
  weather: WeatherHazardId;
  weatherLabel: string;
  weatherEffect: string;
  weatherGusting: boolean;
  windShiftDelta: number;
  voiceCaption: { speaker: string; text: string; team: 0 | 1 } | null;
  reactionEvent: ReactionEvent | null;
  lastDamageEvent: string | null;
  isMuted: boolean;
  isTouchControls: boolean;
  isLocalPlayerTurn: boolean;
  canSwitchUnit: boolean;
  onlineRoomCode: string | null;
  opponentConnected: boolean;
  activePot: number;
  replay?: ReplayPlaybackHud | null;
}

export interface ReplayCrater {
  x: number;
  y: number;
  radius: number;
}

export interface ReplayUnitSnapshot {
  id: string;
  team: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  maxShieldHp: number;
  facing: 1 | -1;
  aimAngle: number;
  alive: boolean;
  damageDealt: number;
}

export interface ReplayCrateSnapshot {
  id: string;
  kind: SupplyCrateKind;
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  parachute: boolean;
  bobOffset: number;
}

export type ReplayEvent =
  | {
      kind: 'sample';
      t: number;
      unitId: string;
      x: number;
      y: number;
      facing: 1 | -1;
      aimAngle: number;
      weaponId: WeaponId;
      jetpackActive?: boolean;
      torchActive?: boolean;
    }
  | {
      kind: 'torch_carve';
      t: number;
      x: number;
      y: number;
      radius: number;
    }
  | {
      kind: 'select_weapon';
      t: number;
      weaponId: WeaponId;
    }
  | {
      kind: 'switch_unit';
      t: number;
      unitId: string;
      unitIndex: number;
    }
  | {
      kind: 'jump';
      t: number;
      unitId: string;
      backflip: boolean;
    }
  | {
      kind: 'rope_latch';
      t: number;
      unitId: string;
      ax: number;
      ay: number;
      length: number;
    }
  | {
      kind: 'rope_release';
      t: number;
      unitId: string;
    }
  | {
      kind: 'tactical';
      t: number;
      payload: TacticalDeployPayload;
    }
  | {
      kind: 'fire';
      t: number;
      shot: ShotPayload;
    }
  | {
      kind: 'emote';
      t: number;
      team: 0 | 1;
      unitId?: string;
      text: string;
    };

export interface ReplayTurnRecord {
  turnNumber: number;
  turnSeq: number;
  team: 0 | 1;
  baseWind: number;
  weather: WeatherHazardId;
  activeUnitIndex: number;
  activeUnitId: string;
  activeUnitName: string;
  startUnits: ReplayUnitSnapshot[];
  startCrates: ReplayCrateSnapshot[];
  startAmmo: [Record<WeaponId, number>, Record<WeaponId, number>];
  startWaterOffset: number;
  startLastShot: [LastShotMarker | null, LastShotMarker | null];
  craters: ReplayCrater[];
  events: ReplayEvent[];
  weaponUsed: WeaponId | TacticalItemId | null;
  damageDealt: number;
  eliminations: number;
  highlightScore: number;
  isHighlight: boolean;
  highlightLabel: string | null;
  durationSeconds: number;
}

export interface MatchReplay {
  id: string;
  recordedAt: string;
  mapId: MapId;
  mode: GameMode;
  difficulty: AiDifficulty;
  squadSize: number;
  seed: number;
  initialWind: number;
  team0Label: string;
  team1Label: string;
  team0Squad: SquadMemberConfig[];
  team1Squad: SquadMemberConfig[];
  won: boolean;
  winnerTeam: 0 | 1 | 'draw';
  turnsPlayed: number;
  team0Damage: number;
  team1Damage: number;
  mvpName: string;
  mvpDamage: number;
  mvpConfig: SquadMemberConfig;
  bestTurnIndex: number;
  bestShotSummary: string | null;
  highlightCount: number;
  starred: boolean;
  turns: ReplayTurnRecord[];
}

export interface ReplayPlaybackHud {
  replayId: string;
  playing: boolean;
  speed: 0.5 | 1 | 2;
  turnIndex: number;
  totalTurns: number;
  turnElapsed: number;
  turnDuration: number;
  bestTurnIndex: number;
  bestShotSummary: string | null;
  turns: {
    turnNumber: number;
    team: 0 | 1;
    activeUnitName: string;
    weaponUsed: WeaponId | TacticalItemId | null;
    damageDealt: number;
    eliminations: number;
    isHighlight: boolean;
    highlightLabel: string | null;
  }[];
}
