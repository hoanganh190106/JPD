import React from 'react';
import { tokenizeSentenceWithRuby } from './kanjiBloomStore';

/** 5-petal Kanji Bloom sakura icon (#e68a87 petals, #dfb04b center) */
export function SakuraLogo({ size = 28, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {[0, 72, 144, 216, 288].map((angle) => (
        <g key={angle} transform={`rotate(${angle} 32 32)`}>
          <path
            d="M32 30 C25 22 22 12 27 6 C29.5 3.5 31 6 32 9 C33 6 34.5 3.5 37 6 C42 12 39 22 32 30 Z"
            fill="#e68a87"
          />
        </g>
      ))}
      <circle cx="32" cy="32" r="6" fill="#dfb04b" />
      <circle cx="32" cy="32" r="2.5" fill="#fff7dc" />
    </svg>
  );
}

/** Warm peach Hero decorative SVG (sakura branch + cozy reading cat) */
export function HeroCatSakuraArt({ className = '' }) {
  return (
    <svg
      viewBox="0 0 320 190"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Soft warm sun circle */}
      <circle cx="242" cy="72" r="54" fill="#f7d6b5" opacity="0.65" />
      {/* Sakura branch */}
      <path
        d="M115 16 C165 38 215 44 316 26"
        stroke="#7a4c3e"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path
        d="M198 37 C216 56 236 66 262 72"
        stroke="#7a4c3e"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Blossoms along branch */}
      {[
        [150, 26, 10],
        [182, 34, 13],
        [218, 41, 11],
        [258, 34, 14],
        [290, 29, 10],
        [235, 62, 11],
        [264, 72, 9],
      ].map(([cx, cy, r], i) => (
        <g key={i} transform={`translate(${cx},${cy})`}>
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse
              key={a}
              cx="0"
              cy={-r * 0.52}
              rx={r * 0.36}
              ry={r * 0.5}
              fill={i % 2 === 0 ? '#eb9490' : '#f4b5b0'}
              transform={`rotate(${a})`}
            />
          ))}
          <circle cx="0" cy="0" r={r * 0.22} fill="#e8ba53" />
        </g>
      ))}
      {/* Falling petals */}
      <ellipse cx="145" cy="84" rx="5" ry="2.8" fill="#eb9490" transform="rotate(-24 145 84)" opacity="0.8" />
      <ellipse cx="176" cy="112" rx="4.5" ry="2.5" fill="#f2aba6" transform="rotate(28 176 112)" opacity="0.75" />
      <ellipse cx="292" cy="96" rx="4.5" ry="2.5" fill="#eb9490" transform="rotate(-40 292 96)" opacity="0.7" />
      {/* Cozy sitting cat silhouette */}
      <g transform="translate(194, 96)">
        <ellipse cx="44" cy="76" rx="40" ry="8" fill="#d9bfa2" opacity="0.45" />
        {/* Tail */}
        <path
          d="M72 68 C94 66 98 44 84 40 C74 37 72 48 80 51"
          stroke="#265a48"
          strokeWidth="6.5"
          strokeLinecap="round"
          fill="none"
        />
        {/* Body */}
        <path
          d="M22 72 C18 46 26 28 45 28 C64 28 74 46 70 72 Z"
          fill="#265a48"
        />
        {/* Head */}
        <circle cx="45" cy="24" r="17" fill="#265a48" />
        {/* Ears */}
        <polygon points="30,17 33,2 43,12" fill="#265a48" />
        <polygon points="60,17 57,2 47,12" fill="#265a48" />
        <polygon points="33,15 35,6 41,12" fill="#e68a87" opacity="0.85" />
        <polygon points="57,15 55,6 49,12" fill="#e68a87" opacity="0.85" />
        {/* Closed happy eyes */}
        <path d="M36 24 Q39 21 42 24" stroke="#fff7ec" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M48 24 Q51 21 54 24" stroke="#fff7ec" strokeWidth="1.8" strokeLinecap="round" />
        {/* Belly patch */}
        <ellipse cx="45" cy="56" rx="11" ry="13" fill="#faebd4" opacity="0.9" />
      </g>
    </svg>
  );
}

