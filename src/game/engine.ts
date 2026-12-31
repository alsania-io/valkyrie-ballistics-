import {
  computeMatchTokenReward,
  createInitialAmmo,
  DEFAULT_SQUAD,
  GRAVITY,
  INITIAL_CONSUMABLES,
  MAX_STORM_WIND,
  MAX_WIND,
  RIVAL_SQUAD,
  SHIELD_GENERATOR_HP,
  TACTICAL_ITEM_MAP,
  TURN_DURATION_SECONDS,
  UNIT_HEIGHT,
  UNIT_MAX_HP,
  UNIT_SPEED,
  WATER_LEVEL,
  WEAPON_MAP,
  WEATHER_HAZARDS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../shared/catalog';
import type {
  AiDifficulty,
  CombatQuestEvent,
  ConsumableCounts,
  GameMode,
  HeroinePose,
  HudSnapshot,
  LastShotMarker,
  MapId,
  MatchReplay,
  MatchSummary,
  MoveSyncPayload,
  ReactionEvent,
  ReplayCrateSnapshot,
  ReplayCrater,
  ReplayEvent,
  ReplayTurnRecord,
  ReplayUnitSnapshot,
  ShotPayload,
  SquadMemberConfig,
  SupplyCrateKind,
  TacticalDeployPayload,
  TacticalItemId,
  WeaponId,
  WeatherHazardId,
} from '../shared/types';
import { mpClient } from '../net/multiplayer';
import { createSeededRng, DestructibleTerrain } from './terrain';
import {
  drawAimPreview,
  drawNinjaRope,
  drawParticlesAndNumbers,
  drawPreviousShotMemory,
  drawProjectile,
  drawSkyBackdrop,
  drawSupplyCrates,
  drawTacticalPreview,
  drawUnit,
  drawWater,
  drawWeatherEffects,
  type FloatingNumber,
  type LightningBolt,
  type Particle,
  type SimProjectile,
  type SimUnit,
  type SupplyCrate,
} from './renderer';
import { gameAudio, type VoiceEvent } from './voice';

export interface MatchConfig {
  mode: GameMode;
  mapId: MapId;
  squadSize: number;
  seed?: number;
  difficulty?: AiDifficulty;
  team0Squad: SquadMemberConfig[];
  team1Squad?: SquadMemberConfig[];
  team0Label?: string;
  team1Label?: string;
  myOnlineSlot?: 0 | 1 | null;
  onlineRoomCode?: string | null;
  initialWind?: number;
  betStake?: number;
  consumables?: ConsumableCounts;
}

interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchOver: (summary: MatchSummary) => void;
  onPauseToggle: () => void;
  onConsumableUsed?: (itemId: TacticalItemId) => void;
  onReplayReady?: (replay: MatchReplay) => void;
  onQuestEvent?: (event: CombatQuestEvent) => void;
}

