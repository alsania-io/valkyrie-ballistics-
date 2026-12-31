import { useEffect, useState } from 'react';
import { Check, Clock, Coins, Crosshair, Flame, Shield, Sparkles, Trophy, X, Zap } from 'lucide-react';
import { OUTFIT_STYLES, TACTICAL_ITEM_MAP } from '../shared/catalog';
import {
  DAILY_ALL_BONUS_CONSUMABLE,
  DAILY_ALL_BONUS_ID,
  DAILY_ALL_BONUS_TOKENS,
  getDailyQuestsForDate,
  MISSION_BOUNTIES,
  normalizeQuestStateForToday,
} from '../shared/quests';
import type { QuestProgressState, SquadMemberConfig } from '../shared/types';
import { HeroineCanvasPreview } from './HeroineCanvasPreview';

interface QuestsModalProps {
  quests: QuestProgressState;
  tokens: number;
  unlockedOutfits: string[];
  leadHeroine: SquadMemberConfig;
  busyId: string | null;
  onClaimDaily: (questId: string) => Promise<void>;
  onClaimBounty: (bountyId: string) => Promise<void>;
  onOpenArmory: () => void;
  onOpenShop: () => void;
  onClose: () => void;
}

type QuestsTab = 'daily' | 'bounties';

function getMidnightCountdownText(): string {
  const now = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}

