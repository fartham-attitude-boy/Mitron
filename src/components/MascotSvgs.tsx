/** Minimal geometric Mitron brand mark — vibrant cobalt & teal notebook emblem */
export function BuddyMascotLarge({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-label="Mitron emblem">
      <rect x="6" y="6" width="36" height="36" rx="10" fill="#4F46E5" />
      <path
        d="M14 16.5C14 15.67 14.67 15 15.5 15H22C23.1 15 24 15.9 24 17V33C24 31.9 23.1 31 22 31H15.5C14.67 31 14 30.33 14 29.5V16.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M34 16.5C34 15.67 33.33 15 32.5 15H26C24.9 15 24 15.9 24 17V33C24 31.9 24.9 31 26 31H32.5C33.33 31 34 30.33 34 29.5V16.5Z"
        fill="#99F6E4"
      />
    </svg>
  );
}

export function BuddyMascotSmall({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-label="Mitron mark">
      <rect x="6" y="6" width="36" height="36" rx="10" fill="#4F46E5" />
      <path
        d="M14 16.5C14 15.67 14.67 15 15.5 15H22C23.1 15 24 15.9 24 17V33C24 31.9 23.1 31 22 31H15.5C14.67 31 14 30.33 14 29.5V16.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M34 16.5C34 15.67 33.33 15 32.5 15H26C24.9 15 24 15.9 24 17V33C24 31.9 24.9 31 26 31H32.5C33.33 31 34 30.33 34 29.5V16.5Z"
        fill="#99F6E4"
      />
    </svg>
  );
}

export function BuddyMeditateIcon({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-label="Calm focus icon">
      <circle cx="24" cy="24" r="19" fill="#0F766E" />
      <circle cx="24" cy="24" r="11" fill="none" stroke="#CCFBF1" strokeWidth="2.5" />
      <circle cx="24" cy="24" r="4" fill="#FFFFFF" />
    </svg>
  );
}

export function AaravAvatarSvg({ className = 'w-10 h-10', gradId = 'avGrad' }: { className?: string; gradId?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} data-id={gradId} aria-label="Student avatar">
      <rect width="48" height="48" rx="24" fill="#E8EEF9" />
      <circle cx="24" cy="18" r="8" fill="#2D4F9E" />
      <path d="M10 40 C10 31.5, 38 31.5, 38 40 Z" fill="#2D4F9E" />
    </svg>
  );
}

export function MoodFaceSvg({ moodValue }: { moodValue: number }) {
  const mouths: Record<number, string> = {
    1: 'M12 25 Q18 20 24 25',
    2: 'M13 24 L23 24',
    3: 'M12 23 Q18 24 24 23',
    4: 'M12 22 Q18 27 24 22',
    5: 'M11 21 Q18 29 25 21',
  };
  const palette: Record<number, { bg: string; fg: string }> = {
    1: { bg: '#FEE2E2', fg: '#991B1B' },
    2: { bg: '#FEF3C7', fg: '#92400E' },
    3: { bg: '#E2E8F0', fg: '#334155' },
    4: { bg: '#E0E7FF', fg: '#1E3A8A' },
    5: { bg: '#DCFCE7', fg: '#166534' },
  };
  const tone = palette[moodValue] ?? palette[4];

  return (
    <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill={tone.bg} />
      <circle cx="12.5" cy="14" r="1.8" fill={tone.fg} />
      <circle cx="23.5" cy="14" r="1.8" fill={tone.fg} />
      <path
        d={mouths[moodValue] ?? mouths[4]}
        fill="none"
        stroke={tone.fg}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MiniProgressChartSvg({ className = 'w-full h-36' }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 120" className={className} aria-label="Study progress bar chart">
      <line x1="20" y1="100" x2="300" y2="100" stroke="#94A3B8" strokeWidth="1" opacity="0.35" />
      <line x1="20" y1="60" x2="300" y2="60" stroke="#94A3B8" strokeWidth="1" strokeDasharray="4 4" opacity="0.25" />
      <line x1="20" y1="20" x2="300" y2="20" stroke="#94A3B8" strokeWidth="1" strokeDasharray="4 4" opacity="0.25" />
      <rect x="44" y="64" width="32" height="36" rx="5" fill="#2D4F9E" opacity="0.45" />
      <rect x="108" y="48" width="32" height="52" rx="5" fill="#2D4F9E" opacity="0.65" />
      <rect x="172" y="34" width="32" height="66" rx="5" fill="#2D4F9E" opacity="0.85" />
      <rect x="236" y="18" width="32" height="82" rx="5" fill="#0F766E" />
      <text x="60" y="115" textAnchor="middle" fill="currentColor" fontSize="10" opacity="0.7">W1</text>
      <text x="124" y="115" textAnchor="middle" fill="currentColor" fontSize="10" opacity="0.7">W2</text>
      <text x="188" y="115" textAnchor="middle" fill="currentColor" fontSize="10" opacity="0.7">W3</text>
      <text x="252" y="115" textAnchor="middle" fill="currentColor" fontSize="10" opacity="0.7">W4</text>
    </svg>
  );
}

export function MindMapVisualSvg({ title }: { title: string }) {
  const shortTitle = title.length > 18 ? `${title.slice(0, 16)}…` : title;
  return (
    <svg viewBox="0 0 360 190" className="w-full h-auto" aria-label={`Mind map for ${title}`}>
      <line x1="180" y1="95" x2="72" y2="44" stroke="#2D4F9E" strokeWidth="2" opacity="0.45" />
      <line x1="180" y1="95" x2="288" y2="44" stroke="#0F766E" strokeWidth="2" opacity="0.45" />
      <line x1="180" y1="95" x2="72" y2="146" stroke="#2D4F9E" strokeWidth="2" opacity="0.45" />
      <line x1="180" y1="95" x2="288" y2="146" stroke="#0F766E" strokeWidth="2" opacity="0.45" />

      <rect x="116" y="70" width="128" height="50" rx="10" fill="#2D4F9E" />
      <text x="180" y="99" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700">
        {shortTitle}
      </text>

      <rect x="18" y="24" width="108" height="40" rx="8" fill="#E8EEF9" stroke="#2D4F9E" strokeWidth="1.2" />
      <text x="72" y="48" textAnchor="middle" fill="#1D356E" fontSize="11" fontWeight="600">Core Concept</text>

      <rect x="234" y="24" width="108" height="40" rx="8" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.2" />
      <text x="288" y="48" textAnchor="middle" fill="#115E59" fontSize="11" fontWeight="600">Key Formulas</text>

      <rect x="18" y="126" width="108" height="40" rx="8" fill="#E8EEF9" stroke="#2D4F9E" strokeWidth="1.2" />
      <text x="72" y="150" textAnchor="middle" fill="#1D356E" fontSize="11" fontWeight="600">Examples</text>

      <rect x="234" y="126" width="108" height="40" rx="8" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.2" />
      <text x="288" y="150" textAnchor="middle" fill="#115E59" fontSize="11" fontWeight="600">Exam Tips</text>
    </svg>
  );
}