export class ValkyrieGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  private terrain = new DestructibleTerrain();

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private paused = false;
  private running = false;

  // Match config & state
  private config: MatchConfig | null = null;
  private mode: GameMode = 'solo_ai';
  private mapId: MapId = 'skyport';
  private difficulty: AiDifficulty = 'veteran';
  private myOnlineSlot: 0 | 1 | null = null;
  private onlineRoomCode: string | null = null;
  private opponentConnected = true;
  private team0Label = 'Your Squad';
  private team1Label = 'Rival AI';
  private betStake = 0;

  private units: SimUnit[] = [];
  private projectiles: SimProjectile[] = [];
  private crates: SupplyCrate[] = [];
  private lightningBolts: LightningBolt[] = [];
  private particles: Particle[] = [];
  private numbers: FloatingNumber[] = [];
  private ammoByTeam: [Record<WeaponId, number>, Record<WeaponId, number>] = [
    createInitialAmmo(),
    createInitialAmmo(),
  ];
  private consumables: ConsumableCounts = { ...INITIAL_CONSUMABLES };
  private activeTacticalItem: TacticalItemId | null = null;

  private matchSeed = 1337;
  private waterOffset = 0;
  private suddenDeath = false;
  private lastShotByTeam: [LastShotMarker | null, LastShotMarker | null] = [null, null];

  private activeTeam: 0 | 1 = 0;
  private activeUnitIndexByTeam: [number, number] = [0, 0];
  private activeWeaponId: WeaponId = 'bazooka';
  private turnNumber = 1;
  private turnSeq = 1;
  private turnTimer = TURN_DURATION_SECONDS;
  private baseWind = 24;
  private wind = 24;
  private windShiftDelta = 0;
  private shotBaseWind = 24;
  private shotFlightTime = 0;
  private weather: WeatherHazardId = 'clear';
  private weatherGustSeed = 0;
  private phase: HudSnapshot['phase'] = 'aiming';
  private settleTimer = 0;
  private aiThinkTimer = 0;
  private aiMoveTimer = 0;
  private aiMoveDir: -1 | 0 | 1 = 0;
  private aiShieldedIds = new Set<string>();
  private aiPlan: {
    unitId: string;
    weaponId: WeaponId;
    aimAngle: number;
    power: number;
    targetX?: number;
    targetY?: number;
  } | null = null;

  // Charging / jetpack / rope / torch / shot tracking
  private isCharging = false;
  private chargePower = 0.58;
  private chargeDir = 1;
  private chargeTickAccum = 0;
  private jetpackFuel = 100;
  private torchFuel = 100;
  private torchSfxCooldown = 0;
  private ropeUsedThisTurn = false;
  private hasFiredThisTurn = false;
  private shotDealtDamage = false;
  private shotScoredHit = false;
  private activeShooterId: string | null = null;
  private lastDamageEvent: string | null = null;
  private voiceCaption: { speaker: string; text: string; team: 0 | 1 } | null = null;
  private captionTimer = 0;
  private reactionEvent: ReactionEvent | null = null;
  private reactionTimer = 0;
  private reactionSeq = 1;

  // Juice: hitstop, shake, screen flash
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private screenFlash = 0;

  // Camera state (world coords centered on view)
  private camX = WORLD_WIDTH / 2;
  private camY = WORLD_HEIGHT / 2;
  private camZoom = 1;
  private targetCamX = WORLD_WIDTH / 2;
  private targetCamY = WORLD_HEIGHT / 2;
  private targetCamZoom = 1;
  private userManualZoom = 1;
  private panOverrideTimer = 0;

  // Inputs
  private keys = new Set<string>();
  private virtualInput = { left: false, right: false, jetUp: false };
  private isDraggingAim = false;
  private dragStartWorld: { x: number; y: number } | null = null;
  private dragCurrentWorld: { x: number; y: number } | null = null;
  private airstrikeCursor: { x: number; y: number } | null = null;
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist: number | null = null;
  private pinchStartZoom = 1;

  // Networking sync throttle
  private lastMoveEmit = 0;
  private lastHudEmit = 0;
  private unsubNet: (() => void)[] = [];
  private isTouchControls = false;

  // Replay recording state
  private replayTurns: ReplayTurnRecord[] = [];
  private activeTurnRecord: ReplayTurnRecord | null = null;
  private recordRealTime = 0;
  private recordLastEventRealTime = 0;
  private recordTimelineTime = 0;
  private recordLastSampleTime = -1;
  private recordLastTorchTime = -1;
  private recordLastSamplePos: {
    x: number;
    y: number;
    aimAngle: number;
    facing: 1 | -1;
    weaponId: WeaponId;
    jetpackActive: boolean;
    torchActive: boolean;
  } | null = null;
  private currentTurnCraters: ReplayCrater[] = [];
  private turnDamageDealt = 0;
  private turnEliminations = 0;
  private turnWeaponUsed: WeaponId | TacticalItemId | null = null;
  private turnBigWeapon = false;

  // Replay playback state
  private isReplaying = false;
  private activeReplay: MatchReplay | null = null;
  private replayTurnIdx = 0;
  private replayTurnElapsed = 0;
  private replayEventCursor = 0;
  private replayPlaying = true;
  private replaySpeed: 0.5 | 1 | 2 = 1;
  private replayEnded = false;
  private replayPrevSample: Extract<ReplayEvent, { kind: 'sample' }> | null = null;
  private replayNextSample: Extract<ReplayEvent, { kind: 'sample' }> | null = null;

  private get effectiveWaterLevel(): number {
    return WATER_LEVEL - this.waterOffset;
  }

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.isTouchControls =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900);

    this.handleResize();
    this.bindEvents();
  }

  public startMatch(config: MatchConfig): void {
    this.cleanupNetwork();
    this.isReplaying = false;
    this.activeReplay = null;
    this.replayEnded = false;
    this.resetRecording();
    this.config = config;
    this.mode = config.mode;
    this.mapId = config.mapId;
    this.difficulty = config.difficulty || 'veteran';
    this.myOnlineSlot = config.myOnlineSlot ?? null;
    this.onlineRoomCode = config.onlineRoomCode || null;
    this.opponentConnected = true;
    this.team0Label = config.team0Label || 'Valkyrie Squad';
    this.team1Label =
      config.team1Label || (config.mode === 'solo_ai' ? 'Rival AI' : 'Player 2');
    this.betStake = Math.max(0, Math.floor(config.betStake || 0));

    const seed = config.seed ?? Math.floor(Math.random() * 1_000_000);
    this.matchSeed = seed;
    const rng = createSeededRng(seed);
    this.terrain.generate(config.mapId, seed);

    this.ammoByTeam = [createInitialAmmo(), createInitialAmmo()];
    this.consumables = {
      ...INITIAL_CONSUMABLES,
      ...(config.consumables || {}),
    };
    this.activeTacticalItem = null;
    this.projectiles = [];
    this.crates = [];
    this.lightningBolts = [];
    this.particles = [];
    this.numbers = [];
    this.units = [];
    this.waterOffset = 0;
    this.suddenDeath = false;
    this.lastShotByTeam = [null, null];
    this.aiShieldedIds.clear();
    this.lastDamageEvent = null;
    this.voiceCaption = null;
    this.captionTimer = 0;
    this.reactionEvent = null;
    this.reactionTimer = 0;
    this.paused = false;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.screenFlash = 0;

    const count = Math.min(4, Math.max(1, config.squadSize));
    const spawns = this.terrain.findSpawnPoints(count, rng);
    const t0Squad = (config.team0Squad.length ? config.team0Squad : DEFAULT_SQUAD).slice(0, count);
    const t1Squad = (config.team1Squad && config.team1Squad.length ? config.team1Squad : RIVAL_SQUAD).slice(0, count);

    t0Squad.forEach((sq, i) => {
      const pt = spawns.team0[i];
      this.units.push({
        id: `t0-${i}`,
        team: 0,
        config: { ...sq, id: `t0-${i}` },
        x: pt.x,
        y: pt.y,
        vx: 0,
        vy: 0,
        hp: UNIT_MAX_HP,
        maxHp: UNIT_MAX_HP,
        shieldHp: 0,
        maxShieldHp: 0,
        facing: 1,
        aimAngle: -0.45,
        grounded: true,
        alive: true,
        walkCycle: 0,
        hitFlash: 0,
        teleportFlash: 0,
        recoil: 0,
        blinkTimer: 1 + rng() * 3,
        damageDealt: 0,
        shotsFired: 0,
        shotsHit: 0,
        eliminations: 0,
        speechText: null,
        speechTimer: 0,
        jetpackActive: false,
        pose: 'idle',
        poseTimer: 0,
        poseDuration: 0,
      });
    });

    t1Squad.forEach((sq, i) => {
      const pt = spawns.team1[i];
      this.units.push({
        id: `t1-${i}`,
        team: 1,
        config: { ...sq, id: `t1-${i}` },
        x: pt.x,
        y: pt.y,
        vx: 0,
        vy: 0,
        hp: UNIT_MAX_HP,
        maxHp: UNIT_MAX_HP,
        shieldHp: 0,
        maxShieldHp: 0,
        facing: -1,
        aimAngle: Math.PI + 0.45,
        grounded: true,
        alive: true,
        walkCycle: 0,
        hitFlash: 0,
        teleportFlash: 0,
        recoil: 0,
        blinkTimer: 1 + rng() * 3,
        damageDealt: 0,
        shotsFired: 0,
        shotsHit: 0,
        eliminations: 0,
        speechText: null,
        speechTimer: 0,
        jetpackActive: false,
        pose: 'idle',
        poseTimer: 0,
        poseDuration: 0,
      });
    });

    this.activeTeam = 0;
    this.activeUnitIndexByTeam = [0, 0];
    this.turnNumber = 1;
    this.turnSeq = 1;
    this.baseWind = config.initialWind ?? Math.round((rng() * 2 - 1) * MAX_WIND);
    this.wind = this.baseWind;
    this.windShiftDelta = 0;
    this.weather = 'clear';
    this.weatherGustSeed = 0;
    this.userManualZoom = 1;
    this.panOverrideTimer = 0;

    if (this.mode === 'online_casual' || this.mode === 'online_ranked') {
      this.bindNetwork();
    }

    this.beginTurn(0, this.baseWind, false);
    // Dramatic opening voice line
    const opener = this.getActiveUnit();
    if (opener) {
      this.triggerVoice(opener, 'turn', true);
    }

    if (!this.running) {
      this.running = true;
      this.lastTimestamp = performance.now();
      this.loop(this.lastTimestamp);
    }
    this.emitHud(true);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.keys.clear();
    this.virtualInput.left = false;
    this.virtualInput.right = false;
    this.virtualInput.jetUp = false;
    this.isCharging = false;
  }

  public startReplay(replay: MatchReplay, startTurnIndex = 0): void {
    this.cleanupNetwork();
    this.resetRecording();
    this.isReplaying = true;
    this.activeReplay = replay;
    this.config = null;
    this.mode = replay.mode;
    this.mapId = replay.mapId;
    this.difficulty = replay.difficulty;
    this.myOnlineSlot = null;
    this.onlineRoomCode = null;
    this.opponentConnected = true;
    this.team0Label = replay.team0Label;
    this.team1Label = replay.team1Label;
    this.betStake = 0;
    this.matchSeed = replay.seed;
    this.paused = false;
    this.replayPlaying = true;
    this.replaySpeed = 1;
    this.replayEnded = false;
    this.userManualZoom = 1;
    this.panOverrideTimer = 0;

    this.seekReplayTurn(startTurnIndex);

    if (!this.running) {
      this.running = true;
      this.lastTimestamp = performance.now();
      this.loop(this.lastTimestamp);
    }
    this.emitHud(true);
  }

  public stopReplay(): void {
    this.isReplaying = false;
    this.activeReplay = null;
    this.replayPlaying = false;
    this.replayEnded = false;
    this.paused = true;
    this.emitHud(true);
  }

  public toggleReplayPlay(): void {
    if (!this.isReplaying || !this.activeReplay) return;
    gameAudio.unlock();
    if (this.replayEnded) {
      this.replayPlaying = true;
      this.seekReplayTurn(0);
      return;
    }
    this.replayPlaying = !this.replayPlaying;
    this.emitHud(true);
  }

  public setReplaySpeed(speed: 0.5 | 1 | 2): void {
    if (!this.isReplaying) return;
    this.replaySpeed = speed;
    this.emitHud(true);
  }

  public stepReplayTurn(delta: -1 | 1): void {
    if (!this.isReplaying || !this.activeReplay) return;
    const nextIdx = Math.max(
      0,
      Math.min(this.activeReplay.turns.length - 1, this.replayTurnIdx + delta)
    );
    this.seekReplayTurn(nextIdx);
  }

  public jumpToBestShot(): void {
    if (!this.isReplaying || !this.activeReplay) return;
    this.replayPlaying = true;
    this.seekReplayTurn(this.activeReplay.bestTurnIndex || 0);
  }

  public seekReplayTurn(turnIdx: number): void {
    if (!this.activeReplay || this.activeReplay.turns.length === 0) return;
    const clamped = Math.max(0, Math.min(this.activeReplay.turns.length - 1, turnIdx));
    const replay = this.activeReplay;
    const turn = replay.turns[clamped];

    this.replayTurnIdx = clamped;
    this.replayTurnElapsed = 0;
    this.replayEventCursor = 0;
    this.replayEnded = false;
    this.replayPrevSample = null;
    this.replayNextSample =
      turn.events.find((ev): ev is Extract<ReplayEvent, { kind: 'sample' }> => ev.kind === 'sample') || null;

    this.terrain.generate(replay.mapId, replay.seed);
    for (let i = 0; i < clamped; i++) {
      for (const c of replay.turns[i].craters) {
        this.terrain.carveCrater(c.x, c.y, c.radius);
      }
    }

    this.projectiles = [];
    this.lightningBolts = [];
    this.particles = [];
    this.numbers = [];
    this.consumables = { ...INITIAL_CONSUMABLES };
    this.activeTacticalItem = null;
    this.airstrikeCursor = null;
    this.lastDamageEvent = null;
    this.voiceCaption = null;
    this.captionTimer = 0;
    this.reactionEvent = null;
    this.reactionTimer = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.screenFlash = 0;
    this.paused = false;

    this.units = turn.startUnits.map((su) => {
      const sqList = su.team === 0 ? replay.team0Squad : replay.team1Squad;
      const slotIdx = Number(su.id.split('-')[1]) || 0;
      const cfg = sqList[slotIdx] || sqList[0] || DEFAULT_SQUAD[0];
      return {
        id: su.id,
        team: su.team,
        config: { ...cfg, id: su.id },
        x: su.x,
        y: su.y,
        vx: su.vx,
        vy: su.vy,
        hp: su.hp,
        maxHp: su.maxHp,
        shieldHp: su.shieldHp,
        maxShieldHp: su.maxShieldHp,
        facing: su.facing,
        aimAngle: su.aimAngle,
        grounded: this.terrain.isSolid(su.x, su.y + 3),
        alive: su.alive,
        walkCycle: 0,
        hitFlash: 0,
        teleportFlash: 0,
        recoil: 0,
        blinkTimer: 1.5,
        damageDealt: su.damageDealt,
        shotsFired: 0,
        shotsHit: 0,
        eliminations: 0,
        speechText: null,
        speechTimer: 0,
        jetpackActive: false,
        pose: 'idle',
        poseTimer: 0,
        poseDuration: 0,
      };
    });

    this.crates = turn.startCrates.map((c) => ({ ...c }));
    this.ammoByTeam = [{ ...turn.startAmmo[0] }, { ...turn.startAmmo[1] }];
    this.waterOffset = turn.startWaterOffset;
    this.suddenDeath = turn.turnNumber >= 10;
    this.lastShotByTeam = [
      turn.startLastShot[0] ? { ...turn.startLastShot[0] } : null,
      turn.startLastShot[1] ? { ...turn.startLastShot[1] } : null,
    ];
    this.turnNumber = turn.turnNumber;
    this.turnSeq = turn.turnSeq;
    this.weather = turn.weather;

    this.beginTurn(turn.team, turn.baseWind, false);
    this.emitHud(true);
  }

  public restartMatch(): void {
    if (!this.config) return;
    this.startMatch({
      ...this.config,
      seed: Math.floor(Math.random() * 1_000_000),
    });
  }

  public destroy(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.cleanupNetwork();
    this.unbindEvents();
  }

  public isLocalPlayerTurn(): boolean {
    if (this.isReplaying) return false;
    if (this.phase === 'finished' || this.phase === 'firing' || this.phase === 'settling') {
      return false;
    }
    if (this.mode === 'solo_ai') return this.activeTeam === 0;
    if (this.mode === 'local_versus') return true;
    return this.activeTeam === this.myOnlineSlot;
  }

  public selectWeapon(weaponId: WeaponId): void {
    if (!this.isLocalPlayerTurn()) return;
    const ammo = this.ammoByTeam[this.activeTeam][weaponId];
    if (ammo === 0) return;
    this.activeWeaponId = weaponId;
    this.activeTacticalItem = null;
    this.isCharging = false;
    this.airstrikeCursor = null;
    this.pushRecordEvent((t) => ({ kind: 'select_weapon', t, weaponId }));
    gameAudio.unlock();
    this.emitHud(true);
  }

  public activateTacticalItem(itemId: TacticalItemId): void {
    if (!this.isLocalPlayerTurn() || this.phase !== 'aiming' || this.hasFiredThisTurn) return;
    if (this.mode === 'local_versus' && this.activeTeam !== 0) return;
    if ((this.consumables[itemId] || 0) <= 0) return;
    const unit = this.getActiveUnit();
    if (!unit) return;
    gameAudio.unlock();

    if (itemId === 'shield_generator') {
      if (unit.shieldHp >= SHIELD_GENERATOR_HP) return;
      this.activeTacticalItem = null;
      this.airstrikeCursor = null;
      this.requestTacticalDeploy('shield_generator');
      return;
    }

    this.activeTacticalItem = this.activeTacticalItem === itemId ? null : itemId;
    this.isCharging = false;
    this.airstrikeCursor = null;
    this.emitHud(true);
  }

  public cancelTacticalItem(): void {
    if (!this.activeTacticalItem) return;
    this.activeTacticalItem = null;
    this.airstrikeCursor = null;
    this.emitHud(true);
  }

  public switchActiveUnit(): void {
    if (!this.isLocalPlayerTurn() || this.hasFiredThisTurn || this.phase !== 'aiming') return;
    const alive = this.units.filter((u) => u.team === this.activeTeam && u.alive);
    if (alive.length <= 1) return;
    this.activeUnitIndexByTeam[this.activeTeam] =
      (this.activeUnitIndexByTeam[this.activeTeam] + 1) % alive.length;
    const next = this.getActiveUnit();
    if (next) {
      this.focusCameraOn(next.x, next.y - 30, 1.05);
      this.triggerVoice(next, 'turn', false);
      this.pushRecordEvent((t) => ({
        kind: 'switch_unit',
        t,
        unitId: next.id,
        unitIndex: this.activeUnitIndexByTeam[this.activeTeam],
      }));
    }
    this.emitHud(true);
  }

  public toggleMute(): boolean {
    const m = gameAudio.toggleMute();
    this.emitHud(true);
    return m;
  }

  public toggleTouchControls(): void {
    this.isTouchControls = !this.isTouchControls;
    this.emitHud(true);
  }

  public triggerEmote(text: string): void {
    const unit = this.getActiveUnit() || this.units.find((u) => u.team === (this.myOnlineSlot ?? 0) && u.alive);
    if (this.mode === 'online_casual' || this.mode === 'online_ranked') {
      mpClient.sendEmote(text, unit?.id);
    } else if (unit) {
      this.showSpeech(unit, text);
      gameAudio.speak(unit.config.voiceStyle, text, true);
      this.pushRecordEvent((t) => ({ kind: 'emote', t, team: unit.team, unitId: unit.id, text }));
    }
  }

  // Virtual touch controls API
  public setVirtualMove(dir: 'left' | 'right', active: boolean): void {
    gameAudio.unlock();
    this.virtualInput[dir] = active;
  }

  public triggerJump(backflip = false): void {
    if (!this.isLocalPlayerTurn() || this.phase !== 'aiming') return;
    const u = this.getActiveUnit();
    if (!u) return;
    gameAudio.unlock();
    if (u.ropeAnchor) {
      u.ropeAnchor = null;
      u.vy = Math.min(u.vy, -195);
      gameAudio.playJump();
      this.pushRecordEvent((t) => ({ kind: 'rope_release', t, unitId: u.id }));
      this.emitHud(true);
      return;
    }
    if (!u.grounded) return;
    if (this.activeWeaponId === 'jetpack' || this.activeWeaponId === 'blowtorch') {
      this.virtualInput.jetUp = true;
      return;
    }
    if (backflip) {
      u.vy = -345;
      u.vx = -u.facing * 92;
    } else {
      u.vy = -275;
      u.vx = u.facing * 145;
    }
    u.grounded = false;
    gameAudio.playJump();
    this.triggerVoice(u, 'jump', false);
    this.pushRecordEvent((t) => ({ kind: 'jump', t, unitId: u.id, backflip }));
  }

  public releaseJetButton(): void {
    this.virtualInput.jetUp = false;
  }

  private tryFireNinjaRope(unit: SimUnit): void {
    if (unit.ropeAnchor) {
      unit.ropeAnchor = null;
      unit.vy = Math.min(unit.vy, -140);
      gameAudio.playJump();
      this.pushRecordEvent((t) => ({ kind: 'rope_release', t, unitId: unit.id }));
      this.emitHud(true);
      return;
    }
    const maxLen = 430;
    const sx = unit.x;
    const sy = unit.y - 25.5;
    const dx = Math.cos(unit.aimAngle);
    const dy = Math.sin(unit.aimAngle);
    for (let dist = 16; dist <= maxLen; dist += 4) {
      const rx = sx + dx * dist;
      const ry = sy + dy * dist;
      if (this.terrain.isSolid(rx, ry)) {
        if (!this.ropeUsedThisTurn && this.ammoByTeam[this.activeTeam].ninja_rope > 0) {
          this.ammoByTeam[this.activeTeam].ninja_rope -= 1;
          this.ropeUsedThisTurn = true;
        }
        const ropeLen = Math.max(46, dist);
        unit.ropeAnchor = { x: rx, y: ry, length: ropeLen };
        unit.grounded = false;
        gameAudio.playRopeLatch();
        this.pushRecordEvent((t) => ({
          kind: 'rope_latch',
          t,
          unitId: unit.id,
          ax: rx,
          ay: ry,
          length: ropeLen,
        }));
        this.numbers.push({
          x: rx,
          y: ry - 10,
          vy: -24,
          text: 'LATCH!',
          color: '#a3e635',
          life: 0.75,
          maxLife: 0.75,
        });
        this.emitHud(true);
        return;
      }
    }
    this.numbers.push({
      x: unit.x,
      y: unit.y - 52,
      vy: -32,
      text: 'No Surface!',
      color: '#fb7185',
      life: 0.8,
      maxLife: 0.8,
    });
  }

  public startChargeButton(): void {
    if (!this.isLocalPlayerTurn() || this.phase !== 'aiming' || this.hasFiredThisTurn) return;
    gameAudio.unlock();
    if (this.activeTacticalItem === 'teleport_beacon') {
      return;
    }
    if (this.activeTacticalItem === 'multi_cluster_airstrike') {
      const enemy = this.units.find((u) => u.team !== this.activeTeam && u.alive);
      if (enemy) {
        this.requestTacticalDeploy('multi_cluster_airstrike', enemy.x, enemy.y);
      }
      return;
    }
    if (this.activeWeaponId === 'jetpack' || this.activeWeaponId === 'blowtorch') {
      this.virtualInput.jetUp = true;
      return;
    }
    if (this.activeWeaponId === 'ninja_rope') {
      const u = this.getActiveUnit();
      if (u) this.tryFireNinjaRope(u);
      return;
    }
    if (WEAPON_MAP[this.activeWeaponId].requiresTarget) {
      // Drop strike / lock homing target on best enemy if user clicks fire button directly
      const enemy = this.units.find((u) => u.team !== this.activeTeam && u.alive);
      if (enemy) {
        this.requestFire(0.82, enemy.x, enemy.y - 16);
      }
      return;
    }
    this.isCharging = true;
    this.chargePower = 0.2;
    this.chargeDir = 1;
    this.emitHud(true);
  }

  public releaseChargeButton(): void {
    if (this.activeWeaponId === 'jetpack' || this.activeWeaponId === 'blowtorch') {
      this.virtualInput.jetUp = false;
      return;
    }
    if (!this.isCharging) return;
    const p = this.chargePower;
    this.isCharging = false;
    this.requestFire(p);
  }

  public adjustAimAngle(deltaRad: number): void {
    if (!this.isLocalPlayerTurn() || this.phase !== 'aiming') return;
    const u = this.getActiveUnit();
    if (!u) return;
    u.aimAngle += deltaRad;
    const c = Math.cos(u.aimAngle);
    if (Math.abs(c) > 0.08) u.facing = c >= 0 ? 1 : -1;
  }

  public zoomBy(delta: number): void {
    this.userManualZoom = Math.max(0.78, Math.min(2.0, this.userManualZoom + delta));
    this.targetCamZoom = this.userManualZoom;
  }

  private getActiveUnit(): SimUnit | null {
    const alive = this.units.filter((u) => u.team === this.activeTeam && u.alive);
    if (alive.length === 0) return null;
    const idx = this.activeUnitIndexByTeam[this.activeTeam] % alive.length;
    return alive[idx];
  }

  private bindNetwork(): void {
    this.unsubNet.push(
      mpClient.on('turn:move', (p: MoveSyncPayload) => {
        if (p.team === this.myOnlineSlot) return;
        const unit = this.units.find((u) => u.id === p.unitId && u.alive);
        if (!unit) return;
        unit.x = p.x;
        unit.y = p.y;
        unit.facing = p.facing;
        unit.aimAngle = p.aimAngle;
        this.activeWeaponId = p.weaponId;
      }),
      mpClient.on('turn:fire', (shot: ShotPayload) => {
        // Execute authoritative shot on BOTH clients identically
        this.executeShot(shot);
      }),
      mpClient.on('turn:tactical', (payload: TacticalDeployPayload) => {
        this.executeTacticalDeploy(payload);
      }),
      mpClient.on('turn:end', (payload) => {
        if (payload.turnSeq <= this.turnSeq) return;
        this.turnSeq = payload.turnSeq;
        this.beginTurn(payload.nextTeam, payload.nextWind, false);
      }),
      mpClient.on('chat:emote', (e) => {
        const unit =
          (e.unitId && this.units.find((u) => u.id === e.unitId && u.alive)) ||
          this.units.find((u) => u.team === e.team && u.alive);
        if (unit) {
          this.showSpeech(unit, e.text);
          gameAudio.speak(unit.config.voiceStyle, e.text, true);
          this.pushRecordEvent((t) => ({ kind: 'emote', t, team: e.team, unitId: unit.id, text: e.text }));
        }
      }),
      mpClient.on('room:state', (state) => {
        const other = state.members.find((m) => m.slot !== this.myOnlineSlot);
        this.opponentConnected = Boolean(other?.connected);
        this.emitHud(true);
      })
    );
  }

  private cleanupNetwork(): void {
    for (const unsub of this.unsubNet) unsub();
    this.unsubNet = [];
  }

  private resetRecording(): void {
    this.replayTurns = [];
    this.activeTurnRecord = null;
    this.recordRealTime = 0;
    this.recordLastEventRealTime = 0;
    this.recordTimelineTime = 0;
    this.recordLastSampleTime = -1;
    this.recordLastTorchTime = -1;
    this.recordLastSamplePos = null;
    this.currentTurnCraters = [];
    this.turnDamageDealt = 0;
    this.turnEliminations = 0;
    this.turnWeaponUsed = null;
    this.turnBigWeapon = false;
  }

  private advanceRecordTime(): number {
    if (this.isReplaying) return 0;
    const rawGap = Math.max(0, this.recordRealTime - this.recordLastEventRealTime);
    const effectiveGap =
      rawGap > 1.1 && (this.phase === 'aiming' || this.phase === 'ai_thinking') ? 0.65 : rawGap;
    this.recordTimelineTime += effectiveGap;
    this.recordLastEventRealTime = this.recordRealTime;
    return Math.round(this.recordTimelineTime * 1000) / 1000;
  }

  private pushRecordEvent(build: (t: number) => ReplayEvent): void {
    if (this.isReplaying || !this.activeTurnRecord) return;
    const t = this.advanceRecordTime();
    this.activeTurnRecord.events.push(build(t));
  }

  private carveArenaCrater(x: number, y: number, radius: number, recordTorchEvent = false): void {
    this.terrain.carveCrater(x, y, radius);
    if (!this.isReplaying) {
      const rx = Math.round(x * 10) / 10;
      const ry = Math.round(y * 10) / 10;
      const rr = Math.round(radius * 10) / 10;
      this.currentTurnCraters.push({ x: rx, y: ry, radius: rr });
      if (recordTorchEvent) {
        this.pushRecordEvent((t) => ({ kind: 'torch_carve', t, x: rx, y: ry, radius: rr }));
      }
    }
  }

  private snapshotUnits(): ReplayUnitSnapshot[] {
    return this.units.map((u) => ({
      id: u.id,
      team: u.team,
      x: Math.round(u.x * 10) / 10,
      y: Math.round(u.y * 10) / 10,
      vx: Math.round(u.vx * 10) / 10,
      vy: Math.round(u.vy * 10) / 10,
      hp: u.hp,
      maxHp: u.maxHp,
      shieldHp: u.shieldHp,
      maxShieldHp: u.maxShieldHp,
      facing: u.facing,
      aimAngle: Math.round(u.aimAngle * 1000) / 1000,
      alive: u.alive,
      damageDealt: u.damageDealt,
    }));
  }

  private snapshotCrates(): ReplayCrateSnapshot[] {
    return this.crates.map((c) => ({
      id: c.id,
      kind: c.kind,
      x: Math.round(c.x * 10) / 10,
      y: Math.round(c.y * 10) / 10,
      vy: Math.round(c.vy * 10) / 10,
      grounded: c.grounded,
      parachute: c.parachute,
      bobOffset: c.bobOffset,
    }));
  }

  private startTurnRecord(
    team: 0 | 1,
    unit: SimUnit | null,
    preState: {
      units: ReplayUnitSnapshot[];
      crates: ReplayCrateSnapshot[];
      ammo: [Record<WeaponId, number>, Record<WeaponId, number>];
      waterOffset: number;
      lastShot: [LastShotMarker | null, LastShotMarker | null];
    }
  ): void {
    this.recordRealTime = 0;
    this.recordLastEventRealTime = 0;
    this.recordTimelineTime = 0;
    this.recordLastSampleTime = -1;
    this.recordLastTorchTime = -1;
    this.recordLastSamplePos = null;
    this.turnDamageDealt = 0;
    this.turnEliminations = 0;
    this.turnWeaponUsed = null;
    this.turnBigWeapon = false;

    this.activeTurnRecord = {
      turnNumber: this.turnNumber,
      turnSeq: this.turnSeq,
      team,
      baseWind: this.baseWind,
      weather: this.weather,
      activeUnitIndex: this.activeUnitIndexByTeam[team],
      activeUnitId: unit?.id || '',
      activeUnitName: unit?.config.name || '',
      startUnits: preState.units,
      startCrates: preState.crates,
      startAmmo: preState.ammo,
      startWaterOffset: preState.waterOffset,
      startLastShot: preState.lastShot,
      craters: [],
      events: [],
      weaponUsed: null,
      damageDealt: 0,
      eliminations: 0,
      highlightScore: 0,
      isHighlight: false,
      highlightLabel: null,
      durationSeconds: 1.5,
    };
  }

  private finalizeActiveTurnRecord(): void {
    if (!this.activeTurnRecord || this.isReplaying) return;
    const endT = this.advanceRecordTime();
    const dmg = Math.round(this.turnDamageDealt);
    const elim = this.turnEliminations;
    const score = dmg + elim * 65 + (this.turnBigWeapon ? 15 : 0);

    let isHighlight = false;
    let highlightLabel: string | null = null;
    if (elim >= 2) {
      isHighlight = true;
      highlightLabel = `${elim}x KO!`;
    } else if (elim === 1 && dmg >= 35) {
      isHighlight = true;
      highlightLabel = `KO · ${dmg} DMG`;
    } else if (elim === 1) {
      isHighlight = true;
      highlightLabel = 'Elimination!';
    } else if (dmg >= 45) {
      isHighlight = true;
      highlightLabel = `Massive ${dmg} DMG`;
    } else if (dmg >= 34) {
      isHighlight = true;
      highlightLabel = `Crit ${dmg} DMG`;
    }

    this.activeTurnRecord.craters = this.currentTurnCraters;
    this.currentTurnCraters = [];
    this.activeTurnRecord.weaponUsed = this.turnWeaponUsed;
    this.activeTurnRecord.damageDealt = dmg;
    this.activeTurnRecord.eliminations = elim;
    this.activeTurnRecord.highlightScore = score;
    this.activeTurnRecord.isHighlight = isHighlight;
    this.activeTurnRecord.highlightLabel = highlightLabel;
    this.activeTurnRecord.durationSeconds = Math.max(1.2, endT);
    this.replayTurns.push(this.activeTurnRecord);
    this.activeTurnRecord = null;
  }

  private resolveWeatherForTurn(turn: number): WeatherHazardId {
    if (turn <= 1) return 'clear';
    if (turn >= 10) return 'ion_storm';
    const frontIndex = Math.floor((turn - 2) / 2);
    const frontRng = createSeededRng(this.matchSeed + frontIndex * 4999 + 17);
    const roll = frontRng();
    const aridMap = this.mapId === 'viaduct' || this.mapId === 'citadel';
    if (frontIndex === 0) {
      if (aridMap) return roll < 0.6 ? 'sandstorm' : 'acid_rain';
      return roll < 0.55 ? 'acid_rain' : 'sandstorm';
    }
    if (aridMap) {
      if (roll < 0.44) return 'sandstorm';
      if (roll < 0.76) return 'acid_rain';
      return 'clear';
    }
    if (roll < 0.44) return 'acid_rain';
    if (roll < 0.76) return 'sandstorm';
    return 'clear';
  }

  private updateDynamicWind(): void {
    if (this.weather === 'clear') {
      this.windShiftDelta = 0;
      this.wind = this.baseWind;
      return;
    }
    const def = WEATHER_HAZARDS[this.weather];
    const t = this.elapsedTime * def.gustSpeed + this.weatherGustSeed;
    const wave =
      Math.sin(t) * 0.62 +
      Math.sin(t * 2.15 + 1.1) * 0.28 +
      Math.cos(t * 0.55 - 0.7) * 0.35;
    const delta = Math.round(wave * (def.gustAmplitude * 0.85));
    const shifted = Math.max(-MAX_STORM_WIND, Math.min(MAX_STORM_WIND, this.baseWind + delta));
    this.windShiftDelta = shifted - this.baseWind;
    this.wind = shifted;
  }

  private isUnitSheltered(x: number, y: number): boolean {
    for (let cy = Math.floor(y - 38); cy >= 24; cy -= 5) {
      if (this.terrain.isSolid(x, cy)) {
        return true;
      }
    }
    return false;
  }

  private beginTurn(team: 0 | 1, nextWind: number, notifyServer = false): void {
    if (!this.isReplaying) {
      this.finalizeActiveTurnRecord();
    }
    const preState = !this.isReplaying
      ? {
          units: this.snapshotUnits(),
          crates: this.snapshotCrates(),
          ammo: [{ ...this.ammoByTeam[0] }, { ...this.ammoByTeam[1] }] as [
            Record<WeaponId, number>,
            Record<WeaponId, number>,
          ],
          waterOffset: this.waterOffset,
          lastShot: [
            this.lastShotByTeam[0] ? { ...this.lastShotByTeam[0] } : null,
            this.lastShotByTeam[1] ? { ...this.lastShotByTeam[1] } : null,
          ] as [LastShotMarker | null, LastShotMarker | null],
        }
      : null;

    this.activeTeam = team;
    this.baseWind = nextWind;
    const prevWeather = this.weather;
    this.weather = this.resolveWeatherForTurn(this.turnNumber);
    this.weatherGustSeed =
      (Math.floor(Math.max(0, this.turnNumber - 2) / 2) + 1) * 1.73 + (this.matchSeed % 97) * 0.13;
    this.updateDynamicWind();
    this.turnTimer = TURN_DURATION_SECONDS;
    this.hasFiredThisTurn = false;
    this.shotDealtDamage = false;
    this.isCharging = false;
    this.jetpackFuel = 100;
    this.torchFuel = 100;
    this.ropeUsedThisTurn = false;
    this.activeTacticalItem = null;
    this.airstrikeCursor = null;
    this.activeShooterId = null;
    this.aiPlan = null;
    this.aiThinkTimer = 0;
    this.aiMoveTimer = 0;
    this.aiMoveDir = 0;

    for (const u of this.units) {
      u.ropeAnchor = null;
      u.torchActive = false;
    }

    if (this.weather !== 'clear' && this.weather !== prevWeather) {
      gameAudio.playWeatherAlert(this.weather);
      const wDef = WEATHER_HAZARDS[this.weather];
      this.lastDamageEvent = `${wDef.name} · ${wDef.effectLabel}`;
      const lead = this.units.find((u) => u.team === team && u.alive);
      if (lead) {
        this.numbers.push({
          x: lead.x,
          y: lead.y - 78,
          vy: -22,
          text: wDef.name.toUpperCase(),
          color: wDef.accent,
          life: 1.8,
          maxLife: 1.8,
          big: true,
        });
      }
    }

    // Deterministic per-turn crate drop & Sudden Death hazards (identical across online clients!)
    const turnRng = createSeededRng(this.matchSeed + this.turnNumber * 7919);

    if (this.turnNumber >= 2 && this.turnNumber % 2 === 0 && this.crates.length < 3) {
      for (let attempt = 0; attempt < 8; attempt++) {
        const cx = 170 + turnRng() * (WORLD_WIDTH - 340);
        const gy = this.terrain.findGroundY(cx, 35);
        if (gy !== null && gy < this.effectiveWaterLevel - 35) {
          const r = turnRng();
          const kind: SupplyCrateKind = r < 0.44 ? 'medkit' : r < 0.78 ? 'ammo' : 'tactical';
          this.crates.push({
            id: `crate-${this.turnNumber}`,
            kind,
            x: cx,
            y: 26,
            vy: 64,
            grounded: false,
            parachute: true,
            bobOffset: turnRng() * Math.PI * 2,
          });
          this.numbers.push({
            x: cx,
            y: 66,
            vy: -14,
            text: kind === 'medkit' ? 'MEDKIT DROP!' : kind === 'tactical' ? 'GEAR DROP!' : 'AMMO DROP!',
            color: kind === 'medkit' ? '#34d399' : kind === 'tactical' ? '#22d3ee' : '#fbbf24',
            life: 1.5,
            maxLife: 1.5,
          });
          break;
        }
      }
    }

    if (this.weather === 'acid_rain') {
      // Deterministic corrosive surface pitting across top terrain
      for (let p = 0; p < 4; p++) {
        const ax = 120 + turnRng() * (WORLD_WIDTH - 240);
        const ay = this.terrain.findGroundY(ax, 30);
        if (ay !== null && ay < this.effectiveWaterLevel - 20) {
          this.carveArenaCrater(ax, ay + 2, 8);
          for (let s = 0; s < 4; s++) {
            this.particles.push({
              x: ax,
              y: ay,
              vx: (turnRng() - 0.5) * 75,
              vy: -45 - turnRng() * 60,
              size: 3,
              color: s % 2 === 0 ? '#a3e635' : '#4ade80',
              life: 0.45,
              maxLife: 0.45,
              gravity: 220,
              kind: 'spark',
            });
          }
        }
      }

      // Corrode active squad units exposed to sky (overhangs & tunnels shelter units)
      let hitAny = false;
      for (const u of this.units) {
        if (!u.alive || u.team !== team) continue;
        if (!this.isUnitSheltered(u.x, u.y)) {
          hitAny = true;
          const acidDmg = 5;
          let absorbed = 0;
          if (u.shieldHp > 0) {
            absorbed = Math.min(u.shieldHp, acidDmg);
            u.shieldHp -= absorbed;
          }
          const hpDmg = acidDmg - absorbed;
          if (hpDmg > 0) {
            u.hp = Math.max(0, u.hp - hpDmg);
            u.hitFlash = 0.18;
          }
          this.numbers.push({
            x: u.x,
            y: u.y - 46,
            vy: -36,
            text: absorbed >= acidDmg ? '-5 SHD' : `-${hpDmg} ACID`,
            color: absorbed >= acidDmg ? '#22d3ee' : '#a3e635',
            life: 1.15,
            maxLife: 1.15,
          });
          for (let f = 0; f < 5; f++) {
            this.particles.push({
              x: u.x + (Math.random() - 0.5) * 16,
              y: u.y - 26,
              vx: (Math.random() - 0.5) * 60,
              vy: -35 - Math.random() * 45,
              size: 3,
              color: '#a3e635',
              life: 0.4,
              maxLife: 0.4,
              gravity: 160,
              kind: 'spark',
            });
          }
          if (u.hp <= 0) {
            this.eliminateUnit(u, 'knockout');
          }
        } else {
          this.numbers.push({
            x: u.x,
            y: u.y - 44,
            vy: -24,
            text: 'SHELTERED',
            color: '#6ee7b7',
            life: 0.95,
            maxLife: 0.95,
          });
        }
      }
      if (hitAny) {
        gameAudio.playAcidSizzle();
      }
    }

    if (this.turnNumber >= 10) {
      const wasSd = this.suddenDeath;
      this.suddenDeath = true;
      this.waterOffset = Math.min(165, (this.turnNumber - 9) * 20);
      if (!wasSd) {
        this.lastDamageEvent = 'SUDDEN DEATH · Rising Tides & Storm Strikes!';
      }

      // Check units flooded by rising water
      for (const u of this.units) {
        if (u.alive && u.y >= this.effectiveWaterLevel + 6) {
          this.eliminateUnit(u, 'water');
        }
      }

      // Storm lightning strike on a deterministic column
      const lx = 190 + turnRng() * (WORLD_WIDTH - 380);
      const ly = this.terrain.findGroundY(lx, 40) ?? this.effectiveWaterLevel - 24;
      const pts: { x: number; y: number }[] = [{ x: lx, y: 0 }];
      const segs = 7;
      for (let i = 1; i < segs; i++) {
        pts.push({
          x: lx + (turnRng() - 0.5) * 44,
          y: (ly * i) / segs,
        });
      }
      pts.push({ x: lx, y: ly });
      this.lightningBolts.push({ x: lx, yBottom: ly, life: 0.48, maxLife: 0.48, points: pts });
      this.carveArenaCrater(lx, ly, 24);
      this.shakeIntensity = Math.max(this.shakeIntensity, 7);
      gameAudio.playThunder();
      for (const u of this.units) {
        if (!u.alive) continue;
        const dist = Math.hypot(u.x - lx, u.y - 16 - ly);
        if (dist < 62) {
          const dmg = Math.max(5, Math.round(18 * (1 - dist / 62)));
          u.hp = Math.max(0, u.hp - dmg);
          u.hitFlash = 0.2;
          this.numbers.push({ x: u.x, y: u.y - 44, vy: -45, text: `-${dmg} ZAP`, color: '#67e8f9', life: 1.1, maxLife: 1.1 });
          if (u.hp <= 0) this.eliminateUnit(u, 'knockout');
        }
      }
    }

    // Pick valid unit for team
    const alive = this.units.filter((u) => u.team === team && u.alive);
    if (alive.length === 0) {
      this.checkMatchOver();
      return;
    }
    if (this.isReplaying && this.activeReplay) {
      const rTurn = this.activeReplay.turns[this.replayTurnIdx];
      this.activeUnitIndexByTeam[team] = rTurn ? rTurn.activeUnitIndex % alive.length : 0;
    } else {
      this.activeUnitIndexByTeam[team] =
        (this.activeUnitIndexByTeam[team] + (this.turnNumber > 1 ? 1 : 0)) % alive.length;
    }
    const unit = this.getActiveUnit();

    // Ensure selected weapon has ammo
    if (this.ammoByTeam[team][this.activeWeaponId] === 0) {
      this.activeWeaponId = 'bazooka';
    }

    if (!this.isReplaying && preState) {
      this.startTurnRecord(team, unit, preState);
    }

    if (!this.isReplaying && notifyServer && (this.mode === 'online_casual' || this.mode === 'online_ranked')) {
      mpClient.sendTurnEnd(this.turnSeq);
    }

    if (this.isReplaying) {
      this.phase = 'aiming';
      gameAudio.playTurnChime();
    } else if (this.mode === 'solo_ai' && team === 1) {
      this.phase = 'ai_thinking';
      this.aiThinkTimer = 1.45;
      this.aiMoveTimer = 0.72;
      if (unit) {
        // Defensive tactical shield when wounded AI hasn't shielded yet
        if (
          this.difficulty !== 'rookie' &&
          unit.hp < 60 &&
          unit.shieldHp === 0 &&
          !this.aiShieldedIds.has(unit.id)
        ) {
          this.aiShieldedIds.add(unit.id);
          unit.shieldHp = 35;
          unit.maxShieldHp = 35;
          gameAudio.playShieldActivate();
          this.triggerVoice(unit, 'shield', true);
          this.numbers.push({
            x: unit.x,
            y: unit.y - 52,
            vy: -38,
            text: '+35 SHIELD',
            color: '#22d3ee',
            life: 1.1,
            maxLife: 1.1,
          });
          this.pushRecordEvent((t) => ({
            kind: 'tactical',
            t,
            payload: {
              turnSeq: this.turnSeq,
              team: 1,
              unitId: unit.id,
              itemId: 'shield_generator',
              wind: this.wind,
            },
          }));
        }
        // Smart AI movement: seek nearby supply crate or safer high ground
        const nearCrate = this.crates.find(
          (c) => c.grounded && Math.abs(c.x - unit.x) < 230 && Math.abs(c.y - unit.y) < 80
        );
        if (nearCrate) {
          this.aiMoveDir = nearCrate.x > unit.x ? 1 : -1;
        } else if (unit.x < 260) {
          this.aiMoveDir = 1;
        } else if (unit.x > WORLD_WIDTH - 260) {
          this.aiMoveDir = -1;
        } else {
          this.aiMoveDir = Math.random() < 0.5 ? -1 : 1;
        }
      }
      this.planAiShot();
    } else if (
      (this.mode === 'online_casual' || this.mode === 'online_ranked') &&
      team !== this.myOnlineSlot
    ) {
      this.phase = 'remote_turn';
    } else {
      this.phase = 'aiming';
      gameAudio.playTurnChime();
    }

    if (unit) {
      this.focusCameraOn(unit.x, unit.y - 30, 1.02 * this.userManualZoom);
    }
    this.emitHud(true);
  }

  private advanceReplayTurnOrFinish(): void {
    if (!this.activeReplay) return;
    if (this.replayTurnIdx + 1 < this.activeReplay.turns.length) {
      this.seekReplayTurn(this.replayTurnIdx + 1);
    } else {
      this.replayPlaying = false;
      this.replayEnded = true;
      this.checkMatchOver();
      this.emitHud(true);
    }
  }

  private endTurn(): void {
    if (this.isReplaying) {
      this.advanceReplayTurnOrFinish();
      return;
    }
    if (this.phase === 'finished') return;
    if (this.checkMatchOver()) return;
    this.turnNumber += 1;

    if (this.mode === 'online_casual' || this.mode === 'online_ranked') {
      // Only active client asks server to flip turn so it happens once cleanly
      if (this.activeTeam === this.myOnlineSlot) {
        mpClient.sendTurnEnd(this.turnSeq);
      }
      this.phase = 'remote_turn';
      this.emitHud(true);
      return;
    }

    const nextTeam: 0 | 1 = this.activeTeam === 0 ? 1 : 0;
    const nextWind = Math.round((Math.random() * 2 - 1) * MAX_WIND);
    this.beginTurn(nextTeam, nextWind, false);
  }

  private requestFire(power: number, targetX?: number, targetY?: number): void {
    const unit = this.getActiveUnit();
    if (!unit || this.hasFiredThisTurn) return;

    const shot: ShotPayload = {
      turnSeq: this.turnSeq,
      team: unit.team,
      unitId: unit.id,
      weaponId: this.activeWeaponId,
      x: unit.x,
      y: unit.y,
      aimAngle: unit.aimAngle,
      facing: unit.facing,
      power: Math.max(0.1, Math.min(1, power)),
      targetX,
      targetY,
      wind: this.wind,
    };

    if (this.mode === 'online_casual' || this.mode === 'online_ranked') {
      mpClient.sendFire(shot);
    } else {
      this.executeShot(shot);
    }
  }

  private isValidTeleportTarget(x: number, y: number): boolean {
    return (
      x >= 24 &&
      x <= WORLD_WIDTH - 24 &&
      y >= 48 &&
      y <= this.effectiveWaterLevel - 24 &&
      !this.terrain.isSolid(x, y) &&
      !this.terrain.isSolid(x, y - 20)
    );
  }

  private requestTacticalDeploy(itemId: TacticalItemId, targetX?: number, targetY?: number): void {
    const unit = this.getActiveUnit();
    if (!unit || this.hasFiredThisTurn) return;

    const payload: TacticalDeployPayload = {
      turnSeq: this.turnSeq,
      team: unit.team,
      unitId: unit.id,
      itemId,
      targetX,
      targetY,
      wind: this.wind,
    };

    if (this.mode === 'online_casual' || this.mode === 'online_ranked') {
      mpClient.sendTacticalDeploy(payload);
    } else {
      this.executeTacticalDeploy(payload);
    }
  }

  private executeTacticalDeploy(payload: TacticalDeployPayload): void {
    const unit = this.units.find((u) => u.id === payload.unitId && u.alive);
    if (!unit) return;

    this.pushRecordEvent((t) => ({ kind: 'tactical', t, payload: { ...payload } }));

    const isMyDeployment =
      !this.isReplaying &&
      (this.mode === 'solo_ai'
        ? payload.team === 0
        : this.mode === 'local_versus'
        ? payload.team === 0
        : payload.team === this.myOnlineSlot);

    if (isMyDeployment) {
      if ((this.consumables[payload.itemId] || 0) <= 0) return;
      this.consumables[payload.itemId] = Math.max(0, (this.consumables[payload.itemId] || 0) - 1);
      this.callbacks.onConsumableUsed?.(payload.itemId);
      if (this.mode !== 'local_versus') {
        this.callbacks.onQuestEvent?.({ kind: 'tactical', itemId: payload.itemId });
      }
    }

    if (payload.itemId === 'shield_generator') {
      const shieldAmt = this.isReplaying && this.mode === 'solo_ai' && payload.team === 1 ? 35 : SHIELD_GENERATOR_HP;
      unit.shieldHp = shieldAmt;
      unit.maxShieldHp = shieldAmt;
      this.activeTacticalItem = null;
      gameAudio.playShieldActivate();
      this.triggerVoice(unit, 'shield', true);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        this.particles.push({
          x: unit.x + Math.cos(a) * 18,
          y: unit.y - 22 + Math.sin(a) * 18,
          vx: Math.cos(a) * 75,
          vy: Math.sin(a) * 75,
          size: 3.5,
          color: i % 2 === 0 ? '#22d3ee' : '#34d399',
          life: 0.45,
          maxLife: 0.45,
          gravity: -15,
          kind: 'spark',
        });
      }
      this.numbers.push({
        x: unit.x,
        y: unit.y - 54,
        vy: -42,
        text: `+${SHIELD_GENERATOR_HP} SHIELD`,
        color: '#22d3ee',
        life: 1.2,
        maxLife: 1.2,
      });
      this.emitHud(true);
      return;
    }

    if (payload.itemId === 'teleport_beacon') {
      const tx = Math.max(24, Math.min(WORLD_WIDTH - 24, payload.targetX ?? unit.x));
      const ty = Math.max(48, Math.min(WATER_LEVEL - 24, payload.targetY ?? unit.y));

      // Departure particles
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 50 + Math.random() * 140;
        this.particles.push({
          x: unit.x,
          y: unit.y - 20,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 30,
          size: 3.5,
          color: i % 2 === 0 ? '#34d399' : '#22d3ee',
          life: 0.42,
          maxLife: 0.42,
          gravity: -40,
          kind: 'spark',
        });
      }

      unit.x = tx;
      unit.y = ty;
      unit.vx = 0;
      unit.vy = 0;
      unit.grounded = false;
      unit.teleportFlash = 0.72;
      this.activeTacticalItem = null;
      this.airstrikeCursor = null;

      // Arrival ring & particles
      this.particles.push({
        x: tx,
        y: ty - 20,
        vx: 0,
        vy: 0,
        size: 62,
        color: '#34d399',
        life: 0.45,
        maxLife: 0.45,
        gravity: 0,
        kind: 'ring',
      });
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 60 + Math.random() * 150;
        this.particles.push({
          x: tx,
          y: ty - 20,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 20,
          size: 3.8,
          color: i % 2 === 0 ? '#6ee7b7' : '#a5f3fc',
          life: 0.48,
          maxLife: 0.48,
          gravity: -30,
          kind: 'star',
        });
      }
      this.numbers.push({
        x: tx,
        y: ty - 50,
        vy: -40,
        text: 'WARP!',
        color: '#34d399',
        life: 1.1,
        maxLife: 1.1,
      });

      this.focusCameraOn(tx, ty - 30, 1.04 * this.userManualZoom);
      gameAudio.playTeleport();
      this.triggerVoice(unit, 'teleport', true);
      this.emitHud(true);
      return;
    }

    if (payload.itemId === 'multi_cluster_airstrike') {
      if (this.hasFiredThisTurn) return;
      this.turnWeaponUsed = 'multi_cluster_airstrike';
      this.turnBigWeapon = true;
      const baseX = Math.max(80, Math.min(WORLD_WIDTH - 80, payload.targetX ?? WORLD_WIDTH / 2));
      const targetY = Math.max(200, Math.min(WATER_LEVEL - 20, payload.targetY ?? 480));
      this.shotBaseWind = payload.wind;
      this.shotFlightTime = 0;
      this.wind = payload.wind;
      this.hasFiredThisTurn = true;
      this.shotDealtDamage = false;
      this.shotScoredHit = false;
      unit.shotsFired += 1;
      this.activeShooterId = unit.id;
      this.isCharging = false;
      this.activeTacticalItem = null;
      this.airstrikeCursor = null;
      this.phase = 'firing';

      this.triggerVoice(unit, 'diva', true);
      gameAudio.playLaunch(0.95);

      const splitY = Math.max(120, targetY - 240);
      for (let i = 0; i < 3; i++) {
        this.projectiles.push({
          id: `mair-${i}-${Math.random()}`,
          weaponId: 'cluster',
          ownerTeam: payload.team,
          ownerId: unit.id,
          x: baseX + (i - 1) * 95,
          y: -130 - i * 55,
          vx: this.wind * 0.12,
          vy: 410,
          age: 0,
          fuse: null,
          isClusterChild: false,
          isMultiClusterCarrier: true,
          splitTargetY: splitY,
          splitDone: false,
          trail: [],
        });
      }
      this.emitHud(true);
    }
  }

  private executeShot(shot: ShotPayload): void {
    if (this.hasFiredThisTurn) return;
    const unit = this.units.find((u) => u.id === shot.unitId && u.alive);
    if (!unit) return;
    const def = WEAPON_MAP[shot.weaponId];
    if (!def) return;

    this.pushRecordEvent((t) => ({ kind: 'fire', t, shot: { ...shot } }));
    this.turnWeaponUsed = shot.weaponId;
    if (shot.weaponId === 'diva_bomb') this.turnBigWeapon = true;

    unit.x = shot.x;
    unit.y = shot.y;
    unit.aimAngle = shot.aimAngle;
    unit.facing = shot.facing;
    unit.recoil = 1;
    unit.ropeAnchor = null;
    unit.torchActive = false;
    this.activeWeaponId = shot.weaponId;
    this.shotBaseWind = shot.wind;
    this.shotFlightTime = 0;
    this.wind = shot.wind;

    // Record Previous Shot Memory marker for ballistic ordnance
    if (def.speed > 0 && !def.requiresTarget) {
      this.lastShotByTeam[shot.team] = {
        aimAngle: shot.aimAngle,
        power: shot.power,
        weaponId: shot.weaponId,
      };
    }

    // Deduct ammo if limited
    if (this.ammoByTeam[shot.team][shot.weaponId] > 0) {
      this.ammoByTeam[shot.team][shot.weaponId] -= 1;
    }

    this.hasFiredThisTurn = true;
    this.shotDealtDamage = false;
    this.shotScoredHit = false;
    unit.shotsFired += 1;
    this.activeShooterId = unit.id;
    this.isCharging = false;
    this.phase = 'firing';

    if (shot.weaponId === 'diva_bomb') {
      this.triggerVoice(unit, 'diva', true);
      gameAudio.playDivaChoir();
    } else {
      this.triggerVoice(unit, 'fire', true);
    }

    if (shot.weaponId === 'airstrike' && typeof shot.targetX === 'number') {
      // Summon 4 orbital emerald missiles descending on targetX
      const baseX = shot.targetX;
      for (let i = 0; i < 4; i++) {
        this.projectiles.push({
          id: `air-${i}-${Math.random()}`,
          weaponId: 'airstrike',
          ownerTeam: shot.team,
          ownerId: unit.id,
          x: baseX - 96 + i * 64 + (i - 1.5) * 8,
          y: -140 - i * 85,
          vx: (this.wind * 0.1) + 28,
          vy: 420,
          age: 0,
          fuse: null,
          isClusterChild: false,
          splitDone: false,
          trail: [],
        });
      }
      gameAudio.playLaunch(0.8);
      this.emitHud(true);
      return;
    }

    const launchAngle =
      shot.weaponId === 'homing_missile'
        ? unit.facing === 1
          ? -0.78
          : Math.PI + 0.78
        : unit.aimAngle;
    const muzzleX = unit.x + Math.cos(launchAngle) * 20;
    const muzzleY = unit.y - 21 + Math.sin(launchAngle) * 20;
    const speed =
      shot.weaponId === 'homing_missile'
        ? def.speed * 0.85
        : def.speed * (0.28 + 0.72 * shot.power);

    this.projectiles.push({
      id: `proj-${Date.now()}-${Math.random()}`,
      weaponId: shot.weaponId,
      ownerTeam: shot.team,
      ownerId: unit.id,
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(launchAngle) * speed,
      vy: Math.sin(launchAngle) * speed,
      age: 0,
      fuse: def.fuseSeconds ?? null,
      isClusterChild: false,
      targetX: shot.targetX,
      targetY: shot.targetY,
      splitDone: false,
      trail: [{ x: muzzleX, y: muzzleY }],
    });

    // Muzzle flash burst
    for (let i = 0; i < 10; i++) {
      const ang = unit.aimAngle + (Math.random() - 0.5) * 0.6;
      const sp = 70 + Math.random() * 140;
      this.particles.push({
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        size: 3 + Math.random() * 3,
        color: i % 2 === 0 ? def.accent : '#fef9c3',
        life: 0.25 + Math.random() * 0.15,
        maxLife: 0.4,
        gravity: 40,
        kind: 'spark',
      });
    }

    if (shot.weaponId === 'sniper') {
      gameAudio.playRailgun();
    } else {
      gameAudio.playLaunch(shot.power);
    }
    this.shakeIntensity = Math.max(this.shakeIntensity, 4);
    this.emitHud(true);
  }

  private detonate(proj: SimProjectile): void {
    const def = WEAPON_MAP[proj.weaponId];
    const radius = proj.isClusterChild ? 36 : def.blastRadius;
    const maxDmg = proj.isClusterChild ? 26 : def.damage;
    const knock = proj.isClusterChild ? 260 : def.knockback;
    const isDiva = proj.weaponId === 'diva_bomb';

    this.carveArenaCrater(proj.x, proj.y, radius);
    gameAudio.playExplosion(isDiva ? 1.85 : radius / 52);

    this.shakeIntensity = Math.max(this.shakeIntensity, isDiva ? 18 : radius * 0.16);
    this.hitstopTimer = isDiva ? 0.075 : radius >= 55 ? 0.042 : 0.024;
    if (isDiva) this.screenFlash = 0.85;

    // Shockwave ring
    this.particles.push({
      x: proj.x,
      y: proj.y,
      vx: 0,
      vy: 0,
      size: radius * 2.15,
      color: isDiva ? '#fde047' : def.accent,
      life: isDiva ? 0.52 : 0.34,
      maxLife: isDiva ? 0.52 : 0.34,
      gravity: 0,
      kind: 'ring',
    });

    // Fire sparks, smoke puffs, and rocky debris
    const count = isDiva ? 56 : 28;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * (isDiva ? 460 : 280);
      const roll = Math.random();
      this.particles.push({
        x: proj.x,
        y: proj.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (roll > 0.5 ? 70 : 0),
        size: roll < 0.35 ? 4 + Math.random() * 6 : roll < 0.7 ? 7 + Math.random() * 9 : 4 + Math.random() * 4,
        color:
          roll < 0.35
            ? isDiva
              ? '#fef08a'
              : def.accent
            : roll < 0.7
            ? '#334155'
            : '#f97316',
        life: 0.4 + Math.random() * 0.55,
        maxLife: 0.95,
        gravity: roll < 0.35 ? 240 : roll < 0.7 ? -45 : 440,
        kind: roll < 0.35 ? 'spark' : roll < 0.7 ? 'smoke' : 'debris',
      });
    }

    // Apply blast damage & knockback to units
    let hitCount = 0;
    let totalHitDamage = 0;
    let eliminatedEnemyCount = 0;
    let biggestVictim: SimUnit | null = null;
    const shooter = this.units.find((s) => s.id === proj.ownerId) || null;
    for (const u of this.units) {
      if (!u.alive) continue;
      const dx = u.x - proj.x;
      const dy = (u.y - 18) - proj.y;
      const dist = Math.hypot(dx, dy);
      const reach = radius + 24;
      if (dist <= reach) {
        const falloff = 1 - Math.pow(dist / reach, 1.45);
        const rawDmg = Math.max(4, Math.round(maxDmg * falloff));
        let absorbed = 0;
        if (u.shieldHp > 0) {
          absorbed = Math.min(u.shieldHp, rawDmg);
          u.shieldHp -= absorbed;
        }
        const dmg = rawDmg - absorbed;
        const knockFactor = absorbed > 0 ? 0.45 : 1;

        u.hp = Math.max(0, u.hp - dmg);
        u.hitFlash = 0.24;
        if (dmg > 0) {
          this.setUnitPose(u, 'hit', 0.9);
        }
        const nx = dist > 1 ? dx / dist : 0;
        const ny = dist > 1 ? dy / dist : -1;
        u.vx += nx * knock * knockFactor * (0.45 + 0.55 * falloff);
        u.vy += Math.min(-110 * knockFactor, ny * knock * knockFactor * (0.55 + 0.45 * falloff));
        u.grounded = false;

        if (absorbed > 0) {
          this.numbers.push({
            x: u.x,
            y: u.y - 60,
            vy: -54,
            text: `-${absorbed} SHD`,
            color: '#22d3ee',
            life: 1.15,
            maxLife: 1.15,
          });
        }
        if (dmg > 0) {
          this.numbers.push({
            x: u.x,
            y: u.y - 46,
            vy: -58,
            text: `-${dmg}`,
            color: u.team === 0 ? '#fb7185' : '#34d399',
            life: 1.25,
            maxLife: 1.25,
            big: dmg >= 35,
          });
        }

        if (shooter && shooter.team !== u.team && dmg > 0) {
          shooter.damageDealt += dmg;
          this.shotDealtDamage = true;
          if (!this.shotScoredHit) {
            shooter.shotsHit += 1;
            this.shotScoredHit = true;
          }
          hitCount += 1;
          totalHitDamage += dmg;
          if (!biggestVictim || dmg > 0) biggestVictim = u;
          if (shooter.team === this.getLocalPlayerSlot()) {
            this.callbacks.onQuestEvent?.({
              kind: 'damage',
              amount: dmg,
              weaponId: this.turnWeaponUsed,
              weather: this.weather,
            });
          }
        } else if (shooter && shooter.team !== u.team && absorbed > 0) {
          if (!this.shotScoredHit) {
            shooter.shotsHit += 1;
            this.shotScoredHit = true;
          }
          this.lastDamageEvent = `Shield absorbed ${absorbed} DMG`;
        }

        if (u.hp <= 0) {
          if (shooter && shooter.team !== u.team) {
            eliminatedEnemyCount += 1;
            shooter.eliminations += 1;
            if (shooter.team === this.getLocalPlayerSlot()) {
              this.callbacks.onQuestEvent?.({
                kind: 'elimination',
                weaponId: this.turnWeaponUsed,
                cause: 'knockout',
              });
            }
          }
          this.eliminateUnit(u, 'knockout');
        }
      }
    }

    if (hitCount > 0 && biggestVictim) {
      this.turnDamageDealt += totalHitDamage;
      this.turnEliminations += eliminatedEnemyCount;
      this.lastDamageEvent = `${totalHitDamage} DMG${hitCount > 1 ? ` · ${hitCount} hits` : ''}`;
      if (eliminatedEnemyCount > 0 && shooter && shooter.alive) {
        const line = gameAudio.pickLine(shooter.config.voiceStyle, 'victory');
        this.triggerHeroineReaction(shooter, 'ko', line, totalHitDamage);
      } else if (totalHitDamage >= 34 && shooter && shooter.alive) {
        const line = gameAudio.pickLine(shooter.config.voiceStyle, 'crit');
        this.triggerHeroineReaction(shooter, 'crit', line, totalHitDamage);
      } else if (biggestVictim.alive) {
        this.triggerVoice(biggestVictim, 'hit', false);
      }
    }
  }

  private eliminateUnit(unit: SimUnit, cause: 'knockout' | 'water'): void {
    if (!unit.alive) return;
    unit.alive = false;
    unit.hp = 0;

    if (cause === 'water') {
      gameAudio.playSplash();
      this.triggerVoice(unit, 'splash', true);
      // Celebrate splash elimination if caused by an enemy shooter
      if (this.activeShooterId) {
        const shooter = this.units.find((s) => s.id === this.activeShooterId && s.alive);
        if (shooter && shooter.team !== unit.team) {
          shooter.eliminations += 1;
          if (!this.shotScoredHit) {
            shooter.shotsHit += 1;
            this.shotScoredHit = true;
          }
          this.turnEliminations += 1;
          this.turnDamageDealt += 35;
          if (shooter.team === this.getLocalPlayerSlot()) {
            this.callbacks.onQuestEvent?.({
              kind: 'elimination',
              weaponId: this.turnWeaponUsed,
              cause: 'water',
            });
          }
          const line = gameAudio.pickLine(shooter.config.voiceStyle, 'victory');
          this.triggerHeroineReaction(shooter, 'ko', line);
        }
      }
      const waterY = this.effectiveWaterLevel;
      for (let i = 0; i < 24; i++) {
        this.particles.push({
          x: unit.x + (Math.random() - 0.5) * 18,
          y: waterY,
          vx: (Math.random() - 0.5) * 180,
          vy: -120 - Math.random() * 240,
          size: 4 + Math.random() * 5,
          color: this.mapId === 'viaduct' ? '#fbbf24' : this.mapId === 'reactor' ? '#fb7185' : '#6ee7b7',
          life: 0.6 + Math.random() * 0.3,
          maxLife: 0.9,
          gravity: 480,
          kind: 'water',
        });
      }
      this.numbers.push({
        x: unit.x,
        y: waterY - 28,
        vy: -42,
        text: 'SPLASH!',
        color: '#38bdf8',
        life: 1.4,
        maxLife: 1.4,
        big: true,
      });
    } else {
      gameAudio.playExplosion(0.9);
      this.numbers.push({
        x: unit.x,
        y: unit.y - 36,
        vy: -55,
        text: 'KO!',
        color: '#fde047',
        life: 1.4,
        maxLife: 1.4,
        big: true,
      });
    }
  }

  private getLocalPlayerSlot(): 0 | 1 | null {
    if (this.isReplaying || this.mode === 'local_versus') return null;
    if (this.mode === 'online_casual' || this.mode === 'online_ranked') {
      return this.myOnlineSlot ?? 0;
    }
    return 0;
  }

  private checkMatchOver(): boolean {
    const alive0 = this.units.filter((u) => u.team === 0 && u.alive);
    const alive1 = this.units.filter((u) => u.team === 1 && u.alive);
    if (alive0.length > 0 && alive1.length > 0) return false;

    this.phase = 'finished';
    const winnerTeam: 0 | 1 | 'draw' =
      alive0.length > 0 ? 0 : alive1.length > 0 ? 1 : 'draw';
    const localSlot = this.mode === 'online_casual' || this.mode === 'online_ranked' ? this.myOnlineSlot ?? 0 : 0;
    const won = winnerTeam === localSlot;

    const team0Damage = this.units.filter((u) => u.team === 0).reduce((s, u) => s + u.damageDealt, 0);
    const team1Damage = this.units.filter((u) => u.team === 1).reduce((s, u) => s + u.damageDealt, 0);
    const mvp = [...this.units].sort((a, b) => b.damageDealt - a.damageDealt)[0];

    const ratingDelta =
      this.mode === 'local_versus'
        ? 0
        : this.mode === 'online_ranked'
        ? won
          ? 28
          : -16
        : won
        ? 14
        : -6;

    const champ = alive0[0] || alive1[0];
    const winners = winnerTeam === 0 ? alive0 : winnerTeam === 1 ? alive1 : [];
    for (const w of winners) {
      this.setUnitPose(w, 'victory', 60);
      this.spawnCelebrationBurst(w.x, w.y - 26, w.config.accentColor, 22);
    }
    if (champ) {
      const vLine = gameAudio.pickLine(champ.config.voiceStyle, 'victory');
      this.triggerHeroineReaction(champ, 'victory', vLine);
    }
    gameAudio.playVictory();

    if (this.isReplaying) {
      this.replayPlaying = false;
      this.replayEnded = true;
      this.emitHud(true);
      return true;
    }

    if (this.mode === 'online_casual' || this.mode === 'online_ranked') {
      mpClient.sendMatchOver();
    }

    const isDraw = winnerTeam === 'draw';
    const localDamage = localSlot === 0 ? team0Damage : team1Damage;
    const { tokensEarned, betNet } = computeMatchTokenReward({
      won,
      isDraw,
      mode: this.mode,
      difficulty: this.difficulty,
      damageDealt: localDamage,
      betStake: this.betStake,
    });

    this.finalizeActiveTurnRecord();
    if (this.replayTurns.length > 0 && this.config) {
      let bestIdx = 0;
      let bestScore = -1;
      let highlightCount = 0;
      this.replayTurns.forEach((tr, idx) => {
        if (tr.isHighlight) highlightCount += 1;
        if (tr.highlightScore > bestScore) {
          bestScore = tr.highlightScore;
          bestIdx = idx;
        }
      });
      const bestTurn = this.replayTurns[bestIdx];
      const bestWeaponLabel = bestTurn?.weaponUsed
        ? (WEAPON_MAP[bestTurn.weaponUsed as WeaponId]?.name ||
           TACTICAL_ITEM_MAP[bestTurn.weaponUsed as TacticalItemId]?.name ||
           bestTurn.weaponUsed)
        : 'Artillery Strike';
      const bestShotSummary =
        bestTurn && (bestTurn.damageDealt > 0 || bestTurn.eliminations > 0)
          ? `T${bestTurn.turnNumber} · ${bestTurn.activeUnitName} (${bestWeaponLabel}) · ${
              bestTurn.eliminations > 0 ? `${bestTurn.eliminations} KO · ` : ''
            }${bestTurn.damageDealt} DMG`
          : null;

      const replay: MatchReplay = {
        id: `rep-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
        recordedAt: new Date().toISOString(),
        mapId: this.mapId,
        mode: this.mode,
        difficulty: this.difficulty,
        squadSize: this.config.squadSize,
        seed: this.matchSeed,
        initialWind: this.replayTurns[0]?.baseWind ?? this.baseWind,
        team0Label: this.team0Label,
        team1Label: this.team1Label,
        team0Squad: (this.config.team0Squad.length ? this.config.team0Squad : DEFAULT_SQUAD).slice(
          0,
          this.config.squadSize
        ),
        team1Squad: (
          this.config.team1Squad && this.config.team1Squad.length
            ? this.config.team1Squad
            : RIVAL_SQUAD
        ).slice(0, this.config.squadSize),
        won,
        winnerTeam,
        turnsPlayed: this.turnNumber,
        team0Damage,
        team1Damage,
        mvpName: mvp?.config.name || 'Nova',
        mvpDamage: mvp?.damageDealt || 0,
        mvpConfig: mvp?.config || DEFAULT_SQUAD[0],
        bestTurnIndex: bestIdx,
        bestShotSummary,
        highlightCount,
        starred: false,
        turns: this.replayTurns,
      };
      this.callbacks.onReplayReady?.(replay);
    }

    this.emitHud(true);
    if (this.mode !== 'local_versus') {
      this.callbacks.onQuestEvent?.({
        kind: 'match_complete',
        won,
        mode: this.mode,
        damageDealt: localDamage,
      });
    }
    this.callbacks.onMatchOver({
      won,
      winnerTeam,
      mode: this.mode,
      mapId: this.mapId,
      turnsPlayed: this.turnNumber,
      team0Label: this.team0Label,
      team1Label: this.team1Label,
      team0Damage,
      team1Damage,
      team0Alive: alive0.length,
      team1Alive: alive1.length,
      ratingDelta,
      tokensEarned,
      betStake: this.betStake,
      betNet,
      mvpName: mvp?.config.name || 'Nova',
      mvpPortrait: mvp?.config.portraitUrl || DEFAULT_SQUAD[0].portraitUrl,
      mvpDamage: mvp?.damageDealt || 0,
      mvpConfig: mvp?.config || DEFAULT_SQUAD[0],
      heroineStats: this.units.map((u) => ({
        id: u.id,
        team: u.team,
        teamLabel: u.team === 0 ? this.team0Label : this.team1Label,
        name: u.config.name,
        config: { ...u.config },
        damageDealt: u.damageDealt,
        shotsFired: u.shotsFired,
        shotsHit: u.shotsHit,
        accuracy: u.shotsFired > 0 ? Math.round((u.shotsHit / u.shotsFired) * 100) : 0,
        eliminations: u.eliminations,
        alive: u.alive,
        hpRemaining: u.hp,
      })),
    });
    return true;
  }

  private planAiShot(): void {
    const aiUnit = this.getActiveUnit();
    const enemies = this.units.filter((u) => u.team === 0 && u.alive);
    if (!aiUnit || enemies.length === 0) return;

    // Target closest or lowest-HP rival
    const target = [...enemies].sort((a, b) => {
      const da = Math.hypot(a.x - aiUnit.x, a.y - aiUnit.y) + a.hp * 1.4;
      const db = Math.hypot(b.x - aiUnit.x, b.y - aiUnit.y) + b.hp * 1.4;
      return da - db;
    })[0];

    const aiAmmo = this.ammoByTeam[1];
    const roll = Math.random();
    let chosen: WeaponId = 'bazooka';
    if (aiAmmo.homing_missile > 0 && roll < 0.18 && this.difficulty !== 'rookie') chosen = 'homing_missile';
    else if (aiAmmo.airstrike > 0 && roll < 0.32 && this.difficulty !== 'rookie') chosen = 'airstrike';
    else if (aiAmmo.sniper > 0 && roll < 0.46) chosen = 'sniper';
    else if (aiAmmo.cluster > 0 && roll < 0.64) chosen = 'cluster';
    else if (aiAmmo.diva_bomb > 0 && roll < 0.72 && this.turnNumber >= 4) chosen = 'diva_bomb';
    else if (roll < 0.85) chosen = 'grenade';

    if (chosen === 'airstrike' || chosen === 'homing_missile') {
      const jitter = this.difficulty === 'apex' ? 14 : this.difficulty === 'veteran' ? 38 : 72;
      this.aiPlan = {
        unitId: aiUnit.id,
        weaponId: chosen,
        aimAngle: target.x >= aiUnit.x ? -0.6 : Math.PI + 0.6,
        power: 0.82,
        targetX: target.x + (Math.random() - 0.5) * jitter,
        targetY: target.y - 16,
      };
      return;
    }

    // Search angles & power with fast ballistic sim for crisp tactical AI shots
    const def = WEAPON_MAP[chosen];
    let bestErr = Infinity;
    let bestAngle = target.x >= aiUnit.x ? -0.6 : Math.PI + 0.6;
    let bestPower = 0.65;

    const dirSign = target.x >= aiUnit.x ? 1 : -1;
    const angles = [-0.25, -0.45, -0.65, -0.85, -1.05, -1.22];
    for (const baseAng of angles) {
      const ang = dirSign === 1 ? baseAng : Math.PI - baseAng;
      for (let p = 0.32; p <= 0.98; p += 0.08) {
        const speed = def.speed * (0.28 + 0.72 * p);
        let vx = Math.cos(ang) * speed;
        let vy = Math.sin(ang) * speed;
        let x = aiUnit.x + Math.cos(ang) * 20;
        let y = aiUnit.y - 21 + Math.sin(ang) * 20;
        for (let step = 0; step < 65; step++) {
          const dt = 0.05;
          vx += this.wind * def.windFactor * dt;
          vy += GRAVITY * def.gravityFactor * dt;
          x += vx * dt;
          y += vy * dt;
          const dist = Math.hypot(x - target.x, y - (target.y - 16));
          if (dist < bestErr) {
            bestErr = dist;
            bestAngle = ang;
            bestPower = p;
          }
          if (this.terrain.isSolid(x, y) || y > this.effectiveWaterLevel) break;
        }
      }
    }

    const angleNoise = this.difficulty === 'apex' ? 0.025 : this.difficulty === 'veteran' ? 0.07 : 0.14;
    const powerNoise = this.difficulty === 'apex' ? 0.03 : this.difficulty === 'veteran' ? 0.08 : 0.15;
    this.aiPlan = {
      unitId: aiUnit.id,
      weaponId: chosen,
      aimAngle: bestAngle + (Math.random() - 0.5) * angleNoise,
      power: Math.max(0.2, Math.min(1, bestPower + (Math.random() - 0.5) * powerNoise)),
    };
  }

  private setUnitPose(unit: SimUnit, pose: HeroinePose, duration: number): void {
    unit.pose = pose;
    unit.poseTimer = duration;
    unit.poseDuration = duration;
  }

  private spawnCelebrationBurst(x: number, y: number, accent: string, count = 16): void {
    const palette = ['#fde047', '#34d399', '#f472b6', '#38bdf8', accent];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 75 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 95,
        size: 3.5 + Math.random() * 3.5,
        color: palette[i % palette.length],
        life: 0.75 + Math.random() * 0.55,
        maxLife: 1.3,
        gravity: 280,
        kind: i % 2 === 0 ? 'star' : 'spark',
      });
    }
  }

  private triggerHeroineReaction(
    unit: SimUnit,
    type: ReactionEvent['type'],
    line: string,
    damage?: number
  ): void {
    const pose: HeroinePose = type === 'crit' ? 'crit' : 'victory';
    this.setUnitPose(unit, pose, type === 'victory' ? 60 : 2.6);
    this.spawnCelebrationBurst(unit.x, unit.y - 28, unit.config.accentColor, type === 'crit' ? 14 : 24);
    this.showSpeech(unit, line);
    gameAudio.speak(unit.config.voiceStyle, line, true);
    this.reactionEvent = {
      id: this.reactionSeq++,
      type,
      team: unit.team,
      line,
      member: { ...unit.config },
      damage,
    };
    this.reactionTimer = 2.45;
    this.emitHud(true);
  }

  private triggerVoice(unit: SimUnit, event: VoiceEvent, priority: boolean): void {
    const text = gameAudio.pickLine(unit.config.voiceStyle, event);
    this.showSpeech(unit, text);
    gameAudio.speak(unit.config.voiceStyle, text, priority);
  }

  private showSpeech(unit: SimUnit, text: string): void {
    unit.speechText = text;
    unit.speechTimer = 2.6;
    this.voiceCaption = { speaker: unit.config.name, text, team: unit.team };
    this.captionTimer = 2.8;
  }

  private focusCameraOn(x: number, y: number, zoom = this.userManualZoom): void {
    this.targetCamX = x;
    this.targetCamY = y;
    this.targetCamZoom = zoom;
  }

  private loop = (timestamp: number): void => {
    if (!this.running) return;
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    if (!this.paused && (!this.isReplaying || this.replayPlaying)) {
      const mult = this.isReplaying ? this.replaySpeed : 1;
      const scaledDt = dt * mult;
      const steps = scaledDt > 0.04 ? 2 : 1;
      const subDt = scaledDt / steps;
      for (let i = 0; i < steps; i++) {
        this.update(subDt);
      }
    }
    this.render();

    if (timestamp - this.lastHudEmit > 85) {
      this.emitHud(false);
      this.lastHudEmit = timestamp;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.elapsedTime += dt;
    if (!this.isReplaying) {
      this.recordRealTime += dt;
    }

    if (this.screenFlash > 0) this.screenFlash = Math.max(0, this.screenFlash - dt * 1.9);
    if (this.shakeIntensity > 0) this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 28);
    if (this.captionTimer > 0) {
      this.captionTimer -= dt;
      if (this.captionTimer <= 0) this.voiceCaption = null;
    }
    if (this.reactionTimer > 0) {
      this.reactionTimer -= dt;
      if (this.reactionTimer <= 0) this.reactionEvent = null;
    }
    if (this.panOverrideTimer > 0) this.panOverrideTimer -= dt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    // Replay event dispatch & turn progression
    if (this.isReplaying && this.activeReplay) {
      const turn = this.activeReplay.turns[this.replayTurnIdx];
      if (turn) {
        this.replayTurnElapsed += dt;
        while (
          this.replayEventCursor < turn.events.length &&
          turn.events[this.replayEventCursor].t <= this.replayTurnElapsed
        ) {
          const ev = turn.events[this.replayEventCursor++];
          this.applyReplayEvent(ev, turn);
        }

        // Smooth sample interpolation while unit is positioning/aiming
        if (this.phase === 'aiming' && this.replayPrevSample && this.replayNextSample) {
          const span = Math.max(0.001, this.replayNextSample.t - this.replayPrevSample.t);
          const alpha = Math.max(0, Math.min(1, (this.replayTurnElapsed - this.replayPrevSample.t) / span));
          const u = this.units.find((un) => un.id === this.replayNextSample?.unitId && un.alive);
          if (u && !u.ropeAnchor && Math.hypot(this.replayNextSample.x - this.replayPrevSample.x, this.replayNextSample.y - this.replayPrevSample.y) < 85) {
            u.x = this.replayPrevSample.x + (this.replayNextSample.x - this.replayPrevSample.x) * alpha;
            u.y = this.replayPrevSample.y + (this.replayNextSample.y - this.replayPrevSample.y) * alpha;
            u.aimAngle = this.replayPrevSample.aimAngle + (this.replayNextSample.aimAngle - this.replayPrevSample.aimAngle) * alpha;
            u.grounded = this.terrain.isSolid(u.x, u.y + 3);
            if (Math.abs(this.replayNextSample.x - this.replayPrevSample.x) > 0.35) {
              u.walkCycle += dt * 12;
            }
          }
        }
      }
    }

    // Dynamic storm gust shifting across aiming, AI planning, and deterministic projectile flight
    if (this.phase === 'firing') {
      this.shotFlightTime += dt;
      if (this.weather === 'clear') {
        this.wind = this.shotBaseWind;
        this.windShiftDelta = 0;
      } else {
        const wDef = WEATHER_HAZARDS[this.weather];
        const wave = Math.sin(this.shotFlightTime * wDef.gustSpeed * 1.55 + this.weatherGustSeed);
        const shift = Math.round(wave * (wDef.gustAmplitude * 0.45));
        this.wind = Math.max(-MAX_STORM_WIND, Math.min(MAX_STORM_WIND, this.shotBaseWind + shift));
        this.windShiftDelta = this.wind - this.baseWind;
      }
    } else if (this.phase !== 'finished') {
      this.updateDynamicWind();
    }

    // Update turn timer
    if (this.phase === 'aiming' || this.phase === 'remote_turn') {
      this.turnTimer = Math.max(0, this.turnTimer - dt);
      if (!this.isReplaying && this.turnTimer <= 0 && this.phase === 'aiming') {
        this.endTurn();
        return;
      }
    }

    // Update lightning visuals
    this.lightningBolts = this.lightningBolts.filter((b) => {
      b.life -= dt;
      return b.life > 0;
    });

    // Update supply crates & check pickups
    this.crates = this.crates.filter((crate) => {
      if (!crate.grounded) {
        crate.y += crate.vy * dt;
        if (this.terrain.isSolid(crate.x, crate.y + 8)) {
          crate.grounded = true;
          crate.parachute = false;
        } else if (crate.y > this.effectiveWaterLevel + 4) {
          return false;
        }
      } else if (!this.terrain.isSolid(crate.x, crate.y + 10)) {
        crate.grounded = false;
        crate.vy = 180;
      }

      const collector = this.units.find(
        (u) => u.alive && Math.hypot(u.x - crate.x, u.y - 16 - crate.y) < 28
      );
      if (collector) {
        gameAudio.playCratePickup();
        this.spawnCelebrationBurst(crate.x, crate.y - 6, '#34d399', 12);
        if (collector.team === this.getLocalPlayerSlot()) {
          this.callbacks.onQuestEvent?.({ kind: 'crate', crateKind: crate.kind });
        }
        if (crate.kind === 'medkit') {
          collector.hp = Math.min(collector.maxHp, collector.hp + 35);
          this.numbers.push({ x: collector.x, y: collector.y - 54, vy: -46, text: '+35 HP', color: '#34d399', life: 1.3, maxLife: 1.3, big: true });
        } else if (crate.kind === 'ammo') {
          this.ammoByTeam[collector.team].homing_missile += 1;
          this.ammoByTeam[collector.team].cluster += 1;
          this.ammoByTeam[collector.team].ninja_rope += 1;
          this.numbers.push({ x: collector.x, y: collector.y - 54, vy: -46, text: '+AMMO PACK', color: '#fbbf24', life: 1.3, maxLife: 1.3 });
        } else {
          collector.shieldHp = Math.min(SHIELD_GENERATOR_HP, collector.shieldHp + 25);
          collector.maxShieldHp = SHIELD_GENERATOR_HP;
          this.ammoByTeam[collector.team].blowtorch += 1;
          this.numbers.push({ x: collector.x, y: collector.y - 54, vy: -46, text: '+25 SHIELD', color: '#22d3ee', life: 1.3, maxLife: 1.3 });
        }
        return false;
      }
      return true;
    });

    // AI Execution (reposition -> re-aim -> fire)
    if (this.phase === 'ai_thinking' && this.aiPlan) {
      this.aiThinkTimer -= dt;
      const aiUnit = this.getActiveUnit();
      if (aiUnit && this.aiMoveTimer > 0 && this.aiMoveDir !== 0 && aiUnit.grounded) {
        this.aiMoveTimer -= dt;
        const aheadX = aiUnit.x + this.aiMoveDir * 24;
        const groundAhead = this.terrain.findGroundY(aheadX, Math.max(20, aiUnit.y - 26));
        if (groundAhead !== null && groundAhead < this.effectiveWaterLevel - 20) {
          aiUnit.facing = this.aiMoveDir;
          this.tryWalk(aiUnit, this.aiMoveDir * UNIT_SPEED * 0.85 * dt);
          aiUnit.walkCycle += dt * 11;
        } else {
          this.aiMoveTimer = 0;
        }
        if (this.aiMoveTimer <= 0) {
          this.planAiShot();
        }
      }
      if (aiUnit && this.aiPlan) {
        aiUnit.aimAngle += (this.aiPlan.aimAngle - aiUnit.aimAngle) * Math.min(1, dt * 6);
        aiUnit.facing = Math.cos(aiUnit.aimAngle) >= 0 ? 1 : -1;
        this.activeWeaponId = this.aiPlan.weaponId;
      }
      if (this.aiThinkTimer <= 0 && aiUnit && this.aiPlan) {
        aiUnit.aimAngle = this.aiPlan.aimAngle;
        aiUnit.facing = Math.cos(aiUnit.aimAngle) >= 0 ? 1 : -1;
        this.requestFire(this.aiPlan.power, this.aiPlan.targetX, this.aiPlan.targetY);
      }
    }

    // Active local player input
    const active = this.getActiveUnit();
    if (this.torchSfxCooldown > 0) this.torchSfxCooldown -= dt;
    if (active && this.phase === 'aiming' && this.isLocalPlayerTurn()) {
      const moveLeft = this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.virtualInput.left;
      const moveRight = this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.virtualInput.right;
      const aimUp = this.keys.has('ArrowUp') || this.keys.has('KeyW');
      const aimDown = this.keys.has('ArrowDown') || this.keys.has('KeyS');
      const jetUp = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Space') || this.virtualInput.jetUp;

      let moved = false;
      active.jetpackActive = false;
      active.torchActive = false;

      if (active.ropeAnchor) {
        // Ninja Rope pendulum swing & cable reeling
        const ax = active.ropeAnchor.x;
        const ay = active.ropeAnchor.y;
        const dx = active.x - ax;
        const dy = (active.y - 25.5) - ay;
        const dist = Math.max(12, Math.hypot(dx, dy));
        const nx = dx / dist;
        const ny = dy / dist;
        // Tangent vector
        const tx = -ny;
        const ty = nx;
        if (moveLeft) {
          active.vx += tx * 520 * dt;
          active.vy += ty * 520 * dt;
          active.facing = -1;
          moved = true;
        } else if (moveRight) {
          active.vx -= tx * 520 * dt;
          active.vy -= ty * 520 * dt;
          active.facing = 1;
          moved = true;
        }
        if (aimUp) {
          active.ropeAnchor.length = Math.max(40, active.ropeAnchor.length - 165 * dt);
        } else if (aimDown) {
          active.ropeAnchor.length = Math.min(430, active.ropeAnchor.length + 165 * dt);
        }
      } else if (this.activeWeaponId === 'jetpack' && jetUp && this.jetpackFuel > 0) {
        active.vy = Math.max(-210, active.vy - 920 * dt);
        if (moveLeft) active.vx = -155;
        else if (moveRight) active.vx = 155;
        active.grounded = false;
        active.jetpackActive = true;
        this.jetpackFuel = Math.max(0, this.jetpackFuel - dt * 34);
        moved = true;
        if (Math.random() < 0.45) {
          this.particles.push({
            x: active.x - active.facing * 8,
            y: active.y - 6,
            vx: (Math.random() - 0.5) * 40,
            vy: 80 + Math.random() * 60,
            size: 3 + Math.random() * 4,
            color: Math.random() > 0.5 ? '#a78bfa' : '#fde047',
            life: 0.22,
            maxLife: 0.22,
            gravity: -20,
            kind: 'spark',
          });
        }
      } else if (this.activeWeaponId === 'blowtorch' && jetUp && this.torchFuel > 0) {
        active.torchActive = true;
        this.torchFuel = Math.max(0, this.torchFuel - dt * 34);
        const dirX = Math.cos(active.aimAngle);
        const dirY = Math.sin(active.aimAngle);
        const tipX = active.x + dirX * 22;
        const tipY = active.y - 16 + dirY * 18;
        this.terrain.carveCrater(tipX, tipY, 16);
        if (this.recordRealTime - this.recordLastTorchTime >= 0.05) {
          this.recordLastTorchTime = this.recordRealTime;
          this.carveArenaCrater(tipX, tipY, 16, true);
        }
        this.tryWalk(active, (dirX >= 0 ? 1 : -1) * 62 * dt);
        active.walkCycle += dt * 9;
        moved = true;
        if (this.torchSfxCooldown <= 0) {
          this.torchSfxCooldown = 0.09;
          gameAudio.playTorch();
        }
        if (Math.random() < 0.65) {
          this.particles.push({
            x: tipX,
            y: tipY,
            vx: dirX * 140 + (Math.random() - 0.5) * 50,
            vy: dirY * 140 + (Math.random() - 0.5) * 50,
            size: 3 + Math.random() * 3,
            color: Math.random() > 0.4 ? '#fb923c' : '#fde047',
            life: 0.2,
            maxLife: 0.2,
            gravity: 60,
            kind: 'spark',
          });
        }
        for (const u of this.units) {
          if (u.alive && u.team !== active.team && Math.hypot(u.x - tipX, u.y - 16 - tipY) < 22) {
            if (Math.random() < 0.2) {
              u.hp = Math.max(0, u.hp - 1);
              u.hitFlash = 0.1;
              if (u.hp <= 0) this.eliminateUnit(u, 'knockout');
            }
          }
        }
      } else {
        if (moveLeft && !moveRight) {
          active.facing = -1;
          this.tryWalk(active, -UNIT_SPEED * dt);
          active.walkCycle += dt * 13;
          moved = true;
        } else if (moveRight && !moveLeft) {
          active.facing = 1;
          this.tryWalk(active, UNIT_SPEED * dt);
          active.walkCycle += dt * 13;
          moved = true;
        }
      }

      if (!active.ropeAnchor) {
        if (aimUp) {
          active.aimAngle -= active.facing * dt * 1.45;
          moved = true;
        }
        if (aimDown) {
          active.aimAngle += active.facing * dt * 1.45;
          moved = true;
        }
      }

      if (this.isCharging) {
        this.chargePower += this.chargeDir * dt * 0.92;
        if (this.chargePower >= 1) {
          this.chargePower = 1;
          this.chargeDir = -1;
        } else if (this.chargePower <= 0.14) {
          this.chargePower = 0.14;
          this.chargeDir = 1;
        }
        this.chargeTickAccum += dt;
        if (this.chargeTickAccum >= 0.08) {
          this.chargeTickAccum = 0;
          gameAudio.playChargeTick(this.chargePower);
        }
      }

      // Throttled live sync for online multiplayer
      if (
        moved &&
        (this.mode === 'online_casual' || this.mode === 'online_ranked') &&
        performance.now() - this.lastMoveEmit > 65
      ) {
        this.lastMoveEmit = performance.now();
        mpClient.syncMove({
          team: active.team,
          unitId: active.id,
          x: active.x,
          y: active.y,
          facing: active.facing,
          aimAngle: active.aimAngle,
          weaponId: this.activeWeaponId,
        });
      }
    }

    // Record compressed active unit movement/aim samples across live turns
    if (
      !this.isReplaying &&
      this.activeTurnRecord &&
      active &&
      active.alive &&
      (this.phase === 'aiming' || this.phase === 'ai_thinking' || this.phase === 'remote_turn') &&
      this.recordRealTime - this.recordLastSampleTime >= 0.085
    ) {
      const prev = this.recordLastSamplePos;
      const changed =
        !prev ||
        Math.abs(active.x - prev.x) > 0.6 ||
        Math.abs(active.y - prev.y) > 0.6 ||
        Math.abs(active.aimAngle - prev.aimAngle) > 0.025 ||
        active.facing !== prev.facing ||
        this.activeWeaponId !== prev.weaponId ||
        Boolean(active.jetpackActive) !== prev.jetpackActive ||
        Boolean(active.torchActive) !== prev.torchActive;
      if (changed) {
        this.recordLastSampleTime = this.recordRealTime;
        this.recordLastSamplePos = {
          x: active.x,
          y: active.y,
          aimAngle: active.aimAngle,
          facing: active.facing,
          weaponId: this.activeWeaponId,
          jetpackActive: Boolean(active.jetpackActive),
          torchActive: Boolean(active.torchActive),
        };
        this.pushRecordEvent((t) => ({
          kind: 'sample',
          t,
          unitId: active.id,
          x: Math.round(active.x * 10) / 10,
          y: Math.round(active.y * 10) / 10,
          facing: active.facing,
          aimAngle: Math.round(active.aimAngle * 1000) / 1000,
          weaponId: this.activeWeaponId,
          ...(active.jetpackActive ? { jetpackActive: true } : {}),
          ...(active.torchActive ? { torchActive: true } : {}),
        }));
      }
    }

    // Update all unit physics
    let anyMoving = false;
    for (const u of this.units) {
      if (!u.alive) continue;
      u.hitFlash = Math.max(0, u.hitFlash - dt);
      u.teleportFlash = Math.max(0, u.teleportFlash - dt);
      u.recoil = Math.max(0, u.recoil - dt * 5);
      u.speechTimer = Math.max(0, u.speechTimer - dt);
      if (u.poseTimer > 0) {
        u.poseTimer = Math.max(0, u.poseTimer - dt);
        if (u.poseTimer === 0) u.pose = 'idle';
      }
      u.blinkTimer -= dt;
      if (u.blinkTimer <= 0) u.blinkTimer = 2.6 + Math.random() * 3;

      if (!u.grounded || u.ropeAnchor) {
        u.vy += GRAVITY * dt;
        const nextX = Math.max(18, Math.min(WORLD_WIDTH - 18, u.x + u.vx * dt));
        const nextY = u.y + u.vy * dt;

        // Horizontal wall check
        if (!this.terrain.isSolid(nextX, u.y - 12)) {
          u.x = nextX;
        } else {
          u.vx *= -0.2;
        }

        // Vertical ground/ceiling check
        if (!u.ropeAnchor && u.vy >= 0 && this.terrain.isSolid(u.x, nextY)) {
          // Settle cleanly onto surface
          let sy = u.y;
          while (sy < nextY && !this.terrain.isSolid(u.x, sy + 1)) {
            sy += 1;
          }
          if (u.vy > 440) {
            const fallDmg = Math.round((u.vy - 420) * 0.06);
            if (fallDmg > 0) {
              u.hp = Math.max(0, u.hp - fallDmg);
              u.hitFlash = 0.2;
              this.numbers.push({
                x: u.x,
                y: u.y - 42,
                vy: -40,
                text: `-${fallDmg}`,
                color: '#fbbf24',
                life: 1.0,
                maxLife: 1.0,
              });
              if (u.hp <= 0) this.eliminateUnit(u, 'knockout');
            }
          }
          u.y = sy;
          u.vy = 0;
          u.vx = 0;
          u.grounded = true;
        } else if (u.vy < 0 && this.terrain.isSolid(u.x, nextY - UNIT_HEIGHT)) {
          u.vy = 0;
        } else {
          u.y = nextY;
        }

        // Rope pendulum constraint
        if (u.ropeAnchor) {
          const rx = u.x - u.ropeAnchor.x;
          const ry = (u.y - 25.5) - u.ropeAnchor.y;
          const rDist = Math.hypot(rx, ry);
          if (rDist > u.ropeAnchor.length && rDist > 1) {
            const nx = rx / rDist;
            const ny = ry / rDist;
            u.x = u.ropeAnchor.x + nx * u.ropeAnchor.length;
            u.y = u.ropeAnchor.y + ny * u.ropeAnchor.length + 25.5;
            const radialVel = u.vx * nx + u.vy * ny;
            if (radialVel > 0) {
              u.vx -= radialVel * nx;
              u.vy -= radialVel * ny;
            }
          }
          u.vx *= 0.996;
          u.vy *= 0.996;
        }

        if (u.y >= this.effectiveWaterLevel + 6) {
          u.ropeAnchor = null;
          this.eliminateUnit(u, 'water');
        }
        anyMoving = true;
      } else {
        // Re-check footing in case terrain below was blasted out
        if (!this.terrain.isSolid(u.x, u.y + 3)) {
          u.grounded = false;
          anyMoving = true;
        }
      }
    }

    // Update projectiles
    const survivingProjectiles: SimProjectile[] = [];
    for (const p of this.projectiles) {
      const def = WEAPON_MAP[p.weaponId];
      p.age += dt;
      p.vx += this.wind * def.windFactor * dt;
      p.vy += GRAVITY * def.gravityFactor * dt;

      // Homing Missile steering lock after brief launch arc
      if (p.weaponId === 'homing_missile' && p.age > 0.24) {
        let tx = p.targetX;
        let ty = p.targetY;
        if (typeof tx !== 'number' || typeof ty !== 'number') {
          const nearest = this.units
            .filter((u) => u.alive && u.team !== p.ownerTeam)
            .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
          if (nearest) {
            tx = nearest.x;
            ty = nearest.y - 16;
          }
        }
        if (typeof tx === 'number' && typeof ty === 'number') {
          const speed = Math.max(540, Math.hypot(p.vx, p.vy));
          const curAng = Math.atan2(p.vy, p.vx);
          const desired = Math.atan2(ty - p.y, tx - p.x);
          let diff = desired - curAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = 4.9 * dt;
          const nextAng = curAng + Math.max(-maxTurn, Math.min(maxTurn, diff));
          p.vx = Math.cos(nextAng) * speed;
          p.vy = Math.sin(nextAng) * speed;
          if (Math.random() < 0.5) {
            this.particles.push({
              x: p.x,
              y: p.y,
              vx: (Math.random() - 0.5) * 40,
              vy: (Math.random() - 0.5) * 40,
              size: 3,
              color: '#fb7185',
              life: 0.22,
              maxLife: 0.22,
              gravity: 0,
              kind: 'star',
            });
          }
        }
      }

      // Multi-Cluster Orbital Airstrike split into 4 bomblets per warhead (12 total!)
      if (p.isMultiClusterCarrier && !p.splitDone && p.y >= (p.splitTargetY ?? 220)) {
        p.splitDone = true;
        gameAudio.playBounce();
        for (let i = 0; i < 4; i++) {
          const offset = i - 1.5;
          survivingProjectiles.push({
            id: `mclu-${i}-${Math.random()}`,
            weaponId: 'cluster',
            ownerTeam: p.ownerTeam,
            ownerId: p.ownerId,
            x: p.x,
            y: p.y,
            vx: p.vx + offset * 88,
            vy: Math.max(180, p.vy * 0.72),
            age: 0,
            fuse: null,
            isClusterChild: true,
            splitDone: true,
            trail: [{ x: p.x, y: p.y }],
          });
        }
        continue;
      }

      // Cluster Heels mid-air split on apex descent!
      if (p.weaponId === 'cluster' && !p.isClusterChild && !p.isMultiClusterCarrier && !p.splitDone && p.vy > 60 && p.age > 0.35) {
        p.splitDone = true;
        gameAudio.playBounce();
        for (let i = -2; i <= 2; i++) {
          survivingProjectiles.push({
            id: `clu-${i}-${Math.random()}`,
            weaponId: 'cluster',
            ownerTeam: p.ownerTeam,
            ownerId: p.ownerId,
            x: p.x,
            y: p.y,
            vx: p.vx + i * 72,
            vy: p.vy - 95 + Math.abs(i) * 20,
            age: 0,
            fuse: null,
            isClusterChild: true,
            splitDone: true,
            trail: [{ x: p.x, y: p.y }],
          });
        }
        continue;
      }

      // Sub-step high-speed projectiles (especially Rail Sniper!) to prevent tunneling
      const steps = p.weaponId === 'sniper' ? 8 : 3;
      let exploded = false;
      for (let s = 0; s < steps; s++) {
        const subDt = dt / steps;
        const nx = p.x + p.vx * subDt;
        const ny = p.y + p.vy * subDt;

        // Direct unit hit check (except owner during first 0.14s)
        const hitUnit = this.units.find(
          (u) =>
            u.alive &&
            (u.id !== p.ownerId || p.age > 0.18) &&
            Math.hypot(u.x - nx, (u.y - 19) - ny) < 18
        );

        const hitTerrain = this.terrain.isSolid(nx, ny);
        if (hitUnit || hitTerrain) {
          if (def.fuseSeconds && !hitUnit && def.restitution) {
            const normal = this.terrain.getSurfaceNormal(nx, ny);
            const dot = p.vx * normal.nx + p.vy * normal.ny;
            p.vx = (p.vx - 2 * dot * normal.nx) * def.restitution;
            p.vy = (p.vy - 2 * dot * normal.ny) * def.restitution;
            p.x += normal.nx * 3;
            p.y += normal.ny * 3;
            if (Math.hypot(p.vx, p.vy) > 65) gameAudio.playBounce();
            break;
          } else {
            p.x = nx;
            p.y = ny;
            this.detonate(p);
            exploded = true;
            break;
          }
        }
        p.x = nx;
        p.y = ny;
      }

      if (exploded) continue;

      if (p.fuse !== null) {
        p.fuse -= dt;
        if (p.fuse <= 0) {
          this.detonate(p);
          continue;
        }
      }

      // Out of bounds / water splash
      if (p.x < -120 || p.x > WORLD_WIDTH + 120 || p.y > this.effectiveWaterLevel + 20) {
        if (p.y > this.effectiveWaterLevel) {
          gameAudio.playSplash();
        }
        continue;
      }

      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > (p.weaponId === 'sniper' ? 18 : 14)) {
        p.trail.shift();
      }
      survivingProjectiles.push(p);
    }
    this.projectiles = survivingProjectiles;

    // Update particles & floating numbers
    this.particles = this.particles.filter((pt) => {
      pt.life -= dt;
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      return pt.life > 0;
    });

    this.numbers = this.numbers.filter((n) => {
      n.life -= dt;
      n.y += n.vy * dt;
      n.vy *= 0.94;
      return n.life > 0;
    });

    // Phase progression after shot completes
    if (this.phase === 'firing' && this.projectiles.length === 0) {
      if (!this.shotDealtDamage && this.activeShooterId) {
        const shooter = this.units.find((u) => u.id === this.activeShooterId && u.alive);
        if (shooter) this.triggerVoice(shooter, 'miss', false);
      }
      this.phase = 'settling';
      this.settleTimer = 1.05;
    } else if (this.phase === 'settling') {
      if (!anyMoving) {
        this.settleTimer -= dt;
      } else {
        this.settleTimer = Math.max(this.settleTimer, 0.55);
      }
      if (this.settleTimer <= 0) {
        this.endTurn();
      }
    } else if (this.isReplaying && this.activeReplay && this.phase === 'aiming') {
      const rTurn = this.activeReplay.turns[this.replayTurnIdx];
      if (
        rTurn &&
        this.replayEventCursor >= rTurn.events.length &&
        this.replayTurnElapsed >= rTurn.durationSeconds &&
        this.projectiles.length === 0
      ) {
        this.advanceReplayTurnOrFinish();
      }
    }

    // Smooth camera tracking
    if (this.panOverrideTimer <= 0) {
      if (this.projectiles.length > 0) {
        const lead = this.projectiles[0];
        this.targetCamX = lead.x;
        this.targetCamY = Math.max(200, Math.min(WORLD_HEIGHT - 220, lead.y));
        this.targetCamZoom = Math.max(0.95, this.userManualZoom * 1.02);
      } else if (active) {
        this.targetCamX = active.x;
        this.targetCamY = active.y - 45;
        this.targetCamZoom = this.userManualZoom;
      }
    }

    const damp = Math.min(1, dt * 6.5);
    this.camX += (this.targetCamX - this.camX) * damp;
    this.camY += (this.targetCamY - this.camY) * damp;
    this.camZoom += (this.targetCamZoom - this.camZoom) * damp;
  }

  private applyReplayEvent(ev: ReplayEvent, turn: ReplayTurnRecord): void {
    switch (ev.kind) {
      case 'sample': {
        this.replayPrevSample = ev;
        const nextSample = turn.events
          .slice(this.replayEventCursor)
          .find((e): e is Extract<ReplayEvent, { kind: 'sample' }> => e.kind === 'sample');
        this.replayNextSample = nextSample || null;
        this.activeWeaponId = ev.weaponId;
        const u = this.units.find((un) => un.id === ev.unitId && un.alive);
        if (u) {
          u.facing = ev.facing;
          u.jetpackActive = Boolean(ev.jetpackActive);
          u.torchActive = Boolean(ev.torchActive);
          if (this.phase === 'aiming' && !u.ropeAnchor) {
            if (Math.abs(ev.x - u.x) > 0.3) u.walkCycle += 0.7;
            u.x = ev.x;
            u.y = ev.y;
            u.aimAngle = ev.aimAngle;
            u.grounded = this.terrain.isSolid(u.x, u.y + 3);
          }
        }
        break;
      }
      case 'torch_carve': {
        this.terrain.carveCrater(ev.x, ev.y, ev.radius);
        if (this.torchSfxCooldown <= 0) {
          this.torchSfxCooldown = 0.09;
          gameAudio.playTorch();
        }
        for (let i = 0; i < 4; i++) {
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: (Math.random() - 0.5) * 140,
            vy: (Math.random() - 0.5) * 140,
            size: 3 + Math.random() * 2,
            color: i % 2 === 0 ? '#fb923c' : '#fde047',
            life: 0.22,
            maxLife: 0.22,
            gravity: 60,
            kind: 'spark',
          });
        }
        break;
      }
      case 'select_weapon': {
        this.activeWeaponId = ev.weaponId;
        break;
      }
      case 'switch_unit': {
        this.activeUnitIndexByTeam[turn.team] = ev.unitIndex;
        const u = this.units.find((un) => un.id === ev.unitId && un.alive);
        if (u) {
          this.focusCameraOn(u.x, u.y - 30, 1.05 * this.userManualZoom);
          this.triggerVoice(u, 'turn', false);
        }
        break;
      }
      case 'jump': {
        const u = this.units.find((un) => un.id === ev.unitId && un.alive);
        if (u) {
          if (ev.backflip) {
            u.vy = -345;
            u.vx = -u.facing * 92;
          } else {
            u.vy = -275;
            u.vx = u.facing * 145;
          }
          u.grounded = false;
          gameAudio.playJump();
          this.triggerVoice(u, 'jump', false);
        }
        break;
      }
      case 'rope_latch': {
        const u = this.units.find((un) => un.id === ev.unitId && un.alive);
        if (u) {
          u.ropeAnchor = { x: ev.ax, y: ev.ay, length: ev.length };
          u.grounded = false;
          gameAudio.playRopeLatch();
        }
        break;
      }
      case 'rope_release': {
        const u = this.units.find((un) => un.id === ev.unitId && un.alive);
        if (u && u.ropeAnchor) {
          u.ropeAnchor = null;
          u.vy = Math.min(u.vy, -140);
          gameAudio.playJump();
        }
        break;
      }
      case 'tactical': {
        this.executeTacticalDeploy(ev.payload);
        break;
      }
      case 'fire': {
        this.executeShot(ev.shot);
        break;
      }
      case 'emote': {
        const u =
          (ev.unitId && this.units.find((un) => un.id === ev.unitId && un.alive)) ||
          this.units.find((un) => un.team === ev.team && un.alive);
        if (u) {
          this.showSpeech(u, ev.text);
          gameAudio.speak(u.config.voiceStyle, ev.text, true);
        }
        break;
      }
    }
  }

  private tryWalk(unit: SimUnit, dx: number): void {
    const nx = Math.max(18, Math.min(WORLD_WIDTH - 18, unit.x + dx));
    // Step up gentle slopes up to 11px tall
    for (let rise = 0; rise <= 11; rise++) {
      if (!this.terrain.isSolid(nx, unit.y - rise - 1) && !this.terrain.isSolid(nx, unit.y - rise - 18)) {
        unit.x = nx;
        unit.y -= rise;
        // Snap gently down slopes up to 9px
        for (let drop = 1; drop <= 9; drop++) {
          if (this.terrain.isSolid(unit.x, unit.y + 1)) break;
          unit.y += 1;
        }
        if (!this.terrain.isSolid(unit.x, unit.y + 3)) {
          unit.grounded = false;
        }
        return;
      }
    }
  }

  private render(): void {
    const ctx = this.ctx;
    const vw = this.canvas.width;
    const vh = this.canvas.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = vw / dpr;
    const ch = vh / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Base letterbox fill
    ctx.fillStyle = '#07101c';
    ctx.fillRect(0, 0, cw, ch);

    // Compute responsive world-to-screen scale so the full skyport feels expansive on desktop AND crisp on mobile!
    const fitScale = Math.max(cw / WORLD_WIDTH, ch / WORLD_HEIGHT) * 0.92;
    const scale = fitScale * this.camZoom;

    const shakeX = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    const shakeY = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

    // Clamp camera so viewport stays neatly over the arena
    const halfW = cw / (2 * scale);
    const halfH = ch / (2 * scale);
    const clampedX =
      halfW >= WORLD_WIDTH / 2
        ? WORLD_WIDTH / 2
        : Math.max(halfW, Math.min(WORLD_WIDTH - halfW, this.camX));
    const clampedY =
      halfH >= WORLD_HEIGHT / 2
        ? WORLD_HEIGHT / 2
        : Math.max(halfH, Math.min(WORLD_HEIGHT - halfH, this.camY));

    ctx.translate(cw / 2 + shakeX, ch / 2 + shakeY);
    ctx.scale(scale, scale);
    ctx.translate(-clampedX, -clampedY);

    drawSkyBackdrop(ctx, this.mapId, this.elapsedTime, this.wind);
    ctx.drawImage(this.terrain.canvas, 0, 0);
    drawSupplyCrates(ctx, this.crates, this.elapsedTime);

    const activeUnit = this.getActiveUnit();
    if (
      activeUnit &&
      this.phase === 'aiming' &&
      this.isLocalPlayerTurn() &&
      !this.hasFiredThisTurn
    ) {
      drawPreviousShotMemory(ctx, activeUnit, this.lastShotByTeam[activeUnit.team]);
      if (this.activeTacticalItem) {
        const validTp =
          this.activeTacticalItem === 'teleport_beacon'
            ? Boolean(this.airstrikeCursor && this.isValidTeleportTarget(this.airstrikeCursor.x, this.airstrikeCursor.y))
            : true;
        drawTacticalPreview(ctx, this.activeTacticalItem, this.airstrikeCursor, validTp, this.elapsedTime);
      } else {
        drawAimPreview(
          ctx,
          activeUnit,
          this.activeWeaponId,
          this.isCharging ? this.chargePower : this.isDraggingAim ? this.chargePower : 0.65,
          this.wind,
          this.airstrikeCursor
        );
      }
    }

    for (const u of this.units) {
      drawNinjaRope(ctx, u);
      drawUnit(
        ctx,
        u,
        activeUnit?.id === u.id && this.phase !== 'finished',
        this.activeWeaponId,
        this.elapsedTime
      );
    }

    for (const p of this.projectiles) {
      drawProjectile(ctx, p);
    }

    drawWater(ctx, this.mapId, this.elapsedTime, this.effectiveWaterLevel);

    const focusPoint =
      this.projectiles.length > 0
        ? { x: this.projectiles[0].x, y: this.projectiles[0].y }
        : activeUnit
        ? { x: activeUnit.x, y: activeUnit.y - 18 }
        : null;
    drawWeatherEffects(
      ctx,
      this.wind,
      this.elapsedTime,
      this.weather,
      this.suddenDeath,
      this.lightningBolts,
      focusPoint
    );
    drawParticlesAndNumbers(ctx, this.particles, this.numbers);

    ctx.restore();

    // Subtle flash on massive Holy Diva Bomb detonation
    if (this.screenFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(254, 249, 195, ${this.screenFlash * 0.65})`;
      ctx.fillRect(0, 0, vw, vh);
      ctx.restore();
    }
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cw = rect.width;
    const ch = rect.height;
    const fitScale = Math.max(cw / WORLD_WIDTH, ch / WORLD_HEIGHT) * 0.92;
    const scale = fitScale * this.camZoom;
    const halfW = cw / (2 * scale);
    const halfH = ch / (2 * scale);
    const clampedX =
      halfW >= WORLD_WIDTH / 2
        ? WORLD_WIDTH / 2
        : Math.max(halfW, Math.min(WORLD_WIDTH - halfW, this.camX));
    const clampedY =
      halfH >= WORLD_HEIGHT / 2
        ? WORLD_HEIGHT / 2
        : Math.max(halfH, Math.min(WORLD_HEIGHT - halfH, this.camY));
    return {
      x: (sx - cw / 2) / scale + clampedX,
      y: (sy - ch / 2) / scale + clampedY,
    };
  }

  private emitHud(force: boolean): void {
    const active = this.getActiveUnit();
    const t0Units = this.units.filter((u) => u.team === 0);
    const t1Units = this.units.filter((u) => u.team === 1);
    const t0Alive = t0Units.filter((u) => u.alive);
    const t1Alive = t1Units.filter((u) => u.alive);
    const t0Hp = t0Units.reduce((s, u) => s + u.hp, 0);
    const t1Hp = t1Units.reduce((s, u) => s + u.hp, 0);

    if (!force && !this.running) return;
    this.callbacks.onHudUpdate({
      turnNumber: this.turnNumber,
      activeTeam: this.activeTeam,
      activeUnitName: active?.config.name || '',
      activeUnitPortrait: active?.config.portraitUrl || DEFAULT_SQUAD[0].portraitUrl,
      activeUnitConfig: active ? { ...active.config } : null,
      activeUnitHp: active?.hp || 0,
      activeUnitMaxHp: active?.maxHp || UNIT_MAX_HP,
      activeUnitShieldHp: active?.shieldHp || 0,
      activeWeaponId: this.activeWeaponId,
      activeTacticalItem: this.activeTacticalItem,
      weaponAmmo: { ...this.ammoByTeam[this.activeTeam] },
      consumables: { ...this.consumables },
      wind: this.wind,
      turnTimer: Math.ceil(this.turnTimer),
      phase: this.phase,
      team0HpTotal: t0Hp,
      team0MaxTotal: Math.max(1, t0Units.length * UNIT_MAX_HP),
      team1HpTotal: t1Hp,
      team1MaxTotal: Math.max(1, t1Units.length * UNIT_MAX_HP),
      team0Alive: t0Alive.length,
      team1Alive: t1Alive.length,
      team0Label: this.team0Label,
      team1Label: this.team1Label,
      powerPercent: Math.round(this.chargePower * 100),
      isCharging: this.isCharging || this.isDraggingAim,
      jetpackFuel: Math.round(this.jetpackFuel),
      torchFuel: Math.round(this.torchFuel),
      ropeActive: Boolean(active?.ropeAnchor),
      needsTargetClick: Boolean(
        this.activeTacticalItem === 'teleport_beacon' ||
          this.activeTacticalItem === 'multi_cluster_airstrike' ||
          (!this.activeTacticalItem && WEAPON_MAP[this.activeWeaponId]?.requiresTarget)
      ),
      lastShot: this.lastShotByTeam[this.activeTeam],
      suddenDeath: this.suddenDeath,
      waterRaise: this.waterOffset,
      crateCount: this.crates.length,
      weather: this.weather,
      weatherLabel: WEATHER_HAZARDS[this.weather].name,
      weatherEffect: WEATHER_HAZARDS[this.weather].effectLabel,
      weatherGusting: this.weather !== 'clear',
      windShiftDelta: this.windShiftDelta,
      voiceCaption: this.voiceCaption,
      reactionEvent: this.reactionEvent,
      lastDamageEvent: this.lastDamageEvent,
      isMuted: gameAudio.isMuted(),
      isTouchControls: this.isTouchControls,
      isLocalPlayerTurn: this.isLocalPlayerTurn(),
      canSwitchUnit:
        this.isLocalPlayerTurn() &&
        !this.hasFiredThisTurn &&
        this.phase === 'aiming' &&
        (this.activeTeam === 0 ? t0Alive.length > 1 : t1Alive.length > 1),
      onlineRoomCode: this.onlineRoomCode,
      opponentConnected: this.opponentConnected,
      activePot: this.betStake * 2,
      replay:
        this.isReplaying && this.activeReplay
          ? {
              replayId: this.activeReplay.id,
              playing: this.replayPlaying,
              speed: this.replaySpeed,
              turnIndex: this.replayTurnIdx,
              totalTurns: this.activeReplay.turns.length,
              turnElapsed: Math.min(
                this.replayTurnElapsed,
                this.activeReplay.turns[this.replayTurnIdx]?.durationSeconds || 0
              ),
              turnDuration: this.activeReplay.turns[this.replayTurnIdx]?.durationSeconds || 1,
              bestTurnIndex: this.activeReplay.bestTurnIndex,
              bestShotSummary: this.activeReplay.bestShotSummary,
              turns: this.activeReplay.turns.map((t) => ({
                turnNumber: t.turnNumber,
                team: t.team,
                activeUnitName: t.activeUnitName,
                weaponUsed: t.weaponUsed,
                damageDealt: t.damageDealt,
                eliminations: t.eliminations,
                isHighlight: t.isHighlight,
                highlightLabel: t.highlightLabel,
              })),
            }
          : null,
    });
  }

  private handleResize = (): void => {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = parent.clientWidth || window.innerWidth;
    const h = parent.clientHeight || window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Escape') {
      this.callbacks.onPauseToggle();
      return;
    }
    if (this.isReplaying) {
      if (e.code === 'Space' && !e.repeat) {
        this.toggleReplayPlay();
      } else if (e.code === 'ArrowLeft' && !e.repeat) {
        this.stepReplayTurn(-1);
      } else if (e.code === 'ArrowRight' && !e.repeat) {
        this.stepReplayTurn(1);
      } else if (e.code === 'KeyB' && !e.repeat) {
        this.jumpToBestShot();
      }
      return;
    }
    if (this.paused || !this.running) return;
    gameAudio.unlock();

    this.keys.add(e.code);

    if (e.code === 'Tab') {
      e.preventDefault();
      this.switchActiveUnit();
      return;
    }

    if (e.code === 'KeyJ' && !e.repeat) {
      this.triggerJump(false);
    } else if (e.code === 'KeyF' && !e.repeat) {
      this.triggerJump(true);
    } else if (e.code === 'Space' && !e.repeat && this.isLocalPlayerTurn() && this.phase === 'aiming') {
      if (this.activeWeaponId === 'ninja_rope') {
        const u = this.getActiveUnit();
        if (u) this.tryFireNinjaRope(u);
      } else if (
        this.activeWeaponId !== 'jetpack' &&
        this.activeWeaponId !== 'blowtorch' &&
        !WEAPON_MAP[this.activeWeaponId].requiresTarget
      ) {
        this.isCharging = true;
        this.chargePower = 0.2;
        this.chargeDir = 1;
      }
    }

    // Weapon number keys 1-0
    const weaponKeys: Record<string, WeaponId> = {
      Digit1: 'bazooka',
      Digit2: 'grenade',
      Digit3: 'cluster',
      Digit4: 'sniper',
      Digit5: 'airstrike',
      Digit6: 'jetpack',
      Digit7: 'diva_bomb',
      Digit8: 'homing_missile',
      Digit9: 'ninja_rope',
      Digit0: 'blowtorch',
    };
    if (weaponKeys[e.code]) {
      this.selectWeapon(weaponKeys[e.code]);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space' && this.isCharging) {
      const p = this.chargePower;
      this.isCharging = false;
      this.requestFire(p);
    }
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.virtualInput.left = false;
    this.virtualInput.right = false;
    this.virtualInput.jetUp = false;
    this.isCharging = false;
    this.isDraggingAim = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.paused || !this.running) return;
    gameAudio.unlock();
    this.canvas.setPointerCapture(e.pointerId);
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch gesture on touch devices
    if (this.activePointers.size === 2) {
      this.isDraggingAim = false;
      const pts = Array.from(this.activePointers.values());
      this.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.pinchStartZoom = this.userManualZoom;
      return;
    }

    if (!this.isLocalPlayerTurn() || this.phase !== 'aiming' || this.hasFiredThisTurn) {
      return;
    }

    const wPt = this.screenToWorld(e.clientX, e.clientY);
    if (this.activeTacticalItem === 'teleport_beacon') {
      this.airstrikeCursor = wPt;
      if (!this.isValidTeleportTarget(wPt.x, wPt.y)) {
        this.numbers.push({
          x: wPt.x,
          y: wPt.y - 16,
          vy: -36,
          text: 'Blocked!',
          color: '#fb7185',
          life: 0.9,
          maxLife: 0.9,
        });
        return;
      }
      this.requestTacticalDeploy('teleport_beacon', wPt.x, wPt.y);
      return;
    }

    if (this.activeTacticalItem === 'multi_cluster_airstrike') {
      this.airstrikeCursor = wPt;
      this.requestTacticalDeploy('multi_cluster_airstrike', wPt.x, wPt.y);
      return;
    }

    if (this.activeWeaponId === 'ninja_rope') {
      const unit = this.getActiveUnit();
      if (unit) {
        unit.aimAngle = Math.atan2(wPt.y - (unit.y - 25.5), wPt.x - unit.x);
        unit.facing = Math.cos(unit.aimAngle) >= 0 ? 1 : -1;
        this.tryFireNinjaRope(unit);
      }
      return;
    }

    if (WEAPON_MAP[this.activeWeaponId].requiresTarget) {
      this.airstrikeCursor = wPt;
      this.requestFire(0.82, wPt.x, wPt.y);
      return;
    }

    if (this.activeWeaponId === 'jetpack' || this.activeWeaponId === 'blowtorch') return;

    this.isDraggingAim = true;
    this.dragStartWorld = wPt;
    this.dragCurrentWorld = wPt;
    const unit = this.getActiveUnit();
    if (unit) {
      const dx = wPt.x - unit.x;
      const dy = wPt.y - (unit.y - 21);
      unit.aimAngle = Math.atan2(dy, dx);
      unit.facing = Math.cos(unit.aimAngle) >= 0 ? 1 : -1;
      this.chargePower = Math.max(0.18, Math.min(1, Math.hypot(dx, dy) / 220));
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (this.activePointers.size === 2 && this.pinchStartDist) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.userManualZoom = Math.max(0.75, Math.min(2.1, this.pinchStartZoom * (dist / this.pinchStartDist)));
      this.targetCamZoom = this.userManualZoom;
      return;
    }

    const wPt = this.screenToWorld(e.clientX, e.clientY);
    if (this.activeTacticalItem === 'teleport_beacon' || this.activeTacticalItem === 'multi_cluster_airstrike') {
      this.airstrikeCursor = wPt;
      return;
    }
    if (WEAPON_MAP[this.activeWeaponId].requiresTarget) {
      this.airstrikeCursor = wPt;
      return;
    }

    if (this.isDraggingAim && this.dragStartWorld) {
      this.dragCurrentWorld = wPt;
      const unit = this.getActiveUnit();
      if (unit) {
        const dx = wPt.x - unit.x;
        const dy = wPt.y - (unit.y - 21);
        unit.aimAngle = Math.atan2(dy, dx);
        unit.facing = Math.cos(unit.aimAngle) >= 0 ? 1 : -1;
        this.chargePower = Math.max(0.16, Math.min(1, Math.hypot(dx, dy) / 230));
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) {
      this.pinchStartDist = null;
    }
    if (this.isDraggingAim && this.dragStartWorld && this.dragCurrentWorld) {
      const dragLen = Math.hypot(
        this.dragCurrentWorld.x - this.dragStartWorld.x,
        this.dragCurrentWorld.y - this.dragStartWorld.y
      );
      const p = this.chargePower;
      this.isDraggingAim = false;
      this.dragStartWorld = null;
      this.dragCurrentWorld = null;
      // Fire cleanly on deliberate drag-release or tap-aim
      if (dragLen > 12) {
        this.requestFire(p);
      }
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.zoomBy(e.deltaY < 0 ? 0.12 : -0.12);
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
  }
}
