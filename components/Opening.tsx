// The opening animation. It starts from the same chip the phone's own opening
// screen shows: the chip spins like a coin, the cards fan out from behind it,
// the ribbon unrolls, a shine passes over, and it opens into the app.
//
// One clock (milliseconds) drives everything, so any moment can be drawn on its own.
// The sound is one recording made to the same clock: when a time changes here, change
// it in scripts/build-opening-sound.js too.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Image, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Defs, G, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { LOGO } from "@/components/royal";
import { reduceMotionPref, soundEffectsPref } from "@/lib/prefs";
import { fadeOutSound, playSound, preloadSounds, soundReady } from "@/lib/sound";
import { palette } from "@/theme/tokens";

const LAYERS = {
  left: require("@/assets/images/logo-left.webp"),
  right: require("@/assets/images/logo-right.webp"),
  middle: require("@/assets/images/logo-middle.webp"),
  chip: require("@/assets/images/logo-chip.webp"),
  ribbon: require("@/assets/images/logo-ribbon.webp"),
  full: require("@/assets/images/logo-full.webp"),
};
const PICTURES = Object.keys(LAYERS).length;

/** Width of the chip on the phone's own opening screen (see expo-splash-screen in app.json). */
const SPLASH_CHIP = 165 * (892 / 960);
export const OPENING_MS = 2500;
const EXIT_AT = 2120;
const CALM_MS = 1100; // reduced motion: the logo simply fades in and out

/** How far through start…end the clock is, 0 to 1. */
function part(ms: number, start: number, end: number) {
  "worklet";
  return Math.min(1, Math.max(0, (ms - start) / (end - start)));
}
function easeOut(p: number) {
  "worklet";
  return 1 - Math.pow(1 - p, 3);
}
/** Goes a little past the end and settles back. */
function settle(p: number) {
  "worklet";
  return 1 + 2.3 * Math.pow(p - 1, 3) + 1.3 * Math.pow(p - 1, 2);
}

