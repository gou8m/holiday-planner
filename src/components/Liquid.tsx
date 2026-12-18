/** Decorative fluid background (fixed) and animated wave divider. Pure CSS, respects reduced motion. */
export function LiquidBackground() {
  return (
    <div className="liquid-bg" aria-hidden>
      <div className="blob b1" />
      <div className="blob b2" />
      <div className="blob b3" />
    </div>
  );
}

export function Waves() {
  const path = "M0 40 C 150 0, 350 80, 500 40 S 850 0, 1000 40 S 1350 80, 1500 40 S 1850 0, 2000 40 V 80 H 0 Z";
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 overflow-hidden rounded-b-[1.75rem]" aria-hidden>
      <svg className="wave" viewBox="0 0 2000 80" preserveAspectRatio="none"><path d={path} fill="var(--accent)" /></svg>
      <svg className="wave w2" viewBox="0 0 2000 80" preserveAspectRatio="none"><path d={path} fill="var(--accent-3)" /></svg>
    </div>
  );
}
