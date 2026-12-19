/** Padel racket and ball on navy. Same artwork as the app icon. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#1F3864" />
      <g transform="rotate(-35 32 32)">
        <ellipse cx="32" cy="24" rx="13" ry="15" fill="#fff" />
        <circle cx="27" cy="19" r="1.8" fill="#1F3864" />
        <circle cx="33" cy="17" r="1.8" fill="#1F3864" />
        <circle cx="37" cy="23" r="1.8" fill="#1F3864" />
        <circle cx="28" cy="26" r="1.8" fill="#1F3864" />
        <circle cx="33" cy="30" r="1.8" fill="#1F3864" />
        <rect x="29.5" y="38" width="5" height="16" rx="2.5" fill="#BF9000" />
      </g>
      <circle cx="48" cy="46" r="7" fill="#E8F060" />
      <path d="M42 44 q6 3 12 0" stroke="#fff" strokeWidth="1.6" fill="none" />
    </svg>
  );
}
