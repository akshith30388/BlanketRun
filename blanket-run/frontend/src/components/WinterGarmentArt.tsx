import type { GarmentKind } from './WinterGarment';

export function WinterGarmentArt({ kind }: { kind: GarmentKind }) {
  switch (kind) {
    case 'hero':
      return <HeroWarmthArt />;
    case 'blanket':
      return <BlanketArt />;
    case 'sweater':
      return <SweaterArt />;
    case 'scarf':
      return <ScarfArt />;
    case 'gloves':
      return <GlovesArt />;
    case 'cap':
      return <CapArt />;
    case 'jacket':
      return <JacketArt />;
  }
}

function HeroWarmthArt() {
  return (
    <svg viewBox="0 0 420 420" className="garment-svg hero-svg" fill="none" role="img" aria-label="3D layered folded winter sweater on top of a plush wool blanket with glowing amber warmth and floating ice crystals">
      <defs>
        <radialGradient id="hw-halo" cx="50%" cy="54%" r="44%">
          <stop offset="0%" stopColor="#FFB45C" stopOpacity="0.48" />
          <stop offset="48%" stopColor="#69D9F5" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#10243A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hw-blanket-top" x1="65" y1="215" x2="355" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E4F4FF" />
          <stop offset="48%" stopColor="#BFEAFF" />
          <stop offset="100%" stopColor="#8DBFE0" />
        </linearGradient>
        <linearGradient id="hw-blanket-side" x1="70" y1="265" x2="215" y2="352" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#77A7C9" />
          <stop offset="100%" stopColor="#3E6588" />
        </linearGradient>
        <linearGradient id="hw-blanket-right" x1="215" y1="265" x2="352" y2="335" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5D8BB0" />
          <stop offset="100%" stopColor="#264766" />
        </linearGradient>
        <linearGradient id="hw-amber-stripe" x1="80" y1="255" x2="340" y2="310" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE1B0" />
          <stop offset="50%" stopColor="#FFB45C" />
          <stop offset="100%" stopColor="#E28430" />
        </linearGradient>
        <linearGradient id="hw-sweater-top" x1="100" y1="120" x2="320" y2="235" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="45%" stopColor="#F4FAFF" />
          <stop offset="85%" stopColor="#D7E6F8" />
          <stop offset="100%" stopColor="#C8C7FF" />
        </linearGradient>
        <linearGradient id="hw-sweater-left" x1="100" y1="185" x2="210" y2="270" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DCEAF7" />
          <stop offset="100%" stopColor="#9AB6D4" />
        </linearGradient>
        <linearGradient id="hw-sweater-right" x1="210" y1="185" x2="322" y2="255" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#B8CEE6" />
          <stop offset="100%" stopColor="#7C98BA" />
        </linearGradient>
        <linearGradient id="hw-collar" x1="168" y1="138" x2="254" y2="188" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE6C2" />
          <stop offset="55%" stopColor="#FFB45C" />
          <stop offset="100%" stopColor="#C77832" />
        </linearGradient>
        <linearGradient id="hw-crystal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#69D9F5" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#C8C7FF" stopOpacity="0.25" />
        </linearGradient>
        <filter id="hw-soft-shadow" x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="18" stdDeviation="16" floodColor="#071220" floodOpacity="0.58" />
        </filter>
        <filter id="hw-warm-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="8" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Ambient halo & subtle orbital arc */}
      <circle cx="210" cy="222" r="175" fill="url(#hw-halo)" />
      <ellipse cx="210" cy="228" rx="176" ry="74" stroke="rgba(191,234,255,0.22)" strokeWidth="1.2" strokeDasharray="6 8" transform="rotate(-12 210 228)" />
      <ellipse cx="210" cy="340" rx="135" ry="24" fill="rgba(4,12,24,0.48)" />

      {/* Bottom plush folded wool blanket */}
      <g filter="url(#hw-soft-shadow)">
        <path d="M62 246 L210 184 L358 242 L210 308 Z" fill="url(#hw-blanket-top)" />
        {/* Amber woven stripe across blanket */}
        <path d="M108 227 L256 286 L282 274 L134 216 Z" fill="url(#hw-amber-stripe)" opacity="0.9" />
        <path d="M62 246 L210 308 L210 342 L68 282 C60 278 58 256 62 246 Z" fill="url(#hw-blanket-side)" />
        <path d="M210 308 L358 242 C364 252 362 274 352 280 L210 342 Z" fill="url(#hw-blanket-right)" />
        {/* Folded blanket middle crease */}
        <path d="M63 265 L210 326 L356 262" stroke="rgba(255,255,255,0.42)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M256 286 L256 322 L282 310 L282 274 Z" fill="#D98332" opacity="0.88" />
        {/* Fringe tassels */}
        <g stroke="#FFE2B8" strokeWidth="2.6" strokeLinecap="round" opacity="0.85">
          <line x1="76" y1="286" x2="72" y2="299" />
          <line x1="92" y1="293" x2="88" y2="306" />
          <line x1="108" y1="300" x2="104" y2="313" />
          <line x1="124" y1="307" x2="120" y2="320" />
          <line x1="140" y1="314" x2="136" y2="327" />
          <line x1="156" y1="321" x2="152" y2="334" />
        </g>
      </g>

      {/* Top neatly folded chunky cable-knit winter sweater */}
      <g filter="url(#hw-soft-shadow)">
        <path d="M100 184 C98 176 104 169 114 165 L202 128 C210 124 218 124 226 128 L308 164 C318 168 323 176 320 184 L220 228 C213 231 206 231 199 228 Z" fill="url(#hw-sweater-top)" />
        {/* Left folded thickness */}
        <path d="M100 184 L199 228 L199 266 C168 253 130 236 106 223 C98 218 96 196 100 184 Z" fill="url(#hw-sweater-left)" />
        {/* Right folded thickness */}
        <path d="M199 228 C206 231 213 231 220 228 L320 184 C324 196 322 216 314 222 C292 235 252 253 220 266 L199 266 Z" fill="url(#hw-sweater-right)" />

        {/* Soft cable-knit diamond texture on sweater top */}
        <g stroke="rgba(130,162,196,0.42)" strokeWidth="2.2" strokeLinecap="round" fill="none">
          <path d="M138 172 Q156 184 176 174 Q196 164 214 176" />
          <path d="M156 192 Q178 204 200 194 Q222 184 244 196" />
          <path d="M222 162 Q242 174 264 162 Q280 154 294 162" />
          <path d="M126 208 Q144 218 162 210" />
          <path d="M254 212 Q274 202 294 192" />
        </g>
        {/* Warm amber ribbed collar accent */}
        <path d="M168 158 C184 142 236 142 252 158 C236 177 184 177 168 158 Z" fill="url(#hw-collar)" opacity="0.96" />
        <path d="M180 158 C194 148 226 148 240 158 C226 168 194 168 180 158 Z" fill="#10243A" fillOpacity="0.24" />
        {/* Folded sleeves tucked smoothly */}
        <path d="M116 196 L186 226 L186 250 L118 220 Z" fill="rgba(255,255,255,0.28)" />
        <path d="M234 226 L304 196 L302 218 L234 248 Z" fill="rgba(16,36,58,0.12)" />
        {/* Knit rib lines along front edge */}
        <g stroke="rgba(255,255,255,0.42)" strokeWidth="1.6" strokeLinecap="round">
          <line x1="128" y1="208" x2="128" y2="231" />
          <line x1="146" y1="216" x2="146" y2="239" />
          <line x1="164" y1="224" x2="164" y2="247" />
          <line x1="182" y1="232" x2="182" y2="255" />
          <line x1="244" y1="232" x2="244" y2="253" />
          <line x1="262" y1="224" x2="262" y2="245" />
          <line x1="280" y1="216" x2="280" y2="237" />
        </g>
      </g>

      {/* Glowing warmth heart spark hovering above sweater */}
      <g filter="url(#hw-warm-glow)" opacity="0.95">
        <circle cx="210" cy="112" r="14" fill="#FFB45C" fillOpacity="0.32" />
        <path d="M210 104 C205 97 196 101 196 109 C196 117 210 126 210 126 C210 126 224 117 224 109 C224 101 215 97 210 104 Z" fill="#FFB45C" />
      </g>

      {/* Floating frosted 3D ice crystals */}
      <g opacity="0.94">
        <polygon points="82,126 98,112 108,132 92,148" fill="url(#hw-crystal)" stroke="rgba(255,255,255,0.65)" strokeWidth="1" />
        <polygon points="338,118 358,108 352,134 332,140" fill="url(#hw-crystal)" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
        <polygon points="326,292 342,282 348,300 330,310" fill="url(#hw-crystal)" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
      </g>

      {/* Sparkling stars / snow glints */}
      <g fill="#F4FAFF">
        <path d="M126 88 L129 96 L137 99 L129 102 L126 110 L123 102 L115 99 L123 96 Z" opacity="0.88" />
        <path d="M300 84 L302 90 L308 92 L302 94 L300 100 L298 94 L292 92 L298 90 Z" opacity="0.72" />
        <circle cx="76" cy="186" r="3" fill="#BFEAFF" opacity="0.75" />
        <circle cx="358" cy="196" r="2.8" fill="#FFB45C" opacity="0.82" />
        <circle cx="152" cy="112" r="2.2" fill="#C8C7FF" opacity="0.8" />
      </g>
    </svg>
  );
}

