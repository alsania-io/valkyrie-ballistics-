import {
  CloudRain,
  Film,
  Flame,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { TACTICAL_ITEM_MAP, WEAPON_MAP } from '../shared/catalog';
import type { HudSnapshot, TacticalItemId, WeaponId } from '../shared/types';
import type { ValkyrieGameEngine } from '../game/engine';
import { HeroineAvatar } from './HeroineAvatar';

interface ReplayHudProps {
  hud: HudSnapshot;
  engine: ValkyrieGameEngine | null;
  mapName: string;
  onExitReplay: () => void;
}

export function ReplayHud({ hud, engine, mapName, onExitReplay }: ReplayHudProps) {
  const replay = hud.replay;
  if (!replay) return null;

  const t0Pct = Math.round((hud.team0HpTotal / hud.team0MaxTotal) * 100);
  const t1Pct = Math.round((hud.team1HpTotal / hud.team1MaxTotal) * 100);
  const activeTurn = replay.turns[replay.turnIndex];
  const progressPct = Math.max(
    0,
    Math.min(100, (replay.turnElapsed / Math.max(0.1, replay.turnDuration)) * 100)
  );
  const isFinished =
    !replay.playing &&
    replay.turnIndex === replay.totalTurns - 1 &&
    replay.turnElapsed >= replay.turnDuration - 0.12;

  const weaponLabel = activeTurn?.weaponUsed
    ? WEAPON_MAP[activeTurn.weaponUsed as WeaponId]?.shortName ||
      TACTICAL_ITEM_MAP[activeTurn.weaponUsed as TacticalItemId]?.shortName ||
      activeTurn.weaponUsed
    : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Theater Bar */}
      <div className="flex items-start justify-between gap-2">
        {/* Team HP & Match Header */}
        <div className="pointer-events-auto flex items-center gap-2.5 bg-[#07101c]/90 border border-slate-700/80 rounded-lg px-3 py-1.5 min-w-0">
          <Film className="w-4 h-4 text-emerald-300 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white whitespace-nowrap">
              <span>Replay</span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="font-[var(--font-mono)] text-emerald-300 tabular-nums">
                Turn {replay.turnIndex + 1}/{replay.totalTurns}
              </span>
              <span className="hidden md:inline text-slate-500" aria-hidden="true">·</span>
              <span className="hidden md:inline text-slate-300 font-medium truncate">{mapName}</span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-[10px] font-[var(--font-mono)] tabular-nums">
              <span className="text-emerald-300 truncate max-w-[92px]">
                {hud.team0Label} {t0Pct}%
              </span>
              <span className="text-slate-500">vs</span>
              <span className="text-rose-300 truncate max-w-[92px]">
                {hud.team1Label} {t1Pct}%
              </span>
            </div>
          </div>
        </div>

        {/* Center Wind & Turn Actor Readout */}
        <div className="hidden sm:flex items-center gap-2.5 bg-[#07101c]/90 border border-slate-700/75 rounded-lg px-3 py-1.5 text-xs">
          <div className="flex items-center gap-1.5 text-slate-200 tabular-nums">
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
            <span className="font-[var(--font-mono)] text-[11px]">
              {hud.wind >= 0 ? `${hud.wind}›` : `‹${Math.abs(hud.wind)}`}
            </span>
          </div>
          {activeTurn && (
            <>
              <div className="h-4 w-px bg-slate-700" aria-hidden="true" />
              <div className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">
                <span className={activeTurn.team === 0 ? 'text-emerald-300' : 'text-rose-300'}>
                  {activeTurn.activeUnitName}
                </span>
                {weaponLabel && (
                  <>
                    <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
                    <span className="text-slate-300">{weaponLabel}</span>
                  </>
                )}
                {activeTurn.damageDealt > 0 && (
                  <>
                    <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
                    <span className="font-[var(--font-mono)] text-amber-300 tabular-nums">
                      {activeTurn.damageDealt} DMG
                    </span>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* Playback Speed + Audio + Exit Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#07101c]/90 border border-slate-700/75">
            {([0.5, 1, 2] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => engine?.setReplaySpeed(spd)}
                className={`h-8 px-2 text-[11px] font-[var(--font-mono)] font-bold rounded-md transition-colors tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
                  replay.speed === spd
                    ? 'bg-emerald-400 text-[#07101c]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => engine?.toggleMute()}
            aria-label={hud.isMuted ? 'Unmute audio' : 'Mute audio'}
            className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-[#07101c]/90 border border-slate-700/75 text-slate-200 hover:border-emerald-400 flex items-center justify-center cursor-pointer"
          >
            {hud.isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onExitReplay}
            className="h-9 sm:h-10 px-3 rounded-lg bg-[#07101c]/90 border border-slate-700/75 hover:border-rose-400 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </div>

      {/* Center Status / Reaction Cut-ins / Replay Complete Card */}
      <div className="flex flex-col items-center gap-2">
        {hud.weather !== 'clear' && (
          <div
            className={`bg-[#07101c]/90 rounded-lg px-3 py-1 text-[11px] font-bold flex items-center gap-2 border ${
              hud.weather === 'acid_rain'
                ? 'border-lime-400/60 text-lime-200'
                : hud.weather === 'sandstorm'
                ? 'border-amber-400/65 text-amber-200'
                : 'border-sky-400/60 text-sky-200'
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
          </div>
        )}

        {isFinished && (
          <div className="pointer-events-auto bg-[#0c192b]/95 border border-emerald-400/60 rounded-xl px-5 py-4 text-center shadow-2xl space-y-3 max-w-sm">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Replay Complete
              </div>
              {replay.bestShotSummary && (
                <div className="text-xs text-slate-200 mt-1">{replay.bestShotSummary}</div>
              )}
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => engine?.seekReplayTurn(0)}
                className="h-10 px-3.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#07101c] font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay Match</span>
              </button>
              <button
                type="button"
                onClick={() => engine?.jumpToBestShot()}
                className="h-10 px-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#07101c] font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Best Shot</span>
              </button>
              <button
                type="button"
                onClick={onExitReplay}
                className="h-10 px-3.5 rounded-lg border border-slate-600 hover:bg-slate-800 text-slate-200 font-semibold text-xs cursor-pointer whitespace-nowrap shrink-0"
              >
                Exit
              </button>
            </div>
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

      {/* Bottom Compact Theater Dock */}
      <div className="pointer-events-auto flex flex-col gap-1.5 bg-[#07101c]/92 border border-slate-700/75 rounded-xl p-2 sm:p-2.5">
        {/* Per-turn progress bar */}
        <div className="h-1 bg-slate-800 rounded-sm overflow-hidden">
          <div
            className="h-full bg-emerald-400 transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
          {/* Transport controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => engine?.stepReplayTurn(-1)}
              disabled={replay.turnIndex <= 0}
              aria-label="Previous turn"
              className="h-10 w-10 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-100 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => engine?.toggleReplayPlay()}
              aria-label={replay.playing ? 'Pause replay' : 'Play replay'}
              className="h-10 px-3.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#07101c] font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {replay.playing ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => engine?.stepReplayTurn(1)}
              disabled={replay.turnIndex >= replay.totalTurns - 1}
              aria-label="Next turn"
              className="h-10 w-10 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-100 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable clickable turn timeline */}
          <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto py-0.5">
            {replay.turns.map((t, idx) => {
              const isCurrent = idx === replay.turnIndex;
              const isBest = idx === replay.bestTurnIndex && (t.damageDealt > 0 || t.eliminations > 0);
              return (
                <button
                  key={`${t.turnNumber}-${idx}`}
                  type="button"
                  onClick={() => engine?.seekReplayTurn(idx)}
                  title={
                    t.highlightLabel
                      ? `T${t.turnNumber} · ${t.activeUnitName} · ${t.highlightLabel}`
                      : `T${t.turnNumber} · ${t.activeUnitName}${t.damageDealt > 0 ? ` · ${t.damageDealt} DMG` : ''}`
                  }
                  className={`h-9 px-2.5 rounded-lg border text-xs font-[var(--font-mono)] font-bold tabular-nums flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    isCurrent
                      ? 'bg-emerald-400 border-emerald-300 text-[#07101c]'
                      : isBest
                      ? 'bg-amber-500/20 border-amber-400/75 text-amber-200 hover:bg-amber-500/30'
                      : t.isHighlight
                      ? 'bg-rose-500/15 border-rose-400/60 text-rose-200 hover:bg-rose-500/25'
                      : 'bg-slate-900/80 border-slate-700/70 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {(isBest || t.isHighlight) && (
                    <Flame
                      className={`w-3 h-3 shrink-0 ${
                        isCurrent ? 'text-[#07101c]' : isBest ? 'text-amber-300' : 'text-rose-300'
                      }`}
                    />
                  )}
                  <span>T{t.turnNumber}</span>
                </button>
              );
            })}
          </div>

          {/* Best Shot jump CTA */}
          {replay.bestShotSummary && (
            <button
              type="button"
              onClick={() => engine?.jumpToBestShot()}
              title={replay.bestShotSummary}
              className="h-10 px-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#07101c] font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Best Shot</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
