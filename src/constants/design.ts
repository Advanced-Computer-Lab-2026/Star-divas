// src/constants/design.ts
// Standardized Apple HIG (Light) design tokens aligned with docs/DESIGN.md.
// All color tokens (except `overlay`) MUST remain 6-digit #rrggbb hex strings for PDF utilities.

export const COLORS = {
  primary: "#007aff",
  primaryActive: "#0062cc",
  ink: "#1c1c1e",
  body: "#3a3a3c",
  muted: "#636366",
  hairline: "#d1d1d6",
  borderStrong: "#8e8e93",
  pageCanvas: "#f2f2f7",
  canvas: "#ffffff",
  surfaceSoft: "#efeff4",
  surfaceHover: "#f7f7fa",
  surfaceStrong: "#e5e5ea",
  surfaceDark: "#1c1c1e",
  surfaceDarkElevated: "#2c2c2e",
  overlay: "var(--overlay)",
  signatureCoral: "#c93424",
  signatureForest: "#1d5c2e",
  signatureCream: "#f5efe6",
  signaturePeach: "#ffd9c2",
  signatureMint: "#d4f0df",
  signatureYellow: "#fae69e",
  signatureMustard: "#e5c158",
  onPrimary: "#ffffff",
  onDark: "#ffffff",
  link: "#0066cc",
  linkActive: "#004999",
  info: "#0055b3",
  infoBorder: "#007aff",
  infoSurface: "#e5f1ff",
  infoPillBorder: "#b8d9ff",
  success: "#1d7a34",
  successBorder: "#28a745",
  successSurface: "#e8f8ec",
  successPillBorder: "#bbe6c5",
  error: "#d70015",
  errorBorder: "#d70015",
  errorSurface: "#ffeceb",
  errorPillBorder: "#ffc5c1",
  neutralPillText: "#48484a",
  neutralPillBg: "#efeff4",
  neutralPillBorder: "#d8d8df",
  pricingInk: "#1c1c1e",
} as const;

export type ColorToken = keyof typeof COLORS;
export type ColorValue = (typeof COLORS)[ColorToken];

export const ROUNDED = {
  xs: "4px",
  sm: "8px",
  md: "10px",
  lg: "12px",
  pill: "9999px",
  full: "9999px",
} as const;

export type RoundedToken = keyof typeof ROUNDED;

export const SPACING = {
  xxs: "4px",
  xs: "8px",
  sm: "12px",
  md: "16px",
  lg: "24px",
  xl: "32px",
  xxl: "48px",
  section: "40px",
} as const;

export type SpacingToken = keyof typeof SPACING;

// Tailwind utilities generated from the matching `--text-*` tokens in globals.css.
export const TYPOGRAPHY = {
  displayMd: "text-display-md font-semibold tracking-[-0.022em]",
  titleLg: "text-title-lg font-semibold tracking-[-0.015em]",
  titleMd: "text-title-md font-semibold tracking-[-0.011em]",
  label: "text-[15px] font-medium tracking-[-0.008em]",
  body: "text-sm font-normal tracking-[-0.008em]",
  caption: "text-caption font-medium tracking-[0.006em]",
} as const;

export type TypographyToken = keyof typeof TYPOGRAPHY;
