// Crown Rating: your rating and tier, the road to the next tier, recent changes,
// and where you stand among your friends.
import React, { useCallback, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Avatar, Caps, GlassPanel, GoldText, Medallion, RoyalBackground, RoyalButton, RText, Rise, ScreenHeader } from "@/components/royal";
import { TierBadge } from "@/components/TierBadge";
import { ApiError } from "@/lib/api";
import { bnDigits, useLang, useT } from "@/lib/i18n";
import { loadFriendsBoard, loadMyRating, signed, tierInfo, tierName, TIERS, toNextTier, type BoardRow, type MyRating } from "@/lib/ratings";
import { colors, fonts, palette, radius, space } from "@/theme/tokens";

export default function RankingsScreen() {
  const t = useT();
  const [lang] = useLang();
  const num = (n: number | string) => (lang === "bn" ? bnDigits(n) : String(n));
  const insets = useSafeAreaInsets();
  const [me, setMe] = useState<MyRating | null>(null);
  const [board, setBoard] = useState<BoardRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [m, b] = await Promise.all([loadMyRating(), loadFriendsBoard()]);
      setMe(m);
      setBoard(b);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Couldn't load the rankings", "র‍্যাঙ্কিং আনা গেল না"));
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const next = me ? toNextTier(me.rating) : null;
  const friendsCount = (board?.length ?? 1) - 1;

  return (
    <RoyalBackground>
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <ScreenHeader eyebrow={t("Crown Rating", "ক্রাউন রেটিং")} title={t("Rankings", "র‍্যাঙ্কিং")} onBack={() => router.back()} />
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
              tintColor={palette.gold300}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {!me && !error && <ActivityIndicator color={palette.gold300} size="large" style={{ marginTop: space.xxl }} />}
          {error && !me && (
            <Rise style={styles.empty}>
              <Medallion size={78} icon="cloud-offline-outline" spin={false} />
              <RText color={colors.danger} align="center">
                {error}
              </RText>
              <RoyalButton label={t("Try again", "আবার চেষ্টা করো")} variant="glass" onPress={load} />
            </Rise>
          )}

          {me && (
            <Rise>
              <GlassPanel radius={radius.xl} style={styles.hero}>
                <View style={[styles.crest, { borderColor: tierInfo(me.tier).color }]}>
                  <Ionicons name={tierInfo(me.tier).icon} size={30} color={tierInfo(me.tier).color} />
                </View>
                <GoldText variant="hero" align="center" style={styles.big}>
                  {num(me.rating)}
                </GoldText>
                <TierBadge tier={me.tier} style={{ alignSelf: "center" }} />
                <RText variant="bodySmall" align="center" color={palette.textMuted}>
                  {me.provisional
                    ? me.games === 0
                      ? t("Finish a game with other players to get rated.", "অন্যদের সাথে একটা খেলা শেষ করলেই রেটিং পাবে।")
                      : t(
                          `Provisional: ${me.games_to_settle} more ${me.games_to_settle === 1 ? "game" : "games"} until it settles. It moves fast until then.`,
                          `অস্থায়ী: আর ${num(me.games_to_settle)}টি খেলার পর স্থির হবে। ততক্ষণ দ্রুত ওঠানামা করবে।`,
                        )
                    : me.place
                      ? t(`#${me.place} of ${me.players} rated players`, `${num(me.players)} জনের মধ্যে #${num(me.place)}`)
                      : ""}
                </RText>
                <View style={styles.statsRow}>
                  <Stat label={t("Games", "খেলা")} value={num(me.games)} />
                  <Stat label={t("Best", "সেরা")} value={num(me.peak)} />
                  <Stat
                    label={t("Last game", "শেষ খেলা")}
                    value={me.recent[0] ? (lang === "bn" ? bnDigits(signed(me.recent[0].delta)) : signed(me.recent[0].delta)) : "–"}
                    color={me.recent[0] ? (me.recent[0].delta >= 0 ? colors.success : colors.danger) : undefined}
                  />
                </View>
                {next && (
                  <View style={{ gap: 6, alignSelf: "stretch" }}>
                    <View style={styles.track}>
                      <View style={[styles.fill, { width: `${Math.round(next.progress * 100)}%`, backgroundColor: tierInfo(me.tier).color }]} />
                    </View>
                    <RText variant="bodySmall" align="center" color={palette.textSoft}>
                      {t(`${next.points} to ${tierName(next.tier, t)}`, `${tierName(next.tier, t)} হতে আর ${num(next.points)}`)}
                    </RText>
                  </View>
                )}
              </GlassPanel>
            </Rise>
          )}

          {me && me.recent.length > 1 && (
            <Rise delay={120} style={{ gap: space.sm }}>
              <Caps>{t("Recent games", "সাম্প্রতিক খেলা")}</Caps>
              <View style={styles.chips}>
                {[...me.recent].reverse().map((g) => (
                  <View key={g.game_id} style={[styles.chip, { borderColor: (g.delta >= 0 ? colors.success : colors.danger) + "55" }]}>
                    <RText variant="label" style={{ fontSize: 12 }} color={g.delta >= 0 ? colors.success : colors.danger}>
                      {lang === "bn" ? bnDigits(signed(g.delta)) : signed(g.delta)}
                    </RText>
                  </View>
                ))}
              </View>
            </Rise>
          )}

          {board && (
            <Rise delay={180} style={{ gap: space.sm }}>
              <Caps>{t("You and your friends", "তুমি ও তোমার বন্ধুরা")}</Caps>
              {friendsCount === 0 ? (
                <GlassPanel radius={radius.lg} style={styles.invite}>
                  <RText variant="bodySmall" color={palette.textMuted} style={{ flex: 1 }}>
                    {t("Add friends to see how you stack up.", "বন্ধু যোগ করো, দেখো কে কোথায়।")}
                  </RText>
                  <RoyalButton label={t("Add friends", "বন্ধু যোগ করো")} height={34} sheen={false} onPress={() => router.push("/(home)/friends?tab=add" as never)} />
                </GlassPanel>
              ) : (
                board.map((r, i) => (
                  <GlassPanel key={r.clerk_user_id} radius={radius.lg} borderColor={r.me ? palette.gold400 : undefined} style={styles.row}>
                    <RText variant="number" color={palette.textMuted} style={styles.place}>
                      {r.provisional ? "–" : num(i + 1)}
                    </RText>
                    <Avatar name={r.username} uri={r.avatar_url || null} size={38} />
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <RText variant="label" numberOfLines={1}>
                        {r.me ? t(`${r.username} (you)`, `${r.username} (তুমি)`) : r.username}
                      </RText>
                      <TierBadge tier={r.tier} size="sm" />
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <RText variant="number" color={palette.gold200}>
                        {num(r.rating)}
                      </RText>
                      {r.provisional && (
                        <RText variant="bodySmall" style={{ fontSize: 10 }} color={palette.textFaint}>
                          {t("provisional", "অস্থায়ী")}
                        </RText>
                      )}
                    </View>
                  </GlassPanel>
                ))
              )}
            </Rise>
          )}

          {me && (
            <Rise delay={240} style={{ gap: space.sm }}>
              <Caps>{t("The ranks", "পদমর্যাদা")}</Caps>
              <GlassPanel radius={radius.lg} style={{ padding: space.md, gap: 10 }}>
                {[...TIERS].reverse().map((x, i, all) => {
                  const upTo = i === 0 ? null : all[i - 1].from - 1;
                  const here = x.id === me.tier;
                  return (
                    <View key={x.id} style={styles.ladder}>
                      <Ionicons name={x.icon} size={16} color={x.color} />
                      <RText variant="label" style={{ flex: 1 }} color={here ? palette.gold200 : palette.textSoft}>
                        {tierName(x.id, t)}
                        {here ? t("  · you", "  · তুমি") : ""}
                      </RText>
                      <RText variant="bodySmall" color={palette.textMuted}>
                        {x.from === 0 ? t(`under ${num(1000)}`, `${num(1000)}-এর নিচে`) : upTo ? `${num(x.from)}–${num(upTo)}` : `${num(x.from)}+`}
                      </RText>
                    </View>
                  );
                })}
                <RText variant="bodySmall" color={palette.textFaint} style={{ marginTop: 4 }}>
                  {t(
                    "Everyone starts at 1000. Finishing above stronger players earns more. Practice and bot games don't count, and wins over the same people shrink after three games a day.",
                    "সবাই শুরু করে ১০০০ থেকে। শক্ত প্রতিপক্ষের ওপরে শেষ করলে বেশি পাবে। অনুশীলন আর বটের খেলা গোনা হয় না, আর একই জনের সাথে দিনে তিনটার বেশি খেলায় জেতার পয়েন্ট কমে যায়।",
                  )}
                </RText>
              </GlassPanel>
            </Rise>
          )}
        </ScrollView>
      </View>
    </RoyalBackground>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <RText variant="number" color={color ?? palette.gold200} style={{ fontSize: 20 }}>
        {value}
      </RText>
      <Caps style={{ fontSize: 9 }}>{label}</Caps>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.xl, gap: space.lg },
  empty: { alignItems: "center", gap: space.md, marginTop: space.xxl },
  hero: { alignItems: "center", gap: space.sm, padding: space.xl },
  crest: { width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.25)" },
  big: { fontSize: 56, lineHeight: 64 },
  statsRow: { flexDirection: "row", alignSelf: "stretch", justifyContent: "space-around", marginVertical: space.sm },
  stat: { alignItems: "center", gap: 2, minWidth: 70 },
  track: { height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" },
  fill: { height: 6, borderRadius: 3 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  invite: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
  place: { width: 24, textAlign: "center", fontFamily: fonts.bodyBold },
  ladder: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: 2 },
});
