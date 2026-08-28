import React from "react";

export type MascotV2Pose =
  | "default"
  | "cheer"
  | "wave"
  | "checkIn"
  | "leave"
  | "overtime"
  | "payroll"
  | "success"
  | "empty"
  | "peek";

interface CthrMascotV2Props {
  pose?: MascotV2Pose;
  size?: number | string;
  className?: string;
  animate?: boolean;
  bubbleText?: string;
}

export const CthrMascotV2: React.FC<CthrMascotV2Props> = ({
  pose = "cheer",
  size = 130,
  className = "",
  animate = true,
  bubbleText,
}) => {
  const sizeStyle = typeof size === "number" ? `${size}px` : size;

  return (
    <div
      className={`relative inline-flex flex-col items-center justify-center pointer-events-none select-none ${className}`}
      style={{ width: sizeStyle, height: "auto" }}
    >
      {/* Speech Bubble */}
      {bubbleText && (
        <div className="mb-2.5 relative px-3.5 py-1.5 rounded-2xl bg-white text-[#17213A] text-xs font-extrabold shadow-lg border border-[#4F6EF7]/25 animate-bounce-slow max-w-[200px] text-center z-20 shrink-0">
          <span className="bg-gradient-to-r from-[#4F6EF7] to-[#7C5CF5] bg-clip-text text-transparent">
            {bubbleText}
          </span>
          <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-white border-r border-b border-[#4F6EF7]/25 rotate-45" />
        </div>
      )}

      {/* Official CTHR Mascot V2 - Soft 3D Full Body Vector Render */}
      <div
        className={`relative shrink-0 w-full aspect-[200/250] ${
          animate ? "transition-transform duration-300 hover:scale-105" : ""
        }`}
      >
        <svg
          viewBox="0 0 200 250"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full overflow-visible drop-shadow-xl"
        >
          <defs>
            {/* 3D Soft Lighting Gradients */}
            <radialGradient id="v2GroundShadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E1B4B" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#1E1B4B" stopOpacity="0" />
            </radialGradient>

            {/* Pearl White 3D Head Sphere */}
            <radialGradient id="v2Head3D" cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#F8FAFC" />
              <stop offset="85%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </radialGradient>

            {/* Pearl White 3D Body Sphere */}
            <radialGradient id="v2Body3D" cx="38%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="60%" stopColor="#F1F5F9" />
              <stop offset="90%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#94A3B8" />
            </radialGradient>

            {/* CTHR Brand Blue-Violet Hoodie Jacket */}
            <linearGradient id="v2JacketGrad" x1="20" y1="100" x2="180" y2="210" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#4F6EF7" />
              <stop offset="50%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#7C5CF5" />
            </linearGradient>

            {/* CTHR Brand Blue Visor Cap */}
            <linearGradient id="v2CapGrad" x1="30" y1="20" x2="170" y2="90" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="60%" stopColor="#4F6EF7" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>

            <linearGradient id="v2VisorGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>

            {/* Mint Shoes */}
            <linearGradient id="v2ShoeGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#0D9488" />
            </linearGradient>

            {/* CTHR Chest Badge Gradient */}
            <linearGradient id="v2BadgeGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#4F6EF7" />
            </linearGradient>

            {/* Rosy Cheeks */}
            <radialGradient id="v2BlushPink" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F472B6" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#F472B6" stopOpacity="0" />
            </radialGradient>

            {/* 3D Specular Highlight */}
            <linearGradient id="v2HighlightGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>

            {/* Soft Ambient Shadow Filter */}
            <filter id="v2SoftShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#1E1B4B" floodOpacity="0.18" />
            </filter>
          </defs>

          {/* 1. Ground Contact Shadow */}
          <ellipse cx="100" cy="236" rx="52" ry="10" fill="url(#v2GroundShadow)" />

          {/* 2. Feet & 3D Sneakers */}
          <g id="v2-feet" filter="url(#v2SoftShadow)">
            {/* Left Foot */}
            <g transform="translate(58, 206)">
              <rect x="0" y="0" width="34" height="22" rx="11" fill="url(#v2ShoeGrad)" />
              {/* Sole */}
              <rect x="2" y="15" width="30" height="6" rx="3" fill="#FFFFFF" />
              {/* Laces */}
              <path d="M 12 7 L 22 7 M 14 11 L 20 11" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
            </g>

            {/* Right Foot */}
            <g transform="translate(108, 206)">
              <rect x="0" y="0" width="34" height="22" rx="11" fill="url(#v2ShoeGrad)" />
              {/* Sole */}
              <rect x="2" y="15" width="30" height="6" rx="3" fill="#FFFFFF" />
              {/* Laces */}
              <path d="M 12 7 L 22 7 M 14 11 L 20 11" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
            </g>
          </g>

          {/* 3. Legs */}
          <g id="v2-legs">
            <rect x="68" y="182" width="16" height="28" rx="8" fill="#E2E8F0" />
            <rect x="116" y="182" width="16" height="28" rx="8" fill="#E2E8F0" />
            {/* Leg Joint Shadows */}
            <ellipse cx="76" cy="186" rx="7" ry="2" fill="#CBD5E1" />
            <ellipse cx="124" cy="186" rx="7" ry="2" fill="#CBD5E1" />
          </g>

          {/* 4. Torso & CTHR Hoodie Jacket */}
          <g id="v2-body" filter="url(#v2SoftShadow)">
            {/* Soft Pearl White Belly */}
            <path
              d="M 60 128 C 55 168 58 196 100 196 C 142 196 145 168 140 128 C 122 122 78 122 60 128 Z"
              fill="url(#v2Body3D)"
            />

            {/* CTHR Brand Blue/Violet Vest Jacket */}
            <path
              d="M 54 130 C 48 172 56 192 100 192 C 144 192 152 172 146 130 C 130 138 70 138 54 130 Z"
              fill="url(#v2JacketGrad)"
            />

            {/* Inner Zipper / Collar Line */}
            <path d="M 86 132 L 100 192 L 114 132 Z" fill="#FFFFFF" />
            <line x1="100" y1="132" x2="100" y2="192" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="3 3" />

            {/* CTHR Chest Brand Emblem Badge */}
            <g transform="translate(100, 158)">
              <circle r="13" fill="url(#v2BadgeGrad)" />
              <circle r="13" fill="none" stroke="#FFFFFF" strokeWidth="2" />
              {/* CTHR "C" Brand Symbol */}
              <text
                x="0"
                y="5"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="13"
                fontWeight="900"
                fontFamily="system-ui, sans-serif"
              >
                C
              </text>
            </g>
          </g>

          {/* 5. Head & 3D Face Expression */}
          <g id="v2-head" filter="url(#v2SoftShadow)">
            {/* 3D Head Sphere */}
            <circle cx="100" cy="84" r="48" fill="url(#v2Head3D)" />

            {/* Head Specular Light Reflection Arc */}
            <path
              d="M 70 52 A 40 40 0 0 1 120 46"
              fill="none"
              stroke="url(#v2HighlightGrad)"
              strokeWidth="5"
              strokeLinecap="round"
            />

            {/* CTHR Brand Cap / Helmet Crown */}
            <path
              d="M 52 84 C 52 50 72 34 100 34 C 128 34 148 50 148 84 C 136 74 64 74 52 84 Z"
              fill="url(#v2CapGrad)"
            />

            {/* Cap Visor */}
            <path
              d="M 46 80 C 68 66 132 66 154 80 C 146 88 54 88 46 80 Z"
              fill="url(#v2VisorGrad)"
            />

            {/* Cap Crown Emblem / Antenna */}
            <g transform="translate(100, 30)">
              <circle r="9" fill="#34D399" />
              <circle r="9" fill="none" stroke="#FFFFFF" strokeWidth="2" />
              <path d="M -3 -1 L 0 3 L 4 -3" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </g>

            {/* Expressive Glossy 3D Eyes */}
            {pose === "cheer" || pose === "success" ? (
              // Joyful Happy Curved Eyes
              <g>
                <path d="M 74 82 Q 84 68 94 82" fill="none" stroke="#17213A" strokeWidth="4.5" strokeLinecap="round" />
                <path d="M 106 82 Q 116 68 126 82" fill="none" stroke="#17213A" strokeWidth="4.5" strokeLinecap="round" />
              </g>
            ) : (
              // Standard Glossy Eyes
              <g>
                <circle cx="82" cy="82" r="7" fill="#17213A" />
                <circle cx="80" cy="79" r="2.8" fill="#FFFFFF" />
                <circle cx="118" cy="82" r="7" fill="#17213A" />
                <circle cx="116" cy="79" r="2.8" fill="#FFFFFF" />
              </g>
            )}

            {/* Soft Rosy Cheeks */}
            <circle cx="70" cy="94" r="9" fill="url(#v2BlushPink)" />
            <circle cx="130" cy="94" r="9" fill="url(#v2BlushPink)" />

            {/* Mouth */}
            {pose === "cheer" || pose === "success" ? (
              // Big Open Joyful Mouth with Tongue
              <g transform="translate(100, 96)">
                <path d="M -13 0 Q 0 18 13 0 Z" fill="#EF4444" stroke="#17213A" strokeWidth="2.5" />
                <path d="M -7 7 Q 0 13 7 7" fill="#F472B6" />
              </g>
            ) : (
              // Warm Friendly Smile Curve
              <path d="M 86 96 Q 100 110 114 96" fill="none" stroke="#17213A" strokeWidth="3.5" strokeLinecap="round" />
            )}
          </g>

          {/* 6. Arms & Pose Specific Props */}
          <g id="v2-arms">
            {pose === "cheer" || pose === "success" ? (
              // Both Arms Raised High in Victory Cheer!
              <g filter="url(#v2SoftShadow)">
                {/* Left Arm Up */}
                <path d="M 58 134 C 36 102 28 78 36 56" fill="none" stroke="url(#v2JacketGrad)" strokeWidth="15" strokeLinecap="round" />
                <circle cx="36" cy="56" r="11" fill="#FFFFFF" stroke="#4F6EF7" strokeWidth="3" />

                {/* Right Arm Up */}
                <path d="M 142 134 C 164 102 172 78 164 56" fill="none" stroke="url(#v2JacketGrad)" strokeWidth="15" strokeLinecap="round" />
                <circle cx="164" cy="56" r="11" fill="#FFFFFF" stroke="#7C5CF5" strokeWidth="3" />

                {/* Sparkles / Celebration Stars */}
                <g stroke="#34D399" strokeWidth="3" strokeLinecap="round">
                  <path d="M 18 44 L 26 36 M 14 58 L 6 58" />
                  <path d="M 182 44 L 174 36 M 186 58 L 194 58" />
                </g>
              </g>
            ) : pose === "wave" ? (
              // Right Arm Waving
              <g filter="url(#v2SoftShadow)">
                {/* Left Arm Down */}
                <path d="M 58 138 C 44 154 48 172 52 178" fill="none" stroke="url(#v2JacketGrad)" strokeWidth="13" strokeLinecap="round" />
                <circle cx="52" cy="178" r="9" fill="#FFFFFF" stroke="#4F6EF7" strokeWidth="3" />

                {/* Right Arm Waving */}
                <path d="M 142 134 C 166 108 172 86 162 66" fill="none" stroke="url(#v2JacketGrad)" strokeWidth="14" strokeLinecap="round" />
                <circle cx="162" cy="66" r="11" fill="#FFFFFF" stroke="#7C5CF5" strokeWidth="3" />
                <path d="M 176 54 L 184 46 M 180 68 L 188 68" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
              </g>
            ) : pose === "checkIn" ? (
              // Holding Check-in Badge
              <g filter="url(#v2SoftShadow)">
                <path d="M 58 138 C 48 152 64 168 84 164" fill="none" stroke="url(#v2JacketGrad)" strokeWidth="13" strokeLinecap="round" />
                <path d="M 142 138 C 152 152 136 168 116 164" fill="none" stroke="url(#v2JacketGrad)" strokeWidth="13" strokeLinecap="round" />

                {/* Green Checkmark Badge held in hands */}
                <g transform="translate(100, 164)">
                  <circle r="14" fill="#34D399" />
                  <circle r="14" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                  <path d="M -5 -1 L -1 3 L 6 -4" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </g>
              </g>
            ) : (
              // Default Standing Pose with Hands at Waist
              <g filter="url(#v2SoftShadow)">
                <path d="M 58 138 C 44 154 48 172 60 174" fill="none" stroke="url(#v2JacketGrad)" strokeWidth="13" strokeLinecap="round" />
                <circle cx="60" cy="174" r="9" fill="#FFFFFF" stroke="#4F6EF7" strokeWidth="3" />

                <path d="M 142 138 C 156 154 152 172 140 174" fill="none" stroke="url(#v2JacketGrad)" strokeWidth="13" strokeLinecap="round" />
                <circle cx="140" cy="174" r="9" fill="#FFFFFF" stroke="#7C5CF5" strokeWidth="3" />
              </g>
            )}
          </g>
        </svg>
      </div>
    </div>
  );
};

export default CthrMascotV2;
