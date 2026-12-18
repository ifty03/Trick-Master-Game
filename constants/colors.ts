// Legacy colour keys, now mapped onto the Royal Mughal palette so screens that
// haven't been redesigned yet already use the new look. New code should import
// from "@/theme/tokens" instead.
import { palette } from "@/theme/tokens";

const colors = {
  light: {
    text: palette.text,
    tint: palette.gold300,

    // Night-wine backgrounds
    background: palette.night,
    foreground: palette.text,

    // Velvet surfaces
    card: palette.wine800,
    cardForeground: palette.text,
    cardElevated: palette.velvet,

    // Primary: metallic gold
    primary: palette.gold300,
    primaryForeground: "#2A0A14",

    secondary: palette.wine600,
    secondaryForeground: palette.textSoft,

    muted: palette.wine900,
    mutedForeground: palette.textMuted,

    // Success = gold in the new language (made bid)
    accent: palette.gold300,
    accentForeground: "#2A0A14",

    destructive: palette.rubyText,
    destructiveForeground: "#FFFFFF",

    border: "rgba(227,195,132,0.22)",
    input: palette.wine900,

    gold: palette.gold300,
    goldLight: palette.gold100,
    goldDim: palette.gold600,

    // Game-specific
    win: palette.gold300,
    lose: palette.rubyText,
    tableGreen: palette.velvet,
    cardBack: palette.wine400,

    // Gradient stops
    gradientStart: palette.velvet,
    gradientMid: palette.wine900,
    gradientEnd: palette.night,

    // Accent highlights
    purple: palette.rubyBright,
    purpleGlow: "rgba(179, 38, 74, 0.15)",
    goldGlow: "rgba(227, 195, 132, 0.15)",
    emeraldGlow: "rgba(227, 195, 132, 0.12)",
  },

  radius: 16,
};

export default colors;