export function QuestsModal({
  quests: rawQuests,
  tokens,
  unlockedOutfits,
  leadHeroine,
  busyId,
  onClaimDaily,
  onClaimBounty,
  onOpenArmory,
  onOpenShop,
  onClose,
}: QuestsModalProps) {
  const [tab, setTab] = useState<QuestsTab>('daily');
  const [countdown, setCountdown] = useState<string>(() => getMidnightCountdownText());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(getMidnightCountdownText());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const quests = normalizeQuestStateForToday(rawQuests);
  const dailyList = getDailyQuestsForDate(quests.dailyDate);

  const completedDailyCount = dailyList.filter(
    (q) => (quests.dailyProgress[q.id] || 0) >= q.target
  ).length;
  const readyDailyCount =
    dailyList.filter(
      (q) => (quests.dailyProgress[q.id] || 0) >= q.target && !quests.dailyClaimed.includes(q.id)
    ).length +
    (completedDailyCount === dailyList.length && !quests.dailyClaimed.includes(DAILY_ALL_BONUS_ID)
      ? 1
      : 0);

  const readyBountyCount = MISSION_BOUNTIES.filter(
    (b) => (quests.bountyProgress[b.id] || 0) >= b.target && !quests.bountyClaimed.includes(b.id)
  ).length;

  const allDailyComplete = completedDailyCount >= dailyList.length;
  const bonusClaimed = quests.dailyClaimed.includes(DAILY_ALL_BONUS_ID);
  const bonusItem = TACTICAL_ITEM_MAP[DAILY_ALL_BONUS_CONSUMABLE.id];

  return (
    <div className="fixed inset-0 z-40 bg-[#050b14]/88 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl bg-[#0c192b] border border-slate-700/80 rounded-2xl overflow-hidden shadow-2xl my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-700/70">
          <div className="flex items-center gap-3">
            <Crosshair className="w-5 h-5 text-emerald-300 shrink-0" />
            <div>
              <h2 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-white">
                Combat Quests &amp; Mission Bounties
              </h2>
              <p className="text-xs text-slate-400">
                Complete objectives in Solo AI or Online battles to earn bonus tokens and rare outfits.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081322] border border-amber-400/40 text-amber-200 font-[var(--font-mono)] text-sm font-bold tabular-nums">
              <Coins className="w-4 h-4 text-amber-300" />
              <span>{tokens}</span>
              <span className="text-[10px] font-sans font-semibold text-amber-300/80">TKN</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Quests"
              className="h-10 w-10 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Bar + Reset Timer */}
        <div className="px-5 sm:px-6 pt-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="inline-flex items-center p-1 rounded-lg bg-[#081322] border border-slate-700/70">
            <button
              type="button"
              onClick={() => setTab('daily')}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 tabular-nums ${
                tab === 'daily'
                  ? 'bg-emerald-500 text-[#07101c]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <span>Daily Quests ({completedDailyCount}/3)</span>
              {readyDailyCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    tab === 'daily'
                      ? 'bg-[#07101c] text-emerald-300'
                      : 'bg-amber-400 text-[#07101c]'
                  }`}
                >
                  {readyDailyCount} Ready
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('bounties')}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 tabular-nums ${
                tab === 'bounties'
                  ? 'bg-emerald-500 text-[#07101c]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <span>Mission Bounties ({quests.bountyClaimed.length}/{MISSION_BOUNTIES.length})</span>
              {readyBountyCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    tab === 'bounties'
                      ? 'bg-[#07101c] text-emerald-300'
                      : 'bg-amber-400 text-[#07101c]'
                  }`}
                >
                  {readyBountyCount} Ready
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-400 tabular-nums">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-300" />
              Daily reset in {countdown}
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 max-h-[66vh] overflow-y-auto space-y-4">
          {tab === 'daily' && (
            <>
              {/* Daily Full-Clear Bonus Card */}
              <div
                className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
                  allDailyComplete && !bonusClaimed
                    ? 'bg-amber-500/12 border-amber-400/60'
                    : 'bg-[#081322] border-slate-700/80'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                    <Trophy className="w-5 h-5 text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">Daily Full-Clear Bonus</span>
                      <span className="text-[11px] font-[var(--font-mono)] font-bold text-amber-300 tabular-nums">
                        {completedDailyCount}/3 Completed
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Finish all 3 daily combat quests today to claim +{DAILY_ALL_BONUS_TOKENS} TKN and +
                      {DAILY_ALL_BONUS_CONSUMABLE.qty} {bonusItem.name}.
                    </p>
                  </div>
                </div>

                {bonusClaimed ? (
                  <span className="h-10 px-4 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0">
                    <Check className="w-4 h-4" />
                    <span>Bonus Claimed</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!allDailyComplete || busyId === DAILY_ALL_BONUS_ID}
                    onClick={() => void onClaimDaily(DAILY_ALL_BONUS_ID)}
                    className={`h-10 px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                      allDailyComplete
                        ? 'bg-amber-400 hover:bg-amber-300 text-[#07101c]'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>
                      {busyId === DAILY_ALL_BONUS_ID
                        ? 'Claiming…'
                        : allDailyComplete
                        ? `Claim +${DAILY_ALL_BONUS_TOKENS} TKN`
                        : 'Complete 3/3 Quests'}
                    </span>
                  </button>
                )}
              </div>

              {/* Individual Daily Quests */}
              <div className="space-y-3">
                {dailyList.map((q) => {
                  const prog = Math.min(q.target, quests.dailyProgress[q.id] || 0);
                  const pct = Math.min(100, Math.round((prog / q.target) * 100));
                  const done = prog >= q.target;
                  const claimed = quests.dailyClaimed.includes(q.id);
                  const isBusy = busyId === q.id;

                  return (
                    <div
                      key={q.id}
                      className={`rounded-xl border p-4 transition-colors ${
                        done && !claimed
                          ? 'bg-emerald-500/10 border-emerald-400/55'
                          : 'bg-[#081322] border-slate-700/80'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: q.accent }}
                            />
                            <h3 className="text-sm font-bold text-white">{q.title}</h3>
                            <span className="font-[var(--font-mono)] text-xs font-bold text-amber-300 tabular-nums">
                              +{q.tokenReward} TKN
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 mt-1">{q.description}</p>
                        </div>

                        {claimed ? (
                          <span className="h-10 px-4 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0">
                            <Check className="w-4 h-4" />
                            <span>Claimed</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!done || isBusy}
                            onClick={() => void onClaimDaily(q.id)}
                            className={`h-10 px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                              done
                                ? 'bg-emerald-400 hover:bg-emerald-300 text-[#07101c]'
                                : 'bg-slate-800 text-slate-400 border border-slate-700'
                            }`}
                          >
                            <Coins className="w-3.5 h-3.5" />
                            <span>
                              {isBusy
                                ? 'Claiming…'
                                : done
                                ? `Claim +${q.tokenReward} TKN`
                                : `${prog} / ${q.target}`}
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="mt-3 flex items-center gap-3">
                        <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, backgroundColor: q.accent }}
                          />
                        </div>
                        <span className="font-[var(--font-mono)] text-[11px] font-bold text-slate-300 tabular-nums w-20 text-right">
                          {prog} / {q.target}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'bounties' && (
            <div className="space-y-4">
              {MISSION_BOUNTIES.map((b) => {
                const prog = Math.min(b.target, quests.bountyProgress[b.id] || 0);
                const pct = Math.min(100, Math.round((prog / b.target) * 100));
                const done = prog >= b.target;
                const claimed = quests.bountyClaimed.includes(b.id);
                const isBusy = busyId === b.id;

                const outfitStyle = b.unlockOutfit
                  ? OUTFIT_STYLES.find((o) => o.id === b.unlockOutfit)
                  : undefined;
                const consumableDef = b.grantConsumable
                  ? TACTICAL_ITEM_MAP[b.grantConsumable.id]
                  : undefined;
                const outfitAlreadyOwned = b.unlockOutfit
                  ? unlockedOutfits.includes(b.unlockOutfit)
                  : false;

                return (
                  <div
                    key={b.id}
                    className={`rounded-xl border p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-center ${
                      done && !claimed
                        ? 'bg-emerald-500/10 border-emerald-400/60'
                        : 'bg-[#081322] border-slate-700/80'
                    }`}
                  >
                    {/* Visual Reward Showcase */}
                    {b.unlockOutfit ? (
                      <div className="flex flex-col items-center shrink-0 w-44">
                        <div className="w-full">
                          <HeroineCanvasPreview
                            member={{
                              ...leadHeroine,
                              outfit: b.unlockOutfit,
                            }}
                            pose={done ? 'victory' : 'idle'}
                          />
                        </div>
                        <span className="mt-1.5 text-[11px] font-bold text-amber-300 flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          <span>{outfitStyle?.label || b.unlockOutfit}</span>
                        </span>
                      </div>
                    ) : (
                      <div className="w-28 h-28 rounded-xl bg-[#0c192b] border border-amber-400/40 flex flex-col items-center justify-center p-3 text-center shrink-0">
                        <Zap className="w-7 h-7 text-amber-300 mb-1.5" />
                        <div className="text-xs font-bold text-white leading-tight">
                          +{b.grantConsumable?.qty} {consumableDef?.name}
                        </div>
                        <div className="text-[10px] text-amber-300 mt-0.5">Tactical Crate</div>
                      </div>
                    )}

                    {/* Bounty Details & Progress */}
                    <div className="flex-1 min-w-0 w-full">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div
                            className="text-[11px] font-bold uppercase tracking-wider"
                            style={{ color: b.accent }}
                          >
                            {b.subtitle} · Rare Contract
                          </div>
                          <h3 className="font-[var(--font-display)] text-lg font-bold text-white">
                            {b.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-400/40 font-[var(--font-mono)] text-xs font-bold text-amber-300 tabular-nums">
                            +{b.tokenReward} TKN
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 mt-1.5">{b.description}</p>

                      <div className="mt-3 flex items-center gap-3">
                        <div className="flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, backgroundColor: b.accent }}
                          />
                        </div>
                        <span className="font-[var(--font-mono)] text-xs font-bold text-slate-200 tabular-nums w-24 text-right">
                          {prog} / {b.target}
                        </span>
                      </div>

                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-slate-300 flex items-center gap-1.5">
                          <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                          <span>
                            Reward:{' '}
                            <strong className="text-white">+{b.tokenReward} TKN</strong>
                            {outfitStyle && (
                              <>
                                {' & '}
                                <strong className="text-emerald-300">{outfitStyle.label} Outfit</strong>
                              </>
                            )}
                            {consumableDef && b.grantConsumable && (
                              <>
                                {' & '}
                                <strong className="text-amber-300">
                                  +{b.grantConsumable.qty} {consumableDef.name}
                                </strong>
                              </>
                            )}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {claimed ? (
                            <>
                              <span className="h-10 px-3.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap">
                                <Check className="w-4 h-4" />
                                <span>Contract Completed</span>
                              </span>
                              {b.unlockOutfit && outfitAlreadyOwned && (
                                <button
                                  type="button"
                                  onClick={onOpenArmory}
                                  className="h-10 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-emerald-400/50 text-emerald-200 text-xs font-bold whitespace-nowrap cursor-pointer"
                                >
                                  Equip in Armory
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={!done || isBusy}
                              onClick={() => void onClaimBounty(b.id)}
                              className={`h-10 px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${
                                done
                                  ? 'bg-emerald-400 hover:bg-emerald-300 text-[#07101c]'
                                  : 'bg-slate-800 text-slate-400 border border-slate-700'
                              }`}
                            >
                              <Trophy className="w-3.5 h-3.5" />
                              <span>
                                {isBusy
                                  ? 'Claiming…'
                                  : done
                                  ? 'Claim Bounty'
                                  : `${b.target - prog} Remaining`}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer quick links */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-700/70 bg-[#081322]/70 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-400">
            Note: Quests track live in Solo AI &amp; Online duels (disabled in Local 2P hotseat).
          </span>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <button
              type="button"
              onClick={onOpenShop}
              className="text-amber-300 hover:text-amber-200 cursor-pointer whitespace-nowrap"
            >
              Spend Tokens in Shop →
            </button>
            <button
              type="button"
              onClick={onOpenArmory}
              className="text-emerald-300 hover:text-emerald-200 cursor-pointer whitespace-nowrap"
            >
              Equip Outfits in Armory →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
