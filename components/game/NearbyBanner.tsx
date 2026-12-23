// How the phones around the table are connected, shown over the game.
import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RText } from "@/components/royal";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/nearby/session";
import { palette, radius, space } from "@/theme/tokens";

export function NearbyBanner({ roomId }: { roomId: string }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const s = useSession();
  if (!s || s.gameId !== roomId || !s.playing) return null;
  const others = s.members.filter((m) => m.id !== s.me);
  const text =
    s.role === "host"
      ? // One friend dropping shows on their seat. All of them at once is usually this phone's network.
        others.length > 0 && others.every((m) => !m.online)
        ? t("Nobody is connected. Check your hotspot or Wi-Fi.", "কেউ যুক্ত নেই। তোমার হটস্পট বা ওয়াইফাই দেখো।")
        : null
      : s.status !== "online"
      ? t(`Lost ${s.hostName}'s phone. Reconnecting…`, `${s.hostName}-এর ফোনের সংযোগ কেটে গেছে। আবার যুক্ত হচ্ছে…`)
      : s.paused
        ? t(`Paused: ${s.hostName} is away for a moment.`, `খেলা থেমে আছে: ${s.hostName} একটু বাইরে।`)
        : null;
  if (!text) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + space.sm }]}>
      <View style={styles.pill} accessibilityLiveRegion="polite">
        <ActivityIndicator size="small" color={palette.gold300} />
        <RText variant="bodySmall" color={palette.gold200}>{text}</RText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: space.lg, right: space.lg, alignItems: "center", zIndex: 50 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: palette.gold500,
    backgroundColor: palette.night,
  },
});
