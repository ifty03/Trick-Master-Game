// Crown Rating: your rating and tier, the road to the next tier, recent changes,
// and where you stand among your friends.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Avatar, Caps, GlassPanel, GoldText, Medallion, RoyalBackground, RoyalButton, RText, Rise, ScreenHeader } from "@/components/royal";
import { TierBadge } from "@/components/TierBadge";
import { ApiError } from "@/lib/api";
import { bnDigits, useLang, useT } from "@/lib/i18n";
import {
  categoriesFor,
  categoryHint,
  categoryLabel,
  loadBoard,
  loadMyRating,
  signed,
  tierInfo,
  tierName,
  TIERS,
  toNextTier,
  type Board,
  type BoardEntry,
  type Category,
  type MyRating,
  type Scope,
} from "@/lib/ratings";
import type { T } from "@/lib/i18n";
import { colors, fonts, palette, radius, space } from "@/theme/tokens";

export default function RankingsScreen() {
  const t = useT();
  const [lang] = useLang();
  const num = (n: number | string) => (lang === "bn" ? bnDigits(n) : String(n));
  const insets = useSafeAreaInsets();
  const [me, setMe] = useState<MyRating | null>(null);
  const [scope, setScope] = useState<Scope>("friends");
  const [category, setCategory] = useState<Category>("crown");
  const [board, setBoard] = useState<Board | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      setMe(await loadMyRating());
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

  // The board for the chosen tab and category (kept on screen while the next one loads).
  const latest = useRef(0);
  const loadTheBoard = useCallback(async () => {
    const ask = ++latest.current;
    setBoardLoading(true);
    try {
      const b = await loadBoard(scope, category);
      if (ask === latest.current) setBoard(b);
    } catch {
      if (ask === latest.current) setBoard(null);
    } finally {
      if (ask === latest.current) setBoardLoading(false);
    }
  }, [scope, category]);
  useEffect(() => {
    loadTheBoard();
  }, [loadTheBoard]);

  const pickScope = (s: Scope) => {
    setScope(s);
    if (!categoriesFor(s).includes(category)) setCategory("crown");
  };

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
                await Promise.all([load(), loadTheBoard()]);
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

          {me && (
            <Rise delay={180} style={{ gap: space.sm }}>
              <View style={styles.tabs} accessibilityRole="tablist">
                {(
                  [
                    ["friends", t("Friends", "বন্ধুরা")],
                    ["week", t("This week", "এই সপ্তাহ")],
                    ["all", t("All players", "সবাই")],
                  ] as const
                ).map(([key, label]) => (
                  <Pressable
                    key={key}
                    onPress={() => pickScope(key)}
                    style={[styles.tab, scope === key && styles.tabOn]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: scope === key }}
                  >
                    <RText variant="label" color={scope === key ? colors.textOnGold : palette.gold200}>
                      {label}
                    </RText>
                  </Pressable>
                ))}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catsRow} contentContainerStyle={styles.cats}>
                {categoriesFor(scope).map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setCategory(c)}
                    style={[styles.cat, category === c && styles.catOn]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: category === c }}
                  >
                    <RText variant="bodySmall" color={category === c ? palette.gold100 : palette.textSoft}>
                      {categoryLabel(c, t)}
                    </RText>
                  </Pressable>
                ))}
              </ScrollView>
              <RText variant="bodySmall" color={palette.textMuted}>
                {categoryHint(category, scope, board?.min_rounds, t)}
              </RText>

              {board?.hidden && scope !== "friends" && (
                <GlassPanel radius={radius.lg} style={styles.notice}>
                  <Ionicons name="eye-off-outline" size={16} color={palette.textMuted} />
                  <RText variant="bodySmall" color={palette.textMuted} style={{ flex: 1 }}>
                    {t("You're hidden from public boards. Turn it back on in Settings.", "তুমি পাবলিক তালিকা থেকে লুকানো। সেটিংসে আবার চালু করতে পারো।")}
                  </RText>
                </GlassPanel>
              )}

              {boardLoading && !board ? (
                <ActivityIndicator color={palette.gold300} style={{ marginVertical: space.lg }} />
              ) : board && scope === "friends" && !board.rows.some((r) => !r.me) && category === "crown" ? (
                <GlassPanel radius={radius.lg} style={styles.invite}>
                  <RText variant="bodySmall" color={palette.textMuted} style={{ flex: 1 }}>
                    {t("Add friends to see how you stack up.", "বন্ধু যোগ করো, দেখো কে কোথায়।")}
                  </RText>
                  <RoyalButton label={t("Add friends", "বন্ধু যোগ করো")} height={34} sheen={false} onPress={() => router.push("/(home)/friends?tab=add" as never)} />
                </GlassPanel>
              ) : board && board.rows.length === 0 ? (
                <RText variant="bodySmall" color={palette.textFaint} align="center" style={{ marginVertical: space.lg }}>
                  {category === "chicken"
                    ? t("No chickens yet. Everyone's brave. 🦁", "এখনো কেউ মুরগি হয়নি। সবাই সাহসী। 🦁")
                    : scope === "week"
                      ? t("Nobody yet this week. Play a game and take the top spot!", "এই সপ্তাহে এখনো কেউ নেই। একটা খেলো, প্রথম হও!")
                      : t("Nobody here yet.", "এখানে এখনো কেউ নেই।")}
                </RText>
              ) : (
                board && (
                  <View style={{ gap: space.sm, opacity: boardLoading ? 0.5 : 1 }}>
                    {board.rows.map((r) => (
                      <BoardRowView key={r.clerk_user_id} r={r} category={category} scope={scope} num={num} />
                    ))}
                    {board.me && (
                      <>
                        <RText variant="bodySmall" align="center" color={palette.textFaint}>
                          ⋯
                        </RText>
                        <BoardRowView r={board.me} category={category} scope={scope} num={num} />
                      </>
                    )}
                  </View>
                )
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

/** One line of a leaderboard: place, player, and the number in the board's own terms. */
function BoardRowView({ r, category, scope, num }: { r: BoardEntry; category: Category; scope: Scope; num: (n: number | string) => string }) {
  const t = useT();
  const medal = r.place === 1 ? "🥇" : r.place === 2 ? "🥈" : r.place === 3 ? "🥉" : null;
  const { main, sub, color } = boardValue(r, category, scope, num, t);
  return (
    <GlassPanel radius={radius.lg} borderColor={r.me ? palette.gold400 : undefined} style={styles.row}>
      <View style={styles.place}>
        {medal && !(category === "crown" && r.provisional) ? (
          <RText style={{ fontSize: 18 }}>{medal}</RText>
        ) : (
          <RText variant="number" color={palette.textMuted} style={{ fontFamily: fonts.bodyBold }}>
            {category === "crown" && r.provisional ? "–" : num(r.place)}
          </RText>
        )}
      </View>
      <Avatar name={r.username} uri={r.avatar_url || null} size={38} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <RText variant="label" numberOfLines={1}>
          {r.me ? t(`${r.username} (you)`, `${r.username} (তুমি)`) : r.username}
        </RText>
        {r.tier ? <TierBadge tier={r.tier} size="sm" /> : null}
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <RText variant="number" color={color}>
          {main}
        </RText>
        {sub ? (
          <RText variant="bodySmall" style={{ fontSize: 10 }} color={palette.textFaint}>
            {sub}
          </RText>
        ) : null}
      </View>
    </GlassPanel>
  );
}

function boardValue(r: BoardEntry, category: Category, scope: Scope, num: (n: number | string) => string, t: T) {
  const d = r.detail ?? 0;
  switch (category) {
    case "crown":
      if (scope === "week") {
        return { main: num(signed(r.value)), sub: t(`${d} ${d === 1 ? "game" : "games"}`, `${num(d)}টি খেলা`), color: r.value >= 0 ? colors.success : colors.danger };
      }
      return { main: num(r.value), sub: r.provisional ? t("provisional", "অস্থায়ী") : null, color: palette.gold200 };
    case "bids":
      return { main: num(`${r.value}%`), sub: t(`${d} rounds`, `${num(d)} রাউন্ড`), color: palette.gold200 };
    case "streak":
      return { main: num(r.value), sub: t("in a row", "টানা"), color: palette.gold200 };
    case "duels":
      return { main: num(r.value), sub: t(`won · ${d} lost`, `জয় · ${num(d)} হার`), color: palette.gold200 };
    case "chicken":
      return { main: `${num(r.value)} 🐔`, sub: null, color: palette.rubyText };
  }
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
  tabs: { flexDirection: "row", padding: 3, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.glassFill },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: radius.pill },
  tabOn: { backgroundColor: palette.gold300 },
  // A horizontal ScrollView can be squeezed to nothing inside a column: keep its height.
  catsRow: { flexGrow: 0, flexShrink: 0 },
  cats: { gap: 6, paddingVertical: 2 },
  cat: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline },
  catOn: { borderColor: palette.gold400, backgroundColor: "rgba(227,195,132,0.12)" },
  notice: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md },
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
  place: { width: 26, alignItems: "center" },
  ladder: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: 2 },
});
