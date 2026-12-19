import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Caps,
  GlassPanel,
  GoldText,
  Medallion,
  Rise,
  RoyalBackground,
  RoyalButton,
  RText,
  ScreenHeader,
} from "@/components/royal";
import { apiFetch, ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { ROAST_ACTIONS } from "@/lib/roast";
import type { PlayerStats } from "@/lib/brainSkills";
import { BrainSkills } from "@/components/game/BrainSkills";
import { TierBadge } from "@/components/TierBadge";
import { loadMyRating, type MyRating } from "@/lib/ratings";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, palette, radius, space } from "@/theme/tokens";

const num = (n: number | null | undefined, suffix = "") => (n == null ? "—" : `${n.toLocaleString()}${suffix}`);

export default function StatsScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [rating, setRating] = useState<MyRating | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setStats(await apiFetch<PlayerStats>("/profiles/stats"));
      loadMyRating().then(setRating).catch(() => {});
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not load your stats", "তোমার পরিসংখ্যান আনা গেল না"));
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const roastTotal = stats ? Object.values(stats.roastTaken).reduce((a, b) => a + b, 0) : 0;

  return (
    <RoyalBackground>
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <ScreenHeader title={t("Your stats", "তোমার পরিসংখ্যান")} onBack={() => router.back()} />
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.gold300} />}
          showsVerticalScrollIndicator={false}
        >
          {!stats && !error && <ActivityIndicator color={palette.gold300} size="large" style={{ marginTop: space.xxl }} />}
          {error && (
            <Rise style={styles.empty}>
              <Medallion size={78} icon="cloud-offline-outline" spin={false} />
              <RText color={colors.danger} align="center">
                {error}
              </RText>
              <RoyalButton label={t("Try again", "আবার চেষ্টা করো")} variant="glass" onPress={load} />
            </Rise>
          )}

          {rating && (
            <Rise>
              <Pressable onPress={() => router.push("/(home)/rankings" as never)} accessibilityRole="button" accessibilityLabel={t("Open rankings", "র‍্যাঙ্কিং দেখো")}>
                <GlassPanel radius={radius.lg} style={styles.crown}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Caps color={palette.gold300}>{t("Crown Rating", "ক্রাউন রেটিং")}</Caps>
                    <TierBadge tier={rating.tier} rating={rating.rating} />
                  </View>
                  <RText variant="bodySmall" color={palette.textSoft}>
                    {t("Rankings", "র‍্যাঙ্কিং")}
                  </RText>
                  <Ionicons name="chevron-forward" size={16} color={palette.gold300} />
                </GlassPanel>
              </Pressable>
            </Rise>
          )}

          {stats && stats.games === 0 && (
            <Rise style={styles.empty}>
              <Medallion size={78} icon="stats-chart-outline" />
              <RText variant="heading">{t("No games yet", "এখনো কোনো খেলা নেই")}</RText>
              <RText color={palette.textMuted} align="center">
                {stats.practiceGames
                  ? t(
                      `You've played ${stats.practiceGames} practice game${stats.practiceGames === 1 ? "" : "s"}. Stats start with your first game against friends.`,
                      `তুমি ${stats.practiceGames}টি অনুশীলন খেলা খেলেছ। বন্ধুদের সাথে প্রথম খেলা থেকে পরিসংখ্যান শুরু হবে।`,
                    )
                  : t("Play a game with friends and your stats show up here.", "বন্ধুদের সাথে একটা খেলা খেলো, পরিসংখ্যান এখানে দেখাবে।")}
              </RText>
            </Rise>
          )}

          {stats && stats.games > 0 && (
            <>
              <Rise delay={40}>
                <GlassPanel radius={radius.xl} style={styles.hero}>
                  <Caps color={palette.gold300}>{t("Win rate", "জয়ের হার")}</Caps>
                  <GoldText variant="hero">{num(stats.winPercent, "%")}</GoldText>
                  <RText color={palette.textSoft} align="center">
                    {t(
                      `${stats.wins} win${stats.wins === 1 ? "" : "s"} in ${stats.games} game${stats.games === 1 ? "" : "s"}`,
                      `${stats.games}টি খেলায় ${stats.wins}টি জয়`,
                    )}
                  </RText>
                </GlassPanel>
              </Rise>

              <Rise delay={70} style={{ gap: space.sm }}>
                <Caps>{t("Brain skills", "বুদ্ধির দক্ষতা")}</Caps>
                <BrainSkills stats={stats} />
              </Rise>

              <Section title={t("Results", "ফলাফল")} delay={100}>
                <Grid>
                  <Tile label={t("Podiums", "সেরা তিনে")} value={num(stats.podiums)} />
                  <Tile label={t("Best score", "সেরা স্কোর")} value={num(stats.bestScore)} gold />
                  <Tile label={t("Average score", "গড় স্কোর")} value={num(stats.averageScore)} />
                  <Tile label={t("Average finish", "গড় অবস্থান")} value={stats.averageFinish == null ? "—" : `#${stats.averageFinish}`} />
                  <Tile label={t("Last places", "সবার শেষে")} value={num(stats.lastPlaces)} ruby />
                  <Tile label={t("Practice games", "অনুশীলন")} value={num(stats.practiceGames)} />
                </Grid>
              </Section>

              <Section title={t("Bidding", "ডাক")} delay={160}>
                <Grid>
                  <Tile label={t("Bids made", "ডাক মিলেছে")} value={num(stats.bidPercent, "%")} gold sub={`${stats.bidsMade}/${stats.rounds}`} />
                  <Tile label={t("Best streak", "সেরা ধারা")} value={num(stats.bestBidStreak)} sub={t("rounds in a row", "টানা রাউন্ড")} />
                  <Tile label={t("Current streak", "চলতি ধারা")} value={num(stats.currentBidStreak)} sub={stats.currentBidStreak >= 3 ? "🔥" : undefined} />
                  <Tile label={t("Biggest bid made", "সবচেয়ে বড় ডাক")} value={num(stats.biggestBidMade)} />
                  <Tile label={t("Zero bids made", "শূন্য ডাক মিলেছে")} value={num(stats.zeroBidsMade)} />
                </Grid>
              </Section>

              {(stats.duelsWon + stats.duelsLost > 0 || stats.chickens > 0) && (
                <Section title={t("Challenges ⚔️", "চ্যালেঞ্জ ⚔️")} delay={220}>
                  <Grid>
                    <Tile label={t("Duels won", "লড়াই জিতেছ")} value={num(stats.duelsWon)} gold />
                    <Tile label={t("Duels lost", "লড়াই হেরেছ")} value={num(stats.duelsLost)} ruby />
                    <Tile label={t("Duel points", "লড়াইয়ের পয়েন্ট")} value={`${stats.duelPoints > 0 ? "+" : ""}${stats.duelPoints.toLocaleString()}`} />
                    <Tile label={t("🐔 Murgi", "🐔 মুরগি")} value={num(stats.chickens)} sub={t("challenges declined", "চ্যালেঞ্জ এড়িয়েছ")} />
                  </Grid>
                </Section>
              )}

              {roastTotal > 0 && (
                <Section title={t("Roasts you took 🩴", "যত রোস্ট খেয়েছ 🩴")} delay={280}>
                  <GlassPanel radius={radius.lg} style={styles.roastRow}>
                    {ROAST_ACTIONS.filter((a) => stats.roastTaken[a.type]).map((a) => (
                      <View key={a.type} style={styles.roastItem}>
                        <RText style={{ fontSize: 26 }}>{a.emoji}</RText>
                        <RText style={styles.roastCount}>{stats.roastTaken[a.type]}</RText>
                        <Caps style={{ fontSize: 8 }}>{t(a.label, a.bn)}</Caps>
                      </View>
                    ))}
                  </GlassPanel>
                </Section>
              )}

              {stats.rival && (
                <Section title={t("Your rival", "তোমার প্রতিদ্বন্দ্বী")} delay={340}>
                  <GlassPanel radius={radius.lg} style={styles.rival}>
                    <View style={{ flex: 1 }}>
                      <RText variant="heading">{stats.rival.name}</RText>
                      <RText variant="bodySmall" color={palette.textMuted}>
                        {t(`${stats.rival.games} games together`, `একসাথে ${stats.rival.games}টি খেলা`)}
                      </RText>
                    </View>
                    <View style={styles.versus}>
                      <RText style={styles.vsNum} color={palette.gold200}>
                        {stats.rival.yourWins}
                      </RText>
                      <Caps>{t("vs", "বনাম")}</Caps>
                      <RText style={styles.vsNum} color={palette.rubySoft}>
                        {stats.rival.theirWins}
                      </RText>
                    </View>
                  </GlassPanel>
                  <RText variant="bodySmall" color={palette.textFaint} align="center">
                    {t("Who finished ahead, game by game", "প্রতি খেলায় কে এগিয়ে শেষ করেছে")}
                  </RText>
                </Section>
              )}
            </>
          )}
        </ScrollView>
      </View>
    </RoyalBackground>
  );
}

