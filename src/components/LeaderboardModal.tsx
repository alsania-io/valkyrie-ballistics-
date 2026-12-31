import { useEffect, useState } from 'react';
import { Award, Check, RefreshCw, Trophy, X } from 'lucide-react';
import { PORTRAITS, SEASON_NAME, SEASON_REWARDS } from '../shared/catalog';
import type { LeaderboardEntry, RankTier } from '../shared/types';
import { fetchGlobalLeaderboard } from '../net/firebaseService';
import { PlayerAvatar } from './PlayerAvatar';

interface LeaderboardModalProps {
  currentUserId: string | null;
  callsign: string;
  avatarUrl?: string;
  rating: number;
  wins: number;
  losses: number;
  tier: RankTier;
  claimedRewards: string[];
  isSignedIn: boolean;
  onClaimReward: (rewardId: string) => Promise<void>;
  onInspectPlayer?: (entry: LeaderboardEntry) => void;
  onSignIn: () => void;
  onClose: () => void;
}

export function LeaderboardModal({
  currentUserId,
  callsign,
  avatarUrl,
  rating,
  wins,
  losses,
  tier,
  claimedRewards,
  isSignedIn,
  onClaimReward,
  onInspectPlayer,
  onSignIn,
  onClose,
}: LeaderboardModalProps) {
  const [tab, setTab] = useState<'rankings' | 'rewards'>('rankings');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const loadRankings = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchGlobalLeaderboard();
      setEntries(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load rankings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRankings();
  }, []);

  const handleClaim = async (id: string) => {
    setClaimingId(id);
    try {
      await onClaimReward(id);
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#050b14]/88 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-3xl bg-[#0c192b] border border-slate-700/80 rounded-2xl overflow-hidden shadow-2xl my-auto">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-700/70">
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-[var(--font-display)] text-xl font-bold text-white">
                Global Rankings &amp; Rewards
              </h2>
              <p className="text-xs text-slate-400">{SEASON_NAME}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Leaderboard"
            className="h-10 w-10 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Player standing summary */}
        <div className="px-5 sm:px-6 py-3.5 bg-[#081322] border-b border-slate-700/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-slate-200 min-w-0">
            <PlayerAvatar src={avatarUrl} alt={callsign} size="xs" />
            <div className="truncate">
              <span className="font-bold text-white">{callsign}</span>
              <span className="mx-2 text-slate-500">·</span>
              <span className="text-emerald-300 font-semibold">{tier}</span>
              <span className="mx-2 text-slate-500">·</span>
              <span className="font-[var(--font-mono)] tabular-nums text-white">{rating} MMR</span>
              <span className="mx-2 text-slate-500">·</span>
              <span className="font-[var(--font-mono)] tabular-nums text-slate-300">{wins}W–{losses}L</span>
            </div>
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-[#0c192b] border border-slate-700/70">
            <button
              type="button"
              onClick={() => setTab('rankings')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === 'rankings' ? 'bg-emerald-500 text-[#07101c]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => setTab('rewards')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === 'rewards' ? 'bg-amber-400 text-[#07101c]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Season Rewards
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 max-h-[60vh] overflow-y-auto">
          {tab === 'rankings' ? (
            <div className="space-y-3">
              {!isSignedIn && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-100">
                  <span>Sign in with Google to publish your rating to the live global leaderboard.</span>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="h-8 px-3.5 rounded-md bg-emerald-400 text-[#07101c] font-semibold cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Top 25 Commanders</span>
                <button
                  type="button"
                  onClick={loadRankings}
                  className="text-xs text-emerald-300 hover:text-emerald-200 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              </div>

              {loading ? (
                <div className="py-12 text-center text-sm text-slate-400">Loading global standings…</div>
              ) : error ? (
                <div className="py-8 px-4 text-center text-xs text-rose-300 bg-rose-500/10 rounded-xl border border-rose-500/30">
                  {error}
                </div>
              ) : entries.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  No ranked entries yet this season. Sign in and play a match to claim #1!
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-700/70 rounded-xl">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#081322] text-xs text-slate-400">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">#</th>
                        <th className="py-2.5 px-3 font-semibold">Commander</th>
                        <th className="py-2.5 px-3 font-semibold">Tier</th>
                        <th className="py-2.5 px-3 font-semibold text-right">MMR</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Record</th>
                        <th className="py-2.5 px-3 font-semibold text-right hidden sm:table-cell">Damage</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Profile</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {entries.map((row, idx) => {
                        const isMe = currentUserId && row.userId === currentUserId;
                        return (
                          <tr
                            key={row.userId}
                            onClick={() => onInspectPlayer?.(row)}
                            className={`${
                              isMe ? 'bg-emerald-500/12' : 'bg-[#0c192b]'
                            } hover:bg-slate-800/60 transition-colors cursor-pointer`}
                          >
                            <td className="py-2.5 px-3 font-[var(--font-mono)] tabular-nums text-slate-300">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-white">
                              <div className="flex items-center gap-2.5">
                                <PlayerAvatar
                                  src={row.avatarUrl || row.featuredHeroine?.portraitUrl || PORTRAITS.nova}
                                  alt={row.callsign}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div>
                                    {row.callsign}
                                    {isMe && <span className="ml-2 text-[11px] text-emerald-300 font-normal">You</span>}
                                  </div>
                                  {row.titleTag && (
                                    <div className="text-[11px] text-slate-400 font-normal truncate max-w-[170px]">
                                      {row.titleTag}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-xs text-slate-300">{row.tier}</td>
                            <td className="py-2.5 px-3 font-[var(--font-mono)] tabular-nums text-right text-emerald-300 font-bold">
                              {row.rating}
                            </td>
                            <td className="py-2.5 px-3 font-[var(--font-mono)] tabular-nums text-right text-slate-300 text-xs">
                              {row.wins}–{row.losses}
                            </td>
                            <td className="py-2.5 px-3 font-[var(--font-mono)] tabular-nums text-right text-slate-400 text-xs hidden sm:table-cell">
                              {row.damageDealt.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onInspectPlayer?.(row);
                                }}
                                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-400/60 text-[11px] font-semibold text-emerald-200 cursor-pointer"
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {SEASON_REWARDS.map((r) => {
                const unlocked = rating >= r.minRating;
                const claimed = claimedRewards.includes(r.id);
                return (
                  <div
                    key={r.id}
                    className={`flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border ${
                      unlocked
                        ? 'bg-[#081322] border-emerald-500/40'
                        : 'bg-[#081322]/60 border-slate-700/60 opacity-80'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${r.accent}22`, color: r.accent }}
                      >
                        <Award className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white">
                          {r.title}
                          <span className="ml-2 font-[var(--font-mono)] text-xs font-normal text-slate-400 tabular-nums">
                            {r.minRating} MMR
                          </span>
                        </div>
                        <div className="text-xs text-slate-300">{r.reward}</div>
                      </div>
                    </div>

                    {claimed ? (
                      <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1">
                        <Check className="w-4 h-4" />
                        Claimed
                      </span>
                    ) : unlocked ? (
                      <button
                        type="button"
                        disabled={claimingId === r.id}
                        onClick={() => handleClaim(r.id)}
                        className="h-9 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#07101c] font-semibold text-xs cursor-pointer disabled:opacity-60"
                      >
                        {claimingId === r.id ? 'Claiming…' : 'Claim Reward'}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400 font-[var(--font-mono)] tabular-nums">
                        Need +{r.minRating - rating} MMR
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
