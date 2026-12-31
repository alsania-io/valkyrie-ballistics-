import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Crosshair,
  Film,
  Flame,
  Home,
  RotateCcw,
  Skull,
  Target,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MAPS } from '../shared/catalog';
import type { HeroineMatchStat, MatchReplay, MatchSummary } from '../shared/types';
import { HeroineAvatar } from './HeroineAvatar';

type MetricView = 'overview' | 'damage' | 'shots' | 'accuracy';
type SquadFilter = 'all' | 'team0' | 'team1';

interface MatchBreakdownModalProps {
  summary: MatchSummary;
  latestReplay: MatchReplay | null;
  isOnlineMode: boolean;
  rematchLabel?: string;
  rematchDisabled?: boolean;
  onBackToSummary: () => void;
  onWatchReplay: () => void;
  onPlayAgain: () => void;
  onReturnHome: () => void;
}

interface TooltipPayloadEntry {
  payload?: HeroineMatchStat;
}

function BreakdownTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-[#07101c] border border-slate-600/80 rounded-xl px-3.5 py-3 shadow-2xl min-w-[210px]">
      <div className="flex items-center gap-2.5 pb-2 border-b border-slate-700/70">
        <HeroineAvatar
          member={row.config}
          size="xs"
          pose={row.damageDealt > 0 ? 'victory' : 'idle'}
        />
        <div className="min-w-0">
          <div className="text-xs font-bold text-white truncate">{row.name}</div>
          <div
            className={`text-[11px] font-medium truncate ${
              row.team === 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {row.teamLabel}
          </div>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        <span className="text-slate-400">Damage Dealt</span>
        <span className="text-right font-[var(--font-mono)] font-bold text-emerald-300 tabular-nums">
          {row.damageDealt} DMG
        </span>

        <span className="text-slate-400">Shots Fired</span>
        <span className="text-right font-[var(--font-mono)] font-bold text-amber-300 tabular-nums">
          {row.shotsFired}
        </span>

        <span className="text-slate-400">Accuracy</span>
        <span className="text-right font-[var(--font-mono)] font-bold text-sky-300 tabular-nums">
          {row.accuracy}% ({row.shotsHit}/{row.shotsFired})
        </span>

        <span className="text-slate-400">Eliminations</span>
        <span className="text-right font-[var(--font-mono)] font-bold text-white tabular-nums">
          {row.eliminations} KO
        </span>
      </div>
    </div>
  );
}

export function MatchBreakdownModal({
  summary,
  latestReplay,
  isOnlineMode,
  rematchLabel,
  rematchDisabled,
  onBackToSummary,
  onWatchReplay,
  onPlayAgain,
  onReturnHome,
}: MatchBreakdownModalProps) {
  const [metricView, setMetricView] = useState<MetricView>('overview');
  const [squadFilter, setSquadFilter] = useState<SquadFilter>('all');
  const [selectedHeroineId, setSelectedHeroineId] = useState<string | null>(null);

  const mapName = MAPS.find((m) => m.id === summary.mapId)?.name || summary.mapId;

  const filteredStats = useMemo(() => {
    if (squadFilter === 'team0') return summary.heroineStats.filter((h) => h.team === 0);
    if (squadFilter === 'team1') return summary.heroineStats.filter((h) => h.team === 1);
    return summary.heroineStats;
  }, [summary.heroineStats, squadFilter]);

  const maxShots = useMemo(
    () => Math.max(4, ...filteredStats.map((h) => h.shotsFired)),
    [filteredStats]
  );

  const totals = useMemo(() => {
    const shots = filteredStats.reduce((s, h) => s + h.shotsFired, 0);
    const hits = filteredStats.reduce((s, h) => s + h.shotsHit, 0);
    const dmg = filteredStats.reduce((s, h) => s + h.damageDealt, 0);
    const kos = filteredStats.reduce((s, h) => s + h.eliminations, 0);
    return {
      shots,
      hits,
      dmg,
      kos,
      accuracy: shots > 0 ? Math.round((hits / shots) * 100) : 0,
    };
  }, [filteredStats]);

  const selectedHeroine = useMemo(
    () => summary.heroineStats.find((h) => h.id === selectedHeroineId) || null,
    [summary.heroineStats, selectedHeroineId]
  );

  return (
    <div className="fixed inset-0 z-40 bg-[#050b14]/90 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-5xl bg-[#0c192b] border border-slate-700/80 rounded-2xl overflow-hidden shadow-2xl my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-700/70">
          <div className="flex items-center gap-3 min-w-0">
            <BarChart3 className="w-5 h-5 text-emerald-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[var(--font-display)] text-xl font-bold text-white truncate">
                Post-Match Combat Breakdown
              </h2>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                <span
                  className={
                    summary.winnerTeam === 'draw'
                      ? 'text-slate-300 font-semibold'
                      : summary.won
                      ? 'text-emerald-300 font-semibold'
                      : 'text-rose-300 font-semibold'
                  }
                >
                  {summary.winnerTeam === 'draw'
                    ? 'Match Drawn'
                    : summary.won
                    ? 'Victory'
                    : 'Defeat'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{mapName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-[var(--font-mono)] tabular-nums">
                  {summary.turnsPlayed} Turns
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-[var(--font-mono)] tabular-nums">
                  MVP {summary.mvpName} ({summary.mvpDamage} DMG)
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToSummary}
            className="h-10 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Summary</span>
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {/* Interactive filter + metric selector bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-lg bg-[#081322] border border-slate-700/70 overflow-x-auto max-w-full">
              {(
                [
                  { id: 'overview', label: 'All Metrics' },
                  { id: 'damage', label: 'Damage Dealt' },
                  { id: 'shots', label: 'Shots Fired' },
                  { id: 'accuracy', label: 'Accuracy %' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMetricView(tab.id)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    metricView === tab.id
                      ? 'bg-emerald-400 text-[#07101c]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center p-1 rounded-lg bg-[#081322] border border-slate-700/70">
              {(
                [
                  { id: 'all', label: 'All Heroines' },
                  { id: 'team0', label: summary.team0Label },
                  { id: 'team1', label: summary.team1Label },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSquadFilter(tab.id);
                    setSelectedHeroineId(null);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[140px] truncate ${
                    squadFilter === tab.id
                      ? 'bg-slate-200 text-[#07101c]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#081322] border border-slate-700/70 rounded-xl px-4 py-3">
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>Total Damage</span>
              </div>
              <div className="mt-1 font-[var(--font-mono)] text-xl font-bold text-emerald-300 tabular-nums">
                {totals.dmg}
              </div>
            </div>

            <div className="bg-[#081322] border border-slate-700/70 rounded-xl px-4 py-3">
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Shots Fired</span>
              </div>
              <div className="mt-1 font-[var(--font-mono)] text-xl font-bold text-amber-300 tabular-nums">
                {totals.shots}
              </div>
            </div>

            <div className="bg-[#081322] border border-slate-700/70 rounded-xl px-4 py-3">
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span>Overall Accuracy</span>
              </div>
              <div className="mt-1 font-[var(--font-mono)] text-xl font-bold text-sky-300 tabular-nums">
                {totals.accuracy}%
                <span className="ml-1.5 text-xs font-normal text-slate-400">
                  ({totals.hits}/{totals.shots})
                </span>
              </div>
            </div>

            <div className="bg-[#081322] border border-slate-700/70 rounded-xl px-4 py-3">
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <Skull className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                <span>Eliminations</span>
              </div>
              <div className="mt-1 font-[var(--font-mono)] text-xl font-bold text-white tabular-nums">
                {totals.kos}
              </div>
            </div>
          </div>

          {/* Interactive Recharts Bar Chart */}
          <div className="bg-[#081322] border border-slate-700/70 rounded-xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  {metricView === 'overview'
                    ? 'Damage Dealt, Shots Fired & Accuracy by Heroine'
                    : metricView === 'damage'
                    ? 'Damage Dealt per Heroine'
                    : metricView === 'shots'
                    ? 'Shots Fired per Heroine'
                    : 'Shot Accuracy (%) per Heroine'}
                </h3>
                <p className="text-xs text-slate-400">
                  Hover or click any heroine bar to inspect detailed match accuracy and hit telemetry
                </p>
              </div>
              {selectedHeroine && (
                <button
                  type="button"
                  onClick={() => setSelectedHeroineId(null)}
                  className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 underline underline-offset-2 cursor-pointer"
                >
                  Clear selection ({selectedHeroine.name})
                </button>
              )}
            </div>

            <div className="w-full h-[270px] sm:h-[310px]">
              <ResponsiveContainer width="100%" height="100%">
                {metricView === 'overview' ? (
                  <BarChart
                    data={filteredStats}
                    margin={{ top: 12, right: 12, left: 0, bottom: 8 }}
                    onClick={(state) => {
                      const activeLabel = state?.activeLabel;
                      if (typeof activeLabel === 'string') {
                        const hit = filteredStats.find((h) => h.name === activeLabel);
                        if (hit) {
                          setSelectedHeroineId((prev) => (prev === hit.id ? null : hit.id));
                        }
                      }
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#cbd5e1', fontSize: 12 }}
                      axisLine={{ stroke: '#334155' }}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="dmg"
                      tick={{ fill: '#6ee7b7', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <YAxis
                      yAxisId="acc"
                      orientation="right"
                      domain={[0, 100]}
                      unit="%"
                      tick={{ fill: '#7dd3fc', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis yAxisId="shots" hide domain={[0, maxShots]} />
                    <Tooltip
                      content={<BreakdownTooltip />}
                      cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '12px', paddingTop: '8px', color: '#cbd5e1' }}
                    />
                    <Bar
                      yAxisId="dmg"
                      dataKey="damageDealt"
                      name="Damage Dealt"
                      fill="#34d399"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={32}
                    >
                      {filteredStats.map((entry) => (
                        <Cell
                          key={`dmg-${entry.id}`}
                          fillOpacity={
                            selectedHeroineId && selectedHeroineId !== entry.id ? 0.38 : 1
                          }
                        />
                      ))}
                    </Bar>
                    <Bar
                      yAxisId="shots"
                      dataKey="shotsFired"
                      name="Shots Fired"
                      fill="#fbbf24"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={32}
                    >
                      {filteredStats.map((entry) => (
                        <Cell
                          key={`shots-${entry.id}`}
                          fillOpacity={
                            selectedHeroineId && selectedHeroineId !== entry.id ? 0.38 : 1
                          }
                        />
                      ))}
                    </Bar>
                    <Bar
                      yAxisId="acc"
                      dataKey="accuracy"
                      name="Accuracy %"
                      fill="#38bdf8"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={32}
                    >
                      {filteredStats.map((entry) => (
                        <Cell
                          key={`acc-${entry.id}`}
                          fillOpacity={
                            selectedHeroineId && selectedHeroineId !== entry.id ? 0.38 : 1
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                ) : (
                  <BarChart
                    data={filteredStats}
                    margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
                    onClick={(state) => {
                      const activeLabel = state?.activeLabel;
                      if (typeof activeLabel === 'string') {
                        const hit = filteredStats.find((h) => h.name === activeLabel);
                        if (hit) {
                          setSelectedHeroineId((prev) => (prev === hit.id ? null : hit.id));
                        }
                      }
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#cbd5e1', fontSize: 12 }}
                      axisLine={{ stroke: '#334155' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={metricView === 'accuracy' ? [0, 100] : [0, 'auto']}
                      unit={metricView === 'accuracy' ? '%' : ''}
                      tick={{ fill: '#cbd5e1', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip
                      content={<BreakdownTooltip />}
                      cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    />
                    <Bar
                      dataKey={
                        metricView === 'damage'
                          ? 'damageDealt'
                          : metricView === 'shots'
                          ? 'shotsFired'
                          : 'accuracy'
                      }
                      name={
                        metricView === 'damage'
                          ? 'Damage Dealt'
                          : metricView === 'shots'
                          ? 'Shots Fired'
                          : 'Accuracy %'
                      }
                      radius={[5, 5, 0, 0]}
                      maxBarSize={48}
                    >
                      {filteredStats.map((entry) => (
                        <Cell
                          key={`single-${entry.id}`}
                          fill={entry.team === 0 ? '#34d399' : '#fb7185'}
                          fillOpacity={
                            selectedHeroineId && selectedHeroineId !== entry.id ? 0.35 : 1
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>

          {/* Per-Heroine Tabular Breakdown */}
          <div className="bg-[#081322] border border-slate-700/70 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-700/70 text-slate-400">
                    <th className="py-3 px-4 font-semibold">Heroine</th>
                    <th className="py-3 px-3 font-semibold">Squad</th>
                    <th className="py-3 px-3 font-semibold text-right">Damage</th>
                    <th className="py-3 px-3 font-semibold text-right">Shots</th>
                    <th className="py-3 px-3 font-semibold text-right">Hits</th>
                    <th className="py-3 px-3 font-semibold text-right">Accuracy</th>
                    <th className="py-3 px-3 font-semibold text-right">KOs</th>
                    <th className="py-3 px-4 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredStats.map((row) => {
                    const isSelected = selectedHeroineId === row.id;
                    return (
                      <tr
                        key={row.id}
                        onClick={() =>
                          setSelectedHeroineId((prev) => (prev === row.id ? null : row.id))
                        }
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-emerald-500/12' : 'hover:bg-slate-800/45'
                        }`}
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <HeroineAvatar
                              member={row.config}
                              size="xs"
                              pose={row.alive ? 'idle' : 'hit'}
                            />
                            <span className="font-bold text-white whitespace-nowrap">
                              {row.name}
                            </span>
                          </div>
                        </td>
                        <td
                          className={`py-2.5 px-3 font-medium whitespace-nowrap ${
                            row.team === 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {row.teamLabel}
                        </td>
                        <td className="py-2.5 px-3 text-right font-[var(--font-mono)] font-bold text-emerald-300 tabular-nums">
                          {row.damageDealt}
                        </td>
                        <td className="py-2.5 px-3 text-right font-[var(--font-mono)] text-amber-200 tabular-nums">
                          {row.shotsFired}
                        </td>
                        <td className="py-2.5 px-3 text-right font-[var(--font-mono)] text-slate-200 tabular-nums">
                          {row.shotsHit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-[var(--font-mono)] font-bold text-sky-300 tabular-nums">
                          {row.accuracy}%
                        </td>
                        <td className="py-2.5 px-3 text-right font-[var(--font-mono)] text-white tabular-nums">
                          {row.eliminations}
                        </td>
                        <td className="py-2.5 px-4 text-right font-[var(--font-mono)] tabular-nums whitespace-nowrap">
                          {row.alive ? (
                            <span className="text-emerald-300">{row.hpRemaining} HP</span>
                          ) : (
                            <span className="text-rose-400">Eliminated</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {latestReplay && (
                <button
                  type="button"
                  onClick={onWatchReplay}
                  className="h-11 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-emerald-400/50 text-emerald-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Film className="w-4 h-4" />
                  <span>Watch Replay</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={rematchDisabled}
                onClick={onPlayAgain}
                className="h-11 px-5 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:bg-slate-700 disabled:text-emerald-200 text-[#07101c] font-bold text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isOnlineMode ? rematchLabel || 'Online Rematch' : 'Play Again'}</span>
              </button>
              <button
                type="button"
                onClick={onReturnHome}
                className="h-11 px-4 rounded-lg border border-slate-600 hover:bg-slate-800 text-slate-200 font-semibold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Home className="w-4 h-4" />
                <span>Menu</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
