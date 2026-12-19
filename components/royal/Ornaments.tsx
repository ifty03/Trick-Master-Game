import React, { useEffect } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { colors, fonts, motion, palette, radius as R } from "@/theme/tokens";
import { RText } from "./Text";
import { useReducedMotion } from "./useReducedMotion";

const APath = Animated.createAnimatedComponent(Path);
const ACircle = Animated.createAnimatedComponent(Circle);

/** Ogee (Mughal) arch outline path for a box of w × h. */
export function archPath(w: number, h: number, inset = 0, rise = 0.6) {
  const l = inset;
  const r = w - inset;
  const mid = w / 2;
  const top = inset + 2;
  const shoulder = h * (1 - rise) * 0.4 + top + 30;
  return `M${l} ${h} L${l} ${shoulder} C${l} ${shoulder - 26} ${mid - w * 0.2} ${top + 22} ${mid} ${top} C${mid + w * 0.2} ${top + 22} ${r} ${shoulder - 26} ${r} ${shoulder} L${r} ${h}`;
}

/** Gold double arch that draws itself in (splash, sign-in, hero cards). */
export function ArchOutline({
  width,
  height,
  draw = true,
  duration = 1600,
  style,
}: {
  width: number;
  height: number;
  draw?: boolean;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const len = (width + height) * 2.2;
  const p = useSharedValue(draw && !reduced ? 0 : 1);

  useEffect(() => {
    if (!draw || reduced) return;
    p.value = withTiming(1, { duration, easing: Easing.bezier(0.65, 0, 0.35, 1) });
  }, [draw, reduced, duration, p]);

  const outer = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - p.value) }));
  const inner = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - Math.max(0, p.value * 1.15 - 0.15)) }));

  return (
    <Svg width={width} height={height} style={style}>
      <Defs>
        <SvgGradient id="archGold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={palette.gold100} />
          <Stop offset="0.5" stopColor={palette.gold500} />
          <Stop offset="1" stopColor={palette.gold700} />
        </SvgGradient>
      </Defs>
      <APath
        d={archPath(width, height, 1)}
        fill="none"
        stroke="url(#archGold)"
        strokeWidth={1.4}
        strokeDasharray={len}
        animatedProps={outer}
      />
      <APath
        d={archPath(width, height, width * 0.07)}
        fill="none"
        stroke="url(#archGold)"
        strokeWidth={0.7}
        strokeOpacity={0.6}
        strokeDasharray={len}
        animatedProps={inner}
      />
    </Svg>
  );
}

/**
 * Countdown ring drawn around an avatar. `progress` goes 1 → 0 over
 * `durationMs`; restart by changing `startedAt`.
 */
export function CountdownRing({
  size,
  durationMs,
  remainingMs,
  color = palette.gold300,
  stroke = 2.4,
  style,
}: {
  size: number;
  durationMs: number;
  remainingMs: number;
  color?: string;
  stroke?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(Math.max(0, Math.min(1, remainingMs / Math.max(1, durationMs))));

  useEffect(() => {
    const start = Math.max(0, Math.min(1, remainingMs / Math.max(1, durationMs)));
    p.value = start;
    p.value = withTiming(0, { duration: Math.max(0, remainingMs), easing: Easing.linear });
  }, [durationMs, remainingMs, p]);

  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));

  return (
    <Svg width={size} height={size} style={[{ transform: [{ rotate: "-90deg" }] }, style]}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} fill="none" />
      <ACircle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={c}
        animatedProps={props}
      />
    </Svg>
  );
}

