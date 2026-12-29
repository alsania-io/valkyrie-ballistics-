import { MAP_BY_ID, WATER_LEVEL, WEAPON_MAP, WORLD_HEIGHT, WORLD_WIDTH } from '../shared/catalog';
import type { HeroinePose, MapId, OutfitId, SquadMemberConfig, WeaponId } from '../shared/types';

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
  facing: 1 | -1;
  aimAngle: number; // radians in world space (-PI..PI)
  grounded: boolean;
  alive: boolean;
  walkCycle: number;
  hitFlash: number;
  recoil: number;
  blinkTimer: number;
  damageDealt: number;
  speechText: string | null;
  speechTimer: number;
  jetpackActive: boolean;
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

  // Soft glowing aurora ribbons for skyport & citadel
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
  ctx.fillStyle = mapId === 'viaduct' ? 'rgba(255, 214, 170, 0.11)' : 'rgba(226, 244, 252, 0.08)';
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
    ctx.fillStyle = mapId === 'viaduct' ? 'rgba(251, 191, 36, 0.24)' : 'rgba(52, 211, 153, 0.22)';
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

export function drawWater(ctx: CanvasRenderingContext2D, mapId: MapId, time: number): void {
  const wg = ctx.createLinearGradient(0, WATER_LEVEL, 0, WORLD_HEIGHT);
  if (mapId === 'viaduct') {
    wg.addColorStop(0, 'rgba(217, 119, 6, 0.72)');
    wg.addColorStop(0.28, 'rgba(55, 29, 44, 0.92)');
    wg.addColorStop(1, 'rgba(18, 12, 22, 0.98)');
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
    ctx.lineTo(x, WATER_LEVEL + wave);
  }
  ctx.lineTo(WORLD_WIDTH, WORLD_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Crisp shimmering crest line
  ctx.strokeStyle = mapId === 'viaduct' ? 'rgba(254, 243, 199, 0.55)' : 'rgba(167, 243, 208, 0.6)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 0; x <= WORLD_WIDTH; x += 24) {
    const wave = Math.sin(x * 0.018 + time * 2.4) * 5 + Math.cos(x * 0.041 - time * 1.7) * 2.5;
    if (x === 0) ctx.moveTo(x, WATER_LEVEL + wave);
    else ctx.lineTo(x, WATER_LEVEL + wave);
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
  const primary = unit.hitFlash > 0 ? '#ffffff' : config.primaryColor;
  const accent = unit.hitFlash > 0 ? '#fef08a' : config.accentColor;

  ctx.save();
  ctx.translate(unit.x + hitRecoilX, unit.y + bob + victoryHop + critHop);

  // Subtle ground contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 1 - victoryHop - critHop, Math.max(8, 13 + (victoryHop + critHop) * 0.35), 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Victory / Crit celebratory golden-accent aura ring
  if (isVictory || isCrit) {
    ctx.save();
    ctx.strokeStyle = isVictory ? '#fde047' : accent;
    ctx.globalAlpha = 0.55 + Math.sin(time * 14) * 0.25;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -21, isVictory ? 28 + Math.sin(time * 8) * 3 : 24 + Math.sin(time * 10) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Active turn floating emerald chevron & glow ring
  if (isActive && !isVictory) {
    const pulse = Math.sin(time * 6) * 3.5;
    ctx.strokeStyle = unit.team === 0 ? 'rgba(52, 211, 153, 0.75)' : 'rgba(251, 113, 133, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 1, 17, 5.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = unit.team === 0 ? '#34d399' : '#fb7185';
    ctx.beginPath();
    ctx.moveTo(0, -64 + pulse);
    ctx.lineTo(-7, -74 + pulse);
    ctx.lineTo(7, -74 + pulse);
    ctx.closePath();
    ctx.fill();
  }

  // Jetpack flames when flying
  if (unit.jetpackActive) {
    ctx.fillStyle = '#a78bfa';
    ctx.beginPath();
    ctx.moveTo(-10 * unit.facing, -12);
    ctx.lineTo(-16 * unit.facing, 4 + Math.random() * 10);
    ctx.lineTo(-5 * unit.facing, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(-9 * unit.facing, -12);
    ctx.lineTo(-12 * unit.facing, -1 + Math.random() * 6);
    ctx.lineTo(-6 * unit.facing, -10);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  const bodyTilt = isVictory
    ? Math.sin(time * 9.5) * 0.14
    : isCrit
    ? -0.1
    : isHit
    ? -0.22
    : 0;
  ctx.scale(unit.facing, 1);
  ctx.rotate(bodyTilt);

  // Back hair silhouette based on archetype (richer & visibly tinted by hairColor)
  ctx.fillStyle = unit.hitFlash > 0 ? '#ffffff' : config.hairColor;
  const hairSway = Math.sin(time * 5 + unit.walkCycle) * 2.2 + (isVictory ? Math.sin(time * 12) * 3 : 0);
  if (config.archetype === 'nova') {
    ctx.beginPath();
    ctx.moveTo(-5, -38);
    ctx.quadraticCurveTo(-19, -43 + hairSway, -20, -19 + hairSway);
    ctx.quadraticCurveTo(-12, -23, -6, -30);
    ctx.closePath();
    ctx.fill();
    // Hair tie matched to accent color
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(-7, -37, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (config.archetype === 'sienna') {
    ctx.beginPath();
    ctx.moveTo(-7, -39);
    ctx.quadraticCurveTo(-19, -29 + hairSway * 0.5, -16, -15 + hairSway * 0.6);
    ctx.quadraticCurveTo(-8, -17, -1, -22);
    ctx.closePath();
    ctx.fill();
  } else if (config.archetype === 'zara') {
    ctx.beginPath();
    ctx.arc(-8.5, -36, 7.6, 0, Math.PI * 2);
    ctx.arc(-12, -28 + hairSway * 0.3, 7, 0, Math.PI * 2);
    ctx.arc(-9.5, -21 + hairSway * 0.4, 5.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Lyra bob back edge
    ctx.beginPath();
    ctx.moveTo(-7, -38);
    ctx.quadraticCurveTo(-13, -30, -11, -24);
    ctx.lineTo(-4, -24);
    ctx.closePath();
    ctx.fill();
  }

  // Stylized outfit back pieces (trench coat / aurora cape / stealth fins)
  if (outfit === 'cyber_trench') {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-5, -22);
    ctx.lineTo(-17 - (isVictory ? 3 : 0), -2 + hairSway * 0.3);
    ctx.lineTo(-9, -4);
    ctx.lineTo(-4, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(-6, -16);
    ctx.stroke();
  } else if (outfit === 'aurora') {
    ctx.fillStyle = primary;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5, -26);
    ctx.quadraticCurveTo(-20, -18 + hairSway * 0.5, -17, -4 + hairSway * 0.4);
    ctx.lineTo(-4, -9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (outfit === 'obsidian') {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-5, -26);
    ctx.lineTo(-12, -23);
    ctx.lineTo(-9, -18);
    ctx.lineTo(-4, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Legs & sleek tactical boots
  ctx.lineCap = 'round';
  ctx.lineWidth = 4.6;
  ctx.strokeStyle = outfit === 'obsidian' ? '#0f172a' : '#182230';
  ctx.beginPath();
  ctx.moveTo(-2, -13);
  ctx.lineTo(-stride, -2);
  ctx.moveTo(3, -13);
  ctx.lineTo(stride, -2);
  ctx.stroke();

  // Boot trim
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = accent;
  ctx.beginPath();
  ctx.moveTo(-stride - 1, -2);
  ctx.lineTo(-stride + 4.5, -2);
  ctx.moveTo(stride - 1, -2);
  ctx.lineTo(stride + 4.5, -2);
  ctx.stroke();

  // Fitted torso silhouette
  ctx.fillStyle = outfit === 'obsidian' ? '#111827' : primary;
  ctx.strokeStyle = '#07101c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6.5, -26.5);
  ctx.lineTo(7, -26.5);
  ctx.lineTo(4.8, -17.5);
  ctx.lineTo(6.6, -12);
  ctx.lineTo(-6.4, -12);
  ctx.lineTo(-4.4, -17.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Outfit-specific front trim details
  ctx.fillStyle = accent;
  if (outfit === 'valkyrie') {
    ctx.fillRect(-6, -28.5, 5.2, 5.2);
    ctx.fillRect(-6, -14.2, 12, 2.6);
    ctx.fillRect(0.5, -23, 3.2, 4.2);
  } else if (outfit === 'aviator') {
    ctx.fillRect(-4.2, -26, 2.8, 13.5);
    ctx.fillRect(-6, -17.5, 12, 2.4);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-5.5, -26.5, 11, 2.2);
  } else if (outfit === 'cyber_trench') {
    ctx.fillRect(-5.5, -26, 11, 3.2);
    ctx.fillRect(-1.2, -23, 2.4, 10.5);
  } else if (outfit === 'aurora') {
    ctx.beginPath();
    ctx.moveTo(-6, -25);
    ctx.lineTo(6.5, -14);
    ctx.lineTo(4, -12);
    ctx.lineTo(-6.5, -22);
    ctx.closePath();
    ctx.fill();
  } else {
    // obsidian geometric chest armor ribs
    ctx.fillRect(-4.5, -24, 9, 2);
    ctx.fillRect(-4.5, -20.5, 9, 2);
    ctx.fillStyle = primary;
    ctx.fillRect(-1.8, -25.5, 3.6, 8);
  }

  // Head
  ctx.fillStyle = unit.hitFlash > 0 ? '#ffffff' : config.skinTone;
  ctx.strokeStyle = '#07101c';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0.5, -33.5, 8.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Expressive face reacting to pose
  if (isVictory) {
    // Sparkling happy arcs + wide triumphant smile
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(4.2, -33.2, 2.1, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(4.0, -29.8, 2.6, 0, Math.PI);
    ctx.fill();
  } else if (isCrit) {
    // Confident cheeky wink + grin
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(2.3, -33.6);
    ctx.lineTo(5.8, -34.2);
    ctx.stroke();
    ctx.strokeStyle = '#9f1239';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(3.8, -30.5, 2.7, 0.1, Math.PI * 0.85);
    ctx.stroke();
  } else if (isHit) {
    // Squeezed wince eyes + shocked 'o' mouth
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(2.2, -34.8);
    ctx.lineTo(5.2, -33.4);
    ctx.lineTo(2.2, -32.2);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(4.2, -29.6, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.blinkTimer > 0.14) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(4.1, -33.6, 1.5, 1.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(4.3, -34.8, 1.1, 1.1);
    ctx.strokeStyle = '#8e4544';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(3.6, -30.4, 2.1, 0.2, Math.PI * 0.78);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(2.4, -33.4);
    ctx.lineTo(5.6, -33.4);
    ctx.stroke();
  }

  // Front hair bangs + glossy specular highlight arc
  ctx.fillStyle = unit.hitFlash > 0 ? '#ffffff' : config.hairColor;
  ctx.beginPath();
  ctx.arc(0, -35.8, 8.8, Math.PI * 0.92, Math.PI * 2.04);
  if (config.archetype === 'lyra') {
    ctx.lineTo(7.4, -29);
    ctx.lineTo(5.5, -34);
    ctx.lineTo(-4, -34);
    ctx.lineTo(-6, -24);
    ctx.lineTo(-9.5, -28);
  } else {
    ctx.lineTo(5.4, -36);
    ctx.lineTo(-7.2, -33);
  }
  ctx.closePath();
  ctx.fill();

  // Soft glossy hair sheen arc
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-0.2, -36.4, 6.2, Math.PI * 1.15, Math.PI * 1.72);
  ctx.stroke();

  if (config.archetype === 'sienna' || outfit === 'aviator') {
    ctx.fillStyle = '#334155';
    ctx.fillRect(-5.2, -41.2, 11.4, 4.4);
    ctx.fillStyle = accent;
    ctx.fillRect(-5.2, -41.2, 11.4, 1.3);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(1, -39.8, 4.2, 2.4);
  } else if (config.archetype === 'lyra') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(1.5, -35.6, 6.2, 4);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(-2.6, -32.2, 2.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Celebratory raised arm pose for Crit or Victory!
  if (isVictory || isCrit) {
    const wave = isVictory ? Math.sin(time * 13) * 5 : 0;
    ctx.strokeStyle = outfit === 'obsidian' ? '#1e293b' : primary;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -24);
    ctx.lineTo(12 + wave * 0.4, -36 + wave * 0.3);
    ctx.stroke();
    // Hand + peace/fist glint
    ctx.fillStyle = config.skinTone;
    ctx.beginPath();
    ctx.arc(12.5 + wave * 0.4, -37 + wave * 0.3, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Floating animated star / crown above heroine
    if (isVictory) {
      ctx.save();
      ctx.translate(0, -49 + Math.sin(time * 10) * 2.5);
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
      ctx.translate(15, -42 + Math.sin(time * 14) * 2);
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

  // Aiming weapon (holstered cleanly during victory/crit reaction poses)
  if (!isVictory && !isCrit) {
    const drawAngle = isActive ? unit.aimAngle : unit.facing === 1 ? 0.15 : Math.PI - 0.15;
    const kick = unit.recoil * 6;
    ctx.save();
    ctx.translate(0, -21);
    ctx.rotate(drawAngle);
    ctx.translate(-kick, 0);

    if (isActive && activeWeaponId === 'sniper') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, -2.5, 27, 5);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(16, -1.2, 13, 2.4);
    } else if (isActive && activeWeaponId === 'grenade') {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(12, 0, 5.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (isActive && activeWeaponId === 'diva_bomb') {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(13, 0, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(12, -11, 2, 6);
      ctx.fillRect(10, -9, 6, 2);
    } else if (isActive && activeWeaponId === 'jetpack') {
      ctx.fillStyle = '#a78bfa';
      ctx.fillRect(4, -3, 10, 6);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#07101c';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-6, -4.2, 26, 8.4);
      ctx.strokeRect(-6, -4.2, 26, 8.4);
      ctx.fillStyle = unit.team === 0 ? accent : '#fb7185';
      ctx.fillRect(14, -4.2, 5, 8.4);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, -6.5, 6, 2.5);
    }
    ctx.restore();
  }

  // Name tag & compact crisp HP bar (hidden in Armory live pedestal preview)
  if (unit.id !== 'preview') {
    const barW = 40;
    const hpPct = Math.max(0, Math.min(1, unit.hp / unit.maxHp));
    ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';

    ctx.fillStyle = 'rgba(7, 16, 28, 0.78)';
    ctx.beginPath();
    ctx.roundRect(-24, -60, 48, 13, 4);
    ctx.fill();
    ctx.fillStyle = unit.team === 0 ? '#a7f3d0' : '#fecdd3';
    ctx.fillText(config.name.slice(0, 10), 0, -50);

    ctx.fillStyle = 'rgba(7, 16, 28, 0.9)';
    ctx.fillRect(-barW / 2 - 1, -45, barW + 2, 5.5);
    ctx.fillStyle = hpPct > 0.5 ? (unit.team === 0 ? '#10b981' : '#f43f5e') : hpPct > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(-barW / 2, -44, barW * hpPct, 3.5);
  }

  // Comic voice speech bubble floating above unit
  if (unit.speechText && unit.speechTimer > 0) {
    const alpha = Math.min(1, unit.speechTimer * 2.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
    const textW = Math.min(200, ctx.measureText(unit.speechText).width + 20);
    const bx = Math.max(-WORLD_WIDTH / 2, -textW / 2);
    const by = unit.id === 'preview' ? -80 : -96;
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

  if (weaponId === 'jetpack') return;

  const startX = unit.x + Math.cos(unit.aimAngle) * 20;
  const startY = unit.y - 21 + Math.sin(unit.aimAngle) * 20;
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

  if (p.weaponId === 'diva_bomb') {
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
