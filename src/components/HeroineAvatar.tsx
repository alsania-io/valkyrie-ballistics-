import type { HeroinePose, OutfitId, SquadMemberConfig } from '../shared/types';

interface HeroineAvatarProps {
  member: SquadMemberConfig;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  pose?: HeroinePose;
  className?: string;
  showOutfitTag?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<HeroineAvatarProps['size']>, string> = {
  xs: 'w-9 h-9 rounded-lg',
  sm: 'w-10 h-10 rounded-md',
  md: 'w-11 h-11 rounded-lg',
  lg: 'w-14 h-14 rounded-xl',
  xl: 'w-full h-48 sm:h-52 rounded-xl',
};

function OutfitOverlaySvg({ outfit, primary, accent }: { outfit: OutfitId; primary: string; accent: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    >
      {outfit === 'valkyrie' && (
        <g>
          {/* High tailored collar lapels & glowing emerald chevron */}
          <path d="M12 100 L22 72 L38 78 L34 100 Z" fill={primary} fillOpacity="0.88" stroke="#07101c" strokeWidth="1.5" />
          <path d="M88 100 L78 72 L62 78 L66 100 Z" fill={primary} fillOpacity="0.88" stroke="#07101c" strokeWidth="1.5" />
          <path d="M22 74 L36 79 L34 84 L20 79 Z" fill={accent} />
          <path d="M78 74 L64 79 L66 84 L80 79 Z" fill={accent} />
          <path d="M40 84 L50 93 L60 84" fill="none" stroke={accent} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {outfit === 'cyber_trench' && (
        <g>
          {/* Sleek tall split collar + glowing circuit trim */}
          <path d="M8 100 L16 68 L34 78 L36 100 Z" fill="#0d1624" fillOpacity="0.9" stroke={primary} strokeWidth="2.2" />
          <path d="M92 100 L84 68 L66 78 L64 100 Z" fill="#0d1624" fillOpacity="0.9" stroke={primary} strokeWidth="2.2" />
          <path d="M24 74 L24 98 M76 74 L76 98" stroke={accent} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M35 88 L65 88" stroke={accent} strokeWidth="2" strokeDasharray="5 3" />
        </g>
      )}
      {outfit === 'aviator' && (
        <g>
          {/* Cropped aviator vest straps + forehead goggle band */}
          <path d="M18 100 L26 70 L39 74 L34 100 Z" fill={primary} fillOpacity="0.86" stroke="#07101c" strokeWidth="1.5" />
          <path d="M82 100 L74 70 L61 74 L66 100 Z" fill={primary} fillOpacity="0.86" stroke="#07101c" strokeWidth="1.5" />
          <rect x="27" y="71" width="6" height="29" rx="1.5" fill={accent} opacity="0.95" />
          <rect x="67" y="71" width="6" height="29" rx="1.5" fill={accent} opacity="0.95" />
          {/* Stylish aviator goggles badge near top */}
          <rect x="24" y="13" width="22" height="11" rx="4" fill="#1e293b" stroke={accent} strokeWidth="2" opacity="0.92" />
          <rect x="54" y="13" width="22" height="11" rx="4" fill="#1e293b" stroke={accent} strokeWidth="2" opacity="0.92" />
          <rect x="46" y="17" width="8" height="3" fill={accent} opacity="0.9" />
          <rect x="28" y="16" width="14" height="5" rx="2" fill="#38bdf8" opacity="0.65" />
          <rect x="58" y="16" width="14" height="5" rx="2" fill="#38bdf8" opacity="0.65" />
        </g>
      )}
      {outfit === 'aurora' && (
        <g>
          {/* Sweeping luminous shoulder mantle + diagonal sash */}
          <path d="M0 100 L8 72 Q50 86 92 72 L100 100 Z" fill={primary} fillOpacity="0.82" />
          <path d="M8 72 Q50 88 92 72" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          <circle cx="50" cy="83" r="5.5" fill={accent} stroke="#07101c" strokeWidth="1.5" />
          <circle cx="50" cy="83" r="2.2" fill="#ffffff" />
        </g>
      )}
      {outfit === 'obsidian' && (
        <g>
          {/* Stealth combat pauldrons with crisp accent light strips */}
          <path d="M4 100 L14 70 L36 78 L30 100 Z" fill="#0f172a" fillOpacity="0.94" stroke={accent} strokeWidth="1.6" />
          <path d="M96 100 L86 70 L64 78 L70 100 Z" fill="#0f172a" fillOpacity="0.94" stroke={accent} strokeWidth="1.6" />
          <path d="M18 78 L31 83 M82 78 L69 83" stroke={primary} strokeWidth="3.2" strokeLinecap="round" />
          <polygon points="50,79 56,88 50,97 44,88" fill={primary} stroke={accent} strokeWidth="1.5" />
        </g>
      )}
      {outfit === 'neon_kimono' && (
        <g>
          {/* Crossed kimono lapels with neon obi trim */}
          <path d="M10 100 L20 71 L54 96 L48 100 Z" fill={primary} fillOpacity="0.88" stroke="#07101c" strokeWidth="1.4" />
          <path d="M90 100 L80 71 L48 96 L54 100 Z" fill="#0f172a" fillOpacity="0.9" stroke={accent} strokeWidth="1.6" />
          <path d="M22 73 L50 94 L78 73" fill="none" stroke={accent} strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="82" cy="24" r="5" fill="#f472b6" opacity="0.8" />
        </g>
      )}
      {outfit === 'solar_corsair' && (
        <g>
          {/* Gilded admiral epaulettes & high brass buckle */}
          <path d="M10 100 L20 72 L38 78 L34 100 Z" fill={primary} fillOpacity="0.9" stroke="#fbbf24" strokeWidth="1.8" />
          <path d="M90 100 L80 72 L62 78 L66 100 Z" fill={primary} fillOpacity="0.9" stroke="#fbbf24" strokeWidth="1.8" />
          <rect x="14" y="69" width="16" height="5" rx="2" fill="#fbbf24" stroke="#07101c" strokeWidth="1" />
          <rect x="70" y="69" width="16" height="5" rx="2" fill="#fbbf24" stroke="#07101c" strokeWidth="1" />
          <path d="M42 84 L50 77 L58 84 L50 91 Z" fill="#fde047" />
        </g>
      )}
      {outfit === 'celestial_seraph' && (
        <g>
          {/* Radiant seraph winged shoulders & luminous crest */}
          <path d="M4 100 L14 66 L36 77 L32 100 Z" fill={primary} fillOpacity="0.86" stroke="#fde047" strokeWidth="1.8" />
          <path d="M96 100 L86 66 L64 77 L68 100 Z" fill={primary} fillOpacity="0.86" stroke="#fde047" strokeWidth="1.8" />
          <path d="M12 68 L28 77 M88 68 L72 77" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
          <polygon points="50,74 53,82 61,84 53,87 50,95 47,87 39,84 47,82" fill="#fde047" stroke="#07101c" strokeWidth="1" />
        </g>
      )}
      {outfit === 'crimson_valkyrie' && (
        <g>
          {/* Twin crimson winged pauldrons with rose-gold chevron core */}
          <path d="M2 100 L10 64 L36 76 L31 100 Z" fill="#9f1239" fillOpacity="0.92" stroke="#fb7185" strokeWidth="1.8" />
          <path d="M98 100 L90 64 L64 76 L69 100 Z" fill="#9f1239" fillOpacity="0.92" stroke="#fb7185" strokeWidth="1.8" />
          <path d="M14 70 L32 79 M86 70 L68 79" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="50,76 58,86 50,96 42,86" fill="#f43f5e" stroke="#fde047" strokeWidth="1.4" />
        </g>
      )}
      {outfit === 'phantom_ace' && (
        <g>
          {/* Midnight violet stealth cowl & glowing cyan edge circuitry */}
          <path d="M4 100 L15 68 L36 78 L34 100 Z" fill="#1e1b4b" fillOpacity="0.94" stroke="#22d3ee" strokeWidth="1.8" />
          <path d="M96 100 L85 68 L64 78 L66 100 Z" fill="#1e1b4b" fillOpacity="0.94" stroke="#22d3ee" strokeWidth="1.8" />
          <path d="M20 75 L34 94 M80 75 L66 94" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="50,78 55,85 50,93 45,85" fill="#22d3ee" stroke="#07101c" strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
}

export function HeroineAvatar({
  member,
  size = 'md',
  pose = 'idle',
  className = '',
  showOutfitTag = false,
}: HeroineAvatarProps) {
  const animClass =
    pose === 'victory'
      ? 'heroine-anim-victory'
      : pose === 'crit'
      ? 'heroine-anim-crit'
      : pose === 'hit'
      ? 'heroine-anim-hit'
      : '';

  return (
    <div
      className={`relative overflow-hidden shrink-0 bg-[#07101c] ${SIZE_CLASSES[size]} ${animClass} ${className}`}
      style={{
        boxShadow:
          pose === 'victory'
            ? `0 0 0 2px ${member.accentColor}, 0 0 22px ${member.primaryColor}88`
            : pose === 'crit'
            ? `0 0 0 2px ${member.accentColor}, 0 0 18px ${member.accentColor}77`
            : `inset 0 0 0 2px ${member.primaryColor}aa`,
      }}
    >
      {/* Subtle studio aura matched to customized primary color */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 28%, ${member.primaryColor}45 0%, #07101c 75%)`,
        }}
      />

      {/* Base cel-shaded portrait */}
      <img
        src={member.portraitUrl}
        alt={member.name}
        referrerPolicy="no-referrer"
        className="relative w-full h-full object-cover object-top"
      />

      {/* Visible hair-color tint wash masked gently to the upper hair crown */}
      <div
        className="absolute inset-x-0 top-0 h-[44%] pointer-events-none"
        style={{
          backgroundColor: member.hairColor,
          mixBlendMode: 'color',
          opacity: 0.72,
          maskImage: 'radial-gradient(ellipse 72% 80% at 50% 28%, black 38%, transparent 82%)',
          WebkitMaskImage: 'radial-gradient(ellipse 72% 80% at 50% 28%, black 38%, transparent 82%)',
        }}
      />

      {/* Subtle jacket/outfit color shift over lower torso */}
      <div
        className="absolute inset-x-0 bottom-0 h-[36%] pointer-events-none"
        style={{
          background: `linear-gradient(to top, ${member.primaryColor} 15%, transparent 100%)`,
          mixBlendMode: 'color',
          opacity: 0.8,
        }}
      />

      {/* Distinct SVG outfit collar / cape / pauldron overlay */}
      <OutfitOverlaySvg
        outfit={member.outfit}
        primary={member.primaryColor}
        accent={member.accentColor}
      />

      {/* Animated corner sparkle on crit or victory poses */}
      {(pose === 'crit' || pose === 'victory') && (
        <svg
          viewBox="0 0 24 24"
          className="absolute top-1.5 right-1.5 w-4 h-4 heroine-sparkle-spin pointer-events-none"
          aria-hidden="true"
        >
          <path
            d="M12 1 L14.8 9.2 L23 12 L14.8 14.8 L12 23 L9.2 14.8 L1 12 L9.2 9.2 Z"
            fill={pose === 'victory' ? '#fde047' : member.accentColor}
          />
        </svg>
      )}

      {/* Subtle bottom rim accent */}
      <div
        className="absolute inset-x-0 bottom-0 h-[3px] pointer-events-none"
        style={{ background: `linear-gradient(90deg, ${member.primaryColor}, ${member.accentColor})` }}
      />

      {showOutfitTag && (
        <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#07101c]/82 text-[10px] font-semibold text-white capitalize pointer-events-none">
          {member.outfit.replace('_', ' ')}
        </div>
      )}
    </div>
  );
}