function BlanketArt() {
  return (
    <svg viewBox="0 0 220 220" className="garment-svg" fill="none">
      <defs>
        <linearGradient id="bl-top" x1="25" y1="70" x2="195" y2="150" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F4FAFF" />
          <stop offset="60%" stopColor="#BFEAFF" />
          <stop offset="100%" stopColor="#7FB7DB" />
        </linearGradient>
        <linearGradient id="bl-side" x1="28" y1="120" x2="112" y2="178" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6D9DC2" />
          <stop offset="100%" stopColor="#355A7C" />
        </linearGradient>
        <linearGradient id="bl-right" x1="112" y1="125" x2="192" y2="176" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#527FA3" />
          <stop offset="100%" stopColor="#23425E" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="176" rx="74" ry="14" fill="rgba(4,12,24,0.45)" />
      <path d="M26 112 L110 72 L194 112 L110 152 Z" fill="url(#bl-top)" />
      <path d="M58 97 L142 137 L160 128 L76 88 Z" fill="#FFB45C" />
      <path d="M26 112 L110 152 L110 176 L32 138 C24 134 22 120 26 112 Z" fill="url(#bl-side)" />
      <path d="M110 152 L194 112 C198 122 196 136 188 140 L110 176 Z" fill="url(#bl-right)" />
      <path d="M142 137 L142 161 L160 153 L160 128 Z" fill="#DC832E" />
      <path d="M28 126 L110 165 L192 126" stroke="rgba(255,255,255,0.45)" strokeWidth="2" strokeLinecap="round" />
      <g stroke="#FFE3BA" strokeWidth="2" strokeLinecap="round">
        <line x1="38" y1="142" x2="35" y2="152" />
        <line x1="52" y1="149" x2="49" y2="159" />
        <line x1="66" y1="156" x2="63" y2="166" />
        <line x1="80" y1="163" x2="77" y2="173" />
      </g>
    </svg>
  );
}

