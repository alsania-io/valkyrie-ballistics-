import { CHARACTER_BY_ID, MAP_BY_ID, WATER_LEVEL, WEAPON_MAP, WEATHER_HAZARDS, WORLD_HEIGHT, WORLD_WIDTH } from '../shared/catalog';
import type { HeroinePose, LastShotMarker, MapId, OutfitId, SquadMemberConfig, SupplyCrateKind, TacticalItemId, WeaponId, WeatherHazardId } from '../shared/types';

export interface RopeAnchor {
  x: number;
  y: number;
  length: number;
}

export interface SupplyCrate {
  id: string;
  kind: SupplyCrateKind;
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  parachute: boolean;
  bobOffset: number;
}

export interface LightningBolt {
  x: number;
  yBottom: number;
  life: number;
  maxLife: number;
  points: { x: number; y: number }[];
}

export interface SimUnit {
  id: string;
  team: 0 | 1;
  config: SquadMemberConfig;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  maxShieldHp: number;
  facing: 1 | -1;
  aimAngle: number; // radians in world space (-PI..PI)
  grounded: boolean;
  alive: boolean;
  walkCycle: number;
  hitFlash: number;
  teleportFlash: number;
  recoil: number;
  blinkTimer: number;
  damageDealt: number;
  shotsFired: number;
  shotsHit: number;
  eliminations: number;
  speechText: string | null;
  speechTimer: number;
  jetpackActive: boolean;
  torchActive?: boolean;
  ropeAnchor?: RopeAnchor | null;
  pose: HeroinePose;
  poseTimer: number;
  poseDuration: number;
}

export interface SimProjectile {
  id: string;
  weaponId: WeaponId;
  ownerTeam: 0 | 1;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  fuse: number | null;
  isClusterChild: boolean;
  isMultiClusterCarrier?: boolean;
  splitTargetY?: number;
  targetX?: number;
  targetY?: number;
  splitDone: boolean;
  trail: { x: number; y: number }[];
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'spark' | 'smoke' | 'debris' | 'ring' | 'water' | 'star';
}

export interface FloatingNumber {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
}

const CITY_BUILDINGS = Array.from({ length: 28 }, (_, i) => {
  const x = (i / 28) * WORLD_WIDTH;
  const w = 36 + ((i * 23) % 44);
  const h = 48 + ((i * 61) % 135);
  return { x, w, h, lit: (i * 17) % 5 };
});

