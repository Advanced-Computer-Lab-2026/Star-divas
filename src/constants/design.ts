// src/constants/design.ts
// Material 3 purple theme tokens (docs/DESIGN-TEMPLATE.md).
// All color tokens (except `overlay`) MUST remain 6-digit #rrggbb hex strings for PDF utilities.

export const COLORS = {
  primary: "#6750a4",
  primaryActive: "#4f378b",
  ink: "#1d1b20",
  body: "#49454f",
  muted: "#625b71",
  hairline: "#cac4d0",
  borderStrong: "#79747e",
  pageCanvas: "#fef7ff",
  canvas: "#ffffff",
  surfaceSoft: "#f7f2fa",
  surfaceHover: "#f3edf7",
  surfaceStrong: "#e6e0e9",
  surfaceContainerHigh: "#ece6f0",
  surfaceDark: "#322f35",
  surfaceDarkElevated: "#49454f",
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
  primaryContainer: "#eaddff",
  onPrimaryContainer: "#21005d",
  secondary: "#625b71",
  secondaryContainer: "#e8def8",
  onSecondaryContainer: "#1d192b",
  secondaryFixedDim: "#ccc2dc",
  tertiary: "#7d5260",
  tertiaryContainer: "#ffd8e4",
  onTertiaryContainer: "#31111d",
  tertiaryFixedDim: "#efb8c8",
  link: "#6750a4",
  linkActive: "#4f378b",
  info: "#21005d",
  infoBorder: "#6750a4",
  infoSurface: "#eaddff",
  infoPillBorder: "#d0bcff",
  success: "#1d7a34",
  successBorder: "#28a745",
  successSurface: "#e8f8ec",
  successPillBorder: "#bbe6c5",
  error: "#b3261e",
  errorBorder: "#b3261e",
  errorSurface: "#f9dedc",
  errorPillBorder: "#f2b8b5",
  neutralPillText: "#1d192b",
  neutralPillBg: "#e8def8",
  neutralPillBorder: "#cac4d0",
  pricingInk: "#1d1b20",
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
  displayMd: "text-display-md font-semibold",
  titleLg: "text-title-lg font-semibold",
  titleMd: "text-title-md font-semibold",
  label: "text-sm font-medium",
  body: "text-sm font-normal",
  caption: "text-caption font-medium",
} as const;

export type TypographyToken = keyof typeof TYPOGRAPHY;
