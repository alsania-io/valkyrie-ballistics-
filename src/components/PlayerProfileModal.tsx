import { useRef, useState, type ChangeEvent } from 'react';
import {
  Award,
  Camera,
  Check,
  Coins,
  Crosshair,
  Edit3,
  Film,
  MapPin,
  Navigation,
  Shield,
  ShoppingBag,
  Sparkles,
  Upload,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  CHARACTER_CATALOG,
  DEFAULT_PLAYER_ABOUT,
  DEFAULT_SQUAD,
  HERO_BACKDROP_URL,
  MAPS,
  OUTFIT_STYLES,
  PLAYSTYLES,
  PORTRAITS,
  sanitizeAvatarUrl,
  SEASON_REWARDS,
  TACTICAL_ITEMS,
  VOICE_OPTIONS,
  WEAPON_MAP,
  WEAPONS,
} from '../shared/catalog';
import type {
  ArchetypeId,
  HeroinePose,
  LeaderboardEntry,
  MapId,
  MatchReplay,
  OutfitId,
  PlayerAboutInfo,
  PlayerInventory,
  PlaystyleTag,
  RankTier,
  SquadMemberConfig,
  VoiceStyle,
  WeaponId,
} from '../shared/types';
import { resizeImageFileToAvatarDataUrl } from '../game/avatar';
import { gameAudio } from '../game/voice';
import { HeroineAvatar } from './HeroineAvatar';
import { HeroineCanvasPreview } from './HeroineCanvasPreview';
import { PlayerAvatar } from './PlayerAvatar';

interface PlayerProfileModalProps {
  mode: 'self' | 'inspect';
  inspectEntry?: LeaderboardEntry | null;
  callsign: string;
  rating: number;
  wins: number;
  losses: number;
  damageDealt: number;
  tier: RankTier;
  claimedRewards: string[];
  squad: SquadMemberConfig[];
  inventory: PlayerInventory;
  about: PlayerAboutInfo;
  googlePhotoUrl?: string | null;
  savedReplays?: MatchReplay[];
  isSignedIn: boolean;
  saving?: boolean;
  onSaveProfile?: (callsign: string, about: PlayerAboutInfo) => Promise<void>;
  onOpenArmory?: () => void;
  onOpenShop?: () => void;
  onClose: () => void;
}

type AssetTab = 'heroines' | 'outfits' | 'voices' | 'arsenal';