function SweaterArt() {
  return (
    <svg viewBox="0 0 220 220" className="garment-svg" fill="none">
      <defs>
        <linearGradient id="sw-body" x1="50" y1="45" x2="170" y2="175" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#DCEBF8" />
          <stop offset="100%" stopColor="#B8C4F2" />
        </linearGradient>
        <linearGradient id="sw-rib" x1="70" y1="155" x2="150" y2="180" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFD8A6" />
          <stop offset="100%" stopColor="#E68F3C" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="184" rx="60" ry="11" fill="rgba(4,12,24,0.42)" />
      {/* Sleeves */}
      <path d="M68 62 L32 114 C28 120 32 128 38 131 L56 136 L78 96 Z" fill="#C4D8EE" />
      <path d="M152 62 L188 114 C192 120 188 128 182 131 L164 136 L142 96 Z" fill="#9EB7D8" />
      {/* Torso */}
      <path d="M70 52 C82 44 138 44 150 52 L162 158 C162 164 156 168 148 168 L72 168 C64 168 58 164 58 158 Z" fill="url(#sw-body)" />
      {/* Collar */}
      <path d="M84 48 C96 64 124 64 136 48 C126 38 94 38 84 48 Z" fill="url(#sw-rib)" />
      {/* Hem */}
      <rect x="61" y="156" width="98" height="14" rx="6" fill="url(#sw-rib)" />
      {/* Cable knit pattern */}
      <g stroke="rgba(110,140,180,0.4)" strokeWidth="2.4" strokeLinecap="round" fill="none">
        <path d="M90 74 Q82 92 90 110 Q98 128 90 146" />
        <path d="M110 74 Q102 92 110 110 Q118 128 110 146" />
        <path d="M130 74 Q122 92 130 110 Q138 128 130 146" />
      </g>
    </svg>
  );
}

