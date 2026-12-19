interface BrandLogoProps {
  compact?: boolean;
  onClick?: () => void;
}

export function BrandLogo({ compact = false, onClick }: BrandLogoProps) {
  return (
    <button
      type="button"
      className={`brand-logo ${compact ? 'compact' : ''}`}
      onClick={onClick}
      aria-label="Blanket Run — Get warmth where it's needed"
    >
      <span className="brand-emblem" aria-hidden="true">
        <svg viewBox="0 0 40 40" width="38" height="38" fill="none">
          <defs>
            <linearGradient id="br-ice" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#BFEAFF" />
              <stop offset="55%" stopColor="#69D9F5" />
              <stop offset="100%" stopColor="#C8C7FF" />
            </linearGradient>
            <radialGradient id="br-warmth" cx="50%" cy="54%" r="38%">
              <stop offset="0%" stopColor="#FFB45C" />
              <stop offset="70%" stopColor="#FF9642" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#FFB45C" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="2" y="2" width="36" height="36" rx="11" fill="rgba(191,234,255,0.09)" stroke="url(#br-ice)" strokeOpacity="0.45" strokeWidth="1.2" />
          <circle cx="20" cy="21" r="10" fill="url(#br-warmth)" />
          <path d="M20 8.5V31.5M9.5 14.2L30.5 25.8M30.5 14.2L9.5 25.8" stroke="url(#br-ice)" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M20 12L17.4 10.2M20 12L22.6 10.2M20 28L17.4 29.8M20 28L22.6 29.8" stroke="#F4FAFF" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M20 16.5C18.2 14.8 15.2 15.6 15.2 18.2C15.2 21.1 20 24.4 20 24.4C20 24.4 24.8 21.1 24.8 18.2C24.8 15.6 21.8 14.8 20 16.5Z" fill="#FFB45C" fillOpacity="0.96" />
        </svg>
      </span>
      <span className="brand-copy">
        <span className="brand-wordmark">blanket run</span>
        {!compact && <span className="brand-tagline">Get warmth where it's needed.</span>}
      </span>
    </button>
  );
}
