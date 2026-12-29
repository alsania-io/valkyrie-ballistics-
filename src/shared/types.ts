export type MapId = 'skyport' | 'viaduct' | 'citadel';

export type WeaponId =
  | 'bazooka'
  | 'grenade'
  | 'cluster'
  | 'sniper'
  | 'airstrike'
  | 'jetpack'
  | 'diva_bomb';

export type OutfitId = 'valkyrie' | 'cyber_trench' | 'aviator' | 'aurora' | 'obsidian';

export type VoiceStyle = 'commander' | 'firecracker' | 'deadpan' | 'diva';

export type HeroinePose = 'idle' | 'crit' | 'victory' | 'hit';

export interface ReactionEvent {
  id: number;
  type: 'crit' | 'ko' | 'victory';
  team: 0 | 1;
  line: string;
  member: SquadMemberConfig;
  damage?: number;
}

export type RankTier = 'Bronze' | 'Silver' | 'Gold' | 'Emerald' | 'Valkyrie';

export type GameMode = 'solo_ai' | 'local_versus' | 'online_casual' | 'online_ranked';

export type AiDifficulty = 'rookie' | 'veteran' | 'apex';

export type AppScreen =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER'
  | 'ARMORY'
  | 'LOBBY'
  | 'LEADERBOARD';

export interface SquadMemberConfig {
  id: string;
  slotIndex: number;
  name: string;
  archetype: 'nova' | 'sienna' | 'lyra' | 'zara';
  outfit: OutfitId;
  primaryColor: string;
  accentColor: string;
  hairColor: string;
  skinTone: string;
  voiceStyle: VoiceStyle;
  portraitUrl: string;
}

export interface PlayerProfile {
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
  squad: SquadMemberConfig[];
}

export interface LeaderboardEntry {
  userId: string;
  callsign: string;
  seasonId: 's1';
  rating: number;
  wins: number;
  losses: number;
  damageDealt: number;
  tier: RankTier;
  favoriteAgent: string;
}

export interface MatchSummary {
  won: boolean;
  winnerTeam: 0 | 1 | 'draw';
  mode: GameMode;
  mapId: MapId;
  turnsPlayed: number;
  team0Damage: number;
  team1Damage: number;
  team0Alive: number;
  team1Alive: number;
  ratingDelta: number;
  mvpName: string;
  mvpPortrait: string;
  mvpDamage: number;
  mvpConfig: SquadMemberConfig;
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
}

export interface RoomMemberInfo {
  slot: 0 | 1;
  callsign: string;
  ready: boolean;
  connected: boolean;
  squad: SquadMemberConfig[];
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
  activeWeaponId: WeaponId;
  weaponAmmo: Record<WeaponId, number>;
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
  needsTargetClick: boolean;
  voiceCaption: { speaker: string; text: string; team: 0 | 1 } | null;
  reactionEvent: ReactionEvent | null;
  lastDamageEvent: string | null;
  isMuted: boolean;
  isTouchControls: boolean;
  isLocalPlayerTurn: boolean;
  canSwitchUnit: boolean;
  onlineRoomCode: string | null;
  opponentConnected: boolean;
}
