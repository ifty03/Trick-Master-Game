// Opened from a friend link (trickmaster://friend/K7M2QX): shows who it is and
// lets you send them a friend request.
import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Avatar, GlassPanel, GoldText, Medallion, RoyalBackground, RoyalButton, RText, Rise } from "@/components/royal";
import { ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { playerByCode, prettyCode, sendFriendRequest, type FoundPlayer, type Relation } from "@/lib/friends";
import { colors, palette, radius, space } from "@/theme/tokens";

export default function FriendLinkScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { code } = useLocalSearchParams<{ code: string }>();
  const [player, setPlayer] = useState<FoundPlayer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;
    playerByCode(String(code))
      .then(setPlayer)
      .catch((e) => setError(e instanceof ApiError ? e.message : t("Couldn't open this link", "লিংকটা খোলা গেল না")));
  }, [code, t]);

  const send = async () => {
    if (!player) return;
    setSending(true);
    setSendError(null);
    try {
      const r = await sendFriendRequest({ code: String(code) });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setPlayer({ ...player, relation: (r.result === "friends" ? "friends" : "outgoing") as Relation });
    } catch (e) {
      setSendError(e instanceof ApiError ? e.message : t("Something went wrong. Try again.", "কিছু একটা ভুল হলো। আবার চেষ্টা করো।"));
    } finally {
      setSending(false);
    }
  };

  const goFriends = () => router.replace("/(home)/friends" as never);
  const goHome = () => (router.canGoBack() ? router.back() : router.replace("/(home)/lobby"));

  return (
    <RoyalBackground style={[styles.wrap, { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xl }]}>
      {!player && !error && <ActivityIndicator color={palette.gold300} size="large" style={{ marginTop: space.xxxl }} />}

      {error && (
        <Rise style={styles.center}>
          <Medallion size={78} icon="person-outline" spin={false} />
          <RText color={colors.danger} align="center">
            {error}
          </RText>
          <RoyalButton label={t("Back", "ফিরে যাও")} variant="glass" onPress={goHome} />
        </Rise>
      )}

      {player && (
        <Rise style={styles.center}>
          <GoldText variant="title" align="center">
            {t("Add a friend", "বন্ধু যোগ করো")}
          </GoldText>
          <GlassPanel radius={radius.xl} style={styles.card}>
            <Avatar name={player.username} uri={player.avatar_url || null} size={84} />
            <RText variant="heading" align="center" numberOfLines={1}>
              {player.username}
            </RText>
            <RText variant="bodySmall" color={palette.textMuted}>
              {prettyCode(String(code).toUpperCase())}
            </RText>
          </GlassPanel>

          {player.relation === "self" && (
            <RText align="center" color={palette.textMuted}>
              {t("This is your own friend code. Share it so friends can add you.", "এটা তোমার নিজের ফ্রেন্ড কোড। শেয়ার করো, বন্ধুরা তোমাকে যোগ করবে।")}
            </RText>
          )}
          {player.relation === "none" && (
            <RoyalButton
              label={t("Send friend request", "বন্ধুত্বের অনুরোধ পাঠাও")}
              onPress={send}
              loading={sending}
              icon={<Ionicons name="person-add" size={16} color={colors.textOnGold} />}
              style={styles.button}
            />
          )}
          {player.relation === "outgoing" && (
            <RText align="center" color={colors.success}>
              {t(`Request sent. You'll be friends once ${player.username} accepts.`, `অনুরোধ গেছে। ${player.username} গ্রহণ করলেই তোমরা বন্ধু।`)}
            </RText>
          )}
          {player.relation === "incoming" && (
            <RoyalButton label={t("They asked you. Accept", "সে অনুরোধ পাঠিয়েছে। গ্রহণ করো")} onPress={send} loading={sending} style={styles.button} />
          )}
          {player.relation === "friends" && (
            <RText align="center" color={colors.success}>
              {t(`You and ${player.username} are friends.`, `তুমি আর ${player.username} বন্ধু।`)}
            </RText>
          )}
          {sendError && (
            <RText variant="bodySmall" align="center" color={colors.danger}>
              {sendError}
            </RText>
          )}

          <View style={styles.links}>
            <RoyalButton label={t("My friends", "আমার বন্ধুরা")} variant="glass" onPress={goFriends} style={{ flex: 1 }} />
            <RoyalButton label={t("Home", "হোম")} variant="ghost" onPress={() => router.replace("/(home)/lobby")} style={{ flex: 1 }} />
          </View>
        </Rise>
      )}
    </RoyalBackground>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.xl },
  center: { alignItems: "center", gap: space.lg },
  card: { alignItems: "center", gap: space.sm, padding: space.xl, alignSelf: "stretch" },
  button: { alignSelf: "stretch" },
  links: { flexDirection: "row", gap: space.md, alignSelf: "stretch", marginTop: space.md },
});
