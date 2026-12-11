import React from 'react';

interface NusaLogoProps {
  compact?: boolean;
  subtitle?: string;
}

export const NusaLogo: React.FC<NusaLogoProps> = ({compact = false, subtitle}) => {
  return (
    <div className="flex items-center gap-3 select-none">
      <svg
        width={compact ? 32 : 36}
        height={compact ? 32 : 36}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="9" fill="#172554" />
        <path
          d="M11.5 23.5H24.25C26.3211 23.5 28 21.8211 28 19.75C28 17.813 26.5313 16.2191 24.6438 16.0209C24.0604 12.8819 21.3075 10.5 18 10.5C14.8442 10.5 12.1981 12.6689 11.4547 15.5955C9.49811 16.017 8 17.7568 8 19.8333C8 21.8584 9.567 23.5 11.5 23.5Z"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14 20.5H22M15.5 17.75H20.5"
          stroke="#60A5FA"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      <div className="min-w-0">
        <span className="block font-display text-[17px] font-bold tracking-tight text-[#172554] whitespace-nowrap">
          NusaStorage
        </span>
        {subtitle ? (
          <span className="block text-[11px] font-medium text-[#64748B] truncate">{subtitle}</span>
        ) : null}
      </div>
    </div>
  );
};
