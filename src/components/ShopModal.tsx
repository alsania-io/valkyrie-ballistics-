import { useState } from 'react';
import { Check, Coins, Lock, Navigation, Shield, ShoppingBag, Volume2, X, Zap } from 'lucide-react';
import {
  CHARACTER_CATALOG,
  OUTFIT_STYLES,
  TACTICAL_ITEMS,
  VOICE_OPTIONS,
} from '../shared/catalog';
import type {
  ArchetypeId,
  OutfitId,
  PlayerInventory,
  SquadMemberConfig,
  VoiceStyle,
} from '../shared/types';
import { gameAudio } from '../game/voice';
import { HeroineAvatar } from './HeroineAvatar';
import { HeroineCanvasPreview } from './HeroineCanvasPreview';

interface ShopModalProps {
  inventory: PlayerInventory;
  leadHeroine: SquadMemberConfig;
  busyId: string | null;
  onPurchase: (item: {
    kind: 'character' | 'outfit' | 'voice' | 'consumable';
    id: string;
    label: string;
    price: number;
  }) => Promise<void>;
  onOpenArmory: () => void;
  onOpenLeaderboard?: () => void;
  onOpenQuests?: () => void;
  onClose: () => void;
}

type ShopTab = 'characters' | 'outfits' | 'voices' | 'tactical';

