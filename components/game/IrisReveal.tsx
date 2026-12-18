// Opening shot of the game table: a gold ring widens from the centre like an
// iris while the dark curtain around it fades, revealing the table underneath.
import React, { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { Caps, GoldText, Medallion, useReducedMotion } from "@/components/royal";
import { motion, palette } from "@/theme/tokens";

export function IrisReveal({ title, subtitle }: { title?: string; subtitle?: string }) {
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [done, setDone] = useState(false);
  const diag = Math.hypot(width, height);
  const p = useSharedValue(0);
  const fade = useSharedValue(1);

  useEffect(() => {
    if (reduced) {
      fade.value = withTiming(0, { duration: 200 }, (f) => f && runOnJS(setDone)(true));
      return;
    }
    p.value = withDelay(650, withTiming(1, { duration: 900, easing: Easing.bezier(...motion.easeOut) }));
    fade.value = withDelay(900, withTiming(0, { duration: 700 }, (f) => f && runOnJS(setDone)(true)));
  }, [reduced, p, fade]);

  const curtain = useAnimatedStyle(() => ({ opacity: fade.value }));
  const ring = useAnimatedStyle(() => {
    const d = 40 + p.value * diag;
    return {
      width: d,
      height: d,
      borderRadius: d / 2,
      opacity: 1 - p.value * 0.6,
      borderWidth: 2 + p.value * 30,
    };
  });
  const mark = useAnimatedStyle(() => ({ opacity: 1 - p.value * 1.6, transform: [{ scale: 1 + p.value * 0.4 }] }));

  if (done) return null;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.curtain, curtain]}>
      <Animated.View style={[styles.ring, ring]} />
      <Animated.View style={[styles.mark, mark]}>
        <Medallion size={90} spin={false} />
        {title && (
          <GoldText variant="title" align="center" sheen={false}>
            {title}
          </GoldText>
        )}
        {subtitle && <Caps color={palette.gold300}>{subtitle}</Caps>}
      </Animated.View>
      <View />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  curtain: { backgroundColor: palette.night, alignItems: "center", justifyContent: "center", zIndex: 100 },
  ring: { position: "absolute", borderColor: palette.gold300 },
  mark: { alignItems: "center", gap: 6 },
});
