import { useEffect, useState } from 'react';
import { Coins, Crosshair, Film, LogIn, LogOut, Play, Shield, ShoppingBag, Trophy, User, Users, Volume2, VolumeX, Zap } from 'lucide-react';
import { BET_TIERS, HERO_BACKDROP_URL, MAPS, SEASON_NAME } from '../shared/catalog';
import type { AiDifficulty, MapId, RankTier, SquadMemberConfig } from '../shared/types';
import { HeroineAvatar } from './HeroineAvatar';
import { PlayerAvatar } from './PlayerAvatar';

interface TitleScreenProps {
  callsign: string;
  avatarUrl: string;
  rating: number;
  tier: RankTier;
  tokens: number;
  squad: SquadMemberConfig[];
  selectedMap: MapId;
  squadSize: number;
  difficulty: AiDifficulty;
  aiBetStake: number;
  isSignedIn: boolean;
  isMuted: boolean;
  authBusy: boolean;
  replayCount: number;
  readyQuestCount: number;
  onSelectMap: (id: MapId) => void;
  onSelectSquadSize: (size: number) => void;
  onSelectDifficulty: (d: AiDifficulty) => void;
  onSelectAiBetStake: (stake: number) => void;
  onQuickPlay: () => void;
  onQuickMatch: () => void;
  onLocalVersus: () => void;
  onOpenMultiplayer: () => void;
  onOpenArmory: () => void;
  onOpenShop: () => void;
  onOpenQuests: () => void;
  onOpenProfile: () => void;
  onOpenLeaderboard: () => void;
  onOpenReplays: () => void;
  onToggleMute: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function TitleScreen({
  callsign,
  avatarUrl,
  rating,
  tier,
  tokens,
  squad,
  selectedMap,
  squadSize,
  difficulty,
  aiBetStake,
  isSignedIn,
  isMuted,
  authBusy,
  replayCount,
  readyQuestCount,
  onSelectMap,
  onSelectSquadSize,
  onSelectDifficulty,
  onSelectAiBetStake,
  onQuickPlay,
  onQuickMatch,
  onLocalVersus,
  onOpenMultiplayer,
  onOpenArmory,
  onOpenShop,
  onOpenQuests,
  onOpenProfile,
  onOpenLeaderboard,
  onOpenReplays,
  onToggleMute,
  onSignIn,
  onSignOut,
}: TitleScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        if ((e.target as HTMLElement)?.tagName === 'BUTTON' || (e.target as HTMLElement)?.tagName === 'INPUT') return;
        e.preventDefault();
        onQuickPlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onQuickPlay]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#07101c] flex flex-col justify-between">
      {/* Full-bleed illustrated key-art backdrop */}
      {!imgFailed ? (
        <img
          src={HERO_BACKDROP_URL}
          alt="Emerald coastal skyport floating island tactical arena"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.02]"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-[#061221] via-[#0d2e42] to-[#07101c]" />
      )}

      {/* Measured contrast scrim preserving the twilight sky & skyline */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#07101c]/75 via-[#07101c]/35 to-[#07101c]/92" />

      {/* Minimal top account / audio corner cluster */}
      <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-4 sm:pt-5 gap-4">
        <div className="text-xs sm:text-sm text-emerald-200/90 font-medium tracking-wide whitespace-nowrap">
          {SEASON_NAME}
          <span className="mx-2 text-slate-400" aria-hidden="true">·</span>
          <span className="text-slate-200 tabular-nums">{tier} {rating}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenProfile}
            className="h-10 pl-1.5 pr-3 rounded-lg bg-[#0a1728]/85 border border-slate-600/50 hover:border-emerald-400/70 text-slate-100 hover:text-emerald-200 text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <PlayerAvatar src={avatarUrl} alt={callsign} size="xs" />
            <span className="max-w-[110px] truncate">{callsign}</span>
          </button>
          <button
            type="button"
            onClick={onOpenShop}
            className="h-10 px-3 rounded-lg bg-[#0a1728]/85 border border-amber-400/45 hover:border-amber-300 text-amber-200 font-[var(--font-mono)] text-xs sm:text-sm font-bold flex items-center gap-1.5 tabular-nums cursor-pointer whitespace-nowrap shrink-0"
          >
            <Coins className="w-4 h-4 text-amber-300" />
            <span>{tokens}</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="h-10 w-10 flex items-center justify-center rounded-lg bg-[#0a1728]/80 border border-slate-600/40 text-slate-200 hover:border-emerald-400/70 hover:text-emerald-300 transition-colors cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {isSignedIn ? (
            <button
              type="button"
              onClick={onSignOut}
              className="h-10 px-3.5 rounded-lg bg-[#0a1728]/80 border border-slate-600/40 text-xs sm:text-sm font-medium text-slate-200 hover:border-rose-400/70 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Sign Out</span>
              <LogOut className="w-3.5 h-3.5 text-slate-400" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="h-10 px-3.5 rounded-lg bg-[#0a1728]/80 border border-emerald-400/50 text-xs sm:text-sm font-medium text-emerald-200 hover:bg-emerald-500/20 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{authBusy ? 'Signing in…' : 'Sign In'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Center hero lockup over calm negative space */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-8 text-center max-w-4xl mx-auto w-full py-2">
        {/* Bespoke inline SVG title lockup */}
        <svg
          viewBox="0 0 680 128"
          className="w-full max-w-[540px] sm:max-w-[600px] h-auto drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
          role="img"
          aria-label="Valkyrie Ballistics"
        >
          <defs>
            <linearGradient id="vb-emerald" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a7f3d0" />
              <stop offset="48%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
          </defs>
          {/* Sleek winged crosshair emblem above wordmark */}
          <path d="M292 22 L326 22 L334 14 L346 14 L354 22 L388 22" fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M312 15 L328 22 L318 28 Z M368 15 L352 22 L362 28 Z" fill="#fbbf24" />
          <circle cx="340" cy="22" r="4.5" fill="#f8fafc" />
          <text
            x="340"
            y="78"
            textAnchor="middle"
            fontFamily="Outfit, sans-serif"
            fontWeight="800"
            fontSize="60"
            letterSpacing="4"
            fill="#f8fafc"
          >
            VALKYRIE
          </text>
          <text
            x="340"
            y="112"
            textAnchor="middle"
            fontFamily="Outfit, sans-serif"
            fontWeight="700"
            fontSize="26"
            letterSpacing="12"
            fill="url(#vb-emerald)"
          >
            BALLISTICS
          </text>
        </svg>

        <p className="mt-2 sm:mt-3 text-sm sm:text-base text-slate-200/90 max-w-lg text-balance">
          Turn-based destructible artillery with customizable AI squads, comical voice banter, and live online duels.
        </p>

        {/* Compact inline match options */}
        <div className="mt-4 sm:mt-5 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-[#081322]/85 border border-slate-700/60">
            {MAPS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMap(m.id)}
                className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedMap === m.id
                    ? 'bg-emerald-500 text-[#07101c]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {m.name.split(' ')[1]}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-[#081322]/85 border border-slate-700/60">
            {[1, 2, 3, 4].map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onSelectSquadSize(sz)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
                  squadSize === sz
                    ? 'bg-slate-200 text-[#07101c]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {sz}v{sz}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-[#081322]/85 border border-slate-700/60">
            {(['rookie', 'veteran', 'apex'] as AiDifficulty[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onSelectDifficulty(d)}
                className={`px-2.5 py-1.5 text-xs font-semibold capitalize rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  difficulty === d
                    ? 'bg-amber-400 text-[#07101c]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-[#081322]/85 border border-amber-400/35">
            <Coins className="w-3.5 h-3.5 text-amber-300 mx-1.5 shrink-0" />
            {BET_TIERS.map((amt) => {
              const disabled = amt > tokens;
              return (
                <button
                  key={amt}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectAiBetStake(amt)}
                  className={`px-2 py-1.5 text-[11px] font-[var(--font-mono)] font-bold rounded-md transition-colors tabular-nums whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                    aiBetStake === amt
                      ? 'bg-amber-400 text-[#07101c]'
                      : 'text-amber-100 hover:text-white'
                  }`}
                >
                  {amt === 0 ? '0' : amt}
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary CTA + clean navigation actions */}
        <div className="mt-5 sm:mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onQuickPlay}
            className="min-h-[48px] px-7 py-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#05111d] font-[var(--font-display)] font-extrabold text-base tracking-wide flex items-center gap-2.5 shadow-[0_12px_30px_rgba(16,185,129,0.35)] transition-all hover:-translate-y-0.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play vs AI</span>
          </button>

          <button
            type="button"
            onClick={onQuickMatch}
            className="min-h-[48px] px-6 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#05111d] font-[var(--font-display)] font-extrabold text-sm tracking-wide flex items-center gap-2 shadow-[0_10px_24px_rgba(251,191,36,0.28)] transition-all hover:-translate-y-0.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Zap className="w-4 h-4 fill-current" />
            <span>Quick Match</span>
          </button>

          <button
            type="button"
            onClick={onOpenMultiplayer}
            className="min-h-[48px] px-5 py-3 rounded-lg bg-[#0b192c]/90 hover:bg-[#132944] border border-emerald-400/50 text-emerald-200 font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4" />
            <span>Online Lobby</span>
          </button>

          <button
            type="button"
            onClick={onLocalVersus}
            className="min-h-[48px] px-5 py-3 rounded-lg bg-[#0b192c]/90 hover:bg-[#132944] border border-slate-600/60 text-slate-100 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Local 2P
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-4 sm:gap-5 text-sm font-medium">
          <button
            type="button"
            onClick={onOpenQuests}
            className="text-emerald-200 hover:text-emerald-100 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Crosshair className="w-4 h-4" />
            <span>Quests &amp; Bounties</span>
            {readyQuestCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#07101c] text-[10px] font-extrabold tabular-nums">
                {readyQuestCount}
              </span>
            )}
          </button>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenProfile}
            className="text-emerald-200 hover:text-emerald-100 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <User className="w-4 h-4" />
            <span>Player Profile</span>
          </button>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenShop}
            className="text-amber-200 hover:text-amber-100 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Collectibles Shop</span>
          </button>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenArmory}
            className="text-slate-200 hover:text-emerald-300 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Shield className="w-4 h-4" />
            <span>Customize Squad</span>
          </button>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="text-slate-200 hover:text-amber-300 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trophy className="w-4 h-4" />
            <span>Rankings & Rewards</span>
          </button>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenReplays}
            className="text-slate-200 hover:text-emerald-300 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums"
          >
            <Film className="w-4 h-4" />
            <span>Match Replays{replayCount > 0 ? ` (${replayCount})` : ''}</span>
          </button>
        </div>
      </div>

      {/* Bottom squad preview strip + single flat control hint */}
      <div className="relative z-10 px-4 sm:px-8 pb-4 sm:pb-6 flex flex-col items-center gap-3">
        <div className="hidden sm:flex items-center justify-center gap-3">
          {squad.slice(0, squadSize).map((member) => (
            <button
              key={member.id}
              type="button"
              onClick={onOpenArmory}
              className="group flex items-center gap-2.5 pr-3.5 pl-1.5 py-1.5 rounded-lg bg-[#081322]/85 border border-slate-700/60 hover:border-emerald-400/70 transition-all cursor-pointer"
            >
              <HeroineAvatar member={member} size="sm" />
              <div className="text-left">
                <div className="text-xs font-bold text-slate-100 group-hover:text-emerald-300 transition-colors leading-tight">
                  {member.name}
                </div>
                <div className="text-[11px] text-slate-400 capitalize leading-tight">
                  {member.outfit.replace('_', ' ')}
                </div>
              </div>
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-300/80 text-center tracking-wide">
          Drag to aim &amp; release · A/D Move · Space Charge · 1–0 Weapons · Tab Switch · Esc Pause
        </p>
      </div>
    </div>
  );
}
