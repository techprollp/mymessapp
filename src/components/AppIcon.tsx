import React from 'react';

interface AppIconProps {
  size?: number;
  className?: string;
  roomName?: string;
  roomNumber?: string;
}

export function extractRoomNumber(roomName?: string, explicit?: string): string {
  if (explicit && explicit.trim()) return explicit.trim().slice(0, 5);
  const raw = (roomName || '').trim();
  const numMatch = raw.match(/\d+[A-Za-z]?/);
  if (numMatch) return numMatch[0].slice(0, 5);
  if (raw) return raw.slice(0, 4).toUpperCase();
  return '308';
}

export const AppIcon: React.FC<AppIconProps> = ({
  size = 40,
  className = '',
  roomName,
  roomNumber,
}) => {
  const displayNo = extractRoomNumber(roomName, roomNumber);
  const fontSize =
    displayNo.length >= 5 ? 13 : displayNo.length === 4 ? 16 : 20;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label={`${roomName || `Room ${displayNo}`} App Icon`}
    >
      <defs>
        <linearGradient id="app_icon_blue_bg" x1="10" y1="8" x2="118" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id="app_icon_dome" x1="32" y1="44" x2="96" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="116" height="116" rx="28" fill="url(#app_icon_blue_bg)" />
      <rect x="11" y="11" width="106" height="106" rx="23" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.5" />
      <path
        d="M32 76C32 58.3269 46.3269 44 64 44C81.6731 44 96 58.3269 96 76H32Z"
        fill="url(#app_icon_dome)"
      />
      <circle cx="64" cy="35" r="5" fill="#FFFFFF" />
      <rect x="26" y="81" width="76" height="7" rx="3.5" fill="#FFFFFF" />
      <text
        x="64"
        y="68"
        textAnchor="middle"
        fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
        fontWeight="800"
        fontSize={fontSize}
        letterSpacing="-0.5"
        fill="#1E40AF"
      >
        {displayNo}
      </text>
      <path d="M40 97H88" stroke="#93C5FD" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
};
