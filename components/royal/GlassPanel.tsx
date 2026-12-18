import React from "react";
import { Platform, StyleSheet, View, type ViewProps } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { colors, radius as R } from "@/theme/tokens";

export interface GlassPanelProps extends ViewProps {
  radius?: number;
  /** Border colour; defaults to the gold hairline. */
  borderColor?: string;
  intensity?: number;
}

/**
 * Frosted panel with a hairline gold border. Real blur on iOS and web; Android
 * gets a slightly stronger tint instead (blur there is slow on older phones).
 */
export function GlassPanel({
  radius = R.lg,
  borderColor = colors.hairline,
  intensity = 24,
  style,
  children,
  ...rest
}: GlassPanelProps) {
  return (
    <View {...rest} style={[{ borderRadius: radius, borderColor, borderWidth: 1, overflow: "hidden" }, style]}>
      {Platform.OS !== "android" ? (
        <BlurView intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(30,8,17,0.72)" }]} />
      )}
      <LinearGradient
        colors={["rgba(255,255,255,0.07)", "rgba(255,255,255,0.02)"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}