function Section({ title, delay, children }: { title: string; delay: number; children: React.ReactNode }) {
  return (
    <Rise delay={delay} style={{ gap: space.sm }}>
      <Caps>{title}</Caps>
      {children}
    </Rise>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

function Tile({ label, value, sub, gold, ruby }: { label: string; value: string; sub?: string; gold?: boolean; ruby?: boolean }) {
  return (
    <GlassPanel radius={radius.lg} style={styles.tile}>
      <RText style={styles.tileValue} color={gold ? palette.gold200 : ruby ? palette.rubySoft : colors.text} numberOfLines={1}>
        {value}
      </RText>
      <Caps numberOfLines={2}>{label}</Caps>
      {sub ? (
        <RText variant="bodySmall" color={palette.textFaint} style={{ fontSize: 11 }} numberOfLines={1}>
          {sub}
        </RText>
      ) : null}
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  crown: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md },
  content: { padding: space.lg, gap: space.lg },
  empty: { alignItems: "center", gap: space.md, marginTop: space.xxl, paddingHorizontal: space.lg },
  hero: { alignItems: "center", padding: space.xl, gap: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  tile: { width: "48.5%", flexGrow: 1, padding: space.md, gap: 2 },
  tileValue: { fontFamily: fonts.displayBold, fontSize: 26, lineHeight: 30 },
  roastRow: { flexDirection: "row", justifyContent: "space-around", padding: space.md },
  roastItem: { alignItems: "center", gap: 2 },
  roastCount: { fontFamily: fonts.displayBold, fontSize: 20, color: palette.gold100 },
  rival: { flexDirection: "row", alignItems: "center", padding: space.md, gap: space.md },
  versus: { flexDirection: "row", alignItems: "center", gap: 8 },
  vsNum: { fontFamily: fonts.displayBold, fontSize: 28, lineHeight: 32 },
});
