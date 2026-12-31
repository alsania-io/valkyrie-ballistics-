import { useState } from 'react';
import { Check, Coins, Lock, ShoppingBag, Volume2, X } from 'lucide-react';
import {
  CHARACTER_CATALOG,
  COLOR_SWATCHES,
  HAIR_SWATCHES,
  OUTFIT_STYLES,
  sanitizeAgentName,
  sanitizeCallsign,
  VOICE_OPTIONS,
} from '../shared/catalog';
import type {
  ArchetypeId,
  HeroinePose,
  OutfitId,
  PlayerInventory,
  SquadMemberConfig,
  VoiceStyle,
} from '../shared/types';
import { gameAudio } from '../game/voice';
import { HeroineAvatar } from './HeroineAvatar';
import { HeroineCanvasPreview } from './HeroineCanvasPreview';

interface ArmoryModalProps {
  callsign: string;
  squad: SquadMemberConfig[];
  inventory: PlayerInventory;
  saving: boolean;
  isSignedIn: boolean;
  onSave: (callsign: string, squad: SquadMemberConfig[]) => Promise<void>;
  onOpenShop: () => void;
  onOpenLeaderboard?: () => void;
  onOpenQuests?: () => void;
  onClose: () => void;
}

export function ArmoryModal({
  callsign: initialCallsign,
  squad: initialSquad,
  inventory,
  saving,
  isSignedIn,
  onSave,
  onOpenShop,
  onOpenLeaderboard,
  onOpenQuests,
  onClose,
}: ArmoryModalProps) {
  const [callsign, setCallsign] = useState(initialCallsign);
  const [squad, setSquad] = useState<SquadMemberConfig[]>(() => initialSquad.map((s) => ({ ...s })));
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [savedNotice, setSavedNotice] = useState(false);
  const [previewPose, setPreviewPose] = useState<HeroinePose>('idle');

  const member = squad[selectedIdx] || squad[0];
  const memberCharLocked = !inventory.unlockedCharacters.includes(member.archetype);

  const updateMember = (patch: Partial<SquadMemberConfig>) => {
    setSquad((prev) =>
      prev.map((m, i) => (i === selectedIdx ? { ...m, ...patch } : m))
    );
    setSavedNotice(false);
  };

  const handleSelectArchetype = (archId: ArchetypeId) => {
    if (!inventory.unlockedCharacters.includes(archId)) return;
    const def = CHARACTER_CATALOG.find((c) => c.id === archId);
    if (!def) return;
    updateMember({
      archetype: archId,
      skinTone: def.skinTone,
      hairColor: def.defaultHair,
      portraitUrl: def.portraitUrl,
    });
  };

  const handlePreviewVoice = () => {
    gameAudio.unlock();
    const line = gameAudio.pickLine(member.voiceStyle, 'fire');
    gameAudio.speak(member.voiceStyle, `${member.name} here. ${line}`, true);
  };

  const handleSubmit = async () => {
    const cleanCallsign = sanitizeCallsign(callsign);
    const cleanSquad = squad.map((m, idx) => ({
      ...m,
      name: sanitizeAgentName(m.name, initialSquad[idx]?.name || `Agent ${idx + 1}`),
      outfit: inventory.unlockedOutfits.includes(m.outfit) ? m.outfit : 'valkyrie',
      voiceStyle: inventory.unlockedVoices.includes(m.voiceStyle) ? m.voiceStyle : 'commander',
    }));
    await onSave(cleanCallsign, cleanSquad);
    setCallsign(cleanCallsign);
    setSquad(cleanSquad);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#050b14]/88 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl bg-[#0c192b] border border-slate-700/80 rounded-2xl overflow-hidden shadow-2xl my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-700/70">
          <div>
            <h2 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-white">
              Squad Armory
            </h2>
            <p className="text-xs text-slate-400">
              {isSignedIn
                ? 'Synced automatically to your cloud profile and global leaderboard.'
                : 'Saved locally on this device. Sign in to sync across devices.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenShop}
              className="h-9 px-3.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5" />
              <span className="font-[var(--font-mono)] tabular-nums">{inventory.tokens}</span>
              <ShoppingBag className="w-3.5 h-3.5 ml-0.5" />
              <span>Shop</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Armory"
              className="h-10 w-10 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 max-h-[75vh] overflow-y-auto">
          {/* Left column: Callsign + Squad slots + preview */}
          <div className="md:col-span-5 space-y-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-300">Player Callsign</span>
              <input
                type="text"
                maxLength={20}
                value={callsign}
                onChange={(e) => setCallsign(e.target.value)}
                className="mt-1.5 w-full h-11 px-3.5 rounded-lg bg-[#07101c] border border-slate-600/80 focus:border-emerald-400 focus:outline-none text-white text-sm"
                placeholder="Enter callsign"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              {squad.map((m, idx) => {
                const locked = !inventory.unlockedCharacters.includes(m.archetype);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedIdx(idx);
                      setPreviewPose('idle');
                    }}
                    className={`flex items-center gap-2.5 p-2 rounded-xl border text-left transition-all cursor-pointer ${
                      idx === selectedIdx
                        ? 'bg-emerald-500/18 border-emerald-400'
                        : 'bg-[#081322] border-slate-700/70 hover:border-slate-500'
                    } ${locked ? 'opacity-75' : ''}`}
                  >
                    <HeroineAvatar member={m} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 text-xs font-bold text-white truncate">
                        <span className="truncate">{m.name}</span>
                        {locked && <Lock className="w-3 h-3 text-amber-300 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate capitalize">
                        {locked ? 'Unlock in Shop' : m.outfit.replace('_', ' ')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {memberCharLocked && (
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-amber-500/12 border border-amber-400/40 text-xs text-amber-100">
                <span>This heroine is locked. Matches deploy your owned characters.</span>
                <button
                  type="button"
                  onClick={onOpenShop}
                  className="px-2.5 py-1 rounded bg-amber-400 text-[#07101c] font-bold shrink-0 cursor-pointer"
                >
                  Unlock
                </button>
              </div>
            )}

            {/* Side-by-side customized avatar portrait + live 60 FPS in-game model */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="relative">
                <HeroineAvatar member={member} size="xl" pose={previewPose} showOutfitTag />
                <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-[#07101c] via-[#07101c]/75 to-transparent flex items-end justify-between gap-1 pointer-events-none">
                  <div className="min-w-0">
                    <div className="font-[var(--font-display)] text-sm font-bold text-white leading-tight truncate">
                      {member.name}
                    </div>
                    <div className="text-[10px] text-emerald-300 truncate">
                      {OUTFIT_STYLES.find((o) => o.id === member.outfit)?.label}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="w-3.5 h-3.5 rounded-full border border-white/40" style={{ backgroundColor: member.primaryColor }} />
                    <span className="w-3.5 h-3.5 rounded-full border border-white/40" style={{ backgroundColor: member.accentColor }} />
                  </div>
                </div>
              </div>
              <HeroineCanvasPreview member={member} pose={previewPose} />
            </div>

            {/* Pose preview buttons */}
            <div className="flex items-center gap-1.5 bg-[#081322] border border-slate-700/70 rounded-lg p-1">
              {([
                { id: 'idle', label: 'Idle Pose' },
                { id: 'crit', label: 'Crit Emote' },
                { id: 'victory', label: 'Victory Pose' },
              ] as { id: HeroinePose; label: string }[]).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPreviewPose(p.id);
                    if (p.id !== 'idle') {
                      gameAudio.unlock();
                      const line = gameAudio.pickLine(
                        member.voiceStyle,
                        p.id === 'victory' ? 'victory' : 'crit'
                      );
                      gameAudio.speak(member.voiceStyle, line, true);
                    }
                  }}
                  className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    previewPose === p.id
                      ? 'bg-emerald-500 text-[#07101c]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right column: Customization fields */}
          <div className="md:col-span-7 space-y-4">
            {/* Character Archetype Selector */}
            <div>
              <span className="text-xs font-semibold text-slate-300">Character</span>
              <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CHARACTER_CATALOG.map((c) => {
                  const owned = inventory.unlockedCharacters.includes(c.id);
                  const selected = member.archetype === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => (owned ? handleSelectArchetype(c.id) : onOpenShop())}
                      className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-emerald-500/20 border-emerald-400 text-white'
                          : owned
                          ? 'bg-[#081322] border-slate-700/70 text-slate-200 hover:border-slate-500'
                          : 'bg-[#081322]/60 border-dashed border-slate-700 text-slate-400 hover:border-amber-400/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-xs font-bold">
                        <span className="truncate">{c.name}</span>
                        {!owned && <Lock className="w-3 h-3 text-amber-300 shrink-0" />}
                      </div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        {owned ? 'Owned' : `${c.price} TKN`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-semibold text-slate-300">Character Name</span>
                <input
                  type="text"
                  maxLength={14}
                  value={member.name}
                  onChange={(e) => updateMember({ name: e.target.value })}
                  className="mt-1.5 w-full h-11 px-3.5 rounded-lg bg-[#07101c] border border-slate-600/80 focus:border-emerald-400 focus:outline-none text-white text-sm"
                />
              </label>

              <div>
                <span className="text-xs font-semibold text-slate-300">Voice Pack</span>
                <div className="mt-1.5 flex items-center gap-2">
                  <select
                    value={member.voiceStyle}
                    onChange={(e) => {
                      const next = e.target.value as VoiceStyle;
                      if (!inventory.unlockedVoices.includes(next)) {
                        onOpenShop();
                        return;
                      }
                      updateMember({ voiceStyle: next });
                    }}
                    className="flex-1 h-11 px-3 rounded-lg bg-[#07101c] border border-slate-600/80 focus:border-emerald-400 focus:outline-none text-white text-sm"
                  >
                    {VOICE_OPTIONS.map((v) => {
                      const owned = inventory.unlockedVoices.includes(v.id);
                      return (
                        <option key={v.id} value={v.id}>
                          {owned ? v.label : `🔒 ${v.label} (${v.price} TKN)`}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    onClick={handlePreviewVoice}
                    aria-label="Preview voice line"
                    className="h-11 px-3 rounded-lg bg-slate-800 hover:bg-emerald-500/25 border border-slate-600 hover:border-emerald-400 text-emerald-300 flex items-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Test</span>
                  </button>
                </div>
              </div>
            </div>

            <div>
              <span className="text-xs font-semibold text-slate-300">Outfit Style</span>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {OUTFIT_STYLES.map((style) => {
                  const owned = inventory.unlockedOutfits.includes(style.id as OutfitId);
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => {
                        if (!owned) {
                          if (style.bountyLabel && onOpenQuests) {
                            onOpenQuests();
                          } else if (style.seasonalTier && onOpenLeaderboard) {
                            onOpenLeaderboard();
                          } else {
                            onOpenShop();
                          }
                          return;
                        }
                        updateMember({ outfit: style.id as OutfitId });
                      }}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        member.outfit === style.id
                          ? 'bg-emerald-500/20 border-emerald-400 text-white'
                          : owned
                          ? 'bg-[#081322] border-slate-700/70 text-slate-300 hover:border-slate-500'
                          : 'bg-[#081322]/60 border-dashed border-slate-700 text-slate-400 hover:border-amber-400/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span>{style.label}</span>
                        {!owned && (
                          <span className="text-[10px] font-[var(--font-mono)] text-amber-300 flex items-center gap-1 tabular-nums">
                            <Lock className="w-3 h-3" />
                            {style.bountyLabel
                              ? style.bountyLabel
                              : style.seasonalTier
                              ? `${style.seasonalTier} Tier`
                              : `${style.price} TKN`}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">{style.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <span className="text-xs font-semibold text-slate-300">Outfit Color</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.value}
                      type="button"
                      title={sw.label}
                      onClick={() => updateMember({ primaryColor: sw.value })}
                      className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                        member.primaryColor === sw.value ? 'border-white scale-110' : 'border-slate-700'
                      }`}
                      style={{ backgroundColor: sw.value }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="text-xs font-semibold text-slate-300">Trim Accent</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.value}
                      type="button"
                      title={sw.label}
                      onClick={() => updateMember({ accentColor: sw.value })}
                      className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                        member.accentColor === sw.value ? 'border-white scale-110' : 'border-slate-700'
                      }`}
                      style={{ backgroundColor: sw.value }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="text-xs font-semibold text-slate-300">Hair Color</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {HAIR_SWATCHES.map((sw) => (
                    <button
                      key={sw.value}
                      type="button"
                      title={sw.label}
                      onClick={() => updateMember({ hairColor: sw.value })}
                      className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                        member.hairColor === sw.value ? 'border-white scale-110' : 'border-slate-700'
                      }`}
                      style={{ backgroundColor: sw.value }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer action bar */}
        <div className="px-5 sm:px-6 py-4 border-t border-slate-700/70 flex items-center justify-between gap-3 bg-[#091423]">
          <div className="text-xs text-emerald-300 font-medium">
            {savedNotice ? 'Squad changes saved.' : ''}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-slate-600/80 text-slate-200 hover:bg-slate-800 text-sm font-medium cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSubmit}
              className="h-10 px-5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#07101c] font-semibold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Saving…' : 'Save Squad'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
