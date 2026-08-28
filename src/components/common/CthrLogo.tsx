import React, { useId } from "react";

interface CthrLogoProps {
  size?: "sm" | "md" | "lg" | "xl" | number;
  showText?: boolean;
  showTagline?: boolean;
  variant?: "default" | "light" | "dark" | "horizontal";
  className?: string;
}

export const CthrLogo: React.FC<CthrLogoProps> = ({
  size = "md",
  showText = true,
  showTagline = false,
  variant = "default",
  className = "",
}) => {
  const gradientId = useId().replace(/:/g, "_");
  const cGradId = `cthrCGrad_${gradientId}`;
  const badgeGradId = `cthrBadgeGrad_${gradientId}`;

  const sizePixels = typeof size === "number" 
    ? size 
    : size === "sm" ? 36 
    : size === "md" ? 48 
    : size === "lg" ? 64 
    : 80;

  const isDark = variant === "dark";

  return (
    <div className={`flex items-center gap-2 select-none shrink-0 ${className}`}>
      {/* Official CTHR C Icon Mark */}
      <div 
        className="relative shrink-0 flex-shrink-0 transition-transform duration-300 hover:scale-105"
        style={{ 
          width: `${sizePixels}px`, 
          height: `${sizePixels}px`, 
          minWidth: `${Math.max(sizePixels, 32)}px`, 
          minHeight: `${Math.max(sizePixels, 32)}px`,
          opacity: 1,
          visibility: "visible",
          display: "block"
        }}
      >
        <svg 
          viewBox="0 0 200 200" 
          fill="none" 
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full drop-shadow-sm block flex-shrink-0"
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            opacity: 1,
            visibility: "visible",
            display: "block"
          }}
        >
          <defs>
            <linearGradient id={cGradId} x1="20" y1="20" x2="180" y2="180" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="50%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#8B5CF6" />
            </linearGradient>
            <linearGradient id={badgeGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>

          {/* Rounded C stroke */}
          <path
            d="M 135 62 A 62 62 0 1 0 142 138"
            fill="none"
            stroke={`url(#${cGradId})`}
            strokeWidth="26"
            strokeLinecap="round"
          />

          {/* Mascot Face inside center of C */}
          <g transform="translate(94, 100)">
            <circle r="26" fill="#FFFFFF" />
            <circle r="26" fill="none" stroke="#E2E8F0" strokeWidth="1.5" />
            
            {/* Happy Eyes */}
            <path d="M -11 -4 Q -7 -10 -3 -4" fill="none" stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M 3 -4 Q 7 -10 11 -4" fill="none" stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round" />
            
            {/* Blushing cheeks */}
            <circle cx="-13" cy="3" r="4" fill="#FF80AB" opacity="0.65" />
            <circle cx="13" cy="3" r="4" fill="#FF80AB" opacity="0.65" />
            
            {/* Cute Smile */}
            <path d="M -7 4 Q 0 11 7 4" fill="none" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
          </g>

          {/* Checkmark Badge Top Right */}
          <g transform="translate(142, 54)">
            <circle r="18" fill={`url(#${badgeGradId})`} />
            <circle r="18" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <path d="M -7 0 L -2 5 L 8 -5" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </svg>
      </div>

      {/* Typography */}
      {showText && (
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`font-extrabold tracking-tight leading-none ${
            sizePixels >= 64 ? "text-3xl" : sizePixels >= 48 ? "text-2xl" : "text-xl"
          } ${isDark ? "text-white" : "text-slate-900"}`}>
            CTHR
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60 shrink-0">
            V2.1
          </span>
          {showTagline && (
            <span className={`text-[11px] font-medium tracking-wide ${
              isDark ? "text-slate-300" : "text-slate-500"
            }`}>
              Care • Time • Heart • Respect
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default CthrLogo;
