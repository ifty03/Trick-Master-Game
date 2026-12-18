import React from "react";
import { StyleSheet, View, type ViewProps } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, Line, Pattern, Rect } from "react-native-svg";
import { colors, gradients } from "@/theme/tokens";

/** Mughal jali lattice: thin diagonal gold lines forming diamonds. */
export function JaliPattern({
  opacity = 0.05,
  spacing = 16,
  style,
}: {
  opacity?: number;
  spacing?: number;
  style?: ViewProps["style"];
}) {
  const id = `jali-${spacing}`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} width={spacing} height={spacing} patternUnits="userSpaceOnUse">
            <Line x1="0" y1="0" x2={spacing} y2={spacing} stroke="#E3C384" strokeWidth={0.8} strokeOpacity={opacity} />
            <Line x1={spacing} y1="0" x2="0" y2={spacing} stroke="#E3C384" strokeWidth={0.8} strokeOpacity={opacity} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Full-screen wine background with a velvet glow at the top and jali texture. */
export function RoyalBackground({ children, style, jali = true }: ViewProps & { jali?: boolean }) {
  return (
    <View style={[styles.root, style]}>
      <LinearGradient
        colors={[...gradients.screen.colors]}
        locations={[...gradients.screen.locations!]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {jali && <JaliPattern opacity={0.06} />}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
});
