// On the results screen: how this game moved your Crown Rating ("1000 → 1032, +32").
// The rating is worked out just after the game ends, so it may take a moment to appear.
// Shows nothing for unrated games (practice, bots only, ended early).
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import Animated, { FadeIn } from "react-native-reanimated";
import { RText } from "@/components/royal";
import { TierBadge } from "@/components/TierBadge";
import { useT } from "@/lib/i18n";
import { loadGameChanges, signed, type GameChange } from "@/lib/ratings";
import { colors, palette, space } from "@/theme/tokens";

const TRIES = 4;
const WAIT_MS = 1500;

export function RatingChangeLine({ roomId, myId }: { roomId: string; myId: string | undefined }) {
  const t = useT();
  const [change, setChange] = useState<GameChange | null>(null);

  useEffect(() => {
    if (!roomId || !myId) return;
    let stop = false;
    (async () => {
      for (let i = 0; i < TRIES && !stop; i++) {
        const all = await loadGameChanges(roomId).catch(() => ({}) as Record<string, GameChange>);
        const mine = all[myId];
        if (mine) {
          if (!stop) setChange(mine);
          return;
        }
        await new Promise((r) => setTimeout(r, WAIT_MS));
      }
    })();
    return () => {
      stop = true;
    };
  }, [roomId, myId]);

  if (!change) return null;
  const up = change.delta >= 0;
  return (
    <Animated.View entering={FadeIn.duration(400)}>
      <Pressable
        onPress={() => router.push("/(home)/rankings" as never)}
        accessibilityRole="button"
        accessibilityLabel={t(
          `Crown Rating ${change.after}, ${signed(change.delta)}. Open rankings`,
          `ক্রাউন রেটিং ${change.after}, ${signed(change.delta)}। র‍্যাঙ্কিং দেখো`,
        )}
        style={styles.row}
      >
        <RText variant="bodySmall" color={palette.textMuted}>
          {t("Crown Rating", "ক্রাউন রেটিং")}
        </RText>
        <RText variant="label" color={palette.textSoft}>
          {change.before} → {change.after}
        </RText>
        <View style={[styles.delta, { borderColor: (up ? colors.success : colors.danger) + "66" }]}>
          <RText variant="label" style={{ fontSize: 12 }} color={up ? colors.success : colors.danger}>
            {signed(change.delta)}
          </RText>
        </View>
        <TierBadge tier={change.tier} size="sm" />
      </Pressable>
      {change.provisional && (
        <RText variant="bodySmall" align="center" color={palette.textFaint} style={{ fontSize: 11 }}>
          {t("Provisional: moves faster for your first five games", "অস্থায়ী: প্রথম পাঁচ খেলায় দ্রুত ওঠানামা করবে")}
        </RText>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: space.sm, paddingVertical: 4 },
  delta: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
});
