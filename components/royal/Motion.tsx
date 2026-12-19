import React from "react";
import { Platform, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, FadeInDown, FadeIn, ZoomIn } from "react-native-reanimated";
import { motion } from "@/theme/tokens";
import { useReducedMotion } from "./useReducedMotion";

const settle = Easing.bezier(...motion.easeOut);

/**
 * Rises and fades in after `delay` ms. Use `index` for staggered lists
 * (each item 60 ms after the previous one).
 */
export function Rise({
  children,
  delay = 0,
  index,
  distance = 18,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  index?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const d = delay + (index ?? 0) * 60;
  const entering = reduced
    ? FadeIn.duration(150)
    : Platform.OS === "web"
      ? FadeIn.delay(d).duration(motion.slow)
      : FadeInDown.delay(d)
        .duration(motion.slow)
        .easing(settle)
        .withInitialValues({ transform: [{ translateY: distance }], opacity: 0 });
  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}

/** Pops in with a slight overshoot (badges, seals, medallions). */
export function Pop({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const entering = reduced ? FadeIn.duration(150) : ZoomIn.delay(delay).duration(260).easing(Easing.out(Easing.cubic));
  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}
