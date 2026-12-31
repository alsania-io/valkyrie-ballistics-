import { MAP_BY_ID, WATER_LEVEL, WORLD_HEIGHT, WORLD_WIDTH } from '../shared/catalog';
import type { MapId } from '../shared/types';

export function createSeededRng(seed: number): () => number {
  let s = (seed >>> 0) || 1337;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class DestructibleTerrain {
  public readonly width = WORLD_WIDTH;
  public readonly height = WORLD_HEIGHT;
  public readonly mask: Uint8Array;
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  public mapId: MapId = 'skyport';

  constructor() {
    this.mask = new Uint8Array(this.width * this.height);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    const ctx = this.canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) throw new Error('Failed to create terrain 2D context');
    this.ctx = ctx;
  }

  public generate(mapId: MapId, seed: number): void {
    this.mapId = mapId;
    const rng = createSeededRng(seed);
    const map = MAP_BY_ID[mapId];
    this.mask.fill(0);
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, this.width, this.height);

    // Build deterministic shape mask on a temporary path canvas
    const shapeCanvas = document.createElement('canvas');
    shapeCanvas.width = this.width;
    shapeCanvas.height = this.height;
    const sctx = shapeCanvas.getContext('2d');
    if (!sctx) return;

    sctx.fillStyle = '#ffffff';
    const w = this.width;
    const h = this.height;

    if (mapId === 'skyport') {
      // Three lush floating islands connected by sleek skybridges
      const phase1 = rng() * Math.PI * 2;
      const phase2 = rng() * Math.PI * 2;
      const drawIsland = (cx: number, topY: number, halfW: number, depth: number) => {
        sctx.beginPath();
        sctx.moveTo(cx - halfW, topY + 28);
        for (let x = -halfW; x <= halfW; x += 12) {
          const norm = x / halfW;
          const arch = Math.pow(Math.abs(norm), 2.4) * 34;
          const wave = Math.sin(norm * 4.5 + phase1) * 14 + Math.cos(norm * 8 + phase2) * 5;
          sctx.lineTo(cx + x, topY + arch + wave);
        }
        // Tapered rocky underside
        for (let x = halfW; x >= -halfW; x -= 18) {
          const norm = x / halfW;
          const bell = Math.cos(norm * Math.PI * 0.5);
          const jag = Math.sin(norm * 9 + phase2) * 16 + (rng() - 0.5) * 10;
          sctx.lineTo(cx + x, topY + 55 + Math.pow(Math.max(0, bell), 0.72) * depth + jag);
        }
        sctx.closePath();
        sctx.fill();
      };

      drawIsland(270, 440, 215, 290);
      drawIsland(800, 395, 285, 315);
      drawIsland(1330, 440, 215, 290);

      // Skybridges connecting islands
      sctx.fillRect(450, 470, 120, 28);
      sctx.fillRect(1030, 470, 120, 28);
      // Center raised bunker plateau
      sctx.beginPath();
      sctx.roundRect(700, 318, 200, 95, 16);
      sctx.fill();
      // Upper floating ledges
      sctx.beginPath();
      sctx.roundRect(145, 275, 145, 34, 14);
      sctx.roundRect(1310, 275, 145, 34, 14);
      sctx.roundRect(525, 250, 110, 26, 12);
      sctx.roundRect(965, 250, 110, 26, 12);
      sctx.fill();
    } else if (mapId === 'viaduct') {
      // Sweeping canyon ridges + arched bridge across center
      const p1 = rng() * Math.PI * 2;
      const p2 = rng() * Math.PI * 2;
      sctx.beginPath();
      sctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 10) {
        const nx = x / w;
        const leftCliff = nx < 0.34 ? Math.sin((nx / 0.34) * Math.PI) * 160 : 0;
        const rightCliff = nx > 0.66 ? Math.sin(((nx - 0.66) / 0.34) * Math.PI) * 160 : 0;
        const centerRidge = Math.exp(-Math.pow((nx - 0.5) / 0.14, 2)) * 90;
        const noise = Math.sin(nx * 14 + p1) * 20 + Math.cos(nx * 29 + p2) * 8;
        const y = 635 - leftCliff - rightCliff - centerRidge + noise;
        if (nx > 0.37 && nx < 0.63 && nx !== 0.5) {
          sctx.lineTo(x, Math.min(y + 115, 760));
        } else {
          sctx.lineTo(x, y);
        }
      }
      sctx.lineTo(w, h);
      sctx.closePath();
      sctx.fill();

      // Carve canyon arches below viaduct deck
      sctx.fillRect(420, 415, 760, 42);
      sctx.fillRect(585, 455, 36, 280);
      sctx.fillRect(975, 455, 36, 280);
      sctx.beginPath();
      sctx.roundRect(725, 290, 150, 32, 12);
      sctx.fill();
    } else if (mapId === 'reactor') {
      // Crimson Reactor: Heavy volcanic foundry decks + twin heat shields + central core dome
      const p1 = rng() * Math.PI * 2;
      const drawReactorDeck = (cx: number, topY: number, halfW: number, depth: number) => {
        sctx.beginPath();
        sctx.moveTo(cx - halfW, topY + 24);
        for (let x = -halfW; x <= halfW; x += 12) {
          const n = x / halfW;
          const step = Math.abs(n) > 0.65 ? 24 : 0;
          const jitter = Math.sin(x * 0.04 + p1) * 8;
          sctx.lineTo(cx + x, topY + step + jitter);
        }
        sctx.lineTo(cx + halfW * 0.78, topY + depth);
        sctx.lineTo(cx - halfW * 0.78, topY + depth);
        sctx.closePath();
        sctx.fill();
      };
      drawReactorDeck(255, 420, 210, 320);
      drawReactorDeck(1345, 420, 210, 320);
      drawReactorDeck(800, 485, 265, 260);
      // Overhead reactor gantry beams & central shield arc
      sctx.beginPath();
      sctx.roundRect(625, 315, 350, 36, 10);
      sctx.roundRect(210, 240, 175, 28, 8);
      sctx.roundRect(1215, 240, 175, 28, 8);
      sctx.fill();
      sctx.fillRect(450, 455, 110, 22);
      sctx.fillRect(1040, 455, 110, 22);
    } else if (mapId === 'sakura') {
      // Neon Pagoda: Stepped sanctuary spires & arched blossom bridges
      const p = rng() * Math.PI * 2;
      const drawSpire = (cx: number, topY: number, wSpan: number) => {
        sctx.beginPath();
        sctx.moveTo(cx - wSpan * 0.5, h);
        sctx.lineTo(cx - wSpan * 0.45, topY + 26);
        for (let x = -wSpan * 0.45; x <= wSpan * 0.45; x += 12) {
          const ridge = Math.sin(x * 0.03 + p) * 10;
          sctx.lineTo(cx + x, topY + ridge);
        }
        sctx.lineTo(cx + wSpan * 0.5, h);
        sctx.closePath();
        sctx.fill();
      };
      drawSpire(240, 435, 380);
      drawSpire(800, 370, 410);
      drawSpire(1360, 435, 380);
      // Tiered pagoda eaves overhead (great for Ninja Rope grapple)
      sctx.beginPath();
      sctx.roundRect(145, 265, 210, 24, 10);
      sctx.roundRect(675, 215, 250, 26, 10);
      sctx.roundRect(1245, 265, 210, 24, 10);
      sctx.fill();
      // Connecting arched sanctuary bridges
      sctx.fillRect(410, 465, 195, 22);
      sctx.fillRect(995, 465, 195, 22);
    } else {
      // Aurora Citadel: Twin high monoliths + central suspended platform + bunkers
      const p = rng() * Math.PI * 2;
      sctx.beginPath();
      sctx.moveTo(40, h);
      sctx.lineTo(70, 360);
      for (let x = 70; x <= 560; x += 12) {
        const y = 340 + Math.sin(x * 0.015 + p) * 28 + Math.cos(x * 0.036) * 12;
        sctx.lineTo(x, y);
      }
      sctx.lineTo(540, h);
      sctx.closePath();
      sctx.fill();

      sctx.beginPath();
      sctx.moveTo(1060, h);
      for (let x = 1040; x <= 1530; x += 12) {
        const y = 340 + Math.sin(x * 0.015 + p + 1) * 28 + Math.cos(x * 0.036) * 12;
        sctx.lineTo(x, y);
      }
      sctx.lineTo(1560, h);
      sctx.closePath();
      sctx.fill();

      // Central floating citadel deck
      sctx.beginPath();
      sctx.moveTo(575, 480);
      sctx.lineTo(1025, 480);
      sctx.lineTo(955, 650);
      sctx.lineTo(800, 705);
      sctx.lineTo(645, 650);
      sctx.closePath();
      sctx.fill();

      // Sky towers and upper beams
      sctx.beginPath();
      sctx.roundRect(665, 320, 270, 34, 10);
      sctx.roundRect(350, 225, 160, 26, 10);
      sctx.roundRect(1090, 225, 160, 26, 10);
      sctx.fill();
      sctx.fillRect(460, 480, 145, 22);
      sctx.fillRect(995, 480, 145, 22);
    }

    // Carve clean water channel at the very bottom
    sctx.globalCompositeOperation = 'destination-out';
    sctx.fillRect(0, WATER_LEVEL + 48, w, h - WATER_LEVEL);
    sctx.globalCompositeOperation = 'source-over';

    // Extract mask pixels
    const img = sctx.getImageData(0, 0, w, h);
    const data = img.data;
    for (let i = 0; i < w * h; i++) {
      this.mask[i] = data[i * 4 + 3] > 120 ? 1 : 0;
    }

    // Paint rich textured layered terrain into offscreen canvas
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(shapeCanvas, 0, 0);

    // Mask base rock gradient strictly once with source-in
    ctx.globalCompositeOperation = 'source-in';
    const rockGrad = ctx.createLinearGradient(0, 220, 0, WATER_LEVEL);
    rockGrad.addColorStop(0, map.soil);
    rockGrad.addColorStop(0.38, map.rock);
    rockGrad.addColorStop(1, map.rockDeep);
    ctx.fillStyle = rockGrad;
    ctx.fillRect(0, 0, w, h);

    // CRITICAL: Switch to source-atop so subsequent layers paint ON TOP without erasing terrain
    ctx.globalCompositeOperation = 'source-atop';

    // Geological strata & concrete skyport panel bands
    for (let y = 210; y < WATER_LEVEL; y += 34) {
      ctx.fillStyle = y % 68 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 64) {
        ctx.lineTo(x, y + Math.sin(x * 0.012 + y * 0.08) * 9);
      }
      ctx.lineTo(w, y + 14);
      ctx.lineTo(0, y + 14);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp faceted rock blocks & limestone highlights
    for (let i = 0; i < 480; i++) {
      const px = rng() * w;
      const py = 220 + rng() * (WATER_LEVEL - 220);
      const pw = 10 + rng() * 32;
      const ph = 5 + rng() * 16;
      ctx.fillStyle = rng() > 0.45 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.22)';
      ctx.fillRect(px, py, pw, ph);
    }

    // Subtle glowing architectural panel strips for skyport feel
    ctx.fillStyle = map.accentTrim;
    ctx.globalAlpha = 0.22;
    for (let y = 320; y < WATER_LEVEL - 60; y += 92) {
      ctx.fillRect(0, y, w, 2);
    }
    ctx.globalAlpha = 1;

    // Lush layered grass / turf top crust + overhanging tufts & crisp dark rim
    const grassCanvas = document.createElement('canvas');
    grassCanvas.width = w;
    grassCanvas.height = h;
    const gctx = grassCanvas.getContext('2d');
    if (gctx) {
      for (let x = 0; x < w; x += 2) {
        for (let y = 2; y < WATER_LEVEL; y++) {
          if (this.mask[y * w + x] === 1 && this.mask[(y - 1) * w + x] === 0) {
            const tuft = 10 + Math.floor(Math.sin(x * 0.14) * 4 + Math.cos(x * 0.37) * 2);
            // Dark shadow line under grass lip
            gctx.fillStyle = 'rgba(7, 16, 28, 0.55)';
            gctx.fillRect(x, y + tuft + 2, 2, 4);
            // Mid turf depth
            gctx.fillStyle = map.grassEdge;
            gctx.fillRect(x, y + 4, 2, tuft);
            // Vibrant sunlit turf cap
            gctx.fillStyle = map.grassTop;
            gctx.fillRect(x, y, 2, 7);
            // Crisp specular highlight rim so platforms read unmistakably
            gctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
            gctx.fillRect(x, y, 2, 2);
            y += 22;
          }
        }
      }
      ctx.drawImage(grassCanvas, 0, 0);
    }

    // Dark cel-shaded rim along underside & vertical cliff edges for Worms-style readability
    const edgeCanvas = document.createElement('canvas');
    edgeCanvas.width = w;
    edgeCanvas.height = h;
    const ectx = edgeCanvas.getContext('2d');
    if (ectx) {
      for (let x = 2; x < w - 2; x += 2) {
        for (let y = 200; y < WATER_LEVEL - 4; y += 2) {
          if (this.mask[y * w + x] === 1) {
            const bottomAir = this.mask[(y + 4) * w + x] === 0;
            const leftAir = this.mask[y * w + (x - 4)] === 0;
            const rightAir = this.mask[y * w + (x + 4)] === 0;
            if (bottomAir) {
              ectx.fillStyle = 'rgba(7, 16, 28, 0.72)';
              ectx.fillRect(x, y - 4, 2, 6);
              ectx.fillStyle = map.accentTrim;
              ectx.globalAlpha = 0.35;
              ectx.fillRect(x, y - 7, 2, 2);
              ectx.globalAlpha = 1;
            } else if (leftAir || rightAir) {
              ectx.fillStyle = 'rgba(7, 16, 28, 0.55)';
              ectx.fillRect(x, y, 3, 2);
            }
          }
        }
      }
      ctx.drawImage(edgeCanvas, 0, 0);
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  public isSolid(x: number, y: number): boolean {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0) return false;
    if (iy >= this.height) return false;
    return this.mask[iy * this.width + ix] === 1;
  }

  public findGroundY(x: number, startY = 40): number | null {
    const ix = Math.max(0, Math.min(this.width - 1, Math.floor(x)));
    const sy = Math.max(0, Math.floor(startY));
    for (let y = sy; y < WATER_LEVEL; y++) {
      if (this.mask[y * this.width + ix] === 1) {
        return y;
      }
    }
    return null;
  }

  public carveCrater(cx: number, cy: number, radius: number): void {
    const r = Math.max(8, Math.floor(radius));
    const rSq = r * r;
    const minX = Math.max(0, Math.floor(cx - r - 2));
    const maxX = Math.min(this.width - 1, Math.ceil(cx + r + 2));
    const minY = Math.max(0, Math.floor(cy - r - 2));
    const maxY = Math.min(this.height - 1, Math.ceil(cy + r + 2));

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const rowOff = y * this.width;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= rSq) {
          this.mask[rowOff + x] = 0;
        }
      }
    }

    const ctx = this.ctx;
    // Scorched dark rim inside existing terrain
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const scorchGrad = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r + 14);
    scorchGrad.addColorStop(0, 'rgba(10, 12, 18, 0.92)');
    scorchGrad.addColorStop(0.55, 'rgba(42, 24, 18, 0.65)');
    scorchGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = scorchGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
    ctx.fill();

    // Carve transparent hole
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  public getSurfaceNormal(x: number, y: number): { nx: number; ny: number } {
    let gx = 0;
    let gy = 0;
    const sampleR = 5;
    for (let dy = -sampleR; dy <= sampleR; dy++) {
      for (let dx = -sampleR; dx <= sampleR; dx++) {
        if (this.isSolid(x + dx, y + dy)) {
          gx -= dx;
          gy -= dy;
        }
      }
    }
    const len = Math.hypot(gx, gy);
    if (len < 0.001) return { nx: 0, ny: -1 };
    return { nx: gx / len, ny: gy / len };
  }

  public findSpawnPoints(countPerTeam: number, rng: () => number): { team0: { x: number; y: number }[]; team1: { x: number; y: number }[] } {
    const pickOnBands = (bands: [number, number][]): { x: number; y: number }[] => {
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < countPerTeam; i++) {
        const [bx0, bx1] = bands[i % bands.length];
        let found: { x: number; y: number } | null = null;
        for (let attempt = 0; attempt < 25; attempt++) {
          const x = bx0 + rng() * (bx1 - bx0);
          const gy = this.findGroundY(x, 80);
          if (gy !== null && gy < WATER_LEVEL - 70 && pts.every((p) => Math.abs(p.x - x) > 55)) {
            found = { x, y: gy - 2 };
            break;
          }
        }
        if (!found) {
          const fallbackX = (bx0 + bx1) / 2;
          const fallbackY = this.findGroundY(fallbackX, 80) ?? 380;
          found = { x: fallbackX, y: fallbackY - 2 };
        }
        pts.push(found);
      }
      return pts;
    };

    return {
      team0: pickOnBands([
        [150, 320],
        [580, 740],
        [330, 440],
        [180, 360],
      ]),
      team1: pickOnBands([
        [1240, 1440],
        [860, 1020],
        [1140, 1270],
        [1220, 1420],
      ]),
    };
  }
}
