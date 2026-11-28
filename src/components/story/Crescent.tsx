/**
 * The YALUNE moon: a thin crescent drawn as a single gilt line.
 * `halo` adds a faint full-moon circle behind it (used for the closing).
 * The stroke stays a true hairline at every size (non-scaling). Decorative only (aria-hidden).
 */
export function Crescent({
  className = "",
  halo = false,
  draw = false,
  weight = 1.25,
}: Readonly<{ className?: string; halo?: boolean; draw?: boolean; weight?: number }>) {
  return (
    <svg viewBox="0 0 100 100" fill="none" aria-hidden className={className}>
      {halo && (
        <circle cx="50" cy="50" r="40" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      )}
      <path
        d="M60 11.27A40 40 0 1 0 60 88.73A42 42 0 0 1 60 11.27Z"
        stroke="currentColor"
        strokeWidth={weight}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        pathLength={1}
        className={draw ? "moon-draw" : undefined}
      />
    </svg>
  );
}
