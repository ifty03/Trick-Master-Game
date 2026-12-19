import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { colors, gradients, motion, palette, radius, shadow } from "@/theme/tokens";
import { RText } from "./Text";
import { GlassPanel } from "./GlassPanel";
import { useReducedMotion } from "./useReducedMotion";

export type ButtonVariant = "gold" | "ruby" | "ghost" | "glass";

export interface RoyalButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  /** Gold light sweep (on by default for gold buttons). */
  sheen?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
  haptic?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** The design system's button: metallic gold, ruby, outlined ghost, or glass. */
export function RoyalButton(props: RoyalButtonProps) {
  // A disabled gold or ruby button becomes a quiet outline instead of a dimmed fill.
  const solid = props.variant === undefined || props.variant === "gold" || props.variant === "ruby";
  if (props.disabled && solid) return <RoyalButtonInner {...props} variant="ghost" dimmed />;
  return <RoyalButtonInner {...props} />;
}

function RoyalButtonInner({
  label,
  onPress,
  variant = "gold",
  icon,
  loading,
  disabled,
  sheen,
  height = 48,
  style,
  haptic = true,
  dimmed,
}: RoyalButtonProps & { dimmed?: boolean }) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const sweep = useSharedValue(0);
  const [width, setWidth] = useState(0);
  const showSheen = (sheen ?? variant === "gold") && !reduced && !disabled;

  useEffect(() => {
    if (!showSheen) return;
    sweep.value = withRepeat(
      withSequence(
        withDelay(1000, withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) })),
        withTiming(0, { duration: 0 })
      ),
      -1
    );
  }, [showSheen, sweep]);

  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const w = useSharedValue(0);
  const sweepStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -w.value * 0.6 + sweep.value * w.value * 1.9 }, { skewX: "-20deg" }],
  }));

  const textColor =
    variant === "gold" ? colors.textOnGold : variant === "ruby" ? palette.rubyMist : colors.accent;

  const content = (
    // zIndex keeps the label above the gradient, highlight and sheen on Android.
    <View style={styles.row}>
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <>
          {icon}
          <RText variant="button" color={textColor}>
            {label}
          </RText>
        </>
      )}
    </View>
  );

  const fill = (() => {
    switch (variant) {
      case "gold":
        return (
          <LinearGradient
            colors={[...gradients.gold.colors]}
            locations={[...gradients.gold.locations!]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        );
      case "ruby":
        return (
          <LinearGradient
            colors={[...gradients.ruby.colors]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        );
      default:
        return null;
    }
  })();

  // A solid base under the gradient: if the gradient isn't drawn (it can fail inside
  // an animated sheet on some Android phones), the button is still gold or ruby
  // with readable text, never a black box.
  const base = variant === "gold" ? palette.gold400 : variant === "ruby" ? palette.ruby : undefined;
  const shape: ViewStyle = { height, borderRadius: radius.lg, overflow: "hidden", backgroundColor: base };
  const border: ViewStyle =
    variant === "ghost"
      ? { borderWidth: 1, borderColor: colors.hairlineStrong }
      : variant === "ruby"
        ? { borderWidth: 1, borderColor: "rgba(255,140,165,0.45)" }
        : {};

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={() => {
        if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.();
      }}
      onPressIn={() => (scale.value = withSpring(0.96, motion.spring))}
      onPressOut={() => (scale.value = withSpring(1, motion.springBouncy))}
      onLayout={(e: LayoutChangeEvent) => {
        w.value = e.nativeEvent.layout.width;
        setWidth(e.nativeEvent.layout.width);
      }}
      style={[
        // Android draws these elevation glows as dark boxes behind a button with no
        // background of its own, so the glow is iOS (and web) only.
        variant === "gold" && !disabled && Platform.OS !== "android" ? shadow.goldGlow : null,
        variant === "ruby" && !disabled && Platform.OS !== "android" ? shadow.rubyGlow : null,
        { opacity: dimmed ? 0.55 : disabled ? 0.45 : 1, borderRadius: radius.lg },
        pressStyle,
        style,
      ]}
    >
      {variant === "glass" ? (
        <GlassPanel radius={radius.lg} style={[shape, styles.center]}>
          {content}
        </GlassPanel>
      ) : (
        // Keyed by look: when a button turns from an outline (disabled) to gold, Android
        // could add the gold layer on top of the label and hide it. A fresh view keeps
        // the order right: fill, highlight, sheen, then the label.
        <View key={variant} style={[shape, border, styles.center]}>
          {fill}
          {variant === "gold" && <View style={styles.innerHighlight} pointerEvents="none" />}
          {showSheen && width > 0 && (
            <Animated.View style={[styles.sweep, sweepStyle]} pointerEvents="none">
              <LinearGradient
                colors={["transparent", "rgba(255,255,255,0.65)", "transparent"]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          )}
          {content}
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, zIndex: 2 },
  sweep: { position: "absolute", top: 0, bottom: 0, left: 0, width: "40%" },
  innerHighlight: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.6)",
  },
});
