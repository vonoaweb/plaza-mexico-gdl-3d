import React from 'react';

interface PlazaLogoProps {
  compact?: boolean;
  dark?: boolean;
}

/**
 * Crisp vectorized Plaza México Guadalajara emblem:
 * Honors the original rotated green diamond with four-petal colonial flower rosette
 * paired with refined Lexend typography (replacing the blurry 96x52 PNG).
 */
export const PlazaLogo: React.FC<PlazaLogoProps> = ({ compact = false, dark = false }) => {
  const stroke = dark ? '#22D942' : '#008A16';
  const diamondFill = dark ? '#112217' : '#FFFFFF';
  const titleColor = dark ? '#F4F7F5' : '#132018';
  const subColor = dark ? '#8CE89C' : '#007C14';

  return (
    <div className="plaza-logo">
      <svg
        width={compact ? 34 : 40}
        height={compact ? 34 : 40}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <g transform="translate(32 32) rotate(45)">
          <rect
            x="-20"
            y="-20"
            width="40"
            height="40"
            rx="3"
            fill={diamondFill}
            stroke={stroke}
            strokeWidth="3.2"
          />
          <rect
            x="-15.5"
            y="-15.5"
            width="31"
            height="31"
            rx="2"
            fill="none"
            stroke={stroke}
            strokeWidth="1.5"
            opacity="0.7"
          />
        </g>
        {/* Four-petal colonial rosette */}
        <g transform="translate(32 32)" fill={stroke}>
          <ellipse cx="0" cy="-9.5" rx="4.8" ry="7.2" transform="rotate(45)" />
          <ellipse cx="0" cy="-9.5" rx="4.8" ry="7.2" transform="rotate(135)" />
          <ellipse cx="0" cy="-9.5" rx="4.8" ry="7.2" transform="rotate(225)" />
          <ellipse cx="0" cy="-9.5" rx="4.8" ry="7.2" transform="rotate(315)" />
          <circle cx="0" cy="0" r="4.4" fill={diamondFill} />
          <circle cx="0" cy="0" r="2.2" fill={stroke} />
        </g>
      </svg>

      {!compact && (
        <div className="plaza-logo-text">
          <span className="plaza-logo-title" style={{ color: titleColor }}>
            Plaza México
          </span>
          <span className="plaza-logo-sub" style={{ color: subColor }}>
            GUADALAJARA · 3D
          </span>
        </div>
      )}
    </div>
  );
};