export function drawSkyBackdrop(
  ctx: CanvasRenderingContext2D,
  mapId: MapId,
  time: number,
  wind: number
): void {
  const map = MAP_BY_ID[mapId];
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  grad.addColorStop(0, map.skyTop);
  grad.addColorStop(0.55, map.skyMid);
  grad.addColorStop(1, map.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Soft glowing aurora ribbons for skyport & citadel, custom vistas for reactor & sakura
  if (mapId === 'skyport' || mapId === 'citadel') {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const sway = Math.sin(time * 0.25 + i * 2.1) * 90;
      const ag = ctx.createLinearGradient(0, 40 + i * 50, 0, 290 + i * 35);
      ag.addColorStop(0, 'rgba(52, 211, 153, 0)');
      ag.addColorStop(0.45, mapId === 'citadel' ? 'rgba(45, 212, 191, 0.14)' : 'rgba(16, 185, 129, 0.13)');
      ag.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.moveTo(-80, 140 + i * 30);
      ctx.bezierCurveTo(420 + sway, 45 + i * 22, 1080 - sway, 230 + i * 18, WORLD_WIDTH + 80, 95 + i * 35);
      ctx.lineTo(WORLD_WIDTH + 80, 320 + i * 20);
      ctx.lineTo(-80, 320 + i * 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (mapId === 'reactor') {
    // Crimson Reactor ember glow & distant core shafts
    const rg = ctx.createRadialGradient(WORLD_WIDTH * 0.5, 520, 20, WORLD_WIDTH * 0.5, 520, 420);
    rg.addColorStop(0, 'rgba(251, 146, 60, 0.45)');
    rg.addColorStop(0.45, 'rgba(225, 29, 72, 0.22)');
    rg.addColorStop(1, 'rgba(225, 29, 72, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(WORLD_WIDTH * 0.5, 520, 420, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(253, 186, 116, 0.35)';
    for (let i = 0; i < 18; i++) {
      const ex = (i * 97 + time * 18) % WORLD_WIDTH;
      const ey = WORLD_HEIGHT - ((i * 53 + time * 42) % 620);
      ctx.fillRect(ex, ey, 3, 3);
    }
  } else if (mapId === 'sakura') {
    // Neon Pagoda luminous rose moon & drifting petals
    const mg = ctx.createRadialGradient(WORLD_WIDTH * 0.26, 210, 12, WORLD_WIDTH * 0.26, 210, 190);
    mg.addColorStop(0, 'rgba(253, 242, 248, 0.72)');
    mg.addColorStop(0.32, 'rgba(244, 114, 182, 0.28)');
    mg.addColorStop(1, 'rgba(244, 114, 182, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(WORLD_WIDTH * 0.26, 210, 190, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(249, 168, 212, 0.48)';
    for (let i = 0; i < 20; i++) {
      const px = (i * 113 + time * (26 + wind * 0.25)) % WORLD_WIDTH;
      const py = (i * 71 + time * 32) % 680;
      ctx.beginPath();
      ctx.ellipse(px, py, 4.2, 2.2, time + i, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Warm twilight sun disc for Sunset Viaduct
    const sg = ctx.createRadialGradient(WORLD_WIDTH * 0.72, 460, 12, WORLD_WIDTH * 0.72, 460, 260);
    sg.addColorStop(0, 'rgba(254, 240, 138, 0.65)');
    sg.addColorStop(0.35, 'rgba(245, 158, 11, 0.25)');
    sg.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(WORLD_WIDTH * 0.72, 460, 260, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting wind-driven cloud bands
  ctx.fillStyle =
    mapId === 'viaduct'
      ? 'rgba(255, 214, 170, 0.11)'
      : mapId === 'reactor'
      ? 'rgba(251, 146, 60, 0.09)'
      : mapId === 'sakura'
      ? 'rgba(249, 168, 212, 0.10)'
      : 'rgba(226, 244, 252, 0.08)';
  const drift = time * (10 + wind * 0.18);
  for (let i = 0; i < 6; i++) {
    const cx = (((i * 310 + drift * (0.4 + (i % 3) * 0.25)) % (WORLD_WIDTH + 400)) + (WORLD_WIDTH + 400)) % (WORLD_WIDTH + 400) - 200;
    const cy = 120 + (i % 3) * 85;
    const cw = 180 + (i % 2) * 80;
    const ch = 26 + (i % 3) * 8;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, ch / 2);
    ctx.roundRect(cx + cw * 0.22, cy - ch * 0.65, cw * 0.52, ch, ch / 2);
    ctx.fill();
  }

  // Subtle distant mountain silhouette
  ctx.fillStyle = 'rgba(7, 16, 28, 0.42)';
  ctx.beginPath();
  ctx.moveTo(0, WATER_LEVEL);
  ctx.lineTo(0, 620);
  ctx.lineTo(210, 520);
  ctx.lineTo(440, 595);
  ctx.lineTo(720, 490);
  ctx.lineTo(960, 575);
  ctx.lineTo(1230, 505);
  ctx.lineTo(1480, 565);
  ctx.lineTo(WORLD_WIDTH, 535);
  ctx.lineTo(WORLD_WIDTH, WATER_LEVEL);
  ctx.closePath();
  ctx.fill();

  // Distant sleek city skyline
  ctx.fillStyle = 'rgba(9, 20, 34, 0.55)';
  for (const b of CITY_BUILDINGS) {
    ctx.fillRect(b.x, WATER_LEVEL - b.h, b.w, b.h);
    ctx.fillStyle =
      mapId === 'viaduct'
        ? 'rgba(251, 191, 36, 0.24)'
        : mapId === 'reactor'
        ? 'rgba(251, 113, 133, 0.24)'
        : mapId === 'sakura'
        ? 'rgba(244, 114, 182, 0.24)'
        : 'rgba(52, 211, 153, 0.22)';
    for (let wy = WATER_LEVEL - b.h + 12; wy < WATER_LEVEL - 18; wy += 16) {
      for (let wx = b.x + 8; wx < b.x + b.w - 8; wx += 12) {
        if (((wx + wy + b.lit) % 3) === 0) {
          ctx.fillRect(wx, wy, 4, 6);
        }
      }
    }
    ctx.fillStyle = 'rgba(9, 20, 34, 0.55)';
  }
}

export function drawWater(ctx: CanvasRenderingContext2D, mapId: MapId, time: number, waterLevel = WATER_LEVEL): void {
  const wg = ctx.createLinearGradient(0, waterLevel, 0, WORLD_HEIGHT);
  if (mapId === 'viaduct') {
    wg.addColorStop(0, 'rgba(217, 119, 6, 0.72)');
    wg.addColorStop(0.28, 'rgba(55, 29, 44, 0.92)');
    wg.addColorStop(1, 'rgba(18, 12, 22, 0.98)');
  } else if (mapId === 'reactor') {
    wg.addColorStop(0, 'rgba(251, 113, 133, 0.78)');
    wg.addColorStop(0.28, 'rgba(153, 27, 27, 0.92)');
    wg.addColorStop(1, 'rgba(28, 10, 14, 0.98)');
  } else if (mapId === 'sakura') {
    wg.addColorStop(0, 'rgba(244, 114, 182, 0.62)');
    wg.addColorStop(0.28, 'rgba(76, 29, 89, 0.9)');
    wg.addColorStop(1, 'rgba(18, 10, 28, 0.98)');
  } else {
    wg.addColorStop(0, 'rgba(16, 185, 129, 0.55)');
    wg.addColorStop(0.25, 'rgba(10, 48, 66, 0.9)');
    wg.addColorStop(1, 'rgba(5, 14, 24, 0.98)');
  }

  ctx.save();
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.moveTo(0, WORLD_HEIGHT);
  for (let x = 0; x <= WORLD_WIDTH; x += 24) {
    const wave = Math.sin(x * 0.018 + time * 2.4) * 5 + Math.cos(x * 0.041 - time * 1.7) * 2.5;
    ctx.lineTo(x, waterLevel + wave);
  }
  ctx.lineTo(WORLD_WIDTH, WORLD_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Crisp shimmering crest line
  ctx.strokeStyle =
    mapId === 'viaduct'
      ? 'rgba(254, 243, 199, 0.55)'
      : mapId === 'reactor'
      ? 'rgba(253, 186, 116, 0.65)'
      : mapId === 'sakura'
      ? 'rgba(251, 207, 232, 0.65)'
      : 'rgba(167, 243, 208, 0.6)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 0; x <= WORLD_WIDTH; x += 24) {
    const wave = Math.sin(x * 0.018 + time * 2.4) * 5 + Math.cos(x * 0.041 - time * 1.7) * 2.5;
    if (x === 0) ctx.moveTo(x, waterLevel + wave);
    else ctx.lineTo(x, waterLevel + wave);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawUnit(
  ctx: CanvasRenderingContext2D,
  unit: SimUnit,
  isActive: boolean,
  activeWeaponId: WeaponId,
  time: number
): void {
  if (!unit.alive) return;
  const { config } = unit;
  const pose: HeroinePose = unit.poseTimer > 0 ? unit.pose : 'idle';
  const isVictory = pose === 'victory';
  const isCrit = pose === 'crit';
  const isHit = pose === 'hit';

  const victoryHop = isVictory ? Math.abs(Math.sin(time * 9.5 + unit.x * 0.03)) * -9.5 : 0;
  const critHop = isCrit ? Math.abs(Math.sin(time * 12)) * -5 : 0;
  const hitRecoilX = isHit ? Math.sin(time * 42) * 3 : 0;
  const bob = unit.grounded ? Math.sin(time * 4.2 + unit.x * 0.05) * 1.2 : 0;
  const stride = unit.grounded
    ? isVictory
      ? Math.sin(time * 9.5) * 7
      : Math.sin(unit.walkCycle) * 5.5
    : 4;
  const outfit: OutfitId = config.outfit;
  const charMeta = CHARACTER_BY_ID[config.archetype];
  const irisColor = charMeta?.eyeColor || '#10b981';
  const isFlashing = unit.hitFlash > 0;
  const primary = isFlashing ? '#ffffff' : config.primaryColor;
  const accent = isFlashing ? '#fef08a' : config.accentColor;
  const hair = isFlashing ? '#ffffff' : config.hairColor;
  const skin = isFlashing ? '#ffffff' : config.skinTone;
  const outline = '#07101c';

  ctx.save();
  ctx.translate(unit.x + hitRecoilX, unit.y + bob + victoryHop + critHop);

  // Subtle ground contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 1 - victoryHop - critHop, Math.max(8, 14 + (victoryHop + critHop) * 0.35), 4.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Quantum teleport arrival/departure vertical beam
  if (unit.teleportFlash > 0) {
    const a = Math.min(1, unit.teleportFlash * 1.4);
    ctx.save();
    const beamGrad = ctx.createLinearGradient(0, -90, 0, 8);
    beamGrad.addColorStop(0, 'rgba(52, 211, 153, 0)');
    beamGrad.addColorStop(0.55, `rgba(52, 211, 153, ${0.48 * a})`);
    beamGrad.addColorStop(1, `rgba(34, 211, 238, ${0.75 * a})`);
    ctx.fillStyle = beamGrad;
    ctx.fillRect(-16 * a, -92, 32 * a, 98);
    ctx.restore();
  }

  // Victory / Crit celebratory aura ring
  if (isVictory || isCrit) {
    ctx.save();
    ctx.strokeStyle = isVictory ? '#fde047' : accent;
    ctx.globalAlpha = 0.6 + Math.sin(time * 14) * 0.25;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, -24, isVictory ? 31 + Math.sin(time * 8) * 3 : 27 + Math.sin(time * 10) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Active turn floating emerald chevron & glow ring
  if (isActive && !isVictory) {
    const pulse = Math.sin(time * 6) * 3.5;
    ctx.strokeStyle = unit.team === 0 ? 'rgba(52, 211, 153, 0.8)' : 'rgba(251, 113, 133, 0.8)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 1, 18, 5.8, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = unit.team === 0 ? '#34d399' : '#fb7185';
    ctx.beginPath();
    ctx.moveTo(0, -70 + pulse);
    ctx.lineTo(-7, -80 + pulse);
    ctx.lineTo(7, -80 + pulse);
    ctx.closePath();
    ctx.fill();
  }

  // Jetpack flames when flying
  if (unit.jetpackActive) {
    ctx.fillStyle = '#a78bfa';
    ctx.beginPath();
    ctx.moveTo(-10 * unit.facing, -15);
    ctx.lineTo(-18 * unit.facing, 6 + Math.random() * 10);
    ctx.lineTo(-5 * unit.facing, -10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(-9 * unit.facing, -15);
    ctx.lineTo(-13 * unit.facing, -1 + Math.random() * 6);
    ctx.lineTo(-6 * unit.facing, -11);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  const bodyTilt = isVictory
    ? Math.sin(time * 9.5) * 0.13
    : isCrit
    ? -0.09
    : isHit
    ? -0.22
    : 0;
  ctx.scale(unit.facing * 1.12, 1.12);
  ctx.rotate(bodyTilt);

  const hairSway = Math.sin(time * 5 + unit.walkCycle) * 2.4 + (isVictory ? Math.sin(time * 12) * 3.4 : 0);

  // 1) Back hair volume (lush layered anime silhouettes)
  ctx.fillStyle = hair;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.25;
  if (config.archetype === 'nova') {
    // High sweeping athletic ponytail with curved tip + ribbon tie
    ctx.beginPath();
    ctx.moveTo(-5.5, -39.5);
    ctx.bezierCurveTo(-18, -45 + hairSway * 0.4, -24, -28 + hairSway, -19.5, -14 + hairSway);
    ctx.quadraticCurveTo(-15.5, -20 + hairSway * 0.5, -14, -27 + hairSway * 0.4);
    ctx.quadraticCurveTo(-11, -33, -5, -34.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Hair ribbon & trailing end
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(-7, -38.2, 2.8, 3.6, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8, -36);
    ctx.lineTo(-13, -30 + hairSway * 0.4);
    ctx.stroke();
  } else if (config.archetype === 'sienna') {
    // Voluminous cascading wavy copper locks
    ctx.beginPath();
    ctx.moveTo(-6, -40);
    ctx.bezierCurveTo(-17, -35, -21, -24 + hairSway * 0.5, -16.5, -12 + hairSway * 0.7);
    ctx.quadraticCurveTo(-11, -15 + hairSway * 0.3, -9.5, -10.5 + hairSway * 0.5);
    ctx.quadraticCurveTo(-5, -15, -2, -23);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (config.archetype === 'zara') {
    // Sculpted glam voluminous curly crown/mane
    ctx.beginPath();
    ctx.arc(-8.5, -37.5, 7.6, 0, Math.PI * 2);
    ctx.arc(-13, -30 + hairSway * 0.3, 6.8, 0, Math.PI * 2);
    ctx.arc(-10.5, -21.5 + hairSway * 0.45, 6.1, 0, Math.PI * 2);
    ctx.arc(-6, -24, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (config.archetype === 'kestrel') {
    // Twin high space-buns + sleek trailing bangs
    ctx.beginPath();
    ctx.arc(-8.5, -42.5, 5.2, 0, Math.PI * 2);
    ctx.arc(3.5, -43.5, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6.5, -36);
    ctx.lineTo(-12.5, -20 + hairSway * 0.35);
    ctx.lineTo(-5.5, -23);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (config.archetype === 'freya') {
    // Braided Nordic crown + twin snowy braids
    ctx.beginPath();
    ctx.moveTo(-6.5, -38.5);
    ctx.quadraticCurveTo(-15.5, -28, -11.5, -13 + hairSway * 0.3);
    ctx.quadraticCurveTo(-7.5, -16, -4.5, -25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Lyra sleek angled cyber bob
    ctx.beginPath();
    ctx.moveTo(-7.5, -38.5);
    ctx.quadraticCurveTo(-14.5, -31, -11.5, -22 + hairSway * 0.25);
    ctx.lineTo(-4.2, -24.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 2) Outfit back silhouettes (flowing trench coat, billowing aurora cape, collar wings, stealth fins, seasonal mantles)
  if (outfit === 'cyber_trench') {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4.5, -23);
    ctx.lineTo(-18.5 - (isVictory ? 3.5 : 0), -2.5 + hairSway * 0.35);
    ctx.lineTo(-10, -4.5);
    ctx.lineTo(-4, -11.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-15.5, -4.5);
    ctx.lineTo(-6.2, -17.5);
    ctx.stroke();
  } else if (outfit === 'aurora' || outfit === 'celestial_seraph') {
    const capeGrad = ctx.createLinearGradient(-18, -28, -4, -3);
    capeGrad.addColorStop(0, primary);
    capeGrad.addColorStop(1, outfit === 'celestial_seraph' ? '#1e1b4b' : '#0f172a');
    ctx.fillStyle = capeGrad;
    ctx.strokeStyle = outfit === 'celestial_seraph' ? '#fde047' : accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5, -27);
    ctx.bezierCurveTo(-19, -23 + hairSway * 0.4, -23, -11 + hairSway * 0.5, -18.5, -3 + hairSway * 0.4);
    ctx.quadraticCurveTo(-10, -6.5, -3.5, -10.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (outfit === 'neon_kimono') {
    ctx.fillStyle = primary;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-5.5, -24);
    ctx.lineTo(-16, -12 + hairSway * 0.3);
    ctx.lineTo(-9, -8);
    ctx.lineTo(-4, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (outfit === 'solar_corsair') {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5, -26);
    ctx.lineTo(-16, -8 + hairSway * 0.3);
    ctx.lineTo(-6, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (outfit === 'valkyrie') {
    // Sleek small wing-tab stabilizer behind collar
    ctx.fillStyle = accent;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-5, -26.5);
    ctx.lineTo(-11.5, -28.5);
    ctx.lineTo(-9, -23.5);
    ctx.lineTo(-4.5, -23.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (outfit === 'obsidian') {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-4.5, -27.5);
    ctx.lineTo(-13, -24.5);
    ctx.lineTo(-9.5, -19.5);
    ctx.lineTo(-4, -21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (outfit === 'crimson_valkyrie') {
    const capeGrad = ctx.createLinearGradient(-19, -28, -4, -3);
    capeGrad.addColorStop(0, '#be123c');
    capeGrad.addColorStop(1, '#4c0519');
    ctx.fillStyle = capeGrad;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5, -27);
    ctx.bezierCurveTo(-18, -22 + hairSway * 0.4, -21, -11 + hairSway * 0.5, -15, -3 + hairSway * 0.35);
    ctx.lineTo(-4, -10.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (outfit === 'phantom_ace') {
    const stealthGrad = ctx.createLinearGradient(-18, -28, -4, -4);
    stealthGrad.addColorStop(0, '#1e1b4b');
    stealthGrad.addColorStop(1, '#090d1f');
    ctx.fillStyle = stealthGrad;
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5, -27);
    ctx.lineTo(-17, -14 + hairSway * 0.35);
    ctx.lineTo(-12, -5 + hairSway * 0.3);
    ctx.lineTo(-4, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Helper to draw sculpted leg + heeled knee-high tactical boot
  const drawLeg = (hipX: number, footX: number, isBack: boolean) => {
    const kneeX = (hipX + footX) * 0.5 + 1.4;
    const kneeY = -7.6;
    const bareThigh = outfit === 'aviator' || outfit === 'valkyrie';
    const legTone = bareThigh ? (isBack ? '#d29c7c' : skin) : outfit === 'obsidian' ? (isBack ? '#0a0f1d' : '#162033') : isBack ? '#111827' : '#1e293b';

    // Thigh segment
    ctx.strokeStyle = outline;
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hipX, -13.2);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();
    ctx.strokeStyle = legTone;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(hipX, -13.2);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();

    // Knee-high tactical boot
    const bootColor = isBack ? '#0f172a' : '#1e293b';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY);
    ctx.lineTo(footX, -1.6);
    ctx.stroke();
    ctx.strokeStyle = bootColor;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY);
    ctx.lineTo(footX, -1.6);
    ctx.stroke();

    // Sleek heeled toe & sole
    ctx.fillStyle = bootColor;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(footX - 2.3, -2.5);
    ctx.lineTo(footX + 5.2, -1.1);
    ctx.lineTo(footX + 4.4, 0.4);
    ctx.lineTo(footX - 2.4, 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Boot cuff accent band & specular gleam
    ctx.strokeStyle = isBack ? primary : accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(kneeX - 2.1, kneeY + 0.6);
    ctx.lineTo(kneeX + 2.3, kneeY + 0.6);
    ctx.stroke();
    if (!isBack) {
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(kneeX + 0.9, kneeY + 1.5);
      ctx.lineTo(footX + 0.9, -2.4);
      ctx.stroke();
    }
  };

  // Back leg then front leg for natural 3D depth
  drawLeg(-2.2, -stride * 0.85 - 1.2, true);
  drawLeg(2.2, stride * 0.85 + 1.2, false);

  // Subtle neck connecting shoulders to jaw
  ctx.fillStyle = skin;
  ctx.fillRect(-1.8, -29.2, 4, 4.2);

  // 3) Hourglass athletic torso & outfit layering
  const bodiceFill =
    outfit === 'obsidian'
      ? '#111827'
      : outfit === 'crimson_valkyrie'
      ? '#be123c'
      : outfit === 'phantom_ace'
      ? '#1e1b4b'
      : primary;
  ctx.fillStyle = bodiceFill;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(-6.2, -26.5);
  ctx.lineTo(6.4, -26.5);
  ctx.quadraticCurveTo(6.9, -22.2, 4.0, -18.5); // contoured upper torso
  ctx.quadraticCurveTo(6.6, -15.2, 6.8, -11.6); // flared hip / jacket hem
  ctx.lineTo(-6.5, -11.6);
  ctx.quadraticCurveTo(-6.2, -15.2, -3.7, -18.5);
  ctx.quadraticCurveTo(-6.4, -22.2, -6.2, -26.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle chest cel-shade highlight
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(2.1, -22.8, 2.5, 1.5, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Outfit-specific front trim details
  ctx.fillStyle = accent;
  if (outfit === 'valkyrie') {
    // High tailored collar & gold-trim belt + chest core badge
    ctx.fillRect(-5.8, -28.4, 5.2, 4.2);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-4.6, -17.8, 9.5, 2.6);
    ctx.fillStyle = accent;
    ctx.fillRect(-1.5, -17.9, 3.2, 2.8);
    ctx.fillRect(0.8, -23.5, 2.8, 4.2);
  } else if (outfit === 'aviator') {
    // Cropped vest lapels & waist harness
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-2.4, -25.8, 5.2, 7.2);
    ctx.fillStyle = accent;
    ctx.fillRect(-4.4, -26, 2.5, 12.6);
    ctx.fillRect(2.1, -26, 2.5, 12.6);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-5.6, -17.4, 11.4, 2.4);
  } else if (outfit === 'cyber_trench') {
    // High cyber collar, vertical glowing seam, belt buckle
    ctx.fillRect(-5.6, -26.6, 11.2, 3.0);
    ctx.fillRect(-1.1, -23.4, 2.2, 11.2);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-0.6, -21.2, 1.2, 3.2);
  } else if (outfit === 'aurora' || outfit === 'celestial_seraph') {
    // Diagonal draped sash with glowing crest
    ctx.beginPath();
    ctx.moveTo(-5.8, -25.2);
    ctx.lineTo(6.4, -14.2);
    ctx.lineTo(4.0, -11.9);
    ctx.lineTo(-6.4, -22.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = outfit === 'celestial_seraph' ? '#ffffff' : '#fef08a';
    ctx.beginPath();
    ctx.arc(0.4, -20.5, 2.0, 0, Math.PI * 2);
    ctx.fill();
  } else if (outfit === 'neon_kimono') {
    // Crossed kimono sash + bright obi belt
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-5.6, -18.2, 11.4, 3.4);
    ctx.fillStyle = accent;
    ctx.fillRect(-5.6, -17.2, 11.4, 1.4);
    ctx.fillRect(-2, -25.8, 3.5, 7.6);
  } else if (outfit === 'solar_corsair') {
    // Gilded admiral brass trim & epaulettes
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-6.8, -27.2, 4.2, 2.4);
    ctx.fillRect(2.8, -27.2, 4.2, 2.4);
    ctx.fillRect(-5.2, -17.5, 10.6, 2.2);
  } else if (outfit === 'crimson_valkyrie') {
    // Scarlet chest core & gilded rose-gold harness
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-5.8, -27.2, 11.6, 2.0);
    ctx.fillRect(-5.0, -17.6, 10.2, 2.2);
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(-1.8, -23.8, 3.6, 4.6);
  } else if (outfit === 'phantom_ace') {
    // Neon cyan stealth spine & high collar trim
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(-5.6, -27.0, 11.2, 2.4);
    ctx.fillRect(-1.3, -24.4, 2.6, 11.8);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-4.6, -18.0, 9.2, 1.8);
  } else {
    // Obsidian stealth armor plates + glowing chest spine
    ctx.fillRect(-4.6, -24.2, 9.2, 1.8);
    ctx.fillRect(-4.2, -20.8, 8.4, 1.8);
    ctx.fillStyle = primary;
    ctx.fillRect(-1.4, -25.5, 2.8, 8.2);
  }

  // Side belt pouch for tactical detail
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-6.8, -16.8, 3.0, 4.2);
  ctx.fillStyle = accent;
  ctx.fillRect(-6.4, -16.2, 2.2, 1.0);

  // 4) Stylized anime head with refined jawline
  ctx.fillStyle = skin;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-6.8, -35);
  ctx.bezierCurveTo(-7.2, -41.2, 6.8, -42.5, 7.6, -34.2);
  ctx.quadraticCurveTo(7.8, -29.2, 3.2, -26.2); // tapered cute chin
  ctx.quadraticCurveTo(-2.5, -26.6, -6.2, -30.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm cheek blush
  if (!isFlashing) {
    ctx.fillStyle = 'rgba(244, 114, 182, 0.30)';
    ctx.beginPath();
    ctx.ellipse(3.2, -30.8, 2.1, 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5) Expressive eyes with heroine-specific iris color, lash wings & eyebrows
  if (isVictory) {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(3.8, -33.2, 2.2, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    // Raised happy brow
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(1.8, -36.5);
    ctx.quadraticCurveTo(3.8, -37.8, 5.8, -36.5);
    ctx.stroke();
    // Joyful open smile
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(4.2, -29.5, 2.4, 0, Math.PI);
    ctx.fill();
  } else if (isCrit) {
    // Cheeky wink + winged lash
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(1.9, -33.6);
    ctx.lineTo(5.8, -34.2);
    ctx.stroke();
    // Confident smirk
    ctx.strokeStyle = '#9f1239';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(3.8, -29.8, 2.6, 0.05, Math.PI * 0.85);
    ctx.stroke();
  } else if (isHit) {
    // Wince eye + shocked mouth
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(1.8, -35.0);
    ctx.lineTo(5.0, -33.5);
    ctx.lineTo(1.8, -32.0);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(4.3, -29.4, 1.5, 1.9, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.blinkTimer > 0.14) {
    // Detailed sclera + colored iris + pupil + wing lash + white catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(3.9, -33.4, 2.1, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = irisColor;
    ctx.beginPath();
    ctx.ellipse(4.2, -33.3, 1.45, 2.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(4.3, -33.4, 0.78, 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Bright sparkle catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(3.7, -34.2, 0.72, 0, Math.PI * 2);
    ctx.fill();
    // Winged upper eyelash
    ctx.strokeStyle = '#07101c';
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(1.6, -34.8);
    ctx.quadraticCurveTo(4.0, -36.2, 6.2, -34.5);
    ctx.stroke();
    // Subtle eyebrow
    ctx.strokeStyle = hair;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(1.8, -36.9);
    ctx.lineTo(5.8, -36.4);
    ctx.stroke();
    // Soft glossy confident smile
    ctx.strokeStyle = '#9f3b4a';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(3.8, -29.8, 2.0, 0.18, Math.PI * 0.78);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(2.0, -33.5);
    ctx.lineTo(5.6, -33.5);
    ctx.stroke();
  }

  // 6) Layered front bangs + wispy side lock + glossy double sheen highlight
  ctx.fillStyle = hair;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, -36.2, 8.7, Math.PI * 0.88, Math.PI * 2.06);
  if (config.archetype === 'lyra') {
    ctx.lineTo(7.4, -29.0);
    ctx.lineTo(5.0, -34.6);
    ctx.lineTo(1.2, -33.6);
    ctx.lineTo(-1.2, -35.8);
    ctx.lineTo(-4.8, -24.5);
    ctx.lineTo(-9.2, -29.0);
  } else {
    ctx.lineTo(6.6, -34.6);
    ctx.lineTo(4.1, -36.4);
    ctx.lineTo(1.4, -33.8);
    ctx.lineTo(-1.8, -35.4);
    ctx.lineTo(-5.8, -27.2);
    ctx.lineTo(-8.8, -31.8);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bright curved glossy anime hair highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.40)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-0.2, -36.6, 6.2, Math.PI * 1.14, Math.PI * 1.72);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(-0.2, -36.6, 4.4, Math.PI * 1.24, Math.PI * 1.56);
  ctx.stroke();

  // Archetype & outfit headgear / accessories
  if (config.archetype === 'sienna' || outfit === 'aviator') {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1;
    ctx.fillRect(-5.8, -41.4, 12.2, 4.2);
    ctx.strokeRect(-5.8, -41.4, 12.2, 4.2);
    ctx.fillStyle = accent;
    ctx.fillRect(-5.5, -41.2, 11.6, 1.3);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(0.6, -40.2, 4.6, 2.8, 1);
    ctx.fill();
  } else if (config.archetype === 'lyra') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(1.3, -35.6, 6.4, 4.2);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(2.4, -34.6);
    ctx.lineTo(6.2, -34.6);
    ctx.stroke();
  } else if (config.archetype === 'zara') {
    // Golden glam hoop earring + subtle headband
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-2.6, -29.8, 2.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(-4.5, -41.2, 9.2, 1.8);
  } else if (config.archetype === 'kestrel') {
    // Recon optic visor & ribbon accents
    ctx.fillStyle = '#10b981';
    ctx.fillRect(1.5, -35.2, 6.2, 3.2);
    ctx.fillStyle = accent;
    ctx.fillRect(-6.8, -42.2, 3.2, 2.2);
  } else if (config.archetype === 'freya') {
    // Valkyrie silver-teal tiara crown
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, -39.5);
    ctx.lineTo(0, -43.5);
    ctx.lineTo(5, -39.5);
    ctx.stroke();
  } else {
    // Nova tactical earpiece comm-dot
    ctx.fillStyle = accent;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(-2.8, -32.2, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 7) Celebratory raised arm pose for Crit or Victory!
  if (isVictory || isCrit) {
    const wave = isVictory ? Math.sin(time * 13) * 4.5 : 0;
    // Upper sleeve + forearm connected cleanly at shoulder
    ctx.strokeStyle = outline;
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(3.6, -23.8);
    ctx.lineTo(8.5, -28.8);
    ctx.lineTo(11.6 + wave * 0.4, -36.5 + wave * 0.3);
    ctx.stroke();

    ctx.strokeStyle = outfit === 'obsidian' ? '#1e293b' : primary;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(3.6, -23.8);
    ctx.lineTo(8.5, -28.8);
    ctx.stroke();
    ctx.strokeStyle = skin;
    ctx.lineWidth = 3.1;
    ctx.beginPath();
    ctx.moveTo(8.5, -28.8);
    ctx.lineTo(11.6 + wave * 0.4, -36.5 + wave * 0.3);
    ctx.stroke();

    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(11.9 + wave * 0.4, -37.2 + wave * 0.3, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Floating animated star / crown above heroine
    if (isVictory) {
      ctx.save();
      ctx.translate(0, -50 + Math.sin(time * 10) * 2.5);
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-7, 3);
      ctx.lineTo(-8, -4);
      ctx.lineTo(-3, 0);
      ctx.lineTo(0, -6);
      ctx.lineTo(3, 0);
      ctx.lineTo(8, -4);
      ctx.lineTo(7, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(15, -43 + Math.sin(time * 14) * 2);
      ctx.rotate(time * 3);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(1.6, -1.6);
      ctx.lineTo(5, 0);
      ctx.lineTo(1.6, 1.6);
      ctx.lineTo(0, 5);
      ctx.lineTo(-1.6, 1.6);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-1.6, -1.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore(); // undo facing flip & tilt

  // 8) Aiming weapon with gloved gripping hand (holstered cleanly during victory/crit poses)
  if (!isVictory && !isCrit) {
    const drawAngle = isActive ? unit.aimAngle : unit.facing === 1 ? 0.14 : Math.PI - 0.14;
    const kick = unit.recoil * 6;
    ctx.save();
    ctx.translate(0, -25.5);
    ctx.rotate(drawAngle);
    ctx.translate(-kick, 0);

    // Subtle sleeve & hand holding grip
    ctx.fillStyle = skin;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(3, 2.8, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isActive && activeWeaponId === 'sniper') {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = outline;
      ctx.fillRect(-3, -2.8, 30, 5.6);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(14, -1.2, 16, 2.4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(4, -5.6, 9, 2.8);
    } else if (isActive && activeWeaponId === 'grenade') {
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(13, 0, 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.arc(11.3, -2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (isActive && activeWeaponId === 'diva_bomb') {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(14, 0, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(13, -11.5, 2, 6.5);
      ctx.fillRect(11, -9.5, 6, 2);
    } else if (isActive && activeWeaponId === 'jetpack') {
      ctx.fillStyle = '#a78bfa';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1;
      ctx.fillRect(4, -3.2, 11, 6.4);
      ctx.strokeRect(4, -3.2, 11, 6.4);
    } else if (isActive && activeWeaponId === 'ninja_rope') {
      // Compact emerald-lime grapple launcher
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.2;
      ctx.fillRect(0, -3.5, 16, 7);
      ctx.strokeRect(0, -3.5, 16, 7);
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.moveTo(19, 0);
      ctx.lineTo(14, -4.5);
      ctx.lineTo(14, 4.5);
      ctx.closePath();
      ctx.fill();
    } else if (isActive && activeWeaponId === 'blowtorch') {
      // Plasma blowtorch nozzle + active cutting flame cone
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.2;
      ctx.fillRect(-2, -3.5, 22, 7);
      ctx.strokeRect(-2, -3.5, 22, 7);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(16, -2.5, 5, 5);
      if (unit.torchActive) {
        const flicker = 14 + Math.random() * 10;
        const fg = ctx.createLinearGradient(20, 0, 20 + flicker, 0);
        fg.addColorStop(0, '#ffffff');
        fg.addColorStop(0.45, '#fb923c');
        fg.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(20, -4);
        ctx.lineTo(22 + flicker, 0);
        ctx.lineTo(20, 4);
        ctx.closePath();
        ctx.fill();
      }
    } else if (isActive && activeWeaponId === 'homing_missile') {
      // Twin-finned rose homing launcher
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.3;
      ctx.fillRect(-7, -4.5, 27, 9);
      ctx.strokeRect(-7, -4.5, 27, 9);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(13, -4.5, 7, 9);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(3, -6.8, 7, 2.6);
    } else {
      // Sleek tactical Emerald Bazooka
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.3;
      ctx.fillRect(-7, -4.4, 28, 8.8);
      ctx.strokeRect(-7, -4.4, 28, 8.8);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-6, -3.8, 26, 2.0);
      ctx.fillStyle = unit.team === 0 ? accent : '#fb7185';
      ctx.fillRect(15, -4.4, 5.5, 8.8);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(3, -6.9, 6.8, 2.8);
    }
    ctx.restore();
  }

  // Energy shield barrier dome rendered cleanly over heroine
  if (unit.shieldHp > 0 && unit.id !== 'preview') {
    const shPct = Math.max(0.15, Math.min(1, unit.shieldHp / Math.max(1, unit.maxShieldHp)));
    const pulse = 0.72 + Math.sin(time * 5.2 + unit.x * 0.04) * 0.16;
    ctx.save();
    const domeGrad = ctx.createRadialGradient(0, -23, 8, 0, -23, 30);
    domeGrad.addColorStop(0, 'rgba(34, 211, 238, 0.03)');
    domeGrad.addColorStop(0.75, `rgba(34, 211, 238, ${0.14 * shPct})`);
    domeGrad.addColorStop(1, `rgba(52, 211, 153, ${0.34 * shPct})`);
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, -23, 29, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(103, 232, 249, ${pulse * shPct})`;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(0, -23, 29, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Name tag & compact crisp HP + Shield bars (hidden in Armory live pedestal preview)
  if (unit.id !== 'preview') {
    const barW = 40;
    const hpPct = Math.max(0, Math.min(1, unit.hp / unit.maxHp));
    ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';

    const nameY = unit.shieldHp > 0 ? -73 : -67;
    ctx.fillStyle = 'rgba(7, 16, 28, 0.80)';
    ctx.beginPath();
    ctx.roundRect(-24, nameY, 48, 13, 4);
    ctx.fill();
    ctx.fillStyle = unit.team === 0 ? '#a7f3d0' : '#fecdd3';
    ctx.fillText(config.name.slice(0, 10), 0, nameY + 10);

    if (unit.shieldHp > 0) {
      const shPct = Math.max(0, Math.min(1, unit.shieldHp / Math.max(1, unit.maxShieldHp)));
      ctx.fillStyle = 'rgba(7, 16, 28, 0.9)';
      ctx.fillRect(-barW / 2 - 1, -58, barW + 2, 4.5);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(-barW / 2, -57, barW * shPct, 2.8);
    }

    ctx.fillStyle = 'rgba(7, 16, 28, 0.9)';
    ctx.fillRect(-barW / 2 - 1, -52, barW + 2, 5.5);
    ctx.fillStyle = hpPct > 0.5 ? (unit.team === 0 ? '#10b981' : '#f43f5e') : hpPct > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(-barW / 2, -51, barW * hpPct, 3.5);
  }

  // Comic voice speech bubble floating above unit
  if (unit.speechText && unit.speechTimer > 0) {
    const alpha = Math.min(1, unit.speechTimer * 2.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
    const textW = Math.min(200, ctx.measureText(unit.speechText).width + 20);
    const bx = Math.max(-WORLD_WIDTH / 2, -textW / 2);
    const by = unit.id === 'preview' ? -86 : -104;
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = isVictory ? '#fde047' : unit.team === 0 ? accent : '#f43f5e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, textW, 25, 10);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-5, by + 24);
    ctx.lineTo(0, by + 31);
    ctx.lineTo(5, by + 24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.fillText(unit.speechText, 0, by + 16.5);
    ctx.restore();
  }

  ctx.restore();
}

export function drawAimPreview(
  ctx: CanvasRenderingContext2D,
  unit: SimUnit,
  weaponId: WeaponId,
  power: number,
  wind: number,
  dragTarget: { x: number; y: number } | null
): void {
  const def = WEAPON_MAP[weaponId];
  if (!def) return;

  if (def.requiresTarget) {
    if (dragTarget) {
      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(dragTarget.x, 0);
      ctx.lineTo(dragTarget.x, dragTarget.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(dragTarget.x, dragTarget.y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.2)';
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  if (weaponId === 'jetpack' || weaponId === 'blowtorch') return;

  if (weaponId === 'ninja_rope') {
    const reach = 420;
    ctx.save();
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.72)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(unit.x, unit.y - 25.5);
    ctx.lineTo(unit.x + Math.cos(unit.aimAngle) * reach, unit.y - 25.5 + Math.sin(unit.aimAngle) * reach);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const startX = unit.x + Math.cos(unit.aimAngle) * 20;
  const startY = unit.y - 25.5 + Math.sin(unit.aimAngle) * 20;
  const speed = def.speed * (0.28 + 0.72 * power);
  let vx = Math.cos(unit.aimAngle) * speed;
  let vy = Math.sin(unit.aimAngle) * speed;
  let px = startX;
  let py = startY;
  const dt = 0.04;
  const dots = def.id === 'sniper' ? 14 : 11;

  ctx.save();
  for (let i = 1; i <= dots; i++) {
    vx += wind * def.windFactor * dt;
    vy += 520 * def.gravityFactor * dt;
    px += vx * dt;
    py += vy * dt;
    const alpha = Math.max(0.15, 0.88 - (i / dots) * 0.72);
    ctx.fillStyle = def.accent;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.2, 4.8 - i * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawPreviousShotMemory(
  ctx: CanvasRenderingContext2D,
  unit: SimUnit,
  lastShot: LastShotMarker | null
): void {
  if (!lastShot) return;
  const def = WEAPON_MAP[lastShot.weaponId];
  if (!def || def.speed <= 0) return;
  const startX = unit.x + Math.cos(lastShot.aimAngle) * 20;
  const startY = unit.y - 25.5 + Math.sin(lastShot.aimAngle) * 20;
  const length = 36 + lastShot.power * 74;
  const ex = startX + Math.cos(lastShot.aimAngle) * length;
  const ey = startY + Math.sin(lastShot.aimAngle) * length;

  ctx.save();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.beginPath();
  ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawNinjaRope(ctx: CanvasRenderingContext2D, unit: SimUnit): void {
  const anchor = unit.ropeAnchor;
  if (!anchor || !unit.alive) return;
  ctx.save();
  ctx.strokeStyle = '#a3e635';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(unit.x, unit.y - 25.5);
  ctx.lineTo(anchor.x, anchor.y);
  ctx.stroke();
  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#07101c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(anchor.x, anchor.y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawSupplyCrates(ctx: CanvasRenderingContext2D, crates: SupplyCrate[], time: number): void {
  for (const c of crates) {
    ctx.save();
    ctx.translate(c.x, c.y + (c.grounded ? Math.sin(time * 3 + c.bobOffset) * 1.5 : 0));

    // Parachute canopy while falling
    if (c.parachute && !c.grounded) {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.75)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(-16, -28);
      ctx.moveTo(10, -10);
      ctx.lineTo(16, -28);
      ctx.moveTo(0, -10);
      ctx.lineTo(0, -30);
      ctx.stroke();

      ctx.fillStyle = c.kind === 'medkit' ? '#34d399' : c.kind === 'tactical' ? '#22d3ee' : '#fbbf24';
      ctx.strokeStyle = '#07101c';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -28, 17, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Crate body
    const fill = c.kind === 'medkit' ? '#064e3b' : c.kind === 'tactical' ? '#164e63' : '#451a03';
    const trim = c.kind === 'medkit' ? '#34d399' : c.kind === 'tactical' ? '#22d3ee' : '#fbbf24';
    ctx.fillStyle = fill;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-12, -14, 24, 22, 4);
    ctx.fill();
    ctx.stroke();

    // Symbol icon on crate front
    ctx.fillStyle = trim;
    if (c.kind === 'medkit') {
      ctx.fillRect(-2, -9, 4, 12);
      ctx.fillRect(-6, -5, 12, 4);
    } else if (c.kind === 'tactical') {
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(6, -3);
      ctx.lineTo(0, 4);
      ctx.lineTo(-6, -3);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(-5, -8, 3, 10);
      ctx.fillRect(2, -8, 3, 10);
    }
    ctx.restore();
  }
}

export function drawWeatherEffects(
  ctx: CanvasRenderingContext2D,
  wind: number,
  time: number,
  weather: WeatherHazardId,
  suddenDeath: boolean,
  lightningBolts: LightningBolt[],
  focusPoint: { x: number; y: number } | null
): void {
  const effectiveWeather: WeatherHazardId =
    suddenDeath && weather === 'clear' ? 'ion_storm' : weather;

  // 1. Atmospheric haze veil that genuinely obscures distant terrain visibility
  if (effectiveWeather !== 'clear') {
    const def = WEATHER_HAZARDS[effectiveWeather];
    const veilAlpha = def.visibilityOpacity;
    const hazeColor =
      effectiveWeather === 'sandstorm'
        ? (a: number) => `rgba(146, 94, 34, ${a})`
        : effectiveWeather === 'acid_rain'
        ? (a: number) => `rgba(16, 48, 22, ${a})`
        : (a: number) => `rgba(12, 24, 48, ${a})`;

    ctx.save();
    if (focusPoint) {
      const vg = ctx.createRadialGradient(
        focusPoint.x,
        focusPoint.y,
        95,
        focusPoint.x,
        focusPoint.y,
        390
      );
      vg.addColorStop(0, hazeColor(0.05));
      vg.addColorStop(0.55, hazeColor(veilAlpha * 0.62));
      vg.addColorStop(1, hazeColor(veilAlpha));
      ctx.fillStyle = vg;
    } else {
      ctx.fillStyle = hazeColor(veilAlpha);
    }
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // 2. Drifting volumetric dust / toxic mist banks sweeping across terrain contours
    const bankCount = effectiveWeather === 'sandstorm' ? 9 : 7;
    const bankSpeed = 65 + Math.abs(wind) * 1.45;
    const dir = wind >= 0 ? 1 : -1;
    for (let i = 0; i < bankCount; i++) {
      const span = WORLD_WIDTH + 640;
      const rawX = (i * 270 + time * bankSpeed * dir * (0.7 + (i % 3) * 0.22)) % span;
      const bx = (rawX < 0 ? rawX + span : rawX) - 320;
      const by = 260 + ((i * 89) % 490) + Math.sin(time * 0.9 + i) * 16;
      const rw = 260 + (i % 3) * 85;
      const rh = 68 + (i % 4) * 24;

      const bg = ctx.createRadialGradient(bx, by, rw * 0.12, bx, by, rw);
      if (effectiveWeather === 'sandstorm') {
        bg.addColorStop(0, 'rgba(217, 155, 67, 0.34)');
        bg.addColorStop(0.6, 'rgba(180, 118, 42, 0.18)');
        bg.addColorStop(1, 'rgba(180, 118, 42, 0)');
      } else if (effectiveWeather === 'acid_rain') {
        bg.addColorStop(0, 'rgba(132, 204, 22, 0.22)');
        bg.addColorStop(0.6, 'rgba(34, 96, 44, 0.14)');
        bg.addColorStop(1, 'rgba(16, 48, 22, 0)');
      } else {
        bg.addColorStop(0, 'rgba(56, 189, 248, 0.2)');
        bg.addColorStop(0.6, 'rgba(30, 58, 96, 0.14)');
        bg.addColorStop(1, 'rgba(12, 24, 48, 0)');
      }
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(bx, by, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Precipitation / Sand Streaks (batched single path for smooth 60 FPS)
  if (effectiveWeather === 'sandstorm') {
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 156, 0.34)';
    ctx.lineWidth = 1.6;
    const vx = (wind >= 0 ? 1 : -1) * (240 + Math.abs(wind) * 3.1);
    const dx = (wind >= 0 ? 1 : -1) * (28 + Math.abs(wind) * 0.22);
    ctx.beginPath();
    for (let i = 0; i < 68; i++) {
      const span = WORLD_WIDTH + 240;
      const rxRaw = (i * 173 + time * vx) % span;
      const rx = (rxRaw < 0 ? rxRaw + span : rxRaw) - 120;
      const ry = (i * 97 + time * 110) % WORLD_HEIGHT;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + dx, ry + 5);
    }
    ctx.stroke();

    // Sweeping grit particles
    ctx.fillStyle = 'rgba(251, 191, 36, 0.42)';
    for (let i = 0; i < 36; i++) {
      const span = WORLD_WIDTH + 160;
      const gxRaw = (i * 211 + time * (vx * 1.15)) % span;
      const gx = (gxRaw < 0 ? gxRaw + span : gxRaw) - 80;
      const gy = (i * 149 + time * 85 + Math.sin(time * 3 + i) * 18) % WORLD_HEIGHT;
      ctx.fillRect(gx, gy, 3, 2);
    }
    ctx.restore();
  } else if (effectiveWeather === 'acid_rain') {
    ctx.save();
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.38)';
    ctx.lineWidth = 1.5;
    const tilt = wind * 0.22;
    ctx.beginPath();
    for (let i = 0; i < 66; i++) {
      const span = WORLD_WIDTH + 220;
      const rxRaw = (i * 181 + time * (wind * 2.8)) % span;
      const rx = (rxRaw < 0 ? rxRaw + span : rxRaw) - 110;
      const ry = (i * 127 + time * 720) % WORLD_HEIGHT;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + tilt, ry + 20);
    }
    ctx.stroke();

    // Glowing toxic mist droplets near lower horizon
    ctx.fillStyle = 'rgba(190, 242, 100, 0.42)';
    for (let i = 0; i < 24; i++) {
      const sx = (i * 197 + Math.sin(time * 2 + i) * 30) % WORLD_WIDTH;
      const sy = 520 + ((i * 73 + time * 35) % 300);
      ctx.fillRect(sx, sy, 2.5, 2.5);
    }
    ctx.restore();
  } else if (effectiveWeather === 'ion_storm' || Math.abs(wind) > 75) {
    const count = effectiveWeather === 'ion_storm' ? 60 : 24;
    ctx.save();
    ctx.strokeStyle =
      effectiveWeather === 'ion_storm'
        ? 'rgba(125, 211, 252, 0.34)'
        : 'rgba(203, 213, 225, 0.16)';
    ctx.lineWidth = 1.4;
    const tilt = wind * 0.2;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const span = WORLD_WIDTH + 200;
      const rxRaw = (i * 197 + time * (300 + wind * 2.6)) % span;
      const rx = (rxRaw < 0 ? rxRaw + span : rxRaw) - 100;
      const ry = (i * 131 + time * 660) % WORLD_HEIGHT;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + tilt, ry + 18);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Sudden Death / Ion Storm lightning strikes
  for (const bolt of lightningBolts) {
    const alpha = Math.max(0, bolt.life / bolt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 6;
    ctx.beginPath();
    bolt.points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  }
}

export function drawProjectile(ctx: CanvasRenderingContext2D, p: SimProjectile): void {
  const def = WEAPON_MAP[p.weaponId];
  const color = def?.accent || '#34d399';

  // Smoke/energy ribbon trail
  if (p.trail.length > 1) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    for (let i = 1; i < p.trail.length; i++) {
      ctx.globalAlpha = (i / p.trail.length) * 0.55;
      ctx.lineWidth = (i / p.trail.length) * (p.weaponId === 'sniper' ? 4 : 6);
      ctx.beginPath();
      ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
      ctx.lineTo(p.trail[i].x, p.trail[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  const angle = Math.atan2(p.vy, p.vx);
  ctx.rotate(angle);

  if (p.isMultiClusterCarrier) {
    // High-altitude Multi-Cluster Orbital Carrier Warhead
    ctx.fillStyle = '#fb7185';
    ctx.strokeStyle = '#07101c';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-7, -6.5);
    ctx.lineTo(-12, -9);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, 9);
    ctx.lineTo(-7, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(3, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.weaponId === 'diva_bomb') {
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(-2, -3, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.weaponId === 'grenade' || p.isClusterChild) {
    ctx.fillStyle = color;
    ctx.strokeStyle = '#07101c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, p.isClusterChild ? 5.2 : 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (p.weaponId === 'sniper') {
    ctx.fillStyle = '#a5f3fc';
    ctx.fillRect(-14, -2.5, 28, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-8, -1.2, 18, 2.4);
  } else {
    // Sleek missile silhouette
    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = '#07101c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -4.5);
    ctx.lineTo(-9, -6.5);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-9, 6.5);
    ctx.lineTo(-6, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(0, -3, 5, 6);
  }

  ctx.restore();

  // Fuse countdown ring for timed ordnance
  if (p.fuse !== null) {
    ctx.save();
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = p.fuse < 1 ? '#fb7185' : '#fef08a';
    ctx.fillText(Math.ceil(p.fuse).toString(), p.x, p.y - 16);
    ctx.restore();
  }
}

export function drawParticlesAndNumbers(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  numbers: FloatingNumber[]
): void {
  for (const pt of particles) {
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    if (pt.kind === 'ring') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.5, pt.size * 0.14 * a);
      const r = pt.size * (1.2 - a * 0.85);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(2, r), 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.kind === 'spark' || pt.kind === 'star') {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.restore();
  }

  for (const n of numbers) {
    const a = Math.max(0, Math.min(1, (n.life / n.maxLife) * 1.4));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = n.big
      ? '800 22px "Outfit", sans-serif'
      : '700 16px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(7, 16, 28, 0.9)';
    ctx.lineWidth = 4;
    ctx.strokeText(n.text, n.x, n.y);
    ctx.fillStyle = n.color;
    ctx.fillText(n.text, n.x, n.y);
    ctx.restore();
  }
}

export function drawTacticalPreview(
  ctx: CanvasRenderingContext2D,
  itemId: TacticalItemId,
  cursor: { x: number; y: number } | null,
  validTeleport: boolean,
  time: number
): void {
  if (!cursor) return;
  ctx.save();
  if (itemId === 'teleport_beacon') {
    const color = validTeleport ? '#34d399' : '#fb7185';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y - 16, 20 + Math.sin(time * 7) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = validTeleport ? 'rgba(52, 211, 153, 0.18)' : 'rgba(251, 113, 133, 0.22)';
    ctx.fill();
    // Vertical quantum beacon guide
    ctx.strokeStyle = validTeleport ? 'rgba(52, 211, 153, 0.45)' : 'rgba(251, 113, 133, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cursor.x, cursor.y - 68);
    ctx.lineTo(cursor.x, cursor.y + 4);
    ctx.stroke();
  } else if (itemId === 'multi_cluster_airstrike') {
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 6]);
    for (let i = -1; i <= 1; i++) {
      const cx = cursor.x + i * 95;
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, cursor.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.ellipse(cursor.x, cursor.y, 128, 34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(251, 113, 133, 0.18)';
    ctx.fill();
  }
  ctx.restore();
}