/** 21-cluster dynamic Sakura Garden Tree (blooms proportionally with flowers 0..630) */
const CANOPY_CLUSTERS = [
  [110, 62, 18], [136, 50, 21], [166, 48, 22], [196, 56, 19],
  [88, 78, 17], [116, 76, 20], [148, 72, 22], [182, 74, 20], [214, 76, 18],
  [74, 96, 16], [102, 96, 19], [134, 94, 21], [168, 94, 20], [202, 96, 19], [228, 94, 16],
  [92, 114, 15], [124, 112, 17], [156, 110, 17], [188, 112, 16], [214, 112, 15],
  [152, 34, 17],
];

export function SakuraGardenTree({ flowers = 0, compact = false }) {
  const bloomCount =
    flowers <= 0
      ? 0
      : Math.min(CANOPY_CLUSTERS.length, Math.max(1, Math.ceil((flowers / 630) * CANOPY_CLUSTERS.length)));

  return (
    <svg
      viewBox="0 0 300 185"
      className={compact ? 'w-full h-36 sm:h-40' : 'w-full max-w-md h-52 mx-auto'}
      fill="none"
      aria-label={`Vườn Sakura với ${flowers} bông hoa`}
    >
      {/* Ground hill */}
      <ellipse cx="150" cy="176" rx="128" ry="18" fill="#d9e7d6" opacity="0.7" />
      {/* Tree trunk & branches */}
      <path
        d="M142 174 C144 146 146 124 148 102 C132 94 114 88 94 82 M148 104 C166 94 188 86 212 80 M148 102 C150 82 152 66 154 50 M154 174 C156 148 158 124 156 102"
        stroke="#6d473b"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M126 94 C116 80 108 70 102 62 M176 90 C188 76 196 66 204 58"
        stroke="#6d473b"
        strokeWidth="5"
        strokeLinecap="round"
      />
      {/* Dormant buds when 0 flowers */}
      {CANOPY_CLUSTERS.map(([cx, cy, r], idx) => {
        const isBloomed = idx < bloomCount;
        if (!isBloomed) {
          return (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={r * 0.42}
              fill="#e4cbb8"
              opacity="0.45"
            />
          );
        }
        return (
          <g key={idx}>
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill={idx % 3 === 0 ? '#f29e9a' : idx % 3 === 1 ? '#f8bab6' : '#e88784'}
              opacity="0.92"
            />
            <circle cx={cx - r * 0.25} cy={cy - r * 0.2} r={r * 0.35} fill="#ffd9d6" opacity="0.65" />
            <circle cx={cx + r * 0.2} cy={cy + r * 0.15} r="2.2" fill="#e6b74c" />
          </g>
        );
      })}
      {/* Floating petals if blooming */}
      {bloomCount > 0 && (
        <>
          <ellipse cx="64" cy="136" rx="4.5" ry="2.4" fill="#eb9490" transform="rotate(-22 64 136)" />
          <ellipse cx="236" cy="132" rx="4.5" ry="2.4" fill="#f3b2ad" transform="rotate(30 236 132)" />
          <ellipse cx="116" cy="154" rx="4" ry="2" fill="#eb9490" transform="rotate(14 116 154)" />
        </>
      )}
    </svg>
  );
}

/** Renders a Japanese sentence with exact <ruby> furigana & highlights targetKanji in coral */
export function RubySentence({ sentence, rubyArr, targetKanji, showFurigana = true }) {
  const segments = tokenizeSentenceWithRuby(sentence, rubyArr);

  const renderChars = (text) =>
    Array.from(text).map((ch, idx) =>
      ch === targetKanji ? (
        <span key={idx} className="kb-hl">
          {ch}
        </span>
      ) : (
        <React.Fragment key={idx}>{ch}</React.Fragment>
      )
    );

  return (
    <span className="kb-jp-sans leading-[2.1]">
      {segments.map((seg, i) => {
        if (seg.ruby && showFurigana) {
          return (
            <ruby key={i}>
              {renderChars(seg.text)}
              <rt>{seg.ruby}</rt>
            </ruby>
          );
        }
        return <React.Fragment key={i}>{renderChars(seg.text)}</React.Fragment>;
      })}
    </span>
  );
}
