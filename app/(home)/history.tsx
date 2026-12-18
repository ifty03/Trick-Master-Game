import type { DuelResult } from "@/types/game";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useUser } from "@clerk/expo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { apiFetch, ApiError } from "@/lib/api";
import {
  Avatar,
  Caps,
  Chip,
  Divider,
  GlassPanel,
  Medallion,
  Rise,
  RoyalBackground,
  RoyalButton,
  RText,
  ScreenHeader,
  Sheet,
  Stamp,
  useReducedMotion,
} from "@/components/royal";
import { colors, fonts, motion, palette, radius, space } from "@/theme/tokens";
import { tNow, useT } from "@/lib/i18n";

interface PlayerStanding {
  clerk_user_id: string;
  username: string;
  final_score: number;
  rank: number;
}

interface PlayerRoundResult {
  clerk_user_id: string;
  username: string;
  bid: number;
  collected: number;
  points_earned: number;
  duels?: DuelResult[];
}

interface RoundLog {
  round_number: number;
  player_results: PlayerRoundResult[];
}

interface ActiveGame {
  room: { id: string; name: string; current_round: number; total_rounds: number };
  player: { clerk_user_id: string; seat_order: number };
}

interface GameHistoryEntry {
  id: string;
  room_id: string;
  room_name: string;
  creator_id: string;
  cards_per_player: number;
  total_rounds: number;
  completed_at: string;
  players: PlayerStanding[];
  rounds: RoundLog[];
}