function ScarfArt() {
  return (
    <svg viewBox="0 0 220 220" className="garment-svg" fill="none">
      <defs>
        <linearGradient id="sc-a" x1="40" y1="45" x2="180" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D7F1FF" />
          <stop offset="60%" stopColor="#69D9F5" />
          <stop offset="100%" stopColor="#468AB5" />
        </linearGradient>
        <linearGradient id="sc-b" x1="80" y1="90" x2="145" y2="180" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE1B3" />
          <stop offset="100%" stopColor="#E68B35" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="184" rx="55" ry="10" fill="rgba(4,12,24,0.42)" />
      <path d="M122 102 L152 102 L144 176 L114 176 Z" fill="url(#sc-b)" />
      <path d="M72 102 L106 102 L96 170 L64 170 Z" fill="#5BA9D6" />
      <rect x="46" y="64" width="128" height="44" rx="22" fill="url(#sc-a)" />
      <path d="M58 86 H162" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="8 8" />
      <rect x="64" y="148" width="34" height="10" rx="4" fill="#FFB45C" />
      <g stroke="#F4FAFF" strokeWidth="2.2" strokeLinecap="round">
        <line x1="68" y1="172" x2="66" y2="184" />
        <line x1="78" y1="172" x2="77" y2="184" />
        <line x1="88" y1="172" x2="88" y2="184" />
        <line x1="120" y1="177" x2="119" y2="189" />
        <line x1="130" y1="177" x2="130" y2="189" />
        <line x1="140" y1="177" x2="141" y2="189" />
      </g>
    </svg>
  );
}

function GlovesArt() {
  return (
    <svg viewBox="0 0 220 220" className="garment-svg" fill="none">
      <defs>
        <linearGradient id="gl-body" x1="40" y1="45" x2="160" y2="170" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#BFEAFF" />
          <stop offset="100%" stopColor="#6BA5CC" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="182" rx="64" ry="11" fill="rgba(4,12,24,0.42)" />
      {/* Left mitten */}
      <g transform="rotate(-12 78 112)">
        <path d="M58 134 C54 96 58 64 78 60 C98 56 106 86 106 104 L118 96 C125 91 132 100 126 108 L108 134 Z" fill="url(#gl-body)" />
        <rect x="56" y="130" width="52" height="22" rx="8" fill="#69D9F5" />
        <path d="M62 141 H102" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="2" strokeDasharray="5 5" />
      </g>
      {/* Right mitten */}
      <g transform="rotate(14 142 112)">
        <path d="M162 134 C166 96 162 64 142 60 C122 56 114 86 114 104 L102 96 C95 91 88 100 94 108 L112 134 Z" fill="#D5E9FA" />
        <rect x="112" y="130" width="52" height="22" rx="8" fill="#FFB45C" />
        <path d="M118 141 H158" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="2" strokeDasharray="5 5" />
      </g>
    </svg>
  );
}

