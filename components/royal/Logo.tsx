import React from "react";
import { ActivityIndicator, Image, View, type StyleProp, type ViewStyle } from "react-native";
import { palette } from "@/theme/tokens";

// Every picture here is cut from the same artwork by scripts/build-logo.js.
const full = require("@/assets/images/logo-full.webp");
const mark = require("@/assets/images/logo-mark.webp");

/** Shape of the logo's canvas, and where the chip sits in it (0 to 1). */
export const LOGO = { ratio: 1700 / 1880, chipY: 1187 / 1700, chipWidth: 892 / 1880 };

/** The whole logo: cards, chip and ribbon with the name. */
export function Logo({ width = 200, style }: { width?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style} accessible accessibilityRole="image" accessibilityLabel="Trick Master">
      <Image source={full} style={{ width, height: width * LOGO.ratio }} fadeDuration={0} />
    </View>
  );
}

/** Just the chip with the crowned brain, for small places. */
export function LogoMark({ size = 64 }: { size?: number }) {
  return <Image source={mark} style={{ width: size, height: size }} fadeDuration={0} accessibilityLabel="Trick Master" />;
}

/** Shown while the app gets ready. The logo is where the opening animation leaves it. */
export function LogoLoading() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: palette.night }}>
      <Logo width={220} />
      <ActivityIndicator color={palette.gold300} style={{ marginTop: 28 }} />
    </View>
  );
}
