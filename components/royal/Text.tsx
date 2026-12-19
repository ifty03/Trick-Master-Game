import React, { useEffect } from "react";
import { Platform, StyleSheet, Text, type TextProps, type TextStyle, View } from "react-native";
import MaskedView from "@react-native-masked-view/masked-view";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { colors, fonts, gradients, type as T } from "@/theme/tokens";
import { useReducedMotion } from "./useReducedMotion";

type Variant = keyof typeof T;

export interface RTextProps extends TextProps {
  variant?: Variant;
  color?: string;
  align?: TextStyle["textAlign"];
}

/** Text in one of the design-system styles. */
export function RText({ variant = "body", color, align, style, ...rest }: RTextProps) {
  const base = T[variant] as TextStyle;
  const defaultColor = variant === "caps" ? colors.textMuted : colors.text;
  // Lining figures: the display serif's old-style digits make "10" read like "IO".
  return (
    <Text
      // Follow the phone's text size, but not so far that the game table breaks.
      maxFontSizeMultiplier={1.35}
      {...rest}
      style={[base, styles.lining, { color: color ?? defaultColor, textAlign: align }, style, hasBangla(rest.children) && banglaStyle(StyleSheet.flatten([base, style]))]}
    />
  );
}

const BANGLA = /[\u0980-\u09FF]/;
function hasBangla(children: React.ReactNode): boolean {
  if (typeof children === "string") return BANGLA.test(children);
  if (Array.isArray(children)) return children.some((c) => typeof c === "string" && BANGLA.test(c));
  return false;
}

/**
 * Bengali text: the Latin fonts have no Bengali glyphs, and Bengali vowel signs
 * reach above and below the line. Use the Bengali font, no letter-spacing or
 * uppercasing, and enough line height that nothing is clipped.
 */
function banglaStyle(base: TextStyle): TextStyle {
  const size = (base.fontSize ?? 15) + (base.textTransform === "uppercase" ? 2 : 0);
  return {
    fontFamily: fonts.bangla,
    fontSize: size,
    letterSpacing: 0,
    textTransform: "none",
    lineHeight: Math.max(base.lineHeight ?? 0, Math.round(size * 1.55)),
    fontWeight: "normal",
  };
}

/** Small letter-spaced uppercase label. */
export function Caps(props: Omit<RTextProps, "variant">) {
  return <RText variant="caps" {...props} />;
}

export interface GoldTextProps extends RTextProps {
  /** Slow light sweep across the text. */
  sheen?: boolean;
}

/**
 * Metallic gold text. A gold gradient is masked by the text shape; with `sheen`
 * a brighter band sweeps across it every few seconds.
 */
export function GoldText(props: GoldTextProps) {
  // Masking isn't supported on web: use CSS background-clip there instead.
  if (Platform.OS === "web") return <GoldTextWeb {...props} />;
  return <GoldTextNative {...props} />;
}

function GoldTextWeb({ sheen: _sheen, variant = "title", style, ...rest }: GoldTextProps) {
  const webGold = {
    backgroundImage: `linear-gradient(115deg, ${gradients.goldText.colors.join(", ")})`,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    color: "transparent",
  } as unknown as TextStyle;
  return <RText variant={variant} {...rest} style={[style, webGold]} />;
}

function GoldTextNative({ sheen = true, variant = "title", style, children, ...rest }: GoldTextProps) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);

  useEffect(() => {
    if (!sheen || reduced) return;
    x.value = withRepeat(
      withDelay(800, withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.cubic) })),
      -1,
      false
    );
  }, [sheen, reduced, x]);

  const bandStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -1.5 * 200 + x.value * 3 * 200 }],
  }));

  const text = (
    <RText variant={variant} style={[style, styles.transparent]} {...rest}>
      {children}
    </RText>
  );

  return (
    <MaskedView maskElement={<RText variant={variant} style={style} {...rest}>{children}</RText>}>
      <View>
        <LinearGradient
          colors={[...gradients.goldText.colors]}
          locations={[...gradients.goldText.locations!]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {sheen && !reduced && (
          <Animated.View style={[StyleSheet.absoluteFill, bandStyle]} pointerEvents="none">
            <LinearGradient
              colors={["transparent", "rgba(255,243,214,0.85)", "transparent"]}
              start={{ x: 0, y: 0.3 }}
              end={{ x: 1, y: 0.7 }}
              style={styles.band}
            />
          </Animated.View>
        )}
        {text}
      </View>
    </MaskedView>
  );
}

const styles = StyleSheet.create({
  lining: { fontVariant: ["lining-nums"] },
  transparent: { opacity: 0 },
  band: { position: "absolute", top: 0, bottom: 0, width: 140 },
});
