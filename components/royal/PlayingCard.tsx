import React, { useEffect } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { colors, fonts, gradients, palette } from "@/theme/tokens";
import { JaliPattern } from "./Background";
import { RText } from "./Text";
import { useReducedMotion } from "./useReducedMotion";

export interface PlayingCardProps {
  value: number;
  faceUp?: boolean;
  /** Card width; height is 1.48× the width. */
  width?: number;
  /** Top-tier card: ruby numerals and a ringed ornament. */
  high?: boolean;
  /** Winning card glow. */
  glow?: boolean;
  /** Delay before flipping when faceUp changes (for staggered deals). */
  flipDelay?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Ivory card with a double gold hairline, or a wine jali back. Changing
 * `faceUp` flips it in 3D around the vertical axis.
 */
export function PlayingCard({
  value,
  faceUp = true,
  width = 54,
  high,
  glow,
  flipDelay = 0,
  style,
}: PlayingCardProps) {
  const reduced = useReducedMotion();
  const height = Math.round(width * 1.48);
  const flip = useSharedValue(faceUp ? 0 : 180);

  useEffect(() => {
    const to = faceUp ? 0 : 180;
    flip.value = reduced
      ? withTiming(to, { duration: 0 })
      : withDelay(flipDelay, withSpring(to, { damping: 20, stiffness: 140, mass: 0.9 }));
  }, [faceUp, flipDelay, reduced, flip]);

  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 600 }, { rotateY: `${flip.value}deg` }],
    opacity: interpolate(flip.value, [89, 91], [1, 0], "clamp"),
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 600 }, { rotateY: `${flip.value - 180}deg` }],
    opacity: interpolate(flip.value, [89, 91], [0, 1], "clamp"),
  }));

  const r = Math.max(6, width * 0.15);
  const ink = high ? colors.cardInkHigh : colors.cardInk;
  const corner = Math.max(9, width * 0.22);
  const center = width * 0.52;

  return (
    <View style={[{ width, height }, style]}>
      {/* Front */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.face, { borderRadius: r }, glow && styles.glow, frontStyle]}>
        <LinearGradient
          colors={[...gradients.cardFace.colors]}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: r }]}
        />
        <View style={[StyleSheet.absoluteFill, styles.outerLine, { borderRadius: r }]} />
        <View style={[styles.innerLine, { borderRadius: r - 2, top: 3, left: 3, right: 3, bottom: 3 }]} />
        <RText style={[styles.corner, { fontSize: corner, lineHeight: corner * 1.1, top: 3, left: 6 }]} color={ink}>
          {value}
        </RText>
        <View style={StyleSheet.absoluteFill}>
          <View style={styles.centerWrap}>
            <RText style={{ fontFamily: fonts.displayBold, fontSize: center, lineHeight: center * 1.1, letterSpacing: -0.5 }} color={ink}>
              {value}
            </RText>
            <View
              style={[
                styles.ornament,
                { width: width * 0.09, height: width * 0.09, backgroundColor: high ? palette.ruby : palette.gold500 },
                high && styles.ornamentHigh,
              ]}
            />
          </View>
        </View>
        <RText
          style={[styles.corner, { fontSize: corner, lineHeight: corner * 1.1, bottom: 3, right: 6, transform: [{ rotate: "180deg" }] }]}
          color={ink}
        >
          {value}
        </RText>
      </Animated.View>

      {/* Back */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.face, { borderRadius: r }, backStyle]}>
        <CardBack radius={r} width={width} />
      </Animated.View>
    </View>
  );
}

export function CardBack({ radius, width }: { radius: number; width: number }) {
  const m = width * 0.3;
  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden" }]}>
      <LinearGradient colors={[...gradients.cardBack.colors]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
      <JaliPattern opacity={0.22} spacing={7} />
      <View style={[StyleSheet.absoluteFill, styles.outerLine, { borderRadius: radius }]} />
      <View style={[styles.backInset, { borderRadius: radius - 3 }]} />
      <View style={styles.centerWrap}>
        <View style={[styles.medallion, { width: m, height: m }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  face: {
    backfaceVisibility: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  glow: {
    shadowColor: palette.gold300,
    shadowOpacity: 0.95,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
    elevation: 14,
    borderWidth: 2,
    borderColor: palette.gold300,
  },
  outerLine: { borderWidth: 1, borderColor: palette.gold500 },
  innerLine: { position: "absolute", borderWidth: 0.6, borderColor: "rgba(201,161,91,0.6)" },
  corner: { position: "absolute", fontFamily: fonts.displayBold },
  centerWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  ornament: { marginTop: 1, transform: [{ rotate: "45deg" }] },
  ornamentHigh: { borderWidth: 1.5, borderColor: palette.ivory },
  backInset: {
    position: "absolute",
    top: 4,
    left: 4,
    right: 4,
    bottom: 4,
    borderWidth: 0.6,
    borderColor: "rgba(201,161,91,0.7)",
  },
  medallion: {
    transform: [{ rotate: "45deg" }],
    borderWidth: 1,
    borderColor: palette.gold300,
    backgroundColor: palette.wine800,
  },
});