export function OpeningScene({
  ms,
  calm = false,
  width,
  height,
  onPicture,
}: {
  ms: SharedValue<number>;
  calm?: boolean;
  width: number;
  height: number;
  onPicture?: () => void;
}) {
  const W = Math.min(width * 0.88, height * 0.55, 420);
  const H = W * LOGO.ratio;
  const canvas = { width: W, height: H };
  const start = SPLASH_CHIP / (LOGO.chipWidth * W); // chip as big as on the phone's own screen
  const drop = (LOGO.chipY - 0.5) * H; // from the middle of the screen to its place in the logo
  const chipOrigin = ["50%", `${LOGO.chipY * 100}%`, 0] as [string, string, number];

  const screen = useAnimatedStyle(() => ({
    opacity: calm ? 1 - part(ms.value, CALM_MS - 250, CALM_MS) : 1 - part(ms.value, EXIT_AT + 80, OPENING_MS),
  }));
  const glow = useAnimatedStyle(() => ({ opacity: calm ? 0.6 : part(ms.value, 60, 750) }));
  const rays = useAnimatedStyle(() => ({
    opacity: calm ? 0 : part(ms.value, 550, 1200) * 0.9,
    transform: [{ rotate: `${ms.value * 0.012}deg` }, { scale: 0.7 + 0.3 * easeOut(part(ms.value, 550, 1400)) }],
  }));
  const whole = useAnimatedStyle(() => {
    if (calm) return { opacity: part(ms.value, 0, 250), transform: [{ translateY: 0 }, { scale: 1 }] };
    const move = easeOut(part(ms.value, 450, 1050));
    const out = part(ms.value, EXIT_AT, OPENING_MS);
    return {
      opacity: 1 - out,
      transform: [{ translateY: -drop * (1 - move) }, { scale: 1 + 0.22 * out * out }],
    };
  });
  const chip = useAnimatedStyle(() => {
    if (calm) return { transform: [{ perspective: 900 }, { rotateY: "0deg" }, { scale: 1 }] };
    const grow = easeOut(part(ms.value, 100, 750));
    return {
      transform: [
        { perspective: 900 },
        { rotateY: `${360 * easeOut(part(ms.value, 80, 760))}deg` },
        { scale: start + (1 - start) * grow },
      ],
    };
  });
  // The cards never overshoot: past their place, the edges cut for the chip would show.
  const middle = useAnimatedStyle(() => {
    const p = calm ? 1 : part(ms.value, 560, 1020);
    return { opacity: p > 0 ? 1 : 0, transform: [{ scale: 0.35 + 0.65 * easeOut(p) }] };
  });
  const left = useAnimatedStyle(() => {
    const p = calm ? 1 : part(ms.value, 780, 1260);
    return { opacity: p > 0 ? 1 : 0, transform: [{ rotate: `${15 * (1 - easeOut(p))}deg` }, { scale: 0.9 + 0.1 * easeOut(p) }] };
  });
  const right = useAnimatedStyle(() => {
    const p = calm ? 1 : part(ms.value, 780, 1260);
    return { opacity: p > 0 ? 1 : 0, transform: [{ rotate: `${-15 * (1 - easeOut(p))}deg` }, { scale: 0.9 + 0.1 * easeOut(p) }] };
  });
  const ribbon = useAnimatedStyle(() => {
    const p = calm ? 1 : part(ms.value, 1080, 1480);
    return { opacity: part(p, 0, 0.25), transform: [{ scaleX: 0.15 + 0.85 * settle(p) }, { scaleY: 0.7 + 0.3 * easeOut(p) }] };
  });

  const picture = (source: number) => <Image source={source} style={canvas} fadeDuration={0} onLoad={onPicture} onError={onPicture} />;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, screen]}>
      <Animated.View style={[StyleSheet.absoluteFill, glow]}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="openGlow" cx="50%" cy="50%" rx="85%" ry="60%">
              <Stop offset="0" stopColor="#7A1A2C" />
              <Stop offset="0.5" stopColor="#3E0917" />
              <Stop offset="1" stopColor={palette.night} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#openGlow)" />
        </Svg>
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Animated.View style={rays}>
          <Rays size={W * 1.9} />
        </Animated.View>
      </View>
      {!calm && SPARKS.map((s, i) => <Spark key={i} ms={ms} width={width} height={height} {...s} />)}
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Animated.View style={[canvas, whole]}>
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: chipOrigin }, left]}>{picture(LAYERS.left)}</Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: chipOrigin }, right]}>{picture(LAYERS.right)}</Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: chipOrigin }, middle]}>{picture(LAYERS.middle)}</Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: chipOrigin }, chip]}>{picture(LAYERS.chip)}</Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: ["50%", "85%", 0] }, ribbon]}>{picture(LAYERS.ribbon)}</Animated.View>
          {/* Always mounted, so its picture is ready before the clock starts. */}
          <Shine ms={ms} W={W} H={H} band={W * 0.2} strength={calm ? 0 : 0.28} onPicture={onPicture} />
          <Shine ms={ms} W={W} H={H} band={W * 0.07} strength={calm ? 0 : 0.4} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

/**
 * A slanted band of light that only touches the logo: a white copy of the logo,
 * seen through a narrow window that slides across while the copy stays put.
 */
