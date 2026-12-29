import {
  createInitialAmmo,
  DEFAULT_SQUAD,
  GRAVITY,
  MAX_WIND,
  RIVAL_SQUAD,
  TURN_DURATION_SECONDS,
  UNIT_HEIGHT,
  UNIT_MAX_HP,
  UNIT_SPEED,
  WATER_LEVEL,
  WEAPON_MAP,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../shared/catalog';
import type {
  AiDifficulty,
  GameMode,
  HeroinePose,
  HudSnapshot,
  MapId,
  MatchSummary,
  MoveSyncPayload,
  ReactionEvent,
  ShotPayload,
  SquadMemberConfig,
  WeaponId,
} from '../shared/types';
import { mpClient } from '../net/multiplayer';
import { createSeededRng, DestructibleTerrain } from './terrain';
import {
  drawAimPreview,
  drawParticlesAndNumbers,
  drawProjectile,
  drawSkyBackdrop,
  drawUnit,
  drawWater,
  type FloatingNumber,
  type Particle,
  type SimProjectile,
  type SimUnit,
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
}

interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchOver: (summary: MatchSummary) => void;
  onPauseToggle: () => void;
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

  private units: SimUnit[] = [];
  private projectiles: SimProjectile[] = [];
  private particles: Particle[] = [];
  private numbers: FloatingNumber[] = [];
  private ammoByTeam: [Record<WeaponId, number>, Record<WeaponId, number>] = [
    createInitialAmmo(),
    createInitialAmmo(),
  ];

  private activeTeam: 0 | 1 = 0;
  private activeUnitIndexByTeam: [number, number] = [0, 0];
  private activeWeaponId: WeaponId = 'bazooka';
  private turnNumber = 1;
  private turnSeq = 1;
  private turnTimer = TURN_DURATION_SECONDS;
  private wind = 24;
  private phase: HudSnapshot['phase'] = 'aiming';
  private settleTimer = 0;
  private aiThinkTimer = 0;
  private aiPlan: {
    unitId: string;
    weaponId: WeaponId;
    aimAngle: number;
    power: number;
    targetX?: number;
    targetY?: number;
  } | null = null;

  // Charging / jetpack / shot tracking
  private isCharging = false;
  private chargePower = 0.58;
  private chargeDir = 1;
  private chargeTickAccum = 0;
  private jetpackFuel = 100;
  private hasFiredThisTurn = false;
  private shotDealtDamage = false;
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

    const seed = config.seed ?? Math.floor(Math.random() * 1_000_000);
    const rng = createSeededRng(seed);
    this.terrain.generate(config.mapId, seed);

    this.ammoByTeam = [createInitialAmmo(), createInitialAmmo()];
    this.projectiles = [];
    this.particles = [];
    this.numbers = [];
    this.units = [];
    this.lastDamageEvent = null;
    this.voiceCaption = null;
    this.captionTimer = 0;
    this.reactionEvent = null;
    this.reactionTimer = 0;
    this.paused = false;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.screenFlash = 0;

    const count = Math.min(4, Math.max(2, config.squadSize));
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
        facing: 1,
        aimAngle: -0.45,
        grounded: true,
        alive: true,
        walkCycle: 0,
        hitFlash: 0,
        recoil: 0,
        blinkTimer: 1 + rng() * 3,
        damageDealt: 0,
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
        facing: -1,
        aimAngle: Math.PI + 0.45,
        grounded: true,
        alive: true,
        walkCycle: 0,
        hitFlash: 0,
        recoil: 0,
        blinkTimer: 1 + rng() * 3,
        damageDealt: 0,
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
    this.wind = config.initialWind ?? Math.round((rng() * 2 - 1) * MAX_WIND);
    this.userManualZoom = 1;
    this.panOverrideTimer = 0;

    if (this.mode === 'online_casual' || this.mode === 'online_ranked') {
      this.bindNetwork();
    }

    this.beginTurn(0, this.wind, false);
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
    this.isCharging = false;
    this.airstrikeCursor = null;
    gameAudio.unlock();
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
    if (!u || !u.grounded) return;
    gameAudio.unlock();
    if (this.activeWeaponId === 'jetpack') {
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
  }

  public releaseJetButton(): void {
    this.virtualInput.jetUp = false;
  }

  public startChargeButton(): void {
    if (!this.isLocalPlayerTurn() || this.phase !== 'aiming' || this.hasFiredThisTurn) return;
    gameAudio.unlock();
    if (this.activeWeaponId === 'jetpack') {
      this.virtualInput.jetUp = true;
      return;
    }
    if (WEAPON_MAP[this.activeWeaponId].requiresTarget) {
      // Drop strike on best enemy target center if user clicks fire button directly
      const enemy = this.units.find((u) => u.team !== this.activeTeam && u.alive);
      if (enemy) {
        this.requestFire(0.75, enemy.x, enemy.y);
      }
      return;
    }
    this.isCharging = true;
    this.chargePower = 0.2;
    this.chargeDir = 1;
    this.emitHud(true);
  }

  public releaseChargeButton(): void {
    if (this.activeWeaponId === 'jetpack') {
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

  private beginTurn(team: 0 | 1, nextWind: number, notifyServer = false): void {
    this.activeTeam = team;
    this.wind = nextWind;
    this.turnTimer = TURN_DURATION_SECONDS;
    this.hasFiredThisTurn = false;
    this.shotDealtDamage = false;
    this.isCharging = false;
    this.jetpackFuel = 100;
    this.airstrikeCursor = null;
    this.activeShooterId = null;
    this.aiPlan = null;
    this.aiThinkTimer = 0;

    // Pick valid unit for team
    const alive = this.units.filter((u) => u.team === team && u.alive);
    if (alive.length === 0) {
      this.checkMatchOver();
      return;
    }
    this.activeUnitIndexByTeam[team] =
      (this.activeUnitIndexByTeam[team] + (this.turnNumber > 1 ? 1 : 0)) % alive.length;
    const unit = this.getActiveUnit();

    // Ensure selected weapon has ammo
    if (this.ammoByTeam[team][this.activeWeaponId] === 0) {
      this.activeWeaponId = 'bazooka';
    }

    if (notifyServer && (this.mode === 'online_casual' || this.mode === 'online_ranked')) {
      mpClient.sendTurnEnd(this.turnSeq);
    }

    if (this.mode === 'solo_ai' && team === 1) {
      this.phase = 'ai_thinking';
      this.aiThinkTimer = 0.85;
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

  private endTurn(): void {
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

  private executeShot(shot: ShotPayload): void {
    if (this.hasFiredThisTurn) return;
    const unit = this.units.find((u) => u.id === shot.unitId && u.alive);
    if (!unit) return;
    const def = WEAPON_MAP[shot.weaponId];
    if (!def) return;

    unit.x = shot.x;
    unit.y = shot.y;
    unit.aimAngle = shot.aimAngle;
    unit.facing = shot.facing;
    unit.recoil = 1;
    this.activeWeaponId = shot.weaponId;
    this.wind = shot.wind;

    // Deduct ammo if limited
    if (this.ammoByTeam[shot.team][shot.weaponId] > 0) {
      this.ammoByTeam[shot.team][shot.weaponId] -= 1;
    }

    this.hasFiredThisTurn = true;
    this.shotDealtDamage = false;
    this.activeShooterId = unit.id;
    this.isCharging = false;
    this.phase = 'firing';

    if (shot.weaponId === 'diva_bomb') {
      this.triggerVoice(unit, 'diva', true);
      gameAudio.playDivaChoir();
    } else {
      this.triggerVoice(unit, 'fire', true);
    }

    if (def.requiresTarget && typeof shot.targetX === 'number') {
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

    const muzzleX = unit.x + Math.cos(unit.aimAngle) * 20;
    const muzzleY = unit.y - 21 + Math.sin(unit.aimAngle) * 20;
    const speed = def.speed * (0.28 + 0.72 * shot.power);

    this.projectiles.push({
      id: `proj-${Date.now()}-${Math.random()}`,
      weaponId: shot.weaponId,
      ownerTeam: shot.team,
      ownerId: unit.id,
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(unit.aimAngle) * speed,
      vy: Math.sin(unit.aimAngle) * speed,
      age: 0,
      fuse: def.fuseSeconds ?? null,
      isClusterChild: false,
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

    this.terrain.carveCrater(proj.x, proj.y, radius);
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
        const dmg = Math.max(4, Math.round(maxDmg * falloff));
        u.hp = Math.max(0, u.hp - dmg);
        u.hitFlash = 0.24;
        this.setUnitPose(u, 'hit', 0.9);
        const nx = dist > 1 ? dx / dist : 0;
        const ny = dist > 1 ? dy / dist : -1;
        u.vx += nx * knock * (0.45 + 0.55 * falloff);
        u.vy += Math.min(-110, ny * knock * (0.55 + 0.45 * falloff));
        u.grounded = false;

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

        if (shooter && shooter.team !== u.team) {
          shooter.damageDealt += dmg;
          this.shotDealtDamage = true;
          hitCount += 1;
          totalHitDamage += dmg;
          if (!biggestVictim || dmg > 0) biggestVictim = u;
        }

        if (u.hp <= 0) {
          if (shooter && shooter.team !== u.team) eliminatedEnemyCount += 1;
          this.eliminateUnit(u, 'knockout');
        }
      }
    }

    if (hitCount > 0 && biggestVictim) {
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
          const line = gameAudio.pickLine(shooter.config.voiceStyle, 'victory');
          this.triggerHeroineReaction(shooter, 'ko', line);
        }
      }
      for (let i = 0; i < 24; i++) {
        this.particles.push({
          x: unit.x + (Math.random() - 0.5) * 18,
          y: WATER_LEVEL,
          vx: (Math.random() - 0.5) * 180,
          vy: -120 - Math.random() * 240,
          size: 4 + Math.random() * 5,
          color: this.mapId === 'viaduct' ? '#fbbf24' : '#6ee7b7',
          life: 0.6 + Math.random() * 0.3,
          maxLife: 0.9,
          gravity: 480,
          kind: 'water',
        });
      }
      this.numbers.push({
        x: unit.x,
        y: WATER_LEVEL - 28,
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
    if (this.mode === 'online_casual' || this.mode === 'online_ranked') {
      mpClient.sendMatchOver();
    }

    this.emitHud(true);
    this.callbacks.onMatchOver({
      won,
      winnerTeam,
      mode: this.mode,
      mapId: this.mapId,
      turnsPlayed: this.turnNumber,
      team0Damage,
      team1Damage,
      team0Alive: alive0.length,
      team1Alive: alive1.length,
      ratingDelta,
      mvpName: mvp?.config.name || 'Nova',
      mvpPortrait: mvp?.config.portraitUrl || DEFAULT_SQUAD[0].portraitUrl,
      mvpDamage: mvp?.damageDealt || 0,
      mvpConfig: mvp?.config || DEFAULT_SQUAD[0],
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
    if (aiAmmo.airstrike > 0 && roll < 0.2 && this.difficulty !== 'rookie') chosen = 'airstrike';
    else if (aiAmmo.sniper > 0 && roll < 0.36) chosen = 'sniper';
    else if (aiAmmo.cluster > 0 && roll < 0.56) chosen = 'cluster';
    else if (aiAmmo.diva_bomb > 0 && roll < 0.65 && this.turnNumber >= 4) chosen = 'diva_bomb';
    else if (roll < 0.8) chosen = 'grenade';

    if (chosen === 'airstrike') {
      const jitter = this.difficulty === 'apex' ? 14 : this.difficulty === 'veteran' ? 38 : 72;
      this.aiPlan = {
        unitId: aiUnit.id,
        weaponId: 'airstrike',
        aimAngle: Math.PI / 2,
        power: 0.8,
        targetX: target.x + (Math.random() - 0.5) * jitter,
        targetY: target.y,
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
          if (this.terrain.isSolid(x, y) || y > WATER_LEVEL) break;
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

    if (!this.paused) {
      this.update(dt);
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

    // Update turn timer
    if (this.phase === 'aiming' || this.phase === 'remote_turn') {
      this.turnTimer = Math.max(0, this.turnTimer - dt);
      if (this.turnTimer <= 0 && this.phase === 'aiming') {
        this.endTurn();
        return;
      }
    }

    // AI Execution
    if (this.phase === 'ai_thinking' && this.aiPlan) {
      this.aiThinkTimer -= dt;
      const aiUnit = this.getActiveUnit();
      if (aiUnit) {
        aiUnit.aimAngle += (this.aiPlan.aimAngle - aiUnit.aimAngle) * Math.min(1, dt * 6);
        aiUnit.facing = Math.cos(aiUnit.aimAngle) >= 0 ? 1 : -1;
        this.activeWeaponId = this.aiPlan.weaponId;
      }
      if (this.aiThinkTimer <= 0 && aiUnit) {
        aiUnit.aimAngle = this.aiPlan.aimAngle;
        aiUnit.facing = Math.cos(aiUnit.aimAngle) >= 0 ? 1 : -1;
        this.requestFire(this.aiPlan.power, this.aiPlan.targetX, this.aiPlan.targetY);
      }
    }

    // Active local player input
    const active = this.getActiveUnit();
    if (active && this.phase === 'aiming' && this.isLocalPlayerTurn()) {
      const moveLeft = this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.virtualInput.left;
      const moveRight = this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.virtualInput.right;
      const aimUp = this.keys.has('ArrowUp') || this.keys.has('KeyW');
      const aimDown = this.keys.has('ArrowDown') || this.keys.has('KeyS');
      const jetUp = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Space') || this.virtualInput.jetUp;

      let moved = false;
      active.jetpackActive = false;

      if (this.activeWeaponId === 'jetpack' && jetUp && this.jetpackFuel > 0) {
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

      if (aimUp) {
        active.aimAngle -= active.facing * dt * 1.45;
        moved = true;
      }
      if (aimDown) {
        active.aimAngle += active.facing * dt * 1.45;
        moved = true;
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

    // Update all unit physics
    let anyMoving = false;
    for (const u of this.units) {
      if (!u.alive) continue;
      u.hitFlash = Math.max(0, u.hitFlash - dt);
      u.recoil = Math.max(0, u.recoil - dt * 5);
      u.speechTimer = Math.max(0, u.speechTimer - dt);
      if (u.poseTimer > 0) {
        u.poseTimer = Math.max(0, u.poseTimer - dt);
        if (u.poseTimer === 0) u.pose = 'idle';
      }
      u.blinkTimer -= dt;
      if (u.blinkTimer <= 0) u.blinkTimer = 2.6 + Math.random() * 3;

      if (!u.grounded) {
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
        if (u.vy >= 0 && this.terrain.isSolid(u.x, nextY)) {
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

        if (u.y >= WATER_LEVEL + 6) {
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

      // Cluster Heels mid-air split on apex descent!
      if (p.weaponId === 'cluster' && !p.isClusterChild && !p.splitDone && p.vy > 60 && p.age > 0.35) {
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
      if (p.x < -120 || p.x > WORLD_WIDTH + 120 || p.y > WATER_LEVEL + 20) {
        if (p.y > WATER_LEVEL) {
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

    const activeUnit = this.getActiveUnit();
    if (
      activeUnit &&
      this.phase === 'aiming' &&
      this.isLocalPlayerTurn() &&
      !this.hasFiredThisTurn
    ) {
      drawAimPreview(
        ctx,
        activeUnit,
        this.activeWeaponId,
        this.isCharging ? this.chargePower : this.isDraggingAim ? this.chargePower : 0.65,
        this.wind,
        this.airstrikeCursor
      );
    }

    for (const u of this.units) {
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

    drawParticlesAndNumbers(ctx, this.particles, this.numbers);
    drawWater(ctx, this.mapId, this.elapsedTime);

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
      activeWeaponId: this.activeWeaponId,
      weaponAmmo: { ...this.ammoByTeam[this.activeTeam] },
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
      needsTargetClick: Boolean(WEAPON_MAP[this.activeWeaponId]?.requiresTarget),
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
      if (this.activeWeaponId !== 'jetpack' && !WEAPON_MAP[this.activeWeaponId].requiresTarget) {
        this.isCharging = true;
        this.chargePower = 0.2;
        this.chargeDir = 1;
      }
    }

    // Weapon number keys 1-7
    const weaponKeys: Record<string, WeaponId> = {
      Digit1: 'bazooka',
      Digit2: 'grenade',
      Digit3: 'cluster',
      Digit4: 'sniper',
      Digit5: 'airstrike',
      Digit6: 'jetpack',
      Digit7: 'diva_bomb',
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
    if (WEAPON_MAP[this.activeWeaponId].requiresTarget) {
      this.airstrikeCursor = wPt;
      this.requestFire(0.8, wPt.x, wPt.y);
      return;
    }

    if (this.activeWeaponId === 'jetpack') return;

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
