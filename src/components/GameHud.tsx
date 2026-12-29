import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Flame,
  Gamepad2,
  MessageSquare,
  Pause,
  RefreshCw,
  Volume2,
  VolumeX,
  Wind,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { QUICK_EMOTES, WEAPONS, WEAPON_MAP } from '../shared/catalog';
import type { HudSnapshot, WeaponId } from '../shared/types';
import type { ValkyrieGameEngine } from '../game/engine';
import { HeroineAvatar } from './HeroineAvatar';

interface GameHudProps {
  hud: HudSnapshot;
  engine: ValkyrieGameEngine | null;
  onPause: () => void;
}

export function GameHud({ hud, engine, onPause }: GameHudProps) {
  const [showEmotes, setShowEmotes] = useState(false);
  const t0Pct = Math.round((hud.team0HpTotal / hud.team0MaxTotal) * 100);
  const t1Pct = Math.round((hud.team1HpTotal / hud.team1MaxTotal) * 100);
  const activeDef = WEAPON_MAP[hud.activeWeaponId];
  const windNorm = Math.min(1, Math.abs(hud.wind) / 140);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top compact perimeter bar — zero backdrop-filter over canvas */}
      <div className="flex items-start justify-between gap-2">
        {/* Team 0 HP Cluster */}
        <div className="pointer-events-auto flex items-center gap-2 bg-[#07101c]/88 border border-emerald-500/40 rounded-lg px-2.5 py-1.5 min-w-[104px] sm:min-w-[158px]">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-200 gap-2">
              <span className="truncate">{hud.team0Label}</span>
              <span className="font-[var(--font-mono)] tabular-nums">{hud.team0HpTotal}</span>
            </div>
            <div className="mt-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-transform origin-left duration-200"
                style={{ transform: `scaleX(${t0Pct / 100})` }}
              />
            </div>
          </div>
        </div>

        {/* Center Wind + Turn Timer */}
        <div className="flex items-center gap-2 sm:gap-3 bg-[#07101c]/90 border border-slate-700/70 rounded-lg px-3 py-1.5">
          <div className="flex items-center gap-1.5 text-xs text-slate-200">
            <Wind className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <div className="w-12 sm:w-16 h-2 bg-slate-800 rounded-sm relative overflow-hidden">
              <div
                className={`absolute top-0 bottom-0 ${hud.wind >= 0 ? 'left-1/2 bg-emerald-400' : 'right-1/2 bg-amber-400'}`}
                style={{ width: `${windNorm * 50}%` }}
              />
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-500" />
            </div>
            <span className="font-[var(--font-mono)] text-[11px] tabular-nums w-8 text-right">
              {hud.wind >= 0 ? `${hud.wind}›` : `‹${Math.abs(hud.wind)}`}
            </span>
          </div>

          <div className="h-4 w-px bg-slate-700" aria-hidden="true" />

          <div
            className={`font-[var(--font-mono)] font-bold text-sm sm:text-base tabular-nums min-w-[26px] text-center ${
              hud.turnTimer <= 7 ? 'text-rose-400' : 'text-white'
            }`}
          >
            {hud.turnTimer}
          </div>

          <div className="hidden sm:block h-4 w-px bg-slate-700" aria-hidden="true" />

          <div className="hidden sm:block text-[11px] font-medium text-slate-300 tabular-nums whitespace-nowrap">
            T{hud.turnNumber}
            {hud.onlineRoomCode ? ` · ${hud.onlineRoomCode}` : ''}
          </div>
        </div>

        {/* Team 1 HP + compact utility buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <div className="flex items-center gap-2 bg-[#07101c]/88 border border-rose-500/40 rounded-lg px-2.5 py-1.5 min-w-[96px] sm:min-w-[152px]">
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-[11px] font-semibold text-rose-200 gap-2">
                <span className="truncate">{hud.team1Label}</span>
                <span className="font-[var(--font-mono)] tabular-nums">{hud.team1HpTotal}</span>
              </div>
              <div className="mt-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-rose-400 transition-transform origin-left duration-200"
                  style={{ transform: `scaleX(${t1Pct / 100})` }}
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowEmotes((v) => !v)}
            aria-label="Send voice taunt"
            className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-[#07101c]/90 border border-slate-700/70 text-slate-200 hover:border-emerald-400 flex items-center justify-center cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => engine?.toggleTouchControls()}
            aria-label="Toggle touch buttons"
            className={`hidden sm:flex h-10 w-10 rounded-lg border items-center justify-center cursor-pointer ${
              hud.isTouchControls
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-[#07101c]/90 border-slate-700/70 text-slate-300 hover:border-emerald-400'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => engine?.toggleMute()}
            aria-label={hud.isMuted ? 'Unmute audio' : 'Mute audio'}
            className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-[#07101c]/90 border border-slate-700/70 text-slate-200 hover:border-emerald-400 flex items-center justify-center cursor-pointer"
          >
            {hud.isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-[#07101c]/90 border border-slate-700/70 text-slate-200 hover:border-amber-400 flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quick Emote Picker */}
      {showEmotes && (
        <div className="pointer-events-auto self-end mt-1.5 bg-[#07101c]/95 border border-slate-700 rounded-lg p-1.5 flex flex-col gap-1 max-w-[220px]">
          {QUICK_EMOTES.map((line) => (
            <button
              key={line}
              type="button"
              onClick={() => {
                engine?.triggerEmote(line);
                setShowEmotes(false);
              }}
              className="text-left text-xs px-2.5 py-1.5 rounded hover:bg-emerald-500/20 text-slate-200 hover:text-emerald-200 cursor-pointer"
            >
              {line}
            </button>
          ))}
        </div>
      )}

      {/* Subtle status cue for airstrike or opponent turn */}
      <div className="flex flex-col items-center gap-2">
        {hud.needsTargetClick && hud.isLocalPlayerTurn && (
          <div className="bg-[#07101c]/92 border border-amber-400/70 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-amber-200 flex items-center gap-2">
            <Crosshair className="w-3.5 h-3.5" />
            <span>Tap anywhere on the arena to call Airstrike</span>
          </div>
        )}

        {hud.phase === 'remote_turn' && (
          <div className="bg-[#07101c]/90 border border-rose-400/50 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-rose-200">
            {hud.opponentConnected ? `${hud.team1Label}'s turn…` : 'Opponent disconnected — waiting…'}
          </div>
        )}

        {hud.phase === 'ai_thinking' && (
          <div className="bg-[#07101c]/90 border border-rose-400/50 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-rose-200">
            {hud.activeUnitName} is lining up a shot…
          </div>
        )}

        {hud.reactionEvent ? (
          <div
            key={hud.reactionEvent.id}
            className="reaction-cutin-enter self-start ml-1 sm:ml-2 flex items-center gap-3 bg-[#07101c]/95 rounded-xl px-3 py-2 border-2 shadow-2xl max-w-[320px] sm:max-w-sm"
            style={{
              borderColor:
                hud.reactionEvent.type === 'victory'
                  ? '#fde047'
                  : hud.reactionEvent.type === 'ko'
                  ? '#fb7185'
                  : hud.reactionEvent.member.accentColor,
            }}
          >
            <HeroineAvatar
              member={hud.reactionEvent.member}
              size="lg"
              pose={hud.reactionEvent.type === 'crit' ? 'crit' : 'victory'}
            />
            <div className="min-w-0 text-left">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                {hud.reactionEvent.type === 'victory'
                  ? 'Victory'
                  : hud.reactionEvent.type === 'ko'
                  ? 'Elimination'
                  : 'Critical Hit'}
                {hud.reactionEvent.damage ? ` · ${hud.reactionEvent.damage} DMG` : ''}
              </div>
              <div className="text-sm font-bold text-white leading-tight truncate">
                {hud.reactionEvent.member.name}
              </div>
              <div className="text-xs text-slate-200 leading-snug mt-0.5">
                “{hud.reactionEvent.line}”
              </div>
            </div>
          </div>
        ) : hud.voiceCaption ? (
          <div className="max-w-sm bg-[#07101c]/92 border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-slate-100 text-center">
            <span className={hud.voiceCaption.team === 0 ? 'font-bold text-emerald-300' : 'font-bold text-rose-300'}>
              {hud.voiceCaption.speaker}:
            </span>{' '}
            <span>“{hud.voiceCaption.text}”</span>
          </div>
        ) : null}
      </div>

      {/* Bottom tactical controls + weapon rail */}
      <div className="flex flex-col gap-2">
        {/* Charge meter & jetpack fuel */}
        {(hud.isCharging || hud.activeWeaponId === 'jetpack') && (
          <div className="self-center flex items-center gap-2.5 bg-[#07101c]/92 border border-slate-600/70 rounded-lg px-3 py-1.5">
            <span className="text-[11px] font-semibold text-slate-300">
              {hud.activeWeaponId === 'jetpack' ? 'Fuel' : 'Power'}
            </span>
            <div className="w-36 sm:w-48 h-2.5 bg-slate-800 rounded-sm overflow-hidden">
              <div
                className={`h-full ${hud.activeWeaponId === 'jetpack' ? 'bg-violet-400' : 'bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-400'}`}
                style={{ width: `${hud.activeWeaponId === 'jetpack' ? hud.jetpackFuel : hud.powerPercent}%` }}
              />
            </div>
            <span className="font-[var(--font-mono)] text-xs font-bold tabular-nums text-white w-9 text-right">
              {hud.activeWeaponId === 'jetpack' ? `${hud.jetpackFuel}%` : `${hud.powerPercent}%`}
            </span>
          </div>
        )}

        {/* Mobile Touch Controls Row */}
        {hud.isTouchControls && hud.isLocalPlayerTurn && (
          <div className="pointer-events-auto flex items-end justify-between gap-2 pb-0.5">
            {/* Left thumb: movement + jump */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Move left"
                onPointerDown={(e) => { e.preventDefault(); engine?.setVirtualMove('left', true); }}
                onPointerUp={() => engine?.setVirtualMove('left', false)}
                onPointerCancel={() => engine?.setVirtualMove('left', false)}
                onPointerLeave={() => engine?.setVirtualMove('left', false)}
                className="w-12 h-12 rounded-xl bg-[#07101c]/90 border border-slate-600/70 active:bg-emerald-500/30 active:border-emerald-400 text-white flex items-center justify-center touch-none"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Move right"
                onPointerDown={(e) => { e.preventDefault(); engine?.setVirtualMove('right', true); }}
                onPointerUp={() => engine?.setVirtualMove('right', false)}
                onPointerCancel={() => engine?.setVirtualMove('right', false)}
                onPointerLeave={() => engine?.setVirtualMove('right', false)}
                className="w-12 h-12 rounded-xl bg-[#07101c]/90 border border-slate-600/70 active:bg-emerald-500/30 active:border-emerald-400 text-white flex items-center justify-center touch-none"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Jump"
                onPointerDown={(e) => { e.preventDefault(); engine?.triggerJump(false); }}
                onPointerUp={() => engine?.releaseJetButton()}
                onPointerCancel={() => engine?.releaseJetButton()}
                className="w-12 h-12 rounded-xl bg-[#07101c]/90 border border-slate-600/70 active:bg-sky-500/30 text-sky-200 flex items-center justify-center touch-none"
              >
                <ArrowUp className="w-5 h-5" />
              </button>
            </div>

            {/* Right thumb: aim tweak + big tactile FIRE button */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => engine?.zoomBy(-0.18)}
                className="w-11 h-11 rounded-xl bg-[#07101c]/90 border border-slate-700/70 text-slate-300 flex items-center justify-center"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => engine?.zoomBy(0.18)}
                className="w-11 h-11 rounded-xl bg-[#07101c]/90 border border-slate-700/70 text-slate-300 flex items-center justify-center"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => { e.preventDefault(); engine?.startChargeButton(); }}
                onPointerUp={() => engine?.releaseChargeButton()}
                onPointerCancel={() => engine?.releaseChargeButton()}
                className="h-12 px-5 rounded-xl bg-emerald-400 active:bg-amber-400 text-[#07101c] font-[var(--font-display)] font-extrabold text-sm tracking-wide flex items-center gap-1.5 touch-none shadow-[0_8px_20px_rgba(16,185,129,0.35)]"
              >
                <Flame className="w-4 h-4" />
                <span>{hud.activeWeaponId === 'jetpack' ? 'Boost' : 'Fire'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Active Unit + Weapon Selection Strip */}
        <div className="pointer-events-auto flex items-center justify-between gap-2 bg-[#07101c]/92 border border-slate-700/70 rounded-xl px-2.5 py-1.5 overflow-x-auto">
          <div className="flex items-center gap-2 shrink-0 pr-2 border-r border-slate-700/70">
            {hud.activeUnitConfig ? (
              <HeroineAvatar member={hud.activeUnitConfig} size="xs" />
            ) : (
              <img
                src={hud.activeUnitPortrait}
                alt={hud.activeUnitName}
                referrerPolicy="no-referrer"
                className={`w-9 h-9 rounded-lg object-cover object-top border ${
                  hud.activeTeam === 0 ? 'border-emerald-400' : 'border-rose-400'
                }`}
              />
            )}
            <div className="hidden sm:block leading-tight">
              <div className="text-xs font-bold text-white">{hud.activeUnitName}</div>
              <div className="text-[11px] font-[var(--font-mono)] text-slate-300 tabular-nums">
                {hud.activeUnitHp}/{hud.activeUnitMaxHp} HP
              </div>
            </div>
            {hud.canSwitchUnit && (
              <button
                type="button"
                onClick={() => engine?.switchActiveUnit()}
                aria-label="Switch squad member"
                className="h-9 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 text-xs cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Swap</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {WEAPONS.map((w) => {
              const ammo = hud.weaponAmmo[w.id as WeaponId];
              const isSelected = hud.activeWeaponId === w.id;
              const disabled = ammo === 0 || !hud.isLocalPlayerTurn;
              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => engine?.selectWeapon(w.id)}
                  title={`${w.name}: ${w.description}`}
                  className={`min-h-[42px] px-2.5 sm:px-3 py-1 rounded-lg border text-left transition-all flex flex-col justify-center cursor-pointer shrink-0 whitespace-nowrap ${
                    isSelected
                      ? 'bg-emerald-500/22 border-emerald-400 text-white'
                      : 'bg-slate-900/70 border-slate-700/60 text-slate-300 hover:border-slate-500'
                  } ${disabled ? 'opacity-35 cursor-not-allowed' : ''}`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: w.accent }} />
                    <span>{w.shortName}</span>
                  </div>
                  <div className="text-[10px] font-[var(--font-mono)] text-slate-400 tabular-nums">
                    {ammo < 0 ? '∞' : `x${ammo}`} · {w.hotkey}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="hidden lg:block pl-2 border-l border-slate-700/70 text-[11px] text-slate-400 max-w-[175px] truncate">
            {activeDef?.description}
          </div>
        </div>
      </div>
    </div>
  );
}