/** Red wax seal: a sealed (hidden) bid. Pops in when it appears. */
export function WaxSeal({ size = 24, animate = true }: { size?: number; animate?: boolean }) {
  const s = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (animate) s.value = withSpring(1, motion.springBouncy);
  }, [animate, s]);
  const st = useAnimatedStyle(() => ({
    opacity: Math.min(1, s.value * 1.5),
    transform: [{ scale: 2.4 - 1.4 * s.value }, { rotate: `${(1 - s.value) * -40}deg` }],
  }));
  return (
    <Animated.View style={[{ width: size, height: size }, st]}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Defs>
          <SvgGradient id="wax" x1="0.3" y1="0.2" x2="0.8" y2="1">
            <Stop offset="0" stopColor="#C23A5A" />
            <Stop offset="1" stopColor="#6B0F25" />
          </SvgGradient>
        </Defs>
        <Path
          d="M12 1.5 C14 1.5 15 2.6 16.6 2.9 C18.6 3.3 20.6 4.8 21.2 7 C21.7 8.8 22.6 10 22.5 12 C22.4 14 21.4 15.2 20.9 17 C20.2 19.2 18.3 20.7 16.2 21.3 C14.7 21.8 13.6 22.5 12 22.5 C10.2 22.5 9.2 21.5 7.6 21.1 C5.5 20.5 3.7 18.9 3 16.8 C2.5 15.2 1.5 14 1.5 12 C1.5 10.1 2.6 8.9 3.1 7.1 C3.7 5 5.5 3.4 7.6 2.9 C9.2 2.5 10.3 1.5 12 1.5 Z"
          fill="url(#wax)"
        />
        <Circle cx="12" cy="12" r="6.5" fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="1" />
        <Path d="M12 7.5 L13.2 10.8 L16.5 12 L13.2 13.2 L12 16.5 L10.8 13.2 L7.5 12 L10.8 10.8 Z" fill={palette.gold300} />
      </Svg>
    </Animated.View>
  );
}

/** MADE / MISSED style stamp that slams in. */
export function Stamp({
  label,
  tone = "gold",
  delay = 0,
  size = "md",
}: {
  label: string;
  tone?: "gold" | "ruby";
  delay?: number;
  size?: "sm" | "md";
}) {
  const reduced = useReducedMotion();
  const s = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    const t = setTimeout(() => (s.value = withSpring(1, { damping: 18, stiffness: 240 })), delay);
    return () => clearTimeout(t);
  }, [delay, reduced, s]);
  const st = useAnimatedStyle(() => ({
    opacity: Math.min(1, s.value * 2),
    transform: [{ scale: 2.4 - 1.4 * s.value }, { rotate: `${-14 + 8 * s.value}deg` }],
  }));
  const c = tone === "gold" ? palette.gold300 : palette.rubyText;
  return (
    <Animated.View style={[styles.stamp, { borderColor: c, paddingHorizontal: size === "sm" ? 6 : 12 }, st]}>
      <RText style={[styles.stampText, { fontSize: size === "sm" ? 8 : 12 }]} color={c}>
        {label}
      </RText>
    </Animated.View>
  );
}

/** Gold pill toggle with a springy knob. */
export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const x = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    x.value = withSpring(value ? 1 : 0, motion.springBouncy);
  }, [value, x]);
  const knob = useAnimatedStyle(() => ({
    transform: [{ translateX: 2 + x.value * 16 }],
    backgroundColor: x.value > 0.5 ? colors.textOnGold : palette.textMuted,
  }));
  const track = useAnimatedStyle(() => ({
    backgroundColor: x.value > 0.5 ? palette.gold400 : "rgba(255,255,255,0.1)",
  }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onChange(!value);
      }}
      hitSlop={8}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]} />
      </Animated.View>
    </Pressable>
  );
}

/** Small rounded info chip: "80 / 100", "waiting", "bid 150". */
export function Chip({
  children,
  tone = "default",
  style,
}: {
  children: React.ReactNode;
  tone?: "default" | "ruby" | "gold";
  style?: StyleProp<ViewStyle>;
}) {
  const border =
    tone === "ruby" ? "rgba(255,107,134,0.4)" : tone === "gold" ? colors.hairlineStrong : "rgba(227,195,132,0.15)";
  return <View style={[styles.chip, { borderColor: border }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  stamp: { borderWidth: 1.5, borderRadius: 6, paddingVertical: 3, alignSelf: "flex-start" },
  stampText: { fontFamily: fonts.bodyHeavy, letterSpacing: 2 },
  track: { width: 38, height: 22, borderRadius: R.pill, justifyContent: "center" },
  knob: { width: 18, height: 18, borderRadius: 9 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: R.pill,
    backgroundColor: "rgba(0,0,0,0.35)",
    borderWidth: 1,
    alignSelf: "center",
  },
});
