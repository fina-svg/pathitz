// Decorative background: cable trays running through a perspective floor, used behind the final section.
export default function BgIllustration() {
  return (
    <svg className="bg-ill" viewBox="0 0 1200 500" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="bi-a" x1="0" x2="1">
          <stop offset="0" stopColor="#2f7bc0" stopOpacity="0" />
          <stop offset=".5" stopColor="#5aa8e8" stopOpacity=".7" />
          <stop offset="1" stopColor="#4fe0b0" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="bi-b" x1="0" x2="1">
          <stop offset="0" stopColor="#4fe0b0" stopOpacity="0" />
          <stop offset=".5" stopColor="#4fe0b0" stopOpacity=".6" />
          <stop offset="1" stopColor="#5aa8e8" stopOpacity="0" />
        </linearGradient>
      </defs>
      {Array.from({ length: 14 }, (_, i) => (
        <path key={i} d={`M600 120 L${-400 + i * 140} 500`} stroke="rgba(120,170,220,.12)" />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d={`M0 ${150 + i * i * 7 + i * 20} H1200`} stroke="rgba(120,170,220,.1)" />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <g key={i} className="bi-line" style={{ animationDelay: `${i * 0.7}s` }}>
          <path d={`M0 ${380 - i * 40} C300 ${380 - i * 40} 400 ${250 - i * 20} 700 ${250 - i * 20} S1000 ${160 - i * 10} 1200 ${160 - i * 10}`} stroke={i % 2 ? "url(#bi-b)" : "url(#bi-a)"} strokeWidth="5" fill="none" />
        </g>
      ))}
    </svg>
  );
}
