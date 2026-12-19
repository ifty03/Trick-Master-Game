// After a game: "Add as friends" for the people you just played with who aren't
// your friends yet. Hidden when there's no one to add.
import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Avatar, Caps, GlassPanel, RoyalButton, RText } from "@/components/royal";
import { ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { acceptRequest, loadFriends, relationsOf, sendFriendRequest, type Relation } from "@/lib/friends";
import { colors, palette, radius, space } from "@/theme/tokens";

export interface GamePlayer {
  id: string;
  name: string;
  avatar?: string | null;
}

export function AddFriendsCard({ players, myId }: { players: GamePlayer[]; myId: string | undefined }) {
  const t = useT();
  const people = players.filter((p) => p.id !== myId && !p.id.startsWith("bot:"));
  const key = people.map((p) => p.id).join(",");
  const [rel, setRel] = useState<Record<string, Relation> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!key) return;
    relationsOf(key.split(","))
      .then(setRel)
      .catch(() => setRel(null));
  }, [key]);

  if (!rel) return null;
  // Only people you weren't already connected with when the game ended.
  const shown = people.filter((p) => rel[p.id] && rel[p.id] !== "friends");
  if (!shown.length) return null;

  const add = async (p: GamePlayer) => {
    setBusy(p.id);
    setError(null);
    try {
      if (rel[p.id] === "incoming") {
        const req = (await loadFriends()).incoming.find((r) => r.player.clerk_user_id === p.id);
        if (req) await acceptRequest(req.id);
        setRel({ ...rel, [p.id]: "friends" });
      } else {
        const r = await sendFriendRequest({ user_id: p.id });
        setRel({ ...rel, [p.id]: r.result === "friends" ? "friends" : "outgoing" });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Something went wrong. Try again.", "কিছু একটা ভুল হলো। আবার চেষ্টা করো।"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: space.sm }}>
      <Caps color={palette.gold300} align="center">
        {t("Play again soon? Add them", "আবার খেলবে? বন্ধু করে নাও")}
      </Caps>
      <GlassPanel radius={radius.lg} style={styles.panel}>
        {shown.map((p) => {
          const r = rel[p.id];
          return (
            <View key={p.id} style={styles.row}>
              <Avatar name={p.name} uri={p.avatar || null} size={34} />
              <RText variant="label" numberOfLines={1} style={{ flex: 1 }}>
                {p.name}
              </RText>
              {r === "none" && (
                <RoyalButton
                  label={t("Add", "যোগ করো")}
                  height={32}
                  sheen={false}
                  loading={busy === p.id}
                  disabled={!!busy && busy !== p.id}
                  onPress={() => add(p)}
                  icon={<Ionicons name="person-add" size={12} color={colors.textOnGold} />}
                />
              )}
              {r === "incoming" && (
                <RoyalButton label={t("Accept", "গ্রহণ")} height={32} sheen={false} loading={busy === p.id} onPress={() => add(p)} />
              )}
              {r === "outgoing" && (
                <RText variant="bodySmall" color={palette.textMuted}>
                  {t("Request sent", "অনুরোধ গেছে")}
                </RText>
              )}
              {r === "friends" && (
                <RText variant="bodySmall" color={colors.success}>
                  {t("Friends ✓", "বন্ধু ✓")}
                </RText>
              )}
            </View>
          );
        })}
        {error && (
          <RText variant="bodySmall" color={colors.danger} align="center">
            {error}
          </RText>
        )}
      </GlassPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: space.md, gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 36 },
});
