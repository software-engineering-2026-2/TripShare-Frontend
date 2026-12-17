import type { ReactNode } from 'react';
import './styles.css';

/**
 * Ilustrações usadas quando o lugar não tem foto. Cada cena representa o tipo
 * do estabelecimento (`placeType`) e sempre é identificada como ilustrativa,
 * para não parecer uma foto real do local.
 */
type Scene =
  | 'museum'
  | 'beach'
  | 'nature'
  | 'park'
  | 'winery'
  | 'food'
  | 'cafe'
  | 'bar'
  | 'venue'
  | 'religious'
  | 'landmark'
  | 'shopping'
  | 'place';

const sceneByType: Record<string, Scene> = {
  MUSEUM: 'museum',
  CULTURAL_CENTER: 'museum',
  BEACH: 'beach',
  NATURE: 'nature',
  PARK: 'park',
  WINERY: 'winery',
  RESTAURANT: 'food',
  SNACK_BAR: 'food',
  CAFE: 'cafe',
  BAKERY: 'cafe',
  DESSERT: 'cafe',
  BAR: 'bar',
  VENUE: 'venue',
  RELIGIOUS: 'religious',
  LANDMARK: 'landmark',
  SHOPPING_MALL: 'shopping',
  STORE: 'shopping',
  MARKET: 'shopping',
};

function illustrationScene(placeType?: string | null): Scene {
  return (placeType && sceneByType[placeType]) || 'place';
}

