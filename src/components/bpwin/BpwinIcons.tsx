'use client';

export function IconActivityBox({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16">
      <rect x="2" y="3" width="12" height="10" fill="#FEF08A" stroke="#1E293B" strokeWidth="1.2" />
      <line x1="10" y1="3" x2="14" y2="7" stroke="#1E293B" strokeWidth="1" />
    </svg>
  );
}

export function IconIcomArrow({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16">
      <path d="M 1 8 H 11" stroke="#047857" strokeWidth="1.8" fill="none" />
      <polygon points="15,8 10,5 10,11" fill="#047857" />
    </svg>
  );
}

export function IconSquiggle({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16">
      <path d="M 2 12 C 6 4, 10 14, 14 4" stroke="#1D4ED8" strokeWidth="1.5" fill="none" />
      <rect x="9" y="2" width="5" height="3" fill="#FEF9C3" stroke="#1E293B" strokeWidth="0.8" />
    </svg>
  );
}

export function IconDfdProcess({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16">
      <rect x="2" y="2" width="12" height="12" rx="3" fill="#DBEAFE" stroke="#1E293B" strokeWidth="1.2" />
      <line x1="2" y1="6" x2="14" y2="6" stroke="#1E293B" strokeWidth="1" />
    </svg>
  );
}

export function IconDfdExternal({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16">
      <rect x="4" y="4" width="10" height="9" fill="#94A3B8" stroke="#475569" strokeWidth="1" />
      <rect x="2" y="2" width="10" height="9" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.2" />
    </svg>
  );
}

export function IconDfdStore({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16">
      <path d="M 14 3 H 2 V 13 H 14 M 6 3 V 13" fill="#DCFCE7" stroke="#1E293B" strokeWidth="1.2" />
    </svg>
  );
}

export function IconIdef3Junction({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16">
      <rect x="3" y="2" width="10" height="12" fill="#FEF3C7" stroke="#1E293B" strokeWidth="1.2" />
      <line x1="5" y1="2" x2="5" y2="14" stroke="#1E293B" strokeWidth="1" />
      <text x="10" y="11" fontSize="9" fontWeight="bold" textAnchor="middle" fill="#1E293B">&amp;</text>
    </svg>
  );
}

export function IconAbcCoin({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="6" fill="#FACC15" stroke="#854D0E" strokeWidth="1.2" />
      <text x="8" y="11" fontSize="9" fontWeight="bold" textAnchor="middle" fill="#713F12">$</text>
    </svg>
  );
}

export function IconSwimLanes({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16">
      <rect x="1" y="2" width="14" height="12" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.1" />
      <rect x="1" y="2" width="3" height="12" fill="#93C5FD" stroke="#1E293B" strokeWidth="1" />
      <line x1="1" y1="8" x2="15" y2="8" stroke="#1E293B" strokeWidth="1" />
    </svg>
  );
}

export function IconReportRtb({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16">
      <rect x="3" y="1" width="10" height="14" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.1" />
      <line x1="5" y1="4" x2="11" y2="4" stroke="#0A246A" strokeWidth="1.5" />
      <line x1="5" y1="7" x2="11" y2="7" stroke="#64748B" strokeWidth="1" />
      <line x1="5" y1="10" x2="9" y2="10" stroke="#64748B" strokeWidth="1" />
    </svg>
  );
}

export function IconNodeTree({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16">
      <rect x="6" y="1" width="4" height="3" fill="#FEF08A" stroke="#1E293B" strokeWidth="1" />
      <rect x="2" y="11" width="4" height="3" fill="#BFDBFE" stroke="#1E293B" strokeWidth="1" />
      <rect x="10" y="11" width="4" height="3" fill="#BFDBFE" stroke="#1E293B" strokeWidth="1" />
      <path d="M 8 4 V 7 H 4 V 11 M 8 7 H 12 V 11" stroke="#1E293B" strokeWidth="1" fill="none" />
    </svg>
  );
}
