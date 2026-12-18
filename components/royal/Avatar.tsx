import React, { useEffect } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { colors, fonts, gradients, palette } from "@/theme/tokens";
import { RText } from "./Text";
import { useReducedMotion } from "./useReducedMotion";
import type { PlayerStatus } from "@/types/game";

export interface AvatarProps {
  name: string;
  uri?: string | null;
  size?: number;
  /** Ring colour: gold by default, ruby for the roast victim / challenge target. */
  tone?: "gold" | "ruby";
  /** Pulsing halo when it's this player's turn. */
  active?: boolean;
  status?: PlayerStatus;
  dealer?: boolean;
  style?: StyleProp<ViewStyle>;
}

const BADGE: Partial<Record<PlayerStatus, string>> = { away: "OFFLINE", autopilot: "AUTO", left: "LEFT" };

/** Round portrait with a metallic ring, optional turn halo and status badge. */
export function Avatar({ name, uri, size = 44, tone = "gold", active, status, dealer, style }: AvatarProps) {
  const reduced = useReducedMotion();
  const halo = useSharedValue(0);
  const ring = Math.max(1.5, size * 0.035);
  const dim = status === "away" || status === "autopilot" || status === "left";

  useEffect(() => {
    if (active && !reduced) {
      halo.value = 0;
      halo.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false);
    } else {
      halo.value = 0;
    }
  }, [active, reduced, halo]);

  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - halo.value),
    transform: [{ scale: 1 + halo.value * 0.32 }],
  }));

  const ringGrad = tone === "ruby" ? gradients.rubyRing : gradients.gold;

  return (
    <View style={[{ width: size, height: size }, style]}>
      {active && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: size / 2, borderWidth: 2, borderColor: tone === "ruby" ? palette.rubySoft : palette.gold300 },
            haloStyle,
          ]}
        />
      )}
      <LinearGradient
        colors={[...ringGrad.colors]}
        locations={ringGrad.locations ? [...ringGrad.locations] : undefined}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.ring, { borderRadius: size / 2, padding: ring, opacity: dim ? 0.55 : 1 }]}
      >
        <LinearGradient
          colors={[...gradients.avatarFill.colors]}
          start={{ x: 0.3, y: 0.2 }}
          end={{ x: 0.8, y: 1 }}
          style={[styles.inner, { borderRadius: size / 2 }]}
        >
          {uri ? (
            <Image source={{ uri }} style={{ width: "100%", height: "100%", borderRadius: size / 2 }} />
          ) : (
            <RText
              style={{ fontFamily: fonts.displayBold, fontSize: size * 0.46, lineHeight: size * 0.6 }}
              color={palette.gold100}
            >
              {name.trim().charAt(0).toUpperCase() || "?"}
            </RText>
          )}
        </LinearGradient>
      </LinearGradient>

      {dealer && (
        <View style={[styles.dealer, { right: -2, bottom: -2 }]}>
          <RText style={styles.dealerText} color={colors.textOnGold}>
            D
          </RText>
        </View>
      )}

      {status && BADGE[status] && (
        <View style={styles.badgeRow} pointerEvents="none">
        <View style={[styles.badge, status === "away" && { borderColor: palette.rubyText }]}>
          <RText style={styles.badgeText} color={status === "away" ? palette.rubyText : palette.gold300}>
            {BADGE[status]}
          </RText>
        </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { flex: 1 },
  inner: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  dealer: {
    position: "absolute",
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: palette.gold300,
    borderWidth: 2,
    borderColor: palette.night,
    alignItems: "center",
    justifyContent: "center",
  },
  dealerText: { fontFamily: fonts.bodyHeavy, fontSize: 8, lineHeight: 10 },
  // Centred over the top of the ring so it never overflows narrow seats.
  badgeRow: { position: "absolute", top: -6, left: -20, right: -20, alignItems: "center" },
  badge: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 6,
    backgroundColor: palette.night,
    borderWidth: 1,
    borderColor: "rgba(227,195,132,0.5)",
  },
  badgeText: { fontFamily: fonts.bodyHeavy, fontSize: 7, letterSpacing: 0.6, lineHeight: 9 },
});