export function ShopModal({
  inventory,
  leadHeroine,
  busyId,
  onPurchase,
  onOpenArmory,
  onOpenLeaderboard,
  onOpenQuests,
  onClose,
}: ShopModalProps) {
  const [tab, setTab] = useState<ShopTab>('characters');

  const handlePreviewVoice = (voiceId: VoiceStyle, label: string) => {
    gameAudio.unlock();
    const line = gameAudio.pickLine(voiceId, 'crit');
    gameAudio.speak(voiceId, `${label}. ${line}`, true);
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#050b14]/88 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl bg-[#0c192b] border border-slate-700/80 rounded-2xl overflow-hidden shadow-2xl my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-700/70">
          <div className="flex items-center gap-3">
            <ShoppingBag className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-white">
                Collectibles Boutique
              </h2>
              <p className="text-xs text-slate-400">
                Fixed prices. Earn tokens from matches or winner-takes-all wagers.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081322] border border-amber-400/40 text-amber-200 font-[var(--font-mono)] text-sm font-bold tabular-nums">
              <Coins className="w-4 h-4 text-amber-300" />
              <span>{inventory.tokens}</span>
              <span className="text-[10px] font-sans font-semibold text-amber-300/80">TKN</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Shop"
              className="h-10 w-10 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="px-5 sm:px-6 pt-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="inline-flex items-center p-1 rounded-lg bg-[#081322] border border-slate-700/70 overflow-x-auto max-w-full">
            {([
              { id: 'characters', label: `Characters (${inventory.unlockedCharacters.length}/${CHARACTER_CATALOG.length})` },
              { id: 'outfits', label: `Outfits (${inventory.unlockedOutfits.length}/${OUTFIT_STYLES.length})` },
              { id: 'voices', label: `Voices (${inventory.unlockedVoices.length}/${VOICE_OPTIONS.length})` },
              {
                id: 'tactical',
                label: `Tactical Gear (${Object.values(inventory.consumables).reduce((s, n) => s + n, 0)})`,
              },
            ] as { id: ShopTab; label: string }[]).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  tab === t.id
                    ? 'bg-emerald-500 text-[#07101c]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenArmory}
            className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 cursor-pointer"
          >
            Equip unlocked items in Armory →
          </button>
        </div>

        {/* Catalog Grid */}
        <div className="p-5 sm:p-6 max-h-[66vh] overflow-y-auto">
          {tab === 'characters' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {CHARACTER_CATALOG.map((char) => {
                const owned = inventory.unlockedCharacters.includes(char.id as ArchetypeId);
                const canAfford = inventory.tokens >= char.price;
                const previewMember: SquadMemberConfig = {
                  id: `shop-${char.id}`,
                  slotIndex: 0,
                  name: char.name,
                  archetype: char.id,
                  outfit: inventory.unlockedOutfits.includes(char.defaultOutfit)
                    ? char.defaultOutfit
                    : 'valkyrie',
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
                    className={`flex flex-col justify-between gap-3 p-4 rounded-xl border ${
                      owned
                        ? 'bg-emerald-500/8 border-emerald-500/40'
                        : 'bg-[#081322] border-slate-700/70'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <HeroineAvatar member={previewMember} size="lg" pose={owned ? 'idle' : 'crit'} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-[var(--font-display)] text-lg font-bold text-white truncate">
                            {char.name}
                          </h3>
                          {owned && (
                            <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1 shrink-0">
                              <Check className="w-3.5 h-3.5" />
                              Owned
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-amber-300/90">{char.role}</div>
                        <p className="mt-1 text-xs text-slate-300 leading-snug">
                          {char.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-700/60">
                      <div className="font-[var(--font-mono)] text-sm font-bold text-amber-200 tabular-nums">
                        {char.price === 0 ? 'Starter' : `${char.price} TKN`}
                      </div>
                      {owned ? (
                        <button
                          type="button"
                          onClick={onOpenArmory}
                          className="h-9 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          Customize
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford || busyId === `character:${char.id}`}
                          onClick={() =>
                            onPurchase({
                              kind: 'character',
                              id: char.id,
                              label: char.name,
                              price: char.price,
                            })
                          }
                          className="h-9 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-700 disabled:text-slate-400 text-[#07101c] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                        >
                          {!canAfford && <Lock className="w-3.5 h-3.5" />}
                          <span>
                            {busyId === `character:${char.id}`
                              ? 'Unlocking…'
                              : canAfford
                              ? `Unlock ${char.name}`
                              : `Need ${char.price - inventory.tokens} more`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'outfits' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {OUTFIT_STYLES.map((style) => {
                const owned = inventory.unlockedOutfits.includes(style.id as OutfitId);
                const canAfford = inventory.tokens >= style.price;
                const previewMember: SquadMemberConfig = {
                  ...leadHeroine,
                  id: `shop-outfit-${style.id}`,
                  outfit: style.id,
                };
                return (
                  <div
                    key={style.id}
                    className={`flex flex-col justify-between gap-3 p-3.5 rounded-xl border ${
                      owned
                        ? 'bg-emerald-500/8 border-emerald-500/40'
                        : 'bg-[#081322] border-slate-700/70'
                    }`}
                  >
                    <div className="h-36 w-full rounded-lg overflow-hidden">
                      <HeroineCanvasPreview member={previewMember} pose={owned ? 'idle' : 'victory'} />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm font-bold text-white truncate">{style.label}</div>
                        {owned && (
                          <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1 shrink-0">
                            <Check className="w-3 h-3" />
                            Owned
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{style.description}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-700/60">
                      <span className="font-[var(--font-mono)] text-xs font-bold text-amber-200 tabular-nums">
                        {style.bountyLabel
                          ? style.bountyLabel
                          : style.seasonalTier
                          ? `${style.seasonalTier} Rank`
                          : style.price === 0
                          ? 'Starter'
                          : `${style.price} TKN`}
                      </span>
                      {owned ? (
                        <button
                          type="button"
                          onClick={onOpenArmory}
                          className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          Equip
                        </button>
                      ) : style.bountyLabel ? (
                        <button
                          type="button"
                          onClick={() => onOpenQuests?.()}
                          className="h-8 px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 text-xs font-semibold cursor-pointer"
                        >
                          View Bounty
                        </button>
                      ) : style.seasonalTier ? (
                        <button
                          type="button"
                          onClick={() => onOpenLeaderboard?.()}
                          className="h-8 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-xs font-semibold cursor-pointer"
                        >
                          Season Reward
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford || busyId === `outfit:${style.id}`}
                          onClick={() =>
                            onPurchase({
                              kind: 'outfit',
                              id: style.id,
                              label: style.label,
                              price: style.price,
                            })
                          }
                          className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-700 disabled:text-slate-400 text-[#07101c] text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                        >
                          {busyId === `outfit:${style.id}`
                            ? 'Buying…'
                            : canAfford
                            ? 'Unlock'
                            : `${style.price - inventory.tokens} short`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'voices' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {VOICE_OPTIONS.map((voice) => {
                const owned = inventory.unlockedVoices.includes(voice.id as VoiceStyle);
                const canAfford = inventory.tokens >= voice.price;
                return (
                  <div
                    key={voice.id}
                    className={`flex flex-col justify-between gap-3 p-4 rounded-xl border ${
                      owned
                        ? 'bg-emerald-500/8 border-emerald-500/40'
                        : 'bg-[#081322] border-slate-700/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-base font-bold text-white">{voice.label}</div>
                        <p className="text-xs text-slate-400 mt-0.5">{voice.description}</p>
                      </div>
                      {owned && (
                        <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1 shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          Owned
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-700/60">
                      <button
                        type="button"
                        onClick={() => handlePreviewVoice(voice.id, voice.label)}
                        className="h-9 px-3 rounded-lg bg-slate-800 hover:bg-emerald-500/20 border border-slate-600 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </button>

                      <div className="flex items-center gap-2.5">
                        <span className="font-[var(--font-mono)] text-xs font-bold text-amber-200 tabular-nums">
                          {voice.price === 0 ? 'Starter' : `${voice.price} TKN`}
                        </span>
                        {!owned && (
                          <button
                            type="button"
                            disabled={!canAfford || busyId === `voice:${voice.id}`}
                            onClick={() =>
                              onPurchase({
                                kind: 'voice',
                                id: voice.id,
                                label: voice.label,
                                price: voice.price,
                              })
                            }
                            className="h-9 px-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-700 disabled:text-slate-400 text-[#07101c] text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                          >
                            {busyId === `voice:${voice.id}`
                              ? 'Buying…'
                              : canAfford
                              ? 'Unlock'
                              : 'Locked'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'tactical' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {TACTICAL_ITEMS.map((item) => {
                const count = inventory.consumables[item.id] ?? 0;
                const canAfford = inventory.tokens >= item.price;
                const isMaxed = count >= 99;
                const Icon =
                  item.id === 'shield_generator'
                    ? Shield
                    : item.id === 'teleport_beacon'
                    ? Navigation
                    : Zap;
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between gap-3.5 p-4 rounded-xl border ${
                      count > 0
                        ? 'bg-emerald-500/8 border-emerald-500/40'
                        : 'bg-[#081322] border-slate-700/70'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className="w-10 h-10 rounded-lg flex items-center justify-center border border-slate-700/80 bg-[#0c192b]"
                          style={{ color: item.accent }}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="font-[var(--font-mono)] text-xs font-bold text-emerald-300 tabular-nums">
                          Owned: x{count}
                        </div>
                      </div>

                      <div>
                        <h3 className="font-[var(--font-display)] text-base font-bold text-white">
                          {item.name}
                        </h3>
                        <div className="text-[11px] font-semibold mt-0.5" style={{ color: item.accent }}>
                          {item.endsTurn ? 'Offensive Strike · Ends Turn' : 'Utility Gear · Free Action'}
                        </div>
                        <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-700/60">
                      <span className="font-[var(--font-mono)] text-sm font-bold text-amber-200 tabular-nums">
                        {item.price} TKN
                      </span>
                      <button
                        type="button"
                        disabled={!canAfford || isMaxed || busyId === `consumable:${item.id}`}
                        onClick={() =>
                          onPurchase({
                            kind: 'consumable',
                            id: item.id,
                            label: item.name,
                            price: item.price,
                          })
                        }
                        className="h-9 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-700 disabled:text-slate-400 text-[#07101c] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        {!canAfford && <Lock className="w-3.5 h-3.5" />}
                        <span>
                          {busyId === `consumable:${item.id}`
                            ? 'Buying…'
                            : isMaxed
                            ? 'Max Stock'
                            : canAfford
                            ? 'Buy +1'
                            : `Need ${item.price - inventory.tokens}`}
                        </span>
                      </button>
                    </div>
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