const scenes: Record<Scene, ReactNode> = {
  museum: (
    <>
      <rect width="400" height="200" fill="#fff1dc" />
      <circle cx="330" cy="48" r="22" fill="#ffe5a3" />
      <rect x="0" y="168" width="400" height="32" fill="#f1dcc0" />
      <path d="M110 78 L200 38 L290 78 Z" fill="#ff645c" />
      <rect x="112" y="78" width="176" height="10" fill="#f4544c" />
      {[126, 156, 186, 216, 246].map((x) => (
        <rect
          key={x}
          x={x}
          y="92"
          width="16"
          height="62"
          rx="3"
          fill="#ffffff"
        />
      ))}
      <rect x="104" y="154" width="192" height="8" fill="#e9cfa8" />
      <rect x="96" y="162" width="208" height="8" fill="#dcbf94" />
      <rect
        x="190"
        y="116"
        width="20"
        height="38"
        rx="10"
        fill="#2c2932"
        opacity="0.75"
      />
    </>
  ),
  beach: (
    <>
      <rect width="400" height="200" fill="#cdebf7" />
      <circle cx="300" cy="52" r="26" fill="#ffe5a3" />
      <rect x="0" y="104" width="400" height="60" fill="#7cc4e4" />
      <path
        d="M0 122 q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.8"
      />
      <path d="M0 150 Q200 128 400 150 L400 200 L0 200 Z" fill="#f6d9a8" />
      <line
        x1="120"
        y1="186"
        x2="138"
        y2="96"
        stroke="#2c2932"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M84 104 Q138 58 192 112 Z" fill="#ff645c" />
      <path
        d="M110 92 Q138 70 160 98"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4"
        opacity="0.7"
      />
    </>
  ),
  nature: (
    <>
      <rect width="400" height="200" fill="#dff1ea" />
      <circle cx="320" cy="46" r="20" fill="#ffe5a3" />
      <path d="M20 170 L130 52 L240 170 Z" fill="#5e9c6a" />
      <path
        d="M130 52 L108 76 L122 72 L132 82 L146 70 L152 76 Z"
        fill="#ffffff"
      />
      <path d="M160 170 L270 72 L380 170 Z" fill="#7fb685" />
      <path
        d="M270 72 L250 90 L262 88 L272 96 L284 86 L290 90 Z"
        fill="#ffffff"
      />
      <ellipse cx="200" cy="182" rx="150" ry="18" fill="#9cd3e8" />
      <rect x="0" y="188" width="400" height="12" fill="#5e9c6a" />
    </>
  ),
  park: (
    <>
      <rect width="400" height="200" fill="#e8f5e9" />
      <rect x="0" y="140" width="400" height="60" fill="#b5d99c" />
      <path
        d="M150 200 Q200 160 260 140 L290 140 Q230 165 210 200 Z"
        fill="#f1e3c8"
      />
      {[
        [70, 120, 34],
        [130, 112, 28],
        [320, 116, 36],
      ].map(([x, y, r]) => (
        <g key={x}>
          <rect x={x - 5} y={y} width="10" height="36" fill="#8b5e3c" />
          <circle cx={x} cy={y - 8} r={r} fill="#5e9c6a" />
          <circle cx={x - r / 2} cy={y + 2} r={r * 0.6} fill="#7fb685" />
        </g>
      ))}
      <rect x="236" y="150" width="54" height="8" rx="2" fill="#ff645c" />
      <rect x="240" y="158" width="4" height="14" fill="#2c2932" />
      <rect x="282" y="158" width="4" height="14" fill="#2c2932" />
    </>
  ),
  winery: (
    <>
      <rect width="400" height="200" fill="#fce9d8" />
      <circle cx="80" cy="50" r="22" fill="#ffe5a3" />
      <path
        d="M0 120 Q120 80 240 110 T400 100 L400 200 L0 200 Z"
        fill="#a7c97f"
      />
      {[140, 160, 180].map((y) => (
        <path
          key={y}
          d={`M0 ${y} Q200 ${y - 22} 400 ${y - 6}`}
          fill="none"
          stroke="#6f9a4f"
          strokeWidth="5"
          strokeDasharray="2 12"
          strokeLinecap="round"
        />
      ))}
      <g transform="translate(300 52)">
        <path
          d="M0 0 q10 -12 22 -6"
          fill="none"
          stroke="#6f9a4f"
          strokeWidth="4"
        />
        {[
          [-8, 8],
          [8, 8],
          [0, 20],
          [-12, 22],
          [12, 22],
          [0, 34],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="9" fill="#7b3f8c" />
        ))}
      </g>
    </>
  ),
  food: (
    <>
      <rect width="400" height="200" fill="#ffede8" />
      <rect x="0" y="132" width="400" height="68" fill="#f6d9a8" />
      <ellipse cx="200" cy="132" rx="96" ry="34" fill="#ffffff" />
      <ellipse cx="200" cy="130" rx="66" ry="22" fill="#f0f1f3" />
      <circle cx="184" cy="124" r="14" fill="#ff645c" />
      <circle cx="210" cy="132" r="12" fill="#7fb685" />
      <circle cx="222" cy="120" r="9" fill="#ffe5a3" />
      <rect
        x="78"
        y="94"
        width="8"
        height="76"
        rx="4"
        fill="#2c2932"
        opacity="0.8"
      />
      <path
        d="M70 94 v22 M82 94 v22 M94 94 v22"
        stroke="#2c2932"
        strokeWidth="4"
        opacity="0.8"
      />
      <path
        d="M314 94 q18 18 0 44 v32"
        fill="none"
        stroke="#2c2932"
        strokeWidth="8"
        strokeLinecap="round"
        opacity="0.8"
      />
    </>
  ),
  cafe: (
    <>
      <rect width="400" height="200" fill="#f3e6da" />
      <rect x="0" y="150" width="400" height="50" fill="#d9bfa5" />
      <ellipse cx="200" cy="154" rx="86" ry="14" fill="#ffffff" />
      <path
        d="M140 84 h120 v40 a40 34 0 0 1 -40 34 h-40 a40 34 0 0 1 -40 -34 Z"
        fill="#ffffff"
      />
      <ellipse cx="200" cy="86" rx="58" ry="8" fill="#7a4a2a" />
      <path
        d="M260 96 a20 20 0 0 1 0 36"
        fill="none"
        stroke="#ffffff"
        strokeWidth="9"
      />
      {[178, 200, 222].map((x) => (
        <path
          key={x}
          d={`M${x} 70 q-10 -14 0 -26 t0 -26`}
          fill="none"
          stroke="#ffffff"
          strokeWidth="5"
          strokeLinecap="round"
          opacity="0.85"
        />
      ))}
      <path d="M300 150 q18 -34 50 -10 q-10 14 -50 10 Z" fill="#e7a95b" />
    </>
  ),
  bar: (
    <>
      <rect width="400" height="200" fill="#2c2932" />
      <circle cx="330" cy="44" r="18" fill="#ffe5a3" />
      <circle cx="338" cy="38" r="16" fill="#2c2932" />
      <path
        d="M0 30 Q100 60 200 30 T400 30"
        fill="none"
        stroke="#69646e"
        strokeWidth="2"
      />
      {[30, 80, 130, 180, 230, 280].map((x, index) => (
        <circle
          key={x}
          cx={x}
          cy={38 + (index % 2) * 10}
          r="6"
          fill="#ffe5a3"
        />
      ))}
      <rect x="0" y="160" width="400" height="40" fill="#4a3a52" />
      <path d="M130 90 h70 l-35 40 Z" fill="#ff645c" />
      <rect x="162" y="128" width="6" height="30" fill="#ffffff" />
      <rect x="146" y="156" width="38" height="6" rx="3" fill="#ffffff" />
      <rect
        x="230"
        y="96"
        width="44"
        height="62"
        rx="6"
        fill="#ffe5a3"
        opacity="0.9"
      />
      <rect x="230" y="96" width="44" height="14" rx="6" fill="#ffffff" />
    </>
  ),
  venue: (
    <>
      <rect width="400" height="200" fill="#3a2140" />
      <path
        d="M120 0 L60 200 H140 Z M280 0 L340 200 H260 Z"
        fill="#ffe5a3"
        opacity="0.18"
      />
      <rect x="0" y="160" width="400" height="40" fill="#8b5e3c" />
      <path d="M0 0 H120 Q100 90 120 168 H0 Z" fill="#ff645c" />
      <path d="M400 0 H280 Q300 90 280 168 H400 Z" fill="#ff645c" />
      <path d="M0 0 H400 V24 Q200 44 0 24 Z" fill="#f4544c" />
      <circle cx="200" cy="120" r="18" fill="#ffe5a3" />
      <path d="M182 160 q18 -30 36 0 Z" fill="#ffe5a3" />
    </>
  ),
  religious: (
    <>
      <rect width="400" height="200" fill="#e6eef8" />
      <rect x="0" y="168" width="400" height="32" fill="#c9d6e3" />
      <rect x="140" y="96" width="120" height="72" fill="#ffffff" />
      <path d="M130 98 L200 52 L270 98 Z" fill="#ff645c" />
      <rect x="182" y="30" width="36" height="66" fill="#ffffff" />
      <path d="M178 32 L200 10 L222 32 Z" fill="#ff645c" />
      <rect x="198" y="0" width="4" height="14" fill="#2c2932" />
      <rect x="192" y="4" width="16" height="4" fill="#2c2932" />
      <circle cx="200" cy="72" r="9" fill="#7cc4e4" />
      <path
        d="M186 168 v-28 a14 14 0 0 1 28 0 v28 Z"
        fill="#2c2932"
        opacity="0.75"
      />
    </>
  ),
  landmark: (
    <>
      <rect width="400" height="200" fill="#e9f3fb" />
      {[
        [20, 110, 40],
        [70, 90, 30],
        [270, 100, 36],
        [316, 80, 44],
        [366, 116, 30],
      ].map(([x, y, w]) => (
        <rect key={x} x={x} y={y} width={w} height={200 - y} fill="#c9d6e3" />
      ))}
      <rect x="0" y="176" width="400" height="24" fill="#a9bacb" />
      <path
        d="M150 176 V96 a50 50 0 0 1 100 0 V176 H226 V110 a26 26 0 0 0 -52 0 V176 Z"
        fill="#ff645c"
      />
      <rect x="144" y="86" width="112" height="12" fill="#f4544c" />
      <line
        x1="200"
        y1="86"
        x2="200"
        y2="40"
        stroke="#2c2932"
        strokeWidth="4"
      />
      <path d="M202 42 h34 l-8 10 l8 10 h-34 Z" fill="#ffe5a3" />
    </>
  ),
  shopping: (
    <>
      <rect width="400" height="200" fill="#fff5d1" />
      <rect x="0" y="176" width="400" height="24" fill="#e8d9a6" />
      <rect x="90" y="70" width="220" height="106" fill="#ffffff" />
      <path d="M80 70 H320 L310 44 H90 Z" fill="#ff645c" />
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <path
          key={index}
          d={`M${80 + index * 40} 70 a20 14 0 0 0 40 0`}
          fill={index % 2 ? '#ff645c' : '#ffffff'}
          stroke="#ff645c"
          strokeWidth="2"
        />
      ))}
      <rect x="110" y="100" width="90" height="56" fill="#cdebf7" />
      <rect
        x="226"
        y="100"
        width="56"
        height="76"
        fill="#2c2932"
        opacity="0.7"
      />
      <path d="M318 176 v-40 h36 v40 Z" fill="#7fb685" />
      <path
        d="M326 136 a10 10 0 0 1 20 0"
        fill="none"
        stroke="#2c2932"
        strokeWidth="3"
      />
    </>
  ),
  place: (
    <>
      <rect width="400" height="200" fill="#dcebe3" />
      <path
        d="M0 140 Q120 110 200 150 T400 120"
        fill="none"
        stroke="#ffffff"
        strokeWidth="14"
      />
      <path
        d="M90 0 Q120 100 70 200"
        fill="none"
        stroke="#ffffff"
        strokeWidth="10"
      />
      <path
        d="M300 0 Q260 90 330 200"
        fill="none"
        stroke="#ffffff"
        strokeWidth="8"
      />
      <path
        d="M200 160 C170 120 160 104 160 86 a40 40 0 0 1 80 0 c0 18 -10 34 -40 74 Z"
        fill="#ff645c"
      />
      <circle cx="200" cy="86" r="14" fill="#ffffff" />
    </>
  ),
};

export default function PlaceIllustration({
  placeType,
  className = '',
}: {
  placeType?: string | null;
  className?: string;
}) {
  const scene = illustrationScene(placeType);
  return (
    <div className={`place-illustration ${className}`} data-scene={scene}>
      <svg
        viewBox="0 0 400 200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        {scenes[scene]}
      </svg>
      <span className="place-illustration__badge">Imagem ilustrativa</span>
    </div>
  );
}
