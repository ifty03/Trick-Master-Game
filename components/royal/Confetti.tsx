import React, { useEffect, useMemo, useRef } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { palette } from "@/theme/tokens";
import { useReducedMotion } from "./useReducedMotion";

const COLORS = [palette.gold100, palette.gold200, palette.gold300, palette.gold400, palette.rubySoft, "#F6EBD9"];

interface Piece {
  x: number;
  delay: number;
  duration: number;
  sway: number;
  spin: number;
  w: number;
  h: number;
  color: string;
  round: boolean;
}

/**
 * Gold and ruby confetti falling over the whole screen, once. Draws nothing
 * when the player asked for reduced motion.
 */
export function Confetti({ count = 64, onDone }: { count?: number; onDone?: () => void }) {
  const reduced = useReducedMotion();
  // Kept in a ref so a parent re-render doesn't restart the timer.
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  const { width, height } = useWindowDimensions();
  const pieces = useMemo<Piece[]>(
    () =>
      Array.from({ length: count }, (_, i) => {
        const round = i % 5 === 0;
        return {
          x: Math.random() * width,
          delay: Math.random() * 700,
          duration: 2600 + Math.random() * 1800,
          sway: (Math.random() - 0.5) * 120,
          spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720),
          w: round ? 7 : 5 + Math.random() * 4,
          h: round ? 7 : 10 + Math.random() * 6,
          color: COLORS[i % COLORS.length],
          round,
        };
      }),
    [count, width],
  );

  useEffect(() => {
    if (reduced) {
      done.current?.();
      return;
    }
    const longest = Math.max(...pieces.map((p) => p.delay + p.duration));
    const timer = setTimeout(() => done.current?.(), longest + 100);
    return () => clearTimeout(timer);
  }, [reduced, pieces]);

  if (reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Bit key={i} piece={p} fall={height + 40} />
      ))}
    </View>
  );
}

function Bit({ piece, fall }: { piece: Piece; fall: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(piece.delay, withTiming(1, { duration: piece.duration, easing: Easing.in(Easing.quad) }));
  }, [piece, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.85 ? 1 : (1 - t.value) / 0.15,
    transform: [
      { translateX: piece.x + Math.sin(t.value * Math.PI * 3) * piece.sway * 0.5 },
      { translateY: -30 + t.value * fall },
      { rotate: `${t.value * piece.spin}deg` },
      // the paper "flips" as it tumbles
      { scaleX: piece.round ? 1 : Math.cos(t.value * Math.PI * 6) },
    ],
  }));
  return (
    <Animated.View
      style={[
        { position: "absolute", left: 0, top: 0, width: piece.w, height: piece.h, backgroundColor: piece.color, borderRadius: piece.round ? piece.w / 2 : 1.5 },
        style,
      ]}
    />
  );
}
