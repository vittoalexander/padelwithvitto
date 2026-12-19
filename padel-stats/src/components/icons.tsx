// Small line icons (24px grid, currentColor), so the live screen does not depend on emoji fonts.
type P = { size?: number };
const svg = (size: number, children: React.ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

export const IconBack = ({ size = 28 }: P) => svg(size, <path d="M15 4l-8 8 8 8" />);

/** Two arrows, up and down: swap which team shows at the top of the court. */
export const IconSwap = ({ size = 26 }: P) =>
  svg(
    size,
    <>
      <path d="M8 20V5" />
      <path d="M4 9l4-4 4 4" />
      <path d="M16 4v15" />
      <path d="M12 15l4 4 4-4" />
    </>,
  );

export const IconStats = ({ size = 26 }: P) =>
  svg(
    size,
    <>
      <path d="M4 20h16" />
      <path d="M7 16v-5" />
      <path d="M12 16V6" />
      <path d="M17 16v-8" />
    </>,
  );

export const IconGear = ({ size = 26 }: P) =>
  svg(
    size,
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3L5.5 5.5" />
    </>,
  );

export const IconFlag = ({ size = 26 }: P) =>
  svg(
    size,
    <>
      <path d="M5 21V4" />
      <path d="M5 4h11l-2 4 2 4H5" />
    </>,
  );
