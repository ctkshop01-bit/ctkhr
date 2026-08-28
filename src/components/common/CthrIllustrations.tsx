import React from "react";

export type IllustrationType = 
  | "happyOffice" 
  | "timeAttendance" 
  | "leaveRelax" 
  | "payrollReward" 
  | "overtimeNight"
  | "welcomeBanner";

interface IllustrationProps {
  type: IllustrationType;
  className?: string;
  width?: number | string;
  height?: number | string;
}

export const CthrIllustration: React.FC<IllustrationProps> = ({
  type,
  className = "",
  width = "100%",
  height = "auto",
}) => {
  if (type === "welcomeBanner" || type === "happyOffice") {
    return (
      <svg
        viewBox="0 0 320 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`select-none ${className}`}
        style={{ width, height }}
      >
        <defs>
          <linearGradient id="bgBlob" x1="0" y1="0" x2="320" y2="200" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="50%" stopColor="#EEF2FF" />
            <stop offset="100%" stopColor="#F3E8FF" />
          </linearGradient>
          <linearGradient id="laptopGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#818CF8" />
          </linearGradient>
        </defs>

        {/* Pastel background shape */}
        <path d="M 20 60 C 50 10, 260 0, 300 40 C 340 80, 310 180, 240 190 C 170 200, 40 190, 10 140 C -10 100, -10 90, 20 60 Z" fill="url(#bgBlob)" opacity="0.8" />

        {/* Plant */}
        <g transform="translate(30, 100)">
          <path d="M 10 60 L 25 20 L 40 60 Z" fill="#38BDF8" opacity="0.4" />
          <path d="M 15 60 C 5 40, 0 30, -5 20" stroke="#10B981" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M 25 60 C 25 35, 30 20, 40 15" stroke="#10B981" strokeWidth="4" strokeLinecap="round" fill="none" />
          <ellipse cx="20" cy="65" rx="14" ry="10" fill="#F97316" />
        </g>

        {/* Desk */}
        <rect x="50" y="150" width="220" height="12" rx="6" fill="#CBD5E1" />

        {/* Laptop */}
        <g transform="translate(130, 105)">
          <rect x="0" y="0" width="60" height="42" rx="6" fill="#1E293B" />
          <rect x="4" y="4" width="52" height="34" rx="4" fill="url(#laptopGrad)" />
          {/* Code/UI lines on screen */}
          <rect x="10" y="12" width="24" height="4" rx="2" fill="#FFFFFF" opacity="0.9" />
          <rect x="10" y="20" width="34" height="3" rx="1.5" fill="#FFFFFF" opacity="0.7" />
          <rect x="10" y="26" width="18" height="3" rx="1.5" fill="#FFFFFF" opacity="0.7" />
          <circle cx="48" cy="20" r="4" fill="#F59E0B" />
          
          {/* Laptop Base */}
          <path d="M -10 44 L 70 44 L 64 48 L -4 48 Z" fill="#94A3B8" />
        </g>

        {/* Young Female Worker Illustration */}
        <g transform="translate(200, 65)">
          {/* Hair */}
          <path d="M 12 10 Q 35 -15 55 10 Q 65 35 55 60 L 15 60 Z" fill="#3B0764" />
          {/* Head */}
          <circle cx="35" cy="28" r="18" fill="#FDE68A" />
          {/* Smile */}
          <path d="M 30 32 Q 35 38 40 32" fill="none" stroke="#78350F" strokeWidth="2" strokeLinecap="round" />
          {/* Blushing */}
          <circle cx="26" cy="30" r="3" fill="#F472B6" opacity="0.6" />
          <circle cx="44" cy="30" r="3" fill="#F472B6" opacity="0.6" />
          {/* Eyes */}
          <circle cx="28" cy="25" r="2.5" fill="#1E293B" />
          <circle cx="42" cy="25" r="2.5" fill="#1E293B" />
          {/* Purple Hoodie / Top */}
          <path d="M 15 52 Q 35 44 55 52 L 62 90 L 8 90 Z" fill="#8B5CF6" />
        </g>

        {/* Male Worker Illustration Left */}
        <g transform="translate(70, 75)">
          {/* Hair */}
          <path d="M 15 15 Q 32 -5 50 15 L 48 30 L 14 30 Z" fill="#1E293B" />
          {/* Head */}
          <circle cx="32" cy="28" r="16" fill="#FED7AA" />
          {/* Smile */}
          <path d="M 27 31 Q 32 36 37 31" fill="none" stroke="#9A3412" strokeWidth="2" opacity="0.8" strokeLinecap="round" />
          {/* Eyes */}
          <circle cx="26" cy="26" r="2" fill="#1E293B" />
          <circle cx="38" cy="26" r="2" fill="#1E293B" />
          {/* Blue Jacket */}
          <path d="M 12 50 Q 32 42 52 50 L 58 80 L 6 80 Z" fill="#3B82F6" />
        </g>

        {/* Floating Mascot Companion */}
        <g transform="translate(15, 25)">
          <circle cx="20" cy="20" r="16" fill="#3B82F6" />
          <ellipse cx="20" cy="21" rx="12" ry="10" fill="#FFFFFF" />
          <circle cx="16" cy="19" r="2" fill="#1E293B" />
          <circle cx="24" cy="19" r="2" fill="#1E293B" />
          <path d="M 17 23 Q 20 27 23 23" stroke="#1E293B" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          {/* Floating Sparkles */}
          <path d="M 38 10 L 42 6 M 42 14 L 38 10" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
        </g>
      </svg>
    );
  }

  if (type === "timeAttendance") {
    return (
      <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} style={{ width, height }}>
        <circle cx="50" cy="50" r="42" fill="#E0F2FE" />
        <circle cx="50" cy="50" r="34" fill="#FFFFFF" stroke="#0284C7" strokeWidth="4" />
        <path d="M 50 26 L 50 50 L 66 50" stroke="#0369A1" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="50" cy="50" r="4" fill="#0284C7" />
        <circle cx="78" cy="24" r="10" fill="#10B981" />
        <path d="M 73 24 L 77 28 L 83 20" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (type === "leaveRelax") {
    return (
      <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} style={{ width, height }}>
        <circle cx="50" cy="50" r="42" fill="#E0F7FA" />
        {/* Sun */}
        <circle cx="76" cy="24" r="12" fill="#F59E0B" />
        {/* Umbrella */}
        <path d="M 20 50 C 20 30, 70 30, 70 50 Z" fill="#06B6D4" />
        <path d="M 45 40 L 45 80" stroke="#0891B2" strokeWidth="4" strokeLinecap="round" />
        {/* Waves */}
        <path d="M 15 72 Q 30 66 45 72 Q 60 78 75 72" stroke="#38BDF8" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (type === "payrollReward") {
    return (
      <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} style={{ width, height }}>
        <circle cx="50" cy="50" r="42" fill="#FEF3C7" />
        {/* Coins Stack */}
        <ellipse cx="45" cy="64" rx="22" ry="8" fill="#F59E0B" />
        <ellipse cx="45" cy="54" rx="22" ry="8" fill="#FBBF24" />
        <ellipse cx="45" cy="44" rx="22" ry="8" fill="#FDE68A" />
        {/* Badge */}
        <circle cx="68" cy="32" r="14" fill="#10B981" />
        <text x="68" y="37" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="bold">$</text>
      </svg>
    );
  }

  if (type === "overtimeNight") {
    return (
      <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} style={{ width, height }}>
        <circle cx="50" cy="50" r="42" fill="#F3E8FF" />
        {/* Crescent Moon */}
        <path d="M 45 20 A 26 26 0 1 0 76 65 A 22 22 0 1 1 45 20 Z" fill="#8B5CF6" />
        {/* Stars */}
        <path d="M 28 28 L 30 22 L 32 28 L 38 30 L 32 32 L 30 38 L 28 32 L 22 30 Z" fill="#F59E0B" />
        <circle cx="72" cy="24" r="3" fill="#F59E0B" />
      </svg>
    );
  }

  return null;
};

export default CthrIllustration;