function CapArt() {
  return (
    <svg viewBox="0 0 220 220" className="garment-svg" fill="none">
      <defs>
        <linearGradient id="cp-body" x1="55" y1="68" x2="165" y2="155" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ECEBFF" />
          <stop offset="50%" stopColor="#C8C7FF" />
          <stop offset="100%" stopColor="#7C85C4" />
        </linearGradient>
        <linearGradient id="cp-cuff" x1="48" y1="138" x2="172" y2="166" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F4FAFF" />
          <stop offset="65%" stopColor="#BFEAFF" />
          <stop offset="100%" stopColor="#76A8CC" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="178" rx="60" ry="11" fill="rgba(4,12,24,0.42)" />
      <circle cx="110" cy="60" r="19" fill="#FFB45C" />
      <circle cx="105" cy="55" r="7" fill="#FFE6C2" opacity="0.65" />
      <path d="M52 146 C50 88 76 66 110 66 C144 66 170 88 168 146 Z" fill="url(#cp-body)" />
      <rect x="46" y="132" width="128" height="34" rx="14" fill="url(#cp-cuff)" />
      <g stroke="rgba(16,36,58,0.18)" strokeWidth="2.2" strokeLinecap="round">
        <line x1="68" y1="136" x2="68" y2="162" />
        <line x1="88" y1="136" x2="88" y2="162" />
        <line x1="110" y1="136" x2="110" y2="162" />
        <line x1="132" y1="136" x2="132" y2="162" />
        <line x1="152" y1="136" x2="152" y2="162" />
      </g>
    </svg>
  );
}

function JacketArt() {
  return (
    <svg viewBox="0 0 220 220" className="garment-svg" fill="none">
      <defs>
        <linearGradient id="jk-body" x1="50" y1="44" x2="170" y2="178" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#69D9F5" />
          <stop offset="45%" stopColor="#3B7BA8" />
          <stop offset="100%" stopColor="#1B3E60" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="184" rx="64" ry="11" fill="rgba(4,12,24,0.44)" />
      {/* Sleeves */}
      <path d="M66 64 L32 126 C28 134 34 142 42 142 L58 140 L76 96 Z" fill="#2A618A" />
      <path d="M154 64 L188 126 C192 134 186 142 178 142 L162 140 L144 96 Z" fill="#1E4B6E" />
      {/* Hood */}
      <path d="M80 42 C96 28 124 28 140 42 L144 64 H76 Z" fill="#BFEAFF" />
      {/* Puffer torso */}
      <path d="M68 54 C84 48 136 48 152 54 L162 162 C162 170 156 174 148 174 H72 C64 174 58 170 58 162 Z" fill="url(#jk-body)" />
      {/* Puffer baffles */}
      <g stroke="rgba(191,234,255,0.34)" strokeWidth="2.2">
        <path d="M64 82 H156" />
        <path d="M62 110 H158" />
        <path d="M60 138 H160" />
      </g>
      {/* Warm amber zipper */}
      <line x1="110" y1="54" x2="110" y2="174" stroke="#FFB45C" strokeWidth="4" strokeLinecap="round" />
      <rect x="106" y="64" width="8" height="12" rx="3" fill="#FFE6C2" />
    </svg>
  );
}
