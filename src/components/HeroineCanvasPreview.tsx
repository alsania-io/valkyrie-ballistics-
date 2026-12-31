import { useEffect, useRef } from 'react';
import { drawUnit, type SimUnit } from '../game/renderer';
import type { HeroinePose, SquadMemberConfig } from '../shared/types';

interface HeroineCanvasPreviewProps {
  member: SquadMemberConfig;
  pose: HeroinePose;
}

export function HeroineCanvasPreview({ member, pose }: HeroineCanvasPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const memberRef = useRef(member);
  const poseRef = useRef(pose);
  memberRef.current = member;
  poseRef.current = pose;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const loop = (now: number) => {
      const t = (now - start) / 1000;
      const m = memberRef.current;
      const p = poseRef.current;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth || 220;
      const ch = canvas.clientHeight || 200;
      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
        canvas.width = Math.floor(cw * dpr);
        canvas.height = Math.floor(ch * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Rich twilight studio floor matching arena palette
      const bg = ctx.createRadialGradient(cw / 2, ch * 0.48, 12, cw / 2, ch * 0.55, Math.max(cw, ch) * 0.72);
      bg.addColorStop(0, `${m.primaryColor}33`);
      bg.addColorStop(0.55, '#0c1d31');
      bg.addColorStop(1, '#07101c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cw, ch);

      // Crisp floating pedestal platform
      ctx.fillStyle = '#12263e';
      ctx.beginPath();
      ctx.ellipse(cw / 2, ch * 0.84, 58, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = m.accentColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Render actual in-game unit scaled cleanly up for inspection
      const unit: SimUnit = {
        id: 'preview',
        team: 0,
        config: m,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        hp: 100,
        maxHp: 100,
        shieldHp: 0,
        maxShieldHp: 0,
        facing: 1,
        aimAngle: -0.22,
        grounded: true,
        alive: true,
        walkCycle: p === 'victory' ? t * 10 : 0,
        hitFlash: 0,
        teleportFlash: 0,
        recoil: 0,
        blinkTimer: (t % 3.4) > 3.22 ? 0.05 : 1.0,
        damageDealt: 0,
        shotsFired: 0,
        shotsHit: 0,
        eliminations: 0,
        speechText:
          p === 'victory'
            ? 'Flawless!'
            : p === 'crit'
            ? 'Direct hit!'
            : null,
        speechTimer: p === 'idle' ? 0 : 2.0,
        jetpackActive: false,
        pose: p,
        poseTimer: p === 'idle' ? 0 : 2.0,
        poseDuration: 2.0,
      };

      ctx.save();
      ctx.translate(cw / 2, ch * 0.83);
      ctx.scale(2.05, 2.05);
      drawUnit(ctx, unit, p === 'idle', 'bazooka', t);
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative rounded-xl overflow-hidden border border-slate-700/70 bg-[#07101c] h-48 sm:h-52">
      <canvas ref={canvasRef} className="block w-full h-full" />
      <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#07101c]/82 text-[10px] font-semibold text-emerald-300 pointer-events-none">
        Live In-Game Model
      </div>
    </div>
  );
}
