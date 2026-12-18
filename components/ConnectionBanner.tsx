import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RText } from "@/components/royal";
import { useT } from "@/lib/i18n";
import { getSocket } from "@/lib/socket";
import { palette, radius, shadow, space } from "@/theme/tokens";

/** Wait this long before showing the banner, so a quick blip doesn't flash it. */
const GRACE_MS = 2500;

/**
 * A small "Reconnecting…" pill at the top of the screen while the live
 * connection to the table is down. The autopilot covers your turns meanwhile.
 */
export function ConnectionBanner() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [down, setDown] = useState(false);

  useEffect(() => {
    const s = getSocket();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onDown = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setDown(true), GRACE_MS);
    };
    const onUp = () => {
      clearTimeout(timer);
      setDown(false);
    };
    s.on("disconnect", onDown);
    s.on("connect_error", onDown);
    s.on("connect", onUp);
    if (!s.connected) onDown();
    return () => {
      clearTimeout(timer);
      s.off("disconnect", onDown);
      s.off("connect_error", onDown);
      s.off("connect", onUp);
    };
  }, []);

  if (!down) return null;
  return (
    <Animated.View
      entering={FadeInUp.duration(220)}
      exiting={FadeOutUp.duration(200)}
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.pill, { top: insets.top + space.xs }]}
    >
      <ActivityIndicator size="small" color={palette.gold300} />
      <RText variant="bodySmall" color={palette.gold100}>
        {t("Reconnecting… the autopilot covers your turn", "আবার সংযোগ হচ্ছে… ততক্ষণ অটোপাইলট খেলছে")}
      </RText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: "rgba(20, 8, 14, 0.92)",
    borderWidth: 1,
    borderColor: palette.gold600,
    zIndex: 60,
    ...shadow.soft,
  },
});
