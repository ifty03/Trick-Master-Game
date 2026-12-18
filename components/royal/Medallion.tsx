import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "@/theme/tokens";
import { useReducedMotion } from "./useReducedMotion";

/** 8-point star path centred in a size × size box. */
function starPath(size: number) {
  const c = size / 2;
  const outer = size / 2 - 1;
  const inner = outer * 0.72;
  let d = "";
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / 8) * i - Math.PI / 2;
    d += `${i === 0 ? "M" : "L"}${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)} `;
  }
  return d + "Z";
}

/**
 * Mughal 8-point star medallion that turns slowly. Holds an icon or a short
 * glyph in the middle (logo mark, empty states, verification screens).
 */
export function Medallion({
  size = 96,
  icon,
  glyph,
  spin = true,
}: {
  size?: number;
  icon?: keyof typeof Ionicons.glyphMap;
  glyph?: React.ReactNode;
  spin?: boolean;
}) {
  const reduced = useReducedMotion();
  const rot = useSharedValue(0);
  useEffect(() => {
    if (!spin || reduced) return;
    rot.value = withRepeat(withTiming(360, { duration: 60000, easing: Easing.linear }), -1, false);
  }, [spin, reduced, rot]);
  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={[StyleSheet.absoluteFill, spinStyle]}>
        <Svg width={size} height={size}>
          <Defs>
            <SvgGradient id="medGold" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={palette.gold100} />
              <Stop offset="0.45" stopColor={palette.gold400} />
              <Stop offset="1" stopColor={palette.gold700} />
            </SvgGradient>
            <SvgGradient id="medFill" x1="0.3" y1="0.2" x2="0.8" y2="1">
              <Stop offset="0" stopColor={palette.wine400} />
              <Stop offset="1" stopColor={palette.wine900} />
            </SvgGradient>
          </Defs>
          <Path d={starPath(size)} fill="url(#medFill)" stroke="url(#medGold)" strokeWidth={1.4} />
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={size * 0.3} fill="none" stroke={palette.gold400} strokeWidth={0.8} strokeOpacity={0.7} />
      </Svg>
      {glyph ?? (icon && <Ionicons name={icon} size={size * 0.3} color={palette.gold200} />)}
    </View>
  );
}
