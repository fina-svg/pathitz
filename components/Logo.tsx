// Vector recreation of the PATHITZ mark: two interlaced bundles of parallel lines forming an "S".
const OFFSETS = [0, 15, 30, 45];
const COLORS = ["url(#pz-blue)", "url(#pz-green)", "url(#pz-green)", "url(#pz-blue)"];
const BUNDLE = "M10 150 H60 C150 150 150 40 240 40 H300";

export default function Logo({ size = 40, animate = false }: { size?: number; animate?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 -10 310 230" fill="none" aria-label="PATHITZ" role="img">
      <defs>
        <linearGradient id="pz-blue" x1="0" x2="1">
          <stop offset="0" stopColor="#2F7BC0" />
          <stop offset="1" stopColor="#5AA8E8" />
        </linearGradient>
        <linearGradient id="pz-green" x1="0" x2="1">
          <stop offset="0" stopColor="#2E9E7A" />
          <stop offset="1" stopColor="#4FE0B0" />
        </linearGradient>
      </defs>
      {[0, 1].map((half) => (
        <g key={half} transform={half ? "rotate(180 155 105)" : undefined}>
          {OFFSETS.map((dy, i) => (
            <path
              key={i}
              d={BUNDLE}
              transform={`translate(0 ${dy})`}
              stroke={COLORS[i]}
              strokeWidth={6}
              strokeLinecap="butt"
              className={animate ? "pz-flow" : undefined}
              style={animate ? { animationDelay: `${i * 0.15}s` } : undefined}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
