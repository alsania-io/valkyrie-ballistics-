import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CloudRain,
  Crosshair,
  Flame,
  Gamepad2,
  HelpCircle,
  MessageSquare,
  Navigation,
  Pause,
  RefreshCw,
  Shield,
  Target,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  QUICK_EMOTES,
  SHIELD_GENERATOR_HP,
  TACTICAL_ITEMS,
  WEAPONS,
  WEAPON_MAP,
} from '../shared/catalog';
import type { HudSnapshot, WeaponId } from '../shared/types';
import type { ValkyrieGameEngine } from '../game/engine';
import { HeroineAvatar } from './HeroineAvatar';

const TUTORIAL_DISMISSED_KEY = 'valkyrie_ballistics_tut_v1';

interface GameHudProps {
  hud: HudSnapshot;
  engine: ValkyrieGameEngine | null;
  onPause: () => void;
}

export function GameHud({ hud, engine, onPause }: GameHudProps) {
  const [showEmotes, setShowEmotes] = useState(false);
  const [tutorialDismissed, setTutorialDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(TUTORIAL_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [forceGuide, setForceGuide] = useState(false);

  const dismissTutorial = () => {
    setTutorialDismissed(true);
    setForceGuide(false);
    try {
      localStorage.setItem(TUTORIAL_DISMISSED_KEY, '1');
    } catch {
      // ignore storage failure
    }
  };

  const showAimGuide =
    forceGuide ||
    (!tutorialDismissed && hud.turnNumber === 1 && hud.phase === 'aiming' && hud.isLocalPlayerTurn);

  const t0Pct = Math.round((hud.team0HpTotal / hud.team0MaxTotal) * 100);
  const t1Pct = Math.round((hud.team1HpTotal / hud.team1MaxTotal) * 100);
  const activeDef = WEAPON_MAP[hud.activeWeaponId];
  const windNorm = Math.min(1, Math.abs(hud.wind) / 220);
  const lastShotDeg = hud.lastShot
    ? Math.abs(Math.round((hud.lastShot.aimAngle * 180) / Math.PI))
    : null;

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
            <Wind
              className={`w-3.5 h-3.5 shrink-0 ${
                hud.weather === 'sandstorm'
                  ? 'text-amber-300'
                  : hud.weather === 'acid_rain'
                  ? 'text-lime-300'
                  : hud.weather === 'ion_storm'
                  ? 'text-sky-300'
                  : 'text-emerald-300'
              }`}
            />
            <div className="w-12 sm:w-16 h-2 bg-slate-800 rounded-sm relative overflow-hidden">
              <div
                className={`absolute top-0 bottom-0 ${
                  hud.weather === 'sandstorm'
                    ? 'bg-amber-400'
                    : hud.weather === 'acid_rain'
                    ? 'bg-lime-400'
                    : hud.wind >= 0
                    ? 'left-1/2 bg-emerald-400'
                    : 'right-1/2 bg-amber-400'
                } ${hud.wind >= 0 ? 'left-1/2' : 'right-1/2'}`}
                style={{ width: `${windNorm * 50}%` }}
              />
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-500" />
            </div>
            <span className="font-[var(--font-mono)] text-[11px] tabular-nums min-w-[32px] text-right">
              {hud.wind >= 0 ? `${hud.wind}›` : `‹${Math.abs(hud.wind)}`}
            </span>
            {hud.weatherGusting && hud.windShiftDelta !== 0 && (
              <span
                className={`hidden md:inline font-[var(--font-mono)] text-[10px] font-bold tabular-nums ${
                  hud.weather === 'sandstorm'
                    ? 'text-amber-300'
                    : hud.weather === 'acid_rain'
                    ? 'text-lime-300'
                    : 'text-sky-300'
                }`}
              >
                ({hud.windShiftDelta > 0 ? `+${hud.windShiftDelta}` : hud.windShiftDelta})
              </span>
            )}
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

          {hud.activePot > 0 && (
            <>
              <div className="h-4 w-px bg-slate-700" aria-hidden="true" />
              <div className="font-[var(--font-mono)] text-[11px] font-bold text-amber-300 tabular-nums whitespace-nowrap">
                Pot {hud.activePot}
              </div>
            </>
          )}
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
            onClick={() => setForceGuide((v) => !v)}
            aria-label="Toggle aiming guide"
            title="Aiming Guide"
            className={`h-9 w-9 sm:h-10 sm:w-10 rounded-lg border flex items-center justify-center cursor-pointer ${
              showAimGuide
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-[#07101c]/90 border-slate-700/70 text-slate-200 hover:border-emerald-400'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
          </button>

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

      {/* Subtle status cue for weather hazards, sudden death, last shot, airstrike, or turn-1 guide */}
      <div className="flex flex-col items-center gap-2">
        {hud.weather !== 'clear' && (
          <div
            className={`bg-[#07101c]/92 rounded-lg px-3 py-1 text-[11px] font-bold flex items-center gap-2 tabular-nums border ${
              hud.weather === 'acid_rain'
                ? 'border-lime-400/65 text-lime-200'
                : hud.weather === 'sandstorm'
                ? 'border-amber-400/70 text-amber-200'
                : 'border-sky-400/65 text-sky-200'
            }`}
          >
            {hud.weather === 'acid_rain' ? (
              <CloudRain className="w-3.5 h-3.5 text-lime-300 shrink-0" />
            ) : hud.weather === 'sandstorm' ? (
              <Wind className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : (
              <Zap className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            )}
            <span className="uppercase tracking-wide">{hud.weatherLabel}</span>
            <span className="text-slate-400">·</span>
            <span className="font-medium text-slate-200">{hud.weatherEffect}</span>
          </div>
        )}

        {hud.suddenDeath && (
          <div className="bg-[#1b0910]/92 border border-rose-500/65 rounded-lg px-3 py-1 text-[11px] font-bold text-rose-200 flex items-center gap-2 tabular-nums">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>SUDDEN DEATH · TIDES +{hud.waterRaise}px · LIGHTNING ACTIVE</span>
          </div>
        )}

        {showAimGuide && (
          <div className="pointer-events-auto max-w-md bg-[#07101c]/94 border border-emerald-400/60 rounded-xl px-4 py-3 text-left shadow-2xl space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs font-extrabold text-emerald-300 tracking-wide uppercase">
                Quick Tactical Guide
              </div>
              <button
                type="button"
                onClick={dismissTutorial}
                className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-emerald-400 text-[#07101c] hover:bg-emerald-300 cursor-pointer"
              >
                Got it
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-200 leading-snug">
              <div className="bg-[#0b192b] rounded-lg p-2 border border-slate-700/70">
                <div className="font-bold text-white">1. Aim &amp; Wind</div>
                <div>Drag on arena or use ↑/↓. Check top wind bar before firing.</div>
              </div>
              <div className="bg-[#0b192b] rounded-lg p-2 border border-slate-700/70">
                <div className="font-bold text-white">2. Move &amp; Crates</div>
                <div>Use A/D to walk &amp; W/J to jump. Grab parachute supply crates!</div>
              </div>
              <div className="bg-[#0b192b] rounded-lg p-2 border border-slate-700/70">
                <div className="font-bold text-white">3. Charge Shot</div>
                <div>Hold Space (or drag &amp; release) to set power. Ghost marker tracks last shot.</div>
              </div>
            </div>
          </div>
        )}

        {hud.needsTargetClick && hud.isLocalPlayerTurn && (
          <div className="pointer-events-auto bg-[#07101c]/92 border border-amber-400/70 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-amber-200 flex items-center gap-2.5">
            <Crosshair className="w-3.5 h-3.5 shrink-0" />
            <span>
              {hud.activeTacticalItem === 'teleport_beacon'
                ? 'Tap any open spot on the battlefield to Teleport'
                : hud.activeTacticalItem === 'multi_cluster_airstrike'
                ? 'Tap target zone to launch Multi-Cluster Airstrike'
                : hud.activeWeaponId === 'homing_missile'
                ? 'Tap anywhere to lock Seraph Homing target (or hold Fire directly)'
                : 'Tap anywhere on the arena to call Airstrike'}
            </span>
            {hud.activeTacticalItem && (
              <button
                type="button"
                onClick={() => engine?.cancelTacticalItem()}
                aria-label="Cancel tactical targeting"
                className="ml-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        )}

        {hud.activeWeaponId === 'ninja_rope' && hud.isLocalPlayerTurn && hud.phase === 'aiming' && (
          <div className="bg-[#07101c]/90 border border-lime-400/55 rounded-lg px-3.5 py-1 text-[11px] font-semibold text-lime-200">
            {hud.ropeActive
              ? 'Rope Latched · A/D Swing · W/S Reel · Space or J to Launch'
              : 'Tap an overhead cliff or press Fire to shoot Valkyrie Grapple'}
          </div>
        )}

        {hud.phase === 'remote_turn' && (
          <div className="bg-[#07101c]/90 border border-rose-400/50 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-rose-200">
            {hud.opponentConnected ? `${hud.team1Label}'s turn…` : 'Opponent disconnected — waiting…'}
          </div>
        )}

        {hud.phase === 'ai_thinking' && (
          <div className="bg-[#07101c]/90 border border-rose-400/50 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-rose-200">
            {hud.activeUnitName} is moving and lining up a shot…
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
        {/* Charge meter, jetpack/blowtorch fuel & previous shot memory */}
        <div className="self-center flex flex-wrap items-center justify-center gap-2">
          {(hud.isCharging || hud.activeWeaponId === 'jetpack' || hud.activeWeaponId === 'blowtorch') && (
            <div className="flex items-center gap-2.5 bg-[#07101c]/92 border border-slate-600/70 rounded-lg px-3 py-1.5">
              <span className="text-[11px] font-semibold text-slate-300">
                {hud.activeWeaponId === 'jetpack'
                  ? 'Jet Fuel'
                  : hud.activeWeaponId === 'blowtorch'
                  ? 'Torch Fuel'
                  : 'Power'}
              </span>
              <div className="w-36 sm:w-48 h-2.5 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className={`h-full ${
                    hud.activeWeaponId === 'jetpack'
                      ? 'bg-violet-400'
                      : hud.activeWeaponId === 'blowtorch'
                      ? 'bg-orange-400'
                      : 'bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-400'
                  }`}
                  style={{
                    width: `${
                      hud.activeWeaponId === 'jetpack'
                        ? hud.jetpackFuel
                        : hud.activeWeaponId === 'blowtorch'
                        ? hud.torchFuel
                        : hud.powerPercent
                    }%`,
                  }}
                />
              </div>
              <span className="font-[var(--font-mono)] text-xs font-bold tabular-nums text-white w-9 text-right">
                {hud.activeWeaponId === 'jetpack'
                  ? `${hud.jetpackFuel}%`
                  : hud.activeWeaponId === 'blowtorch'
                  ? `${hud.torchFuel}%`
                  : `${hud.powerPercent}%`}
              </span>
            </div>
          )}

          {hud.lastShot && hud.isLocalPlayerTurn && lastShotDeg !== null && (
            <div className="flex items-center gap-1.5 bg-[#07101c]/88 border border-slate-700/75 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-300 font-[var(--font-mono)] tabular-nums">
              <Target className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>Prev {Math.round(hud.lastShot.power * 100)}% · {lastShotDeg}°</span>
            </div>
          )}
        </div>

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
                <span>
                  {hud.activeWeaponId === 'jetpack'
                    ? 'Boost'
                    : hud.activeWeaponId === 'blowtorch'
                    ? 'Burn'
                    : hud.activeWeaponId === 'ninja_rope'
                    ? hud.ropeActive
                      ? 'Release'
                      : 'Latch'
                    : 'Fire'}
                </span>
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
                {hud.activeUnitShieldHp > 0 && (
                  <span className="ml-1.5 text-cyan-300">+{hud.activeUnitShieldHp} SHD</span>
                )}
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
              const isSelected = !hud.activeTacticalItem && hud.activeWeaponId === w.id;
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

          {/* Consumable Tactical Gear Strip */}
          <div className="flex items-center gap-1 shrink-0 pl-2 border-l border-slate-700/80">
            {TACTICAL_ITEMS.map((item) => {
              const count = hud.consumables?.[item.id] ?? 0;
              const isSelected = hud.activeTacticalItem === item.id;
              const shieldFull = item.id === 'shield_generator' && hud.activeUnitShieldHp >= SHIELD_GENERATOR_HP;
              const disabled = !hud.isLocalPlayerTurn || count <= 0 || shieldFull;
              const Icon =
                item.id === 'shield_generator'
                  ? Shield
                  : item.id === 'teleport_beacon'
                  ? Navigation
                  : Zap;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => engine?.activateTacticalItem(item.id)}
                  title={`${item.name}: ${item.description}`}
                  className={`min-h-[42px] px-2.5 py-1 rounded-lg border text-left transition-all flex flex-col justify-center cursor-pointer shrink-0 whitespace-nowrap ${
                    isSelected
                      ? 'bg-cyan-500/22 border-cyan-400 text-white'
                      : 'bg-[#0b1b2e] border-slate-700/70 text-slate-200 hover:border-cyan-400/70'
                  } ${disabled ? 'opacity-35 cursor-not-allowed' : ''}`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    <Icon className="w-3 h-3 shrink-0" style={{ color: item.accent }} />
                    <span>{item.shortName}</span>
                  </div>
                  <div className="text-[10px] font-[var(--font-mono)] text-slate-400 tabular-nums">
                    x{count} · {item.endsTurn ? 'Strike' : 'Free'}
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
