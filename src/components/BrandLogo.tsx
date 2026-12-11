export default function BrandLogo({ className = "w-9 h-9" }: { className?: string }) {
  // Professional "Ray International Fish Trader" logo (custom SVG, no external asset)
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Ray International Fish Trader logo" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="rift-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0f766e" />
          <stop offset="100%" stopColor="#083344" />
        </linearGradient>
        <linearGradient id="rift-fin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#99f6e4" />
          <stop offset="100%" stopColor="#2dd4bf" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#rift-bg)" />
      <circle cx="32" cy="32" r="26.5" fill="none" stroke="#5eead4" strokeOpacity="0.35" strokeWidth="1" />
      {/* stylized ray fish */}
      <g strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 34c5-8 14-14 26-13 3 0 6 1 8 3-1 4-2 8-4 10-2 2-5 3-8 3-10 1-18-3-22-3Z" fill="url(#rift-fin)" fillOpacity="0.95" />
        <path d="M46 24l9-7-2 10" fill="#5eead4" fillOpacity="0.9" />
        <path d="M44 40l10 6-1-10" fill="#5eead4" fillOpacity="0.75" />
        <path d="M28 23l-4-7M34 22l-1-7M22 28l-7-3" stroke="#99f6e4" strokeWidth="1.4" fill="none" />
        <path d="M18 34c6 2 13 4 24 2" stroke="#0f766e" strokeWidth="1.2" fill="none" strokeOpacity="0.7" />
        <circle cx="39" cy="30" r="2.1" fill="#083344" />
        <circle cx="39.8" cy="29.2" r="0.7" fill="#ecfeff" />
      </g>
      {/* subtle wave */}
      <path d="M14 48c4-2 7-2 11 0s7 2 11 0 7-2 10 0" fill="none" stroke="#67e8f9" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
