import { Film, Flame, Play, Star, Trash2, X } from 'lucide-react';
import { MAPS } from '../shared/catalog';
import type { MatchReplay } from '../shared/types';
import { HeroineAvatar } from './HeroineAvatar';

interface ReplaysModalProps {
  replays: MatchReplay[];
  onWatchReplay: (replay: MatchReplay, startTurnIndex?: number) => void;
  onToggleStar: (replayId: string) => void;
  onDeleteReplay: (replayId: string) => void;
  onClose: () => void;
}

function formatReplayTimestamp(iso: string): string {
  try {
    const dt = new Date(iso);
    return dt.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ReplaysModal({
  replays,
  onWatchReplay,
  onToggleStar,
  onDeleteReplay,
  onClose,
}: ReplaysModalProps) {
  return (
    <div className="fixed inset-0 z-40 bg-[#050b14]/88 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-3xl bg-[#0c192b] border border-slate-700/80 rounded-2xl overflow-hidden shadow-2xl my-auto">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-700/70">
          <div className="flex items-center gap-3">
            <Film className="w-5 h-5 text-emerald-300" />
            <div>
              <h2 className="font-[var(--font-display)] text-xl font-bold text-white">
                Match Replays
              </h2>
              <p className="text-xs text-slate-400">
                Review full battles or jump straight to your highest-impact artillery shots
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Match Replays"
            className="h-10 w-10 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 max-h-[72vh] overflow-y-auto space-y-3">
          {replays.length === 0 ? (
            <div className="text-center py-12 px-4 bg-[#081322] border border-slate-700/60 rounded-xl">
              <Film className="w-9 h-9 text-slate-500 mx-auto mb-3" />
              <div className="text-sm font-bold text-white">No saved match replays yet</div>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                Complete any solo, local 2P, or online match and your turns, craters, and top artillery shots are recorded automatically.
              </p>
            </div>
          ) : (
            replays.map((replay) => {
              const mapName = MAPS.find((m) => m.id === replay.mapId)?.name || replay.mapId;
              const modeLabel =
                replay.mode === 'solo_ai'
                  ? `Solo (${replay.difficulty})`
                  : replay.mode === 'local_versus'
                  ? 'Local 2P'
                  : replay.mode === 'online_ranked'
                  ? 'Online Ranked'
                  : 'Online Casual';
              const hasBestHighlight =
                Boolean(replay.bestShotSummary) && replay.turns.length > 0;

              return (
                <div
                  key={replay.id}
                  className="bg-[#081322] border border-slate-700/70 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <HeroineAvatar
                      member={replay.mvpConfig}
                      size="md"
                      pose={replay.won ? 'victory' : 'idle'}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold text-white">
                        <span
                          className={
                            replay.winnerTeam === 'draw'
                              ? 'text-slate-300'
                              : replay.won
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                          }
                        >
                          {replay.winnerTeam === 'draw'
                            ? 'Draw'
                            : replay.won
                            ? 'Victory'
                            : 'Defeat'}
                        </span>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <span className="truncate">{mapName}</span>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <span className="font-[var(--font-mono)] text-xs text-slate-300 tabular-nums">
                          {replay.turns.length} Turns
                        </span>
                      </div>

                      <div className="mt-1 text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="capitalize">{modeLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {replay.team0Label} vs {replay.team1Label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-[var(--font-mono)] tabular-nums">
                          {replay.team0Damage} DMG
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatReplayTimestamp(replay.recordedAt)}</span>
                      </div>

                      {replay.bestShotSummary && (
                        <div className="mt-2 flex items-center gap-1.5 text-xs text-amber-200 font-medium">
                          <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                          <span className="truncate">Best Shot: {replay.bestShotSummary}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleStar(replay.id)}
                      aria-label={replay.starred ? 'Unpin replay' : 'Pin favorite replay'}
                      title={replay.starred ? 'Pinned favorite' : 'Pin favorite'}
                      className={`h-10 w-10 rounded-lg border flex items-center justify-center cursor-pointer ${
                        replay.starred
                          ? 'bg-amber-500/20 border-amber-400/70 text-amber-300'
                          : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-amber-200'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${replay.starred ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteReplay(replay.id)}
                      aria-label="Delete replay"
                      title="Remove replay"
                      className="h-10 w-10 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-rose-300 hover:border-rose-400/60 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    {hasBestHighlight && (
                      <button
                        type="button"
                        onClick={() => onWatchReplay(replay, replay.bestTurnIndex)}
                        className="h-10 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#07101c] font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Flame className="w-3.5 h-3.5" />
                        <span>Best Shot</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onWatchReplay(replay, 0)}
                      className="h-10 px-3.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#07101c] font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Watch</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