export default function HistoryScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useUser();

  const [historyList, setHistoryList] = useState<GameHistoryEntry[]>([]);
  const [activeGames, setActiveGames] = useState<ActiveGame[]>([]);
  const [activeLoading, setActiveLoading] = useState(true);
  const [activeError, setActiveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Detail Modal States
  const [selectedGame, setSelectedGame] = useState<GameHistoryEntry | null>(null);
  const [selectedRoundTab, setSelectedRoundTab] = useState<number>(1);

  const myUserId = user?.id ?? "";

  const fetchActiveGames = useCallback(async () => {
    setActiveLoading(true);
    setActiveError(null);
    try {
      const data = await apiFetch<ActiveGame[]>("/rooms?active=true");
      // Only accept correctly-shaped entries ({ room: {...} }) to guard against
      // the server returning bare Room objects (old build / route not matched).
      const valid = Array.isArray(data)
        ? data.filter((d) => d && (d as any).room && (d as any).room.id)
        : [];
      setActiveGames(valid);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : tNow("Could not reach the server", "সার্ভারে পৌঁছানো গেল না");
      console.error("[ActiveGames] fetch failed:", msg, e);
      setActiveError(msg);
      setActiveGames([]);
    } finally {
      setActiveLoading(false);
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    try {
      const data = await apiFetch<GameHistoryEntry[]>("/history");
      setHistoryList(data);
      setError(null);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : String(e);
      console.error("fetchHistory error:", msg);
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
    fetchActiveGames();
  }, [fetchHistory, fetchActiveGames]);

  // Refetch active games every time this screen comes into focus
  useFocusEffect(
    useCallback(() => {
      fetchActiveGames();
    }, [fetchActiveGames])
  );

  const handleOpenDetails = (game: GameHistoryEntry) => {
    setSelectedGame(game);
    setSelectedRoundTab(1);
  };

  const getMyStanding = (game: GameHistoryEntry): PlayerStanding | undefined => {
    return game.players.find((p) => p.clerk_user_id === myUserId);
  };


  const sortedGames = useMemo(
    () => [...historyList].sort((a, b) => +new Date(b.completed_at) - +new Date(a.completed_at)),
    [historyList]
  );

  const stats = useMemo(() => {
    const mine = sortedGames.map((g) => getMyStanding(g)).filter(Boolean) as PlayerStanding[];
    return {
      played: mine.length,
      wins: mine.filter((s) => s.rank === 1).length,
      best: mine.length ? Math.max(...mine.map((s) => s.final_score)) : 0,
      recent: sortedGames
        .slice(0, 10)
        .reverse()
        .map((g) => ({ id: g.id, score: getMyStanding(g)?.final_score ?? 0, won: getMyStanding(g)?.rank === 1 })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedGames, myUserId]);

  const renderGameCard = ({ item, index }: { item: GameHistoryEntry; index: number }) => {
    const me = getMyStanding(item);
    const rank = me?.rank ?? 0;
    return (
      <Rise index={Math.min(index, 8)} delay={220}>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            handleOpenDetails(item);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${item.room_name}, finished ${rank ? ordinal(rank) : ""}`}
          style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.98 : 1 }] }]}
        >
          <GlassPanel radius={radius.xl} borderColor={rank === 1 ? colors.hairlineStrong : undefined} style={styles.card}>
            <RankMark rank={rank} />
            <View style={{ flex: 1, gap: 3 }}>
              <RText variant="heading" style={{ fontSize: 19 }} numberOfLines={1}>
                {item.room_name}
              </RText>
              <RText variant="bodySmall" color={palette.textMuted}>
                {formatDate(item.completed_at)} ·{" "}
                {t(
                  `${item.players.length} players · ${item.total_rounds} ${item.total_rounds === 1 ? "round" : "rounds"}`,
                  `${item.players.length} জন · ${item.total_rounds} রাউন্ড`,
                )}
              </RText>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <RText variant="number" color={(me?.final_score ?? 0) < 0 ? colors.danger : palette.gold200}>
                {(me?.final_score ?? 0).toLocaleString()}
              </RText>
              <Caps style={{ fontSize: 8 }}>{t("points", "পয়েন্ট")}</Caps>
            </View>
          </GlassPanel>
        </Pressable>
      </Rise>
    );
  };

  const selectedRoundResults =
    selectedGame?.rounds.find((r) => r.round_number === selectedRoundTab)?.player_results ?? [];

  const header = (
    <View style={{ gap: space.xl, marginBottom: space.md }}>
      {stats.played > 0 && (
        <Rise delay={60}>
          <GlassPanel radius={24} style={styles.statsCard}>
            <View style={styles.statsRow}>
              <Stat label={t("Played", "খেলেছ")} value={stats.played} />
              <View style={styles.statDivider} />
              <Stat label={t("Wins", "জয়")} value={stats.wins} gold />
              <View style={styles.statDivider} />
              <Stat label={t("Best", "সেরা")} value={stats.best} />
            </View>
            {stats.recent.length > 1 && (
              <>
                <Caps style={{ marginTop: space.lg, marginBottom: space.sm }}>
                  {t(`Your last ${stats.recent.length} games`, `তোমার শেষ ${stats.recent.length}টি খেলা`)}
                </Caps>
                <ScoreBars data={stats.recent} />
              </>
            )}
          </GlassPanel>
        </Rise>
      )}

      {(activeLoading || activeError || activeGames.length > 0) && (
        <Rise delay={120} style={{ gap: space.sm }}>
          <Caps color={palette.rubySoft}>{t("In progress", "চলছে")}</Caps>
          {activeLoading ? (
            <View style={styles.inlineRow}>
              <ActivityIndicator size="small" color={palette.gold300} />
              <RText variant="bodySmall" color={palette.textMuted}>
                {t("Checking for unfinished games…", "অসমাপ্ত খেলা খুঁজছি…")}
              </RText>
            </View>
          ) : activeError ? (
            <View style={styles.inlineRow}>
              <RText variant="bodySmall" color={colors.danger} style={{ flex: 1 }}>
                {t("Couldn't check:", "দেখা গেল না:")} {activeError}
              </RText>
              <Pressable onPress={fetchActiveGames} hitSlop={8}>
                <RText variant="label" color={palette.gold300}>
                  {t("Retry", "আবার")}
                </RText>
              </Pressable>
            </View>
          ) : (
            activeGames.map((ag) => (
              <Pressable
                key={ag.room.id}
                onPress={() => router.push(`/(home)/game/${ag.room.id}` as any)}
                style={({ pressed }) => [styles.active, pressed && { transform: [{ scale: 0.98 }] }]}
              >
                <View style={{ flex: 1 }}>
                  <RText variant="label">{ag.room.name}</RText>
                  <RText variant="bodySmall" color={palette.textMuted}>
                    {t(`Round ${ag.room.current_round} of ${ag.room.total_rounds}`, `রাউন্ড ${ag.room.current_round} / ${ag.room.total_rounds}`)}
                  </RText>
                </View>
                <View style={styles.rejoin}>
                  <RText variant="button" color={palette.rubyMist} style={{ fontSize: 11 }}>
                    {t("Rejoin", "ফিরে যাও")}
                  </RText>
                  <Ionicons name="arrow-forward" size={13} color={palette.rubyMist} />
                </View>
              </Pressable>
            ))
          )}
        </Rise>
      )}

      {sortedGames.length > 0 && <Divider label={t("Past games", "আগের খেলা")} />}
    </View>
  );

  return (
    <RoyalBackground>
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <ScreenHeader title={t("Match history", "খেলার ইতিহাস")} onBack={() => router.back()} />
        <FlatList
          data={sortedGames}
          keyExtractor={(item) => item.id}
          renderItem={renderGameCard}
          ListHeaderComponent={header}
          ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 32 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchHistory();
                fetchActiveGames();
              }}
              tintColor={palette.gold300}
              colors={[palette.gold400]}
              progressBackgroundColor={palette.wine800}
            />
          }
          ListEmptyComponent={
            loading ? (
              <View style={styles.empty}>
                <ActivityIndicator color={palette.gold300} size="large" />
              </View>
            ) : error ? (
              <Rise style={styles.empty}>
                <Medallion size={78} icon="cloud-offline-outline" spin={false} />
                <RText variant="heading">{t("Couldn't load your games", "তোমার খেলাগুলো আনা গেল না")}</RText>
                <RText variant="bodySmall" color={colors.danger} align="center">
                  {error}
                </RText>
              </Rise>
            ) : (
              <Rise style={styles.empty}>
                <Medallion size={78} icon="hourglass-outline" />
                <RText variant="heading">{t("No games yet", "এখনো কোনো খেলা নেই")}</RText>
                <RText variant="bodySmall" color={palette.textMuted} align="center">
                  {t("Finished games and their round-by-round scores will show up here.", "শেষ হওয়া খেলা আর প্রতি রাউন্ডের স্কোর এখানে দেখাবে।")}
                </RText>
              </Rise>
            )
          }
        />
      </View>

      <Sheet
        visible={!!selectedGame}
        onClose={() => setSelectedGame(null)}
        eyebrow={selectedGame ? formatDate(selectedGame.completed_at) : undefined}
        title={selectedGame?.room_name}
        footer={<RoyalButton label={t("Close", "বন্ধ")} variant="ghost" onPress={() => setSelectedGame(null)} style={{ flex: 1 }} />}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: space.lg }}>
          <View style={{ gap: space.sm }}>
            <Caps>{t("Final standings", "চূড়ান্ত অবস্থান")}</Caps>
            {selectedGame?.players
              .slice()
              .sort((a, b) => a.rank - b.rank)
              .map((p) => {
                const isMe = p.clerk_user_id === myUserId;
                return (
                  <View key={p.clerk_user_id} style={[styles.standing, isMe && styles.standingMe]}>
                    <RankMark rank={p.rank} small />
                    <Avatar name={p.username} size={30} />
                    <RText variant="label" style={{ flex: 1 }} numberOfLines={1} color={isMe ? palette.gold200 : colors.text}>
                      {p.username}
                      {isMe ? " (you)" : ""}
                    </RText>
                    <RText variant="number" style={{ fontSize: 17 }} color={p.final_score < 0 ? colors.danger : palette.gold200}>
                      {p.final_score.toLocaleString()}
                    </RText>
                  </View>
                );
              })}
          </View>

          {!!selectedGame?.rounds.length && (
            <View style={{ gap: space.sm }}>
              <Caps>{t("Rounds", "রাউন্ড")}</Caps>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                {selectedGame.rounds.map((r) => {
                  const on = selectedRoundTab === r.round_number;
                  return (
                    <Pressable
                      key={r.round_number}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setSelectedRoundTab(r.round_number);
                      }}
                      style={[styles.tab, on && styles.tabOn]}
                    >
                      <RText variant="label" color={on ? colors.textOnGold : palette.textSoft}>
                        {r.round_number}
                      </RText>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.table}>
                <View style={styles.tableHead}>
                  <Caps style={{ flex: 2 }}>{t("Player", "খেলোয়াড়")}</Caps>
                  <Caps style={styles.cell}>{t("Bid", "ডাক")}</Caps>
                  <Caps style={styles.cell}>{t("Took", "পেল")}</Caps>
                  <Caps style={styles.cellWide}>{t("Points", "পয়েন্ট")}</Caps>
                </View>
                {selectedRoundResults.map((pr) => {
                  const isMe = pr.clerk_user_id === myUserId;
                  const made = pr.collected >= pr.bid;
                  return (
                    <View key={pr.clerk_user_id} style={[styles.tableRow, isMe && styles.standingMe]}>
                      <View style={{ flex: 2 }}>
                        <RText variant="label" numberOfLines={1} color={isMe ? palette.gold200 : colors.text}>
                          {pr.username}
                        </RText>
                        {(pr.duels ?? []).map((d) => (
                          <RText key={d.opponentId + d.role} variant="bodySmall" numberOfLines={1} style={{ fontSize: 11 }} color={d.won ? palette.gold300 : palette.rubyText}>
                            ⚔️ {d.won ? t(`won vs ${d.opponentName}`, `${d.opponentName}-এর বিরুদ্ধে জয়`) : t(`lost vs ${d.opponentName}`, `${d.opponentName}-এর কাছে হার`)}
                          </RText>
                        ))}
                      </View>
                      <RText variant="body" style={styles.cell} color={palette.textSoft}>
                        {pr.bid}
                      </RText>
                      <RText variant="body" style={styles.cell} color={palette.textSoft}>
                        {pr.collected}
                      </RText>
                      <View style={styles.cellWide}>
                        {pr.points_earned !== 0 || made ? (
                          <RText variant="number" style={{ fontSize: 16 }} color={pr.points_earned < 0 ? palette.rubyText : palette.gold200}>
                            {pr.points_earned < 0 ? "−" : "+"}
                            {Math.abs(pr.points_earned)}
                          </RText>
                        ) : (
                          <Stamp label="MISSED" tone="ruby" size="sm" />
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>
      </Sheet>
    </RoyalBackground>
  );
}

function Stat({ label, value, gold }: { label: string; value: number; gold?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 2 }}>
      <RText style={styles.statValue} color={gold ? palette.gold200 : colors.text}>
        {value.toLocaleString()}
      </RText>
      <Caps>{label}</Caps>
    </View>
  );
}

/** Bar chart of recent final scores; wins are gold, others wine. */
function ScoreBars({ data }: { data: { id: string; score: number; won: boolean }[] }) {
  const max = Math.max(1, ...data.map((d) => Math.abs(d.score)));
  return (
    <View style={styles.bars}>
      {data.map((d, i) => (
        <Bar key={d.id} ratio={Math.max(0.06, Math.abs(d.score) / max)} won={d.won} negative={d.score < 0} index={i} />
      ))}
    </View>
  );
}

function Bar({ ratio, won, negative, index }: { ratio: number; won: boolean; negative: boolean; index: number }) {
  const reduced = useReducedMotion();
  const h = useSharedValue(reduced ? ratio : 0);
  useEffect(() => {
    if (reduced) return;
    h.value = withDelay(300 + index * 50, withTiming(ratio, { duration: motion.slow, easing: Easing.bezier(...motion.easeOut) }));
  }, [ratio, index, reduced, h]);
  const st = useAnimatedStyle(() => ({ height: `${h.value * 100}%` }));
  return (
    <View style={styles.barSlot}>
      <Animated.View style={[styles.bar, st]}>
        <LinearGradient
          colors={won ? [palette.gold200, palette.gold600] : negative ? [palette.rubySoft, palette.ruby] : [palette.wine400, palette.wine600]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

function RankMark({ rank, small }: { rank: number; small?: boolean }) {
  const size = small ? 26 : 40;
  const tint =
    rank === 1 ? palette.gold300 : rank === 2 ? palette.silver : rank === 3 ? palette.bronze : palette.textFaint;
  return (
    <View style={[styles.rankMark, { width: size, height: size, borderColor: tint }]}>
      <RText style={{ fontFamily: fonts.displayBold, fontSize: small ? 13 : 18, lineHeight: small ? 16 : 22 }} color={tint}>
        {rank || "–"}
      </RText>
    </View>
  );
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr);
  if (isNaN(+d)) return dateStr;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.xl, paddingTop: space.md },
  statsCard: { padding: space.xl },
  statsRow: { flexDirection: "row", alignItems: "center" },
  statValue: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 34 },
  statDivider: { width: 1, height: 34, backgroundColor: colors.hairline },
  bars: { flexDirection: "row", alignItems: "flex-end", height: 64, gap: 6 },
  barSlot: { flex: 1, height: "100%", justifyContent: "flex-end" },
  bar: { borderTopLeftRadius: 4, borderTopRightRadius: 4, overflow: "hidden" },
  inlineRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  active: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: "rgba(142,27,54,0.28)",
    borderWidth: 1,
    borderColor: "rgba(255,107,134,0.35)",
  },
  rejoin: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: palette.ruby,
  },
  card: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg },
  rankMark: {
    borderRadius: 999,
    borderWidth: 1.2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: 60, paddingHorizontal: space.xl },
  standing: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
  },
  standingMe: { backgroundColor: "rgba(227,195,132,0.08)" },
  tab: {
    minWidth: 40,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  tabOn: { backgroundColor: palette.gold300, borderColor: palette.gold300 },
  table: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: "hidden",
    marginTop: space.xs,
  },
  tableHead: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
    minHeight: 44,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  cell: { flex: 1, textAlign: "center" },
  cellWide: { flex: 1.4, alignItems: "flex-end" },
});
