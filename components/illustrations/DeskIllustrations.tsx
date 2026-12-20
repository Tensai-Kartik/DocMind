import React from 'react'

export function PottedPlantIllustration({ className = "w-40 h-40" }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 200" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* Ceramic Pot */}
      <path d="M45 130L55 190H105L115 130H45Z" fill="#F0EBE1" stroke="#D3CDC0" strokeWidth="2.5" />
      <path d="M40 122H120V132H40V122Z" fill="#E4DDCF" stroke="#D3CDC0" strokeWidth="2" rx="2" />
      <path d="M48 132H112V136H48V132Z" fill="#3D3228" />

      {/* Main Stems */}
      <path d="M80 132V75" stroke="#3E6B48" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M80 110C65 95 55 85 45 65" stroke="#3E6B48" strokeWidth="3" strokeLinecap="round" />
      <path d="M80 100C95 85 105 75 118 55" stroke="#3E6B48" strokeWidth="3" strokeLinecap="round" />
      <path d="M80 80C68 65 60 50 62 30" stroke="#3E6B48" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M80 75C92 60 100 45 96 25" stroke="#3E6B48" strokeWidth="2.5" strokeLinecap="round" />

      {/* Lush Green Leaves */}
      {/* Center top leaf */}
      <path d="M80 75C75 50 80 20 80 10C80 20 85 50 80 75Z" fill="#4B8258" stroke="#356140" strokeWidth="1.5" />
      {/* Left top leaf */}
      <path d="M62 30C50 25 35 30 30 40C38 48 55 42 62 30Z" fill="#5A9667" stroke="#356140" strokeWidth="1.5" />
      {/* Right top leaf */}
      <path d="M96 25C108 20 125 25 130 35C122 43 105 38 96 25Z" fill="#5A9667" stroke="#356140" strokeWidth="1.5" />
      {/* Left mid leaf */}
      <path d="M45 65C30 62 18 72 15 85C28 92 42 80 45 65Z" fill="#4B8258" stroke="#356140" strokeWidth="1.5" />
      {/* Right mid leaf */}
      <path d="M118 55C132 50 148 58 150 72C138 80 122 70 118 55Z" fill="#3E6B48" stroke="#2B4E34" strokeWidth="1.5" />
      {/* Lower left leaf */}
      <path d="M65 110C48 112 35 125 38 138C52 136 62 125 65 110Z" fill="#5A9667" stroke="#356140" strokeWidth="1.5" />
      {/* Lower right leaf */}
      <path d="M95 105C112 108 122 122 120 135C106 132 98 120 95 105Z" fill="#4B8258" stroke="#356140" strokeWidth="1.5" />
    </svg>
  )
}

export function BooksStackIllustration({ className = "w-44 h-28" }: { className?: string }) {
  return (
    <svg viewBox="0 0 180 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* Bottom Book (Forest Green) */}
      <rect x="15" y="55" width="150" height="26" rx="3" fill="#2E5A44" stroke="#214232" strokeWidth="2" />
      {/* Book pages */}
      <rect x="25" y="60" width="138" height="16" fill="#FDFBF7" stroke="#E3DDD1" strokeWidth="1" />
      <line x1="28" y1="64" x2="160" y2="64" stroke="#EBE4D8" strokeWidth="1" />
      <line x1="28" y1="68" x2="160" y2="68" stroke="#EBE4D8" strokeWidth="1" />
      <line x1="28" y1="72" x2="160" y2="72" stroke="#EBE4D8" strokeWidth="1" />
      {/* Spine bands */}
      <line x1="22" y1="55" x2="22" y2="81" stroke="#D89D34" strokeWidth="2.5" />

      {/* Top Book (Burnt Orange) */}
      <rect x="25" y="32" width="130" height="24" rx="3" fill="#E87516" stroke="#C55F0D" strokeWidth="2" />
      <rect x="33" y="36" width="118" height="16" fill="#FFFDF9" stroke="#E3DDD1" strokeWidth="1" />
      <line x1="36" y1="40" x2="148" y2="40" stroke="#EBE4D8" strokeWidth="1" />
      <line x1="36" y1="44" x2="148" y2="44" stroke="#EBE4D8" strokeWidth="1" />
      <line x1="36" y1="48" x2="148" y2="48" stroke="#EBE4D8" strokeWidth="1" />
      {/* Top spine bookmark ribbon */}
      <path d="M125 32V20L131 25L137 20V32" fill="#D32F2F" />
    </svg>
  )
}

export function DeskFolderIllustration({ className = "w-52 h-44" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 160" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* Back flap of folder */}
      <path d="M15 45C15 40 19 36 24 36H70L85 48H175C180 48 184 52 184 57V140H15V45Z" fill="#D87114" />

      {/* Documents sticking out */}
      <rect x="35" y="18" width="115" height="110" rx="4" fill="#FFFFFF" stroke="#E4DDCF" strokeWidth="1.5" />
      <line x1="48" y1="32" x2="110" y2="32" stroke="#4A463F" strokeWidth="3" strokeLinecap="round" />
      <line x1="48" y1="42" x2="135" y2="42" stroke="#D1CAC0" strokeWidth="2" strokeLinecap="round" />
      <line x1="48" y1="50" x2="125" y2="50" stroke="#D1CAC0" strokeWidth="2" strokeLinecap="round" />
      <line x1="48" y1="58" x2="130" y2="58" stroke="#D1CAC0" strokeWidth="2" strokeLinecap="round" />

      {/* Second document behind slightly rotated */}
      <rect x="55" y="10" width="110" height="110" rx="4" fill="#F8F4EC" stroke="#E4DDCF" strokeWidth="1.5" />
      <line x1="68" y1="24" x2="130" y2="24" stroke="#E87516" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="68" y1="34" x2="150" y2="34" stroke="#D1CAC0" strokeWidth="2" strokeLinecap="round" />
      <line x1="68" y1="42" x2="140" y2="42" stroke="#D1CAC0" strokeWidth="2" strokeLinecap="round" />

      {/* Front flap of open folder */}
      <path d="M10 65C10 60 14 56 19 56H180C185 56 189 60 190 65L185 145C185 148 182 150 178 150H15C11 150 8 147 8 143L10 65Z" fill="#E87516" stroke="#C55F0D" strokeWidth="1.5" />
      
      {/* Folder Tab Highlight */}
      <path d="M22 68H85L78 80H15L22 68Z" fill="#F58E38" opacity="0.6" />
    </svg>
  )
}

export function CoffeeMugIllustration({ className = "w-24 h-24" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* Mug Handle */}
      <path d="M65 35C80 35 85 45 85 55C85 65 80 75 65 75" stroke="#E0D7C7" strokeWidth="6" strokeLinecap="round" />
      {/* Mug Body */}
      <rect x="25" y="25" width="45" height="55" rx="5" fill="#FDFCFA" stroke="#D8CEBD" strokeWidth="2" />
      {/* Coffee inside */}
      <ellipse cx="47.5" cy="27" rx="20" ry="4" fill="#4A2E1B" />
      {/* Orange 'D' letter monogram */}
      <text x="47.5" y="58" textAnchor="middle" fill="#E87516" fontSize="22" fontWeight="700" fontFamily="Space Grotesk, sans-serif">D</text>
    </svg>
  )
}
