/*
 * Small decorative SVGs for empty states: paper cards in the board's hues, one terracotta accent.
 * aria-hidden because the adjacent heading carries the meaning.
 */

const frame = "h-28 w-36 overflow-visible";

export function WeekIllustration() {
  return (
    <svg viewBox="0 0 144 112" className={frame} aria-hidden>
      <rect
        x="8"
        y="14"
        width="128"
        height="86"
        rx="14"
        className="fill-surface stroke-line-strong"
      />
      <path d="M8 38h128" className="stroke-line-strong" />
      {[0, 1, 2, 3, 4, 5, 6].map((day) => (
        <rect
          key={day}
          x={18 + day * 17}
          y="48"
          width="11"
          height={day === 4 ? 40 : 14 + ((day * 7) % 18)}
          rx="4"
          className={day === 4 ? "fill-brand" : day % 2 ? "fill-info/30" : "fill-slate/25"}
        />
      ))}
      <circle cx="26" cy="26" r="4" className="fill-brand" />
      <path d="M38 26h40" strokeWidth="4" strokeLinecap="round" className="stroke-fg/12" />
    </svg>
  );
}

export function MonthIllustration() {
  return (
    <svg viewBox="0 0 144 112" className={frame} aria-hidden>
      <rect
        x="8"
        y="10"
        width="128"
        height="94"
        rx="14"
        className="fill-surface stroke-line-strong"
      />
      <path d="M8 34h128" className="stroke-line-strong" />
      {Array.from({ length: 15 }, (_, i) => (
        <rect
          key={i}
          x={20 + (i % 5) * 22}
          y={44 + Math.floor(i / 5) * 19}
          width="16"
          height="12"
          rx="4"
          className={i === 8 ? "fill-brand" : i % 3 === 0 ? "fill-success/25" : "fill-info/20"}
        />
      ))}
      <path d="M22 22h28" strokeWidth="4" strokeLinecap="round" className="stroke-fg/12" />
    </svg>
  );
}

export function OfflineIllustration() {
  return (
    <svg viewBox="0 0 144 112" className={frame} aria-hidden>
      <path
        d="M14 62h26l8-18 12 36 10-48 8 30h52"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 10"
        className="stroke-slate/50"
      />
      <circle cx="122" cy="62" r="7" className="fill-brand" />
    </svg>
  );
}

export function LostIllustration() {
  return (
    <svg viewBox="0 0 144 112" className={frame} aria-hidden>
      <rect
        x="14"
        y="16"
        width="52"
        height="84"
        rx="12"
        className="fill-info-soft stroke-line-strong"
      />
      {[0, 1, 2].map((card) => (
        <rect
          key={card}
          x="22"
          y={28 + card * 20}
          width="36"
          height="14"
          rx="4"
          className={card === 1 ? "fill-none stroke-fg/25" : "fill-surface stroke-line-strong"}
          strokeDasharray={card === 1 ? "3 4" : undefined}
        />
      ))}
      {/* The card that wandered off, and the route it took. */}
      <path
        d="M60 55c18 0 22-26 44-26"
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="2 7"
        className="stroke-fg/25"
      />
      <rect
        x="100"
        y="16"
        width="36"
        height="14"
        rx="4"
        transform="rotate(14 118 23)"
        className="fill-surface stroke-brand"
      />
      <circle cx="108" cy="23" r="2.5" className="fill-brand" />
    </svg>
  );
}

export function ErrorIllustration() {
  return (
    <svg viewBox="0 0 144 112" className={frame} aria-hidden>
      {/* The pulse line, snapped in two. */}
      <path
        d="M10 62h24l8-18 10 30 6-14"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-slate/50"
      />
      <path
        d="M86 50l6 22 8-10h34"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-slate/50"
      />
      {[
        [70, 46, 64, 36],
        [74, 60, 84, 56],
        [68, 68, 62, 78],
      ].map(([x1, y1, x2, y2]) => (
        <path
          key={`${x1}-${y1}`}
          d={`M${x1} ${y1}L${x2} ${y2}`}
          strokeWidth="3"
          strokeLinecap="round"
          className="stroke-brand"
        />
      ))}
    </svg>
  );
}
