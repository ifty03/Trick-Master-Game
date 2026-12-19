// Royal Mughal · Modern Premium — design tokens.
// Source of truth for colour, type, spacing, shape and motion. The approved
// prototypes are described in docs/REDESIGN_PLAN.md (section 3).

export const palette = {
  // Wine (backgrounds, from darkest)
  night: "#12040A",
  wine900: "#1E0811",
  wine800: "#2E0C19",
  velvet: "#3A0F1D",
  wine600: "#4A1426",
  wine500: "#62203A",
  wine400: "#6B1D33",

  // Ruby (missed bids, danger, roast, challenge)
  ruby: "#8E1B36",
  rubyBright: "#B3264A",
  rubyDeep: "#5A0F22",
  rubyText: "#FF6B86",
  rubySoft: "#FF8AA3",
  rubyMist: "#FFE3E9",

  // Gold (accents, money moments)
  gold100: "#F5E6C4",
  gold200: "#E9CF96",
  gold300: "#E3C384",
  gold400: "#D4AE68",
  gold500: "#C9A15B",
  gold600: "#A57B36",
  gold700: "#8C6A2F",
  goldShine: "#FFF3D6",

  // Ivory (cards, primary text)
  ivory: "#FFFBF2",
  ivoryDeep: "#F1E6CF",
  text: "#F5EBDD",
  textSoft: "#D9BFB2",
  textMuted: "#B89A8E",
  textFaint: "#8F7468",

  // Silver/bronze (medals)
  silver: "#A9ADB5",
  bronze: "#B0703F",
} as const;

export const colors = {
  bg: palette.night,
  bgRaised: palette.wine900,
  surface: palette.wine800,
  surfaceHigh: palette.velvet,
  text: palette.text,
  textSecondary: palette.textSoft,
  textMuted: palette.textMuted,
  textOnGold: "#2A0A14",
  accent: palette.gold300,
  accentStrong: palette.gold500,
  danger: palette.rubyText,
  dangerStrong: palette.ruby,
  success: palette.gold300,
  hairline: "rgba(227,195,132,0.18)",
  hairlineStrong: "rgba(227,195,132,0.45)",
  divider: "rgba(227,195,132,0.10)",
  glassFill: "rgba(255,255,255,0.05)",
  glassFillStrong: "rgba(255,255,255,0.08)",
  scrim: "rgba(10,2,6,0.6)",
  cardFace: palette.ivory,
  cardInk: palette.wine600,
  cardInkHigh: palette.ruby,
} as const;

// Gradients as [colors, locations] for expo-linear-gradient.
type Grad = { colors: readonly [string, string, ...string[]]; locations?: readonly [number, number, ...number[]] };

export const gradients = {
  /** Metallic gold for primary buttons, rings, medals. */
  gold: { colors: [palette.gold100, palette.gold400, palette.gold600, palette.gold200], locations: [0, 0.4, 0.7, 1] },
  /** Gold text sheen highlight band. */
  goldText: { colors: [palette.gold700, palette.gold300, palette.goldShine, palette.gold300, palette.gold700], locations: [0, 0.25, 0.4, 0.55, 0.8] },
  ruby: { colors: [palette.rubyBright, "#6B0F25"] },
  rubyRing: { colors: [palette.rubySoft, palette.rubyBright, "#6B0F25", palette.rubySoft], locations: [0, 0.45, 0.7, 1] },
  /** Screen background: light velvet glow at the top fading to night. */
  screen: { colors: [palette.velvet, palette.night], locations: [0, 0.6] },
  table: { colors: [palette.wine500, palette.velvet, "#1A060E"], locations: [0, 0.48, 1] },
  sheet: { colors: [palette.wine800, "#170510"] },
  hero: { colors: [palette.wine400, palette.velvet, palette.wine900], locations: [0, 0.55, 1] },
  avatarFill: { colors: ["#5A1A2C", palette.wine900] },
  cardFace: { colors: [palette.ivory, palette.ivoryDeep] },
  cardBack: { colors: [palette.wine400, palette.wine800] },
} as const satisfies Record<string, Grad>;

export const fonts = {
  // Display serif: titles, big numbers, card values
  display: "CormorantGaramond_600SemiBold",
  displayBold: "CormorantGaramond_700Bold",
  displayItalic: "CormorantGaramond_600SemiBold_Italic",
  // UI sans
  body: "Manrope_500Medium",
  bodyRegular: "Manrope_400Regular",
  bodySemi: "Manrope_600SemiBold",
  bodyBold: "Manrope_700Bold",
  bodyHeavy: "Manrope_800ExtraBold",
  // Bengali
  bangla: "TiroBangla_400Regular",
} as const;

export const type = {
  hero: { fontFamily: fonts.displayBold, fontSize: 40, lineHeight: 44 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32 },
  heading: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26 },
  number: { fontFamily: fonts.displayBold, fontSize: 20, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  bodySmall: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
  label: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 16 },
  /** Small caps label: letter-spaced uppercase. */
  caps: { fontFamily: fonts.bodyBold, fontSize: 10, lineHeight: 14, letterSpacing: 2.2, textTransform: "uppercase" as const },
  button: { fontFamily: fonts.bodyHeavy, fontSize: 12, letterSpacing: 1.8, textTransform: "uppercase" as const },
  bangla: { fontFamily: fonts.bangla, fontSize: 32, lineHeight: 48 },
} as const;

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, sheet: 30, pill: 999, card: 8 } as const;

export const shadow = {
  soft: { shadowColor: "#000", shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  deep: { shadowColor: "#000", shadowOpacity: 0.6, shadowRadius: 30, shadowOffset: { width: 0, height: 18 }, elevation: 14 },
  goldGlow: { shadowColor: palette.gold400, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  rubyGlow: { shadowColor: palette.rubyBright, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
} as const;

/** Motion language. Durations in ms; easing as cubic-bezier control points. */
export const motion = {
  fast: 200,
  base: 350,
  slow: 650,
  screen: 750,
  /** Default "settle" curve used everywhere: cubic-bezier(.22,1,.36,1). */
  easeOut: [0.22, 1, 0.36, 1] as const,
  /** Overshooting pop for stamps, badges, seals. */
  pop: [0.3, 1.25, 0.4, 1] as const,
  /** Sheets sliding up. */
  sheet: [0.16, 1, 0.3, 1] as const,
  // Both settle with at most a small overshoot: lively, never wobbly.
  spring: { damping: 24, stiffness: 200, mass: 0.9 },
  springBouncy: { damping: 18, stiffness: 240, mass: 0.8 },
  sheenMs: 3400,
} as const;

export const theme = { palette, colors, gradients, fonts, type, space, radius, shadow, motion };
export type Theme = typeof theme;