export function PlayerProfileModal({
  mode,
  inspectEntry,
  callsign,
  rating,
  wins,
  losses,
  damageDealt,
  tier,
  claimedRewards,
  squad,
  inventory,
  about,
  googlePhotoUrl = null,
  savedReplays = [],
  isSignedIn,
  saving = false,
  onSaveProfile,
  onOpenArmory,
  onOpenShop,
  onClose,
}: PlayerProfileModalProps) {
  const isSelf = mode === 'self' || !inspectEntry;
  const [editing, setEditing] = useState(false);
  const [assetTab, setAssetTab] = useState<AssetTab>('heroines');
  const [previewPose, setPreviewPose] = useState<HeroinePose>('victory');
  const [savedFlag, setSavedFlag] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [draftCallsign, setDraftCallsign] = useState(callsign);
  const [draftAbout, setDraftAbout] = useState<PlayerAboutInfo>(() => ({ ...about }));

  const displayCallsign = isSelf ? draftCallsign : inspectEntry.callsign;
  const displayRating = isSelf ? rating : inspectEntry.rating;
  const displayWins = isSelf ? wins : inspectEntry.wins;
  const displayLosses = isSelf ? losses : inspectEntry.losses;
  const displayDamage = isSelf ? damageDealt : inspectEntry.damageDealt;
  const displayTier = isSelf ? tier : inspectEntry.tier;
  const totalGames = Math.max(
    displayWins + displayLosses,
    !isSelf && typeof inspectEntry.matchesPlayed === 'number' ? inspectEntry.matchesPlayed : 0
  );
  const winRate = totalGames > 0 ? Math.round((displayWins / totalGames) * 100) : 0;
  const avgDamagePerMatch = totalGames > 0 ? Math.round(displayDamage / totalGames) : 0;

  const displayTitleTag = isSelf
    ? draftAbout.titleTag || DEFAULT_PLAYER_ABOUT.titleTag
    : inspectEntry.titleTag || DEFAULT_PLAYER_ABOUT.titleTag;
  const displayBio = isSelf
    ? draftAbout.bio
    : inspectEntry.bio || 'Ranked commander competing in Season 1: Emerald Dawn.';
  const displayPlaystyle = isSelf
    ? draftAbout.playstyle
    : inspectEntry.playstyle || DEFAULT_PLAYER_ABOUT.playstyle;
  const displayFavWeapon = isSelf
    ? draftAbout.favoriteWeapon
    : inspectEntry.favoriteWeapon || DEFAULT_PLAYER_ABOUT.favoriteWeapon;
  const displayFavMap = isSelf
    ? draftAbout.favoriteMap
    : inspectEntry.favoriteMap || DEFAULT_PLAYER_ABOUT.favoriteMap;

  const safeFeaturedIdx = Math.max(
    0,
    Math.min(squad.length - 1, isSelf ? draftAbout.featuredHeroineIndex : 0)
  );
  const featuredHeroine: SquadMemberConfig = isSelf
    ? squad[safeFeaturedIdx] || squad[0] || DEFAULT_SQUAD[0]
    : inspectEntry.featuredHeroine || {
        ...DEFAULT_SQUAD[0],
        name: inspectEntry.favoriteAgent || 'Nova',
        portraitUrl: PORTRAITS.nova,
      };

  const displayAvatarUrl = isSelf
    ? sanitizeAvatarUrl(draftAbout.avatarUrl, featuredHeroine.portraitUrl || PORTRAITS.nova)
    : sanitizeAvatarUrl(inspectEntry.avatarUrl, featuredHeroine.portraitUrl || PORTRAITS.nova);

  const ownedCharacters: ArchetypeId[] = isSelf
    ? inventory.unlockedCharacters
    : inspectEntry.unlockedCharacters || ['nova'];
  const ownedOutfits: OutfitId[] = isSelf
    ? inventory.unlockedOutfits
    : inspectEntry.unlockedOutfits || [featuredHeroine.outfit || 'valkyrie'];
  const ownedVoices: VoiceStyle[] = isSelf
    ? inventory.unlockedVoices
    : inspectEntry.unlockedVoices || [featuredHeroine.voiceStyle || 'commander'];

  const favWeaponDef = WEAPON_MAP[displayFavWeapon];
  const favMapDef = MAPS.find((m) => m.id === displayFavMap) || MAPS[0];

  const bestReplay = isSelf
    ? [...savedReplays].sort((a, b) => b.team0Damage - a.team0Damage)[0] || null
    : null;

  const presetAvatars = [
    ...CHARACTER_CATALOG.filter((c) => ownedCharacters.includes(c.id)).map((c) => ({
      id: `char-${c.id}`,
      label: c.name,
      url: c.portraitUrl,
    })),
    {
      id: 'skyport-emblem',
      label: 'Skyport Vista',
      url: HERO_BACKDROP_URL,
    },
  ];

  const handleSave = async () => {
    if (!onSaveProfile) return;
    setAvatarError(null);
    await onSaveProfile(draftCallsign, draftAbout);
    setEditing(false);
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 2200);
  };

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      const dataUrl = await resizeImageFileToAvatarDataUrl(file);
      setDraftAbout((prev) => ({ ...prev, avatarUrl: dataUrl }));
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handlePreviewVoice = (voiceId: VoiceStyle, speakerName: string) => {
    gameAudio.unlock();
    const line = gameAudio.pickLine(voiceId, 'victory');
    gameAudio.speak(voiceId, `${speakerName}. ${line}`, true);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#050b14]/90 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-5xl bg-[#0c192b] border border-slate-700/80 rounded-2xl overflow-hidden shadow-2xl my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-700/70">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative shrink-0">
              <PlayerAvatar src={displayAvatarUrl} alt={displayCallsign} size="lg" />
              {isSelf && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  aria-label="Change Profile Picture"
                  title="Update profile picture"
                  className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-400 hover:bg-emerald-300 text-[#07101c] border-2 border-[#0c192b] flex items-center justify-center cursor-pointer shadow"
                >
                  <Camera className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-white truncate">
                  {displayCallsign}
                </h2>
                <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                <span className="text-xs font-semibold text-emerald-300">{displayTier}</span>
                <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                <span className="font-[var(--font-mono)] text-xs text-amber-200 tabular-nums">
                  {displayRating} MMR
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate">
                {displayTitleTag}
                {isSelf && !isSignedIn ? ' · Saved locally on this device' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isSelf && (
              <button
                type="button"
                onClick={() => {
                  setAvatarError(null);
                  if (editing) {
                    setDraftCallsign(callsign);
                    setDraftAbout({ ...about });
                    setEditing(false);
                  } else {
                    setEditing(true);
                  }
                }}
                className={`h-10 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                  editing
                    ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                    : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/25'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{editing ? 'Cancel Edit' : 'Edit Profile'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Profile"
              className="h-10 w-10 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 max-h-[78vh] overflow-y-auto">
          {/* Left Column: Spotlight Heroine & Combat Record */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-[#081322] border border-slate-700/70 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-300">Featured Heroine</span>
                <span className="text-xs text-emerald-300 font-semibold truncate">
                  {featuredHeroine.name}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <HeroineAvatar member={featuredHeroine} size="xl" pose={previewPose} showOutfitTag />
                <HeroineCanvasPreview member={featuredHeroine} pose={previewPose} />
              </div>

              <div className="flex items-center gap-1 bg-[#0c192b] border border-slate-700/60 rounded-lg p-1">
                {([
                  { id: 'idle', label: 'Idle' },
                  { id: 'crit', label: 'Crit' },
                  { id: 'victory', label: 'Victory' },
                ] as { id: HeroinePose; label: string }[]).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreviewPose(p.id)}
                    className={`flex-1 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      previewPose === p.id
                        ? 'bg-emerald-500 text-[#07101c]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {isSelf && squad.length > 1 && (
                <div>
                  <div className="text-[11px] text-slate-400 mb-1.5">
                    Spotlight slot ({editing ? 'pick featured heroine' : 'active showcase'})
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {squad.map((m, idx) => {
                      const active = safeFeaturedIdx === idx;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setDraftAbout((prev) => ({ ...prev, featuredHeroineIndex: idx }));
                            if (!editing && onSaveProfile) {
                              void onSaveProfile(draftCallsign, {
                                ...draftAbout,
                                featuredHeroineIndex: idx,
                              });
                            }
                          }}
                          className={`p-1 rounded-lg border transition-colors cursor-pointer flex flex-col items-center ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-400'
                              : 'bg-[#0c192b] border-slate-700/70 hover:border-slate-500'
                          }`}
                        >
                          <HeroineAvatar member={m} size="xs" />
                          <span className="mt-1 text-[10px] font-semibold text-slate-200 truncate w-full text-center">
                            {m.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Season Combat Stats Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-[#081322] border border-slate-700/70 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Win / Loss Record</div>
                <div className="mt-0.5 font-[var(--font-mono)] text-base font-bold text-white tabular-nums">
                  {displayWins}W – {displayLosses}L
                </div>
                <div className="text-[11px] text-emerald-300 tabular-nums">{winRate}% Win Rate</div>
              </div>
              <div className="bg-[#081322] border border-slate-700/70 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Career Damage</div>
                <div className="mt-0.5 font-[var(--font-mono)] text-base font-bold text-amber-200 tabular-nums">
                  {displayDamage.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {avgDamagePerMatch.toLocaleString()} Avg / Match
                </div>
              </div>
              <div className="bg-[#081322] border border-slate-700/70 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Battles Fought</div>
                <div className="mt-0.5 font-[var(--font-mono)] text-base font-bold text-white tabular-nums">
                  {totalGames}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {displayTier} · {displayRating} MMR
                </div>
              </div>
              <div className="bg-[#081322] border border-slate-700/70 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Asset Collection</div>
                <div className="mt-0.5 font-[var(--font-mono)] text-base font-bold text-emerald-300 tabular-nums">
                  {ownedCharacters.length}/{CHARACTER_CATALOG.length} Heroines
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {ownedOutfits.length} Outfits · {ownedVoices.length} Voices
                </div>
              </div>
            </div>

            {bestReplay && (
              <div className="bg-[#081322] border border-slate-700/70 rounded-xl p-3 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5" />
                    <span>Best Recorded Match</span>
                  </span>
                  <span className="font-[var(--font-mono)] text-amber-200 tabular-nums">
                    {bestReplay.team0Damage} DMG
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 truncate">
                  {bestReplay.bestShotSummary || `${bestReplay.mvpName} MVP · ${bestReplay.turnsPlayed} turns`}
                </p>
              </div>
            )}

            {isSelf && onOpenArmory && onOpenShop && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onOpenArmory}
                  className="h-10 rounded-lg bg-[#081322] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Edit Squad</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenShop}
                  className="h-10 rounded-lg bg-[#081322] hover:bg-slate-800 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-amber-300" />
                  <span>Buy Assets</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Profile Editor / Dossier + Active Squad + In-Game Asset Showcase */}
          <div className="lg:col-span-8 space-y-5">
            {/* Profile Editor / Dossier Section */}
            <div className="bg-[#081322] border border-slate-700/70 rounded-xl p-4 sm:p-5 space-y-4">
              {editing && isSelf ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">Edit Profile Picture, Name &amp; Bio</h3>
                    <span className="text-[11px] text-slate-400">Visible on leaderboard</span>
                  </div>

                  {/* Profile Picture Selector & Uploader */}
                  <div className="p-3.5 rounded-xl bg-[#0c192b] border border-slate-700/70 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <PlayerAvatar src={displayAvatarUrl} alt={draftCallsign} size="xl" />
                        <div>
                          <div className="text-xs font-bold text-white">Profile Picture</div>
                          <p className="text-[11px] text-slate-400 mt-0.5 max-w-xs">
                            Upload a custom photo or choose any unlocked Valkyrie portrait.
                          </p>
                          {avatarError && (
                            <p className="text-[11px] text-rose-300 mt-1">{avatarError}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={handleAvatarUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          disabled={avatarBusy}
                          onClick={() => fileInputRef.current?.click()}
                          className="h-9 px-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#07101c] font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{avatarBusy ? 'Processing…' : 'Upload Photo'}</span>
                        </button>
                        {googlePhotoUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setAvatarError(null);
                              setDraftAbout((prev) => ({
                                ...prev,
                                avatarUrl: sanitizeAvatarUrl(googlePhotoUrl, PORTRAITS.nova),
                              }));
                            }}
                            className="h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Use Google Photo
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-700/60">
                      <span className="text-[11px] text-slate-400 mr-1">Quick Portraits:</span>
                      {presetAvatars.map((preset) => {
                        const selected = draftAbout.avatarUrl === preset.url;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setAvatarError(null);
                              setDraftAbout((prev) => ({ ...prev, avatarUrl: preset.url }));
                            }}
                            title={preset.label}
                            className={`flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                              selected
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                : 'bg-[#081322] border-slate-700 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <PlayerAvatar src={preset.url} alt={preset.label} size="xs" />
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-300">Display Name</span>
                      <input
                        type="text"
                        maxLength={20}
                        value={draftCallsign}
                        onChange={(e) => setDraftCallsign(e.target.value)}
                        className="mt-1 w-full h-10 px-3 rounded-lg bg-[#07101c] border border-slate-600 focus:border-emerald-400 focus:outline-none text-white text-sm"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-300">Commander Title / Tagline</span>
                      <input
                        type="text"
                        maxLength={40}
                        value={draftAbout.titleTag}
                        onChange={(e) =>
                          setDraftAbout((prev) => ({ ...prev, titleTag: e.target.value }))
                        }
                        placeholder="e.g. Emerald Dawn Vanguard"
                        className="mt-1 w-full h-10 px-3 rounded-lg bg-[#07101c] border border-slate-600 focus:border-emerald-400 focus:outline-none text-white text-sm"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-300">Bio</span>
                      <span className="font-[var(--font-mono)] text-[11px] text-slate-400 tabular-nums">
                        {draftAbout.bio.length}/180
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={180}
                      value={draftAbout.bio}
                      onChange={(e) =>
                        setDraftAbout((prev) => ({ ...prev, bio: e.target.value }))
                      }
                      placeholder="Tell rivals about your favorite trick shots, squad vibe, or playstyle..."
                      className="mt-1 w-full p-3 rounded-lg bg-[#07101c] border border-slate-600 focus:border-emerald-400 focus:outline-none text-white text-sm resize-none"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-300">Playstyle</span>
                      <select
                        value={draftAbout.playstyle}
                        onChange={(e) =>
                          setDraftAbout((prev) => ({
                            ...prev,
                            playstyle: e.target.value as PlaystyleTag,
                          }))
                        }
                        className="mt-1 w-full h-10 px-2.5 rounded-lg bg-[#07101c] border border-slate-600 text-white text-sm"
                      >
                        {PLAYSTYLES.map((style) => (
                          <option key={style} value={style}>
                            {style}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-xs font-semibold text-slate-300">Signature Weapon</span>
                      <select
                        value={draftAbout.favoriteWeapon}
                        onChange={(e) =>
                          setDraftAbout((prev) => ({
                            ...prev,
                            favoriteWeapon: e.target.value as WeaponId,
                          }))
                        }
                        className="mt-1 w-full h-10 px-2.5 rounded-lg bg-[#07101c] border border-slate-600 text-white text-sm"
                      >
                        {WEAPONS.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-xs font-semibold text-slate-300">Home Arena</span>
                      <select
                        value={draftAbout.favoriteMap}
                        onChange={(e) =>
                          setDraftAbout((prev) => ({
                            ...prev,
                            favoriteMap: e.target.value as MapId,
                          }))
                        }
                        className="mt-1 w-full h-10 px-2.5 rounded-lg bg-[#07101c] border border-slate-600 text-white text-sm"
                      >
                        {MAPS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={saving || avatarBusy}
                      onClick={handleSave}
                      className="h-10 px-5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#07101c] font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <Check className="w-4 h-4" />
                      <span>{saving ? 'Saving…' : 'Save Profile'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-emerald-300">
                      Commander Dossier
                    </div>
                    {savedFlag && (
                      <span className="text-xs text-emerald-300 font-semibold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        Profile updated
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-slate-200 leading-relaxed">
                    {displayBio || 'No bio added yet.'}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-700/60">
                    <div className="flex items-center gap-2 text-xs">
                      <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400">Playstyle</div>
                        <div className="font-semibold text-white truncate">{displayPlaystyle}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <Crosshair className="w-4 h-4 text-emerald-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400">Signature Weapon</div>
                        <div className="font-semibold text-white truncate">
                          {favWeaponDef?.name || 'Emerald Bazooka'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <MapPin className="w-4 h-4 text-sky-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400">Home Arena</div>
                        <div className="font-semibold text-white truncate">{favMapDef.name}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Active Battle Squad Showcase (self) */}
            {isSelf && squad.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Equipped Active Squad
                  </h3>
                  <span className="text-[11px] text-slate-400">Deployed into battles</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {squad.map((member) => {
                    const voiceLabel =
                      VOICE_OPTIONS.find((v) => v.id === member.voiceStyle)?.label || member.voiceStyle;
                    return (
                      <div
                        key={member.id}
                        className="flex items-center gap-2 p-2 rounded-xl bg-[#081322] border border-slate-700/70"
                      >
                        <HeroineAvatar member={member} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-white truncate">{member.name}</div>
                          <div className="text-[10px] text-emerald-300/90 capitalize truncate">
                            {member.outfit.replace('_', ' ')}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{voiceLabel}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* In-Game Assets Showcase */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">In-Game Asset Showcase</h3>
                <div className="inline-flex items-center p-1 rounded-lg bg-[#081322] border border-slate-700/70 overflow-x-auto max-w-full">
                  {([
                    { id: 'heroines', label: `Heroines (${ownedCharacters.length}/${CHARACTER_CATALOG.length})` },
                    { id: 'outfits', label: `Outfits (${ownedOutfits.length}/${OUTFIT_STYLES.length})` },
                    { id: 'voices', label: `Voices (${ownedVoices.length}/${VOICE_OPTIONS.length})` },
                    { id: 'arsenal', label: isSelf ? 'Gear & Honors' : 'Rank & Gear' },
                  ] as { id: AssetTab; label: string }[]).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAssetTab(t.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        assetTab === t.id
                          ? 'bg-emerald-500 text-[#07101c]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {assetTab === 'heroines' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {CHARACTER_CATALOG.map((char) => {
                    const owned = ownedCharacters.includes(char.id);
                    const equippedMatch = squad.find((m) => m.archetype === char.id);
                    const previewMember: SquadMemberConfig = equippedMatch || {
                      id: `showcase-${char.id}`,
                      slotIndex: 0,
                      name: char.name,
                      archetype: char.id,
                      outfit: char.defaultOutfit,
                      primaryColor: char.defaultPrimary,
                      accentColor: char.defaultAccent,
                      hairColor: char.defaultHair,
                      skinTone: char.skinTone,
                      voiceStyle: char.defaultVoice,
                      portraitUrl: char.portraitUrl,
                    };
                    return (
                      <div
                        key={char.id}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
                          owned
                            ? 'bg-emerald-500/8 border-emerald-500/40'
                            : 'bg-[#081322]/60 border-slate-800 opacity-45'
                        }`}
                      >
                        <HeroineAvatar member={previewMember} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-white truncate">
                            {previewMember.name}
                          </div>
                          <div className="text-[11px] text-amber-200/90 truncate">{char.role}</div>
                          <div className="text-[10px] text-slate-400">
                            {owned ? 'Unlocked' : 'Locked'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {assetTab === 'outfits' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {OUTFIT_STYLES.map((style) => {
                    const owned = ownedOutfits.includes(style.id);
                    const sample: SquadMemberConfig = {
                      ...featuredHeroine,
                      id: `outfit-showcase-${style.id}`,
                      outfit: style.id,
                    };
                    return (
                      <div
                        key={style.id}
                        className={`p-2.5 rounded-xl border flex flex-col gap-2 ${
                          owned
                            ? 'bg-emerald-500/8 border-emerald-500/40'
                            : 'bg-[#081322]/60 border-slate-800 opacity-45'
                        }`}
                      >
                        <div className="h-24 rounded-lg overflow-hidden">
                          <HeroineCanvasPreview member={sample} pose={owned ? 'idle' : 'hit'} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{style.label}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {owned
                              ? 'Unlocked'
                              : style.bountyLabel
                              ? style.bountyLabel
                              : style.seasonalTier
                              ? `${style.seasonalTier} Tier`
                              : `${style.price} TKN`}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {assetTab === 'voices' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {VOICE_OPTIONS.map((v) => {
                    const owned = ownedVoices.includes(v.id);
                    return (
                      <div
                        key={v.id}
                        className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border ${
                          owned
                            ? 'bg-emerald-500/8 border-emerald-500/40'
                            : 'bg-[#081322]/60 border-slate-800 opacity-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white">{v.label}</div>
                          <div className="text-[11px] text-slate-400 truncate">{v.description}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePreviewVoice(v.id, featuredHeroine.name)}
                          className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-emerald-500/20 border border-slate-600 text-emerald-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Hear</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {assetTab === 'arsenal' && (
                <div className="space-y-3">
                  {isSelf ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {TACTICAL_ITEMS.map((item) => {
                        const qty = inventory.consumables[item.id] ?? 0;
                        const Icon =
                          item.id === 'shield_generator'
                            ? Shield
                            : item.id === 'teleport_beacon'
                            ? Navigation
                            : Zap;
                        return (
                          <div
                            key={item.id}
                            className="p-3 rounded-xl bg-[#081322] border border-slate-700/70 flex items-center gap-3"
                          >
                            <div
                              className="w-9 h-9 rounded-lg bg-[#0c192b] border border-slate-700 flex items-center justify-center shrink-0"
                              style={{ color: item.accent }}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">{item.shortName}</div>
                              <div className="font-[var(--font-mono)] text-xs text-emerald-300 tabular-nums">
                                Stock: x{qty}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-[#081322] border border-slate-700/70 flex items-center justify-between text-xs">
                      <span className="text-slate-300">Tactical Consumables Carried</span>
                      <span className="font-[var(--font-mono)] font-bold text-emerald-300 tabular-nums">
                        {inspectEntry.consumableTotal ?? 0} Deployed Gear
                      </span>
                    </div>
                  )}

                  <div className="p-3.5 rounded-xl bg-[#081322] border border-slate-700/70 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-amber-300" />
                        <span>Season 1 Honors</span>
                      </span>
                      {isSelf && (
                        <span className="font-[var(--font-mono)] text-amber-200 tabular-nums flex items-center gap-1">
                          <Coins className="w-3.5 h-3.5 text-amber-300" />
                          {inventory.tokens} TKN
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {SEASON_REWARDS.map((r) => {
                        const reached = isSelf
                          ? claimedRewards.includes(r.id) || displayRating >= r.minRating
                          : displayRating >= r.minRating;
                        return (
                          <div
                            key={r.id}
                            className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                              reached
                                ? 'bg-emerald-500/10 border-emerald-500/40 text-white'
                                : 'bg-[#0c192b]/70 border-slate-800 text-slate-500'
                            }`}
                          >
                            <span className="font-semibold truncate">{r.title}</span>
                            <span className="font-[var(--font-mono)] text-[11px] tabular-nums shrink-0">
                              {r.minRating} MMR
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