function Shine({ ms, W, H, band, strength, onPicture }: { ms: SharedValue<number>; W: number; H: number; band: number; strength: number; onPicture?: () => void }) {
  const tall = H * 1.7;
  const SLANT = 22;
  const at = (now: number) => {
    "worklet";
    return (part(now, 1430, 2050) * 2 - 1) * W * 0.85;
  };
  const window = useAnimatedStyle(() => {
    const p = part(ms.value, 1430, 2050);
    return { opacity: p > 0 && p < 1 ? strength : 0, transform: [{ translateX: at(ms.value) }, { rotate: `${SLANT}deg` }] };
  });
  const still = useAnimatedStyle(() => ({ transform: [{ rotate: `${-SLANT}deg` }, { translateX: -at(ms.value) }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", overflow: "hidden", left: (W - band) / 2, top: (H - tall) / 2, width: band, height: tall }, window]}>
      <Animated.View style={[{ position: "absolute", left: (band - W) / 2, top: (tall - H) / 2, width: W, height: H }, still]}>
        <Image source={LAYERS.full} style={{ width: W, height: H, tintColor: palette.goldShine }} fadeDuration={0} onLoad={onPicture} onError={onPicture} />
      </Animated.View>
    </Animated.View>
  );
}

const Rays = React.memo(function Rays({ size }: { size: number }) {
  const n = 14;
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const half = i % 2 ? 0.05 : 0.09;
    d += `M100 100L${100 + 100 * Math.cos(a - half)} ${100 + 100 * Math.sin(a - half)}L${100 + 100 * Math.cos(a + half)} ${100 + 100 * Math.sin(a + half)}Z`;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Defs>
        <RadialGradient id="openRay" gradientUnits="userSpaceOnUse" cx="100" cy="100" r="100">
          <Stop offset="0" stopColor={palette.gold300} stopOpacity="0.4" />
          <Stop offset="0.55" stopColor={palette.gold400} stopOpacity="0.16" />
          <Stop offset="1" stopColor={palette.gold400} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <G>
        <Path d={d} fill="url(#openRay)" />
      </G>
    </Svg>
  );
});

// Where each gold spark starts (share of the screen), its size and its delay.
const SPARKS = [
  { x: 0.12, y: 0.42, size: 4, wait: 0 },
  { x: 0.24, y: 0.27, size: 3, wait: 260 },
  { x: 0.36, y: 0.74, size: 3, wait: 120 },
  { x: 0.5, y: 0.22, size: 5, wait: 340 },
  { x: 0.63, y: 0.76, size: 4, wait: 60 },
  { x: 0.74, y: 0.28, size: 3, wait: 200 },
  { x: 0.88, y: 0.39, size: 5, wait: 100 },
  { x: 0.9, y: 0.66, size: 3, wait: 300 },
  { x: 0.09, y: 0.67, size: 5, wait: 180 },
];

function Spark({ ms, width, height, x, y, size, wait }: { ms: SharedValue<number>; width: number; height: number; x: number; y: number; size: number; wait: number }) {
  const style = useAnimatedStyle(() => {
    const p = part(ms.value, 700 + wait, 2100 + wait);
    return { opacity: Math.sin(p * Math.PI) * 0.9, transform: [{ translateY: -46 * p }, { scale: 0.5 + p * 0.6 }] };
  });
  return <Animated.View style={[styles.spark, { left: x * width, top: y * height, width: size, height: size, borderRadius: size }, style]} />;
}

/**
 * Covers the app once per fresh start. `onReady` runs when the first frame is on
 * screen, which is the moment to take the phone's own opening screen away.
 */
export function Opening({ onReady }: { onReady: () => void }) {
  const { width, height } = useWindowDimensions();
  const ms = useSharedValue(0);
  const [calm, setCalm] = useState(reduceMotionPref.get());
  const [done, setDone] = useState(false);
  const loaded = useRef(0);
  const started = useRef(false);
  const calmRef = useRef(calm);

  const settings = useRef<Promise<unknown> | null>(null);

  useEffect(() => {
    // The saved switches and the sound, but never waiting long for either.
    preloadSounds(["opening"]);
    settings.current = Promise.race([
      Promise.all([reduceMotionPref.ready, soundEffectsPref.ready, soundReady("opening", 500)]),
      new Promise((r) => setTimeout(r, 700)),
    ]);
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (!on || started.current) return;
        calmRef.current = true;
        setCalm(true);
      })
      .catch(() => {});
  }, []);

  const start = useCallback(() => {
    if (started.current) return;
    started.current = true;
    if (reduceMotionPref.get()) {
      calmRef.current = true;
      setCalm(true);
    }
    onReady();
    const length = calmRef.current ? CALM_MS : OPENING_MS;
    if (!calmRef.current) playSound("opening", { volume: 0.85 });
    ms.value = withTiming(length, { duration: length, easing: Easing.linear }, () => runOnJS(setDone)(true));
    // Whatever happens to the animation, never keep someone out of the app.
    setTimeout(() => setDone(true), length + 600);
  }, [ms, onReady]);

  const onPicture = useCallback(() => {
    if (++loaded.current < PICTURES) return;
    Promise.resolve(settings.current).finally(() => requestAnimationFrame(start));
  }, [start]);

  useEffect(() => {
    const t = setTimeout(start, 1200); // a picture didn't load: go on without it
    return () => clearTimeout(t);
  }, [start]);

  const skip = () => {
    if (!started.current) return;
    fadeOutSound("opening");
    setDone(true);
  };

  if (done) return null;
  return (
    <Pressable style={StyleSheet.absoluteFill} onPress={skip} accessibilityLabel="Trick Master">
      <OpeningScene ms={ms} calm={calm} width={width} height={height} onPicture={onPicture} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: palette.night, overflow: "hidden" },
  center: { alignItems: "center", justifyContent: "center" },
  spark: { position: "absolute", backgroundColor: palette.gold100, shadowColor: palette.gold300, shadowOpacity: 0.9, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
});
