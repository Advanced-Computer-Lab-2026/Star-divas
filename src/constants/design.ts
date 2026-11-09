// src/constants/design.ts
// Standardized design tokens strictly extracted from docs/DESIGN.md

export const COLORS = {
  primary: "#181d26",
  primaryActive: "#0d1218",
  ink: "#181d26",
  body: "#333840",
  muted: "#41454d",
  hairline: "#dddddd",
  borderStrong: "#767d88",
  canvas: "#ffffff",
  surfaceSoft: "#f8fafc",
  surfaceStrong: "#e0e2e6",
  surfaceDark: "#181d26",
  surfaceDarkElevated: "#1d1f25",
  overlay: "var(--overlay)",
  signatureCoral: "#aa2d00",
  signatureForest: "#0a2e0e",
  signatureCream: "#f5e9d4",
  signaturePeach: "#fcab79",
  signatureMint: "#a8d8c4",
  signatureYellow: "#f4d35e",
  signatureMustard: "#d9a441",
  onPrimary: "#ffffff",
  onDark: "#ffffff",
  link: "#1b61c9",
  linkActive: "#1a3866",
  info: "#254fad",
  infoBorder: "#1b61c9",
  success: "#006400",
  successBorder: "#39bf45",
  error: "#b91c1c",
  errorBorder: "#ef4444",
  errorSurface: "#fef2f2",
  pricingInk: "#1d1f25",
} as const;

export type ColorToken = keyof typeof COLORS;
export type ColorValue = (typeof COLORS)[ColorToken];

export const ROUNDED = {
  xs: "2px",
  sm: "6px",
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
  displayMd: "text-display-md font-normal",
  titleLg: "text-title-lg font-normal",
  titleMd: "text-title-md font-normal",
  label: "text-base font-medium",
  body: "text-sm font-normal",
  caption: "text-caption",
} as const;

export type TypographyToken = keyof typeof TYPOGRAPHY;
