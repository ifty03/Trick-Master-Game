import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUser } from "@clerk/expo";
import { useMyId } from "@/hooks/useMyId";
import { isLocalRoom, isNearbyRoom } from "@/lib/offline";
import { useSession } from "@/lib/nearby/session";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { apiFetch, ApiError } from "@/lib/api";
import type { InviteNote } from "@/lib/invites";
import { useT } from "@/lib/i18n";
import type { Room } from "@/types/game";
import { playSound } from "@/lib/sound";
import { say } from "@/lib/voiceHelper";
import { lastPlace, roastHighlights } from "@/lib/roast";
import { useGameSocket } from "@/hooks/useGameSocket";
import { RoastStage } from "@/components/game/RoastStage";
import { ResultCard, shareResultCard } from "@/components/game/ResultCard";
import { AddFriendsCard } from "@/components/AddFriendsCard";
import { RatingChangeLine } from "@/components/RatingChangeLine";
import type { GameState, LeaderboardEntry, RoomPlayer } from "@/types/game";
import {
  Avatar,
  Caps,
  Chip,
  GlassPanel,
  GoldText,
  Medallion,
  Pop,
  Rise,
  RoyalBackground,
  RoyalButton,
  RText,
  useReducedMotion,
  Confetti,
} from "@/components/royal";
import { colors, fonts, motion, palette, radius, space } from "@/theme/tokens";

const MEDAL = {
  1: { ring: [palette.gold100, palette.gold400, palette.gold600], label: "Champion", height: 128 },
  2: { ring: ["#E8EAEE", palette.silver, "#6F737B"], label: "Second", height: 92 },
  3: { ring: ["#E2A878", palette.bronze, "#6E4222"], label: "Third", height: 70 },
} as const;

export default function LeaderboardScreen() {
  const t = useT();
  const [confetti, setConfetti] = useState(false);
  const { id, past } = useLocalSearchParams<{ id: string; past?: string }>();
  const local = isLocalRoom(id);
  // Friends nearby: only the host can start the next game, and only from the last one.
  const nearby = isNearbyRoom(id);
  const session = useSession();
  const atTable = nearby && session?.gameId === id;
  const myId = useMyId(id);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useUser();

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [roastMode, setRoastMode] = useState(false);
  const [roastStats, setRoastStats] = useState<Record<string, Record<string, number>>>({});
  const [avatars, setAvatars] = useState<Record<string, string | undefined>>({});
  const [ceremony, setCeremony] = useState(false);
  const [ceremonyLeft, setCeremonyLeft] = useState(12);
  const cardRef = useRef<View>(null);

  // Stay in the room's channel so roast hits from the other phones arrive.
  // Rematch: one new table for the same players. If someone else already
  // started it, the button joins theirs instead.
  const [rematchNote, setRematchNote] = useState<InviteNote | null>(null);
  const [startingRematch, setStartingRematch] = useState(false);
  useGameSocket("game", id, {
    onRematch: (n) => {
      if (n.from_id !== myId) setRematchNote(n);
    },
  });
  const rematch = async () => {
    if (!id) return;
    if (rematchNote) {
      router.replace(`/(home)/join/${rematchNote.room_id}`);
      return;
    }
    setStartingRematch(true);
    try {
      const username = user?.firstName || user?.username || "Player";
      const data = await apiFetch<{ room: Room; created: boolean }>(`/rooms/${id}/rematch`, {
        method: "POST",
        body: JSON.stringify({ username }),
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      // A practice rematch is dealt at once; a normal one waits in the room.
      const to = local ? `/offline/game/${data.room.id}` : data.room.practice ? `/(home)/game/${data.room.id}` : data.created ? `/(home)/room/${data.room.id}` : `/(home)/join/${data.room.id}`;
      router.replace(to as never);
    } catch (e) {
      Alert.alert(t("Rematch", "আবার খেলা"), e instanceof ApiError ? e.message : t("Could not start a rematch", "আবার খেলা শুরু করা গেল না"));
    } finally {
      setStartingRematch(false);
    }
  };

  const refreshStats = useCallback(async () => {
    try {
      const data = await apiFetch<{ game_state: GameState | null }>(`/game/${id}`);
      if (data.game_state?.roast_stats) setRoastStats(data.game_state.roast_stats);
    } catch {
      // stats are a bonus
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      try {
        const data = await apiFetch<{ players: RoomPlayer[]; game_state: GameState | null; roast_mode?: boolean }>(`/game/${id}`);
        if (!data.players || !data.game_state) return;
        const entries: LeaderboardEntry[] = data.players
          .map((p) => ({
            clerk_user_id: p.clerk_user_id,
            username: p.username,
            total_score: data.game_state!.scores[p.clerk_user_id] ?? 0,
            rank: 0,
          }))
          .sort((a, b) => b.total_score - a.total_score)
          .map((e, i) => ({ ...e, rank: i + 1 }));
        setLeaderboard(entries);
        setRoastMode(!!data.roast_mode);
        setRoastStats(data.game_state.roast_stats ?? {});
        setAvatars(Object.fromEntries(data.players.map((p) => [p.clerk_user_id, p.avatar_url])));
        // Last-place ceremony once the podium has risen.
        const scores = Object.fromEntries(entries.map((e) => [e.clerk_user_id, e.total_score]));
        if (data.roast_mode && past !== "1" && lastPlace(scores).length > 0) setTimeout(() => setCeremony(true), 5400);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        // Fanfare as the champion's column rises; a sad slide for last place.
        const myRank = entries.find((e) => e.clerk_user_id === myId)?.rank;
        const last = entries.length > 1 && myRank === entries.length;
        playSound(last ? "miss" : "fanfare", { delayMs: 700 });
        if (!last) setTimeout(() => setConfetti(true), 900);
        setTimeout(() => {
          if (myRank === 1) say("gameWon");
          else if (last) say("lastPlace");
          else if (entries[0]) say("gameOver", { name: entries[0].username });
        }, last ? 2200 : 3600);
      } catch (e) {
        console.error("leaderboard error:", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  const backToLobby = () => (local ? router.dismissTo((session ? "/offline/nearby" : "/offline") as never) : router.replace("/(home)/lobby"));

  // The ceremony lasts 12 seconds (or until closed).
  useEffect(() => {
    if (!ceremony) return;
    setCeremonyLeft(12);
    const t = setInterval(() => setCeremonyLeft((n) => n - 1), 1000);
    return () => clearInterval(t);
  }, [ceremony]);
  useEffect(() => {
    if (ceremony && ceremonyLeft <= 0) {
      setCeremony(false);
      refreshStats();
    }
  }, [ceremony, ceremonyLeft, refreshStats]);

  if (loading) {
    return (
      <RoyalBackground style={{ alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={palette.gold300} size="large" />
      </RoyalBackground>
    );
  }

  const podium = [leaderboard[1], leaderboard[0], leaderboard[2]].filter(Boolean) as LeaderboardEntry[];
  const rest = leaderboard.slice(3);
  const lastId = leaderboard.length > 2 ? leaderboard[leaderboard.length - 1].clerk_user_id : undefined;
  const me = leaderboard.find((e) => e.clerk_user_id === myId);
  const nameOf = (uid: string) => (uid === myId ? "You" : leaderboard.find((e) => e.clerk_user_id === uid)?.username ?? "Someone");
  const losers = roastMode ? lastPlace(Object.fromEntries(leaderboard.map((e) => [e.clerk_user_id, e.total_score]))) : [];
  const highlights = roastHighlights(roastStats, (uid) => leaderboard.find((e) => e.clerk_user_id === uid)?.username ?? "Someone");
  const champion = losers.map((uid) => leaderboard.find((e) => e.clerk_user_id === uid)?.username).filter(Boolean).join(" & ");
  const topHighlight = highlights[0] ? `${highlights[0].action.most}: ${highlights[0].name} ×${highlights[0].count}` : undefined;
  const share = () =>
    shareResultCard(
      cardRef,
      [
        "Trick Master · বুদ্ধির খেলা 🧠",
        ...leaderboard.slice(0, 3).map((e) => `${e.rank === 1 ? "👑" : "#" + e.rank} ${e.username}: ${e.total_score}`),
        champion ? `🩴 Today's roast champion: ${champion}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );

  return (
    <RoyalBackground>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + 180 }]}
        showsVerticalScrollIndicator={false}
      >
        <Rise style={styles.head}>
          <Caps color={palette.gold300}>{t("Final standings", "চূড়ান্ত অবস্থান")}</Caps>
          <GoldText variant="hero" align="center">
            {leaderboard[0] ? t(`${leaderboard[0].username} wins`, `${leaderboard[0].username} জিতেছে`) : t("Game over", "খেলা শেষ")}
          </GoldText>
          {me && (
            <RText variant="body" color={palette.textSoft} align="center">
              {t(
                `You finished ${ordinal(me.rank)} with ${me.total_score.toLocaleString()} points`,
                `তুমি ${me.rank} নম্বরে, ${me.total_score.toLocaleString()} পয়েন্ট নিয়ে`,
              )}
            </RText>
          )}
          {id && !local && <RatingChangeLine roomId={String(id)} myId={myId} />}
        </Rise>

        {podium.length > 0 ? (
          <View style={styles.podium}>
            {podium.map((e) => (
              <PodiumColumn key={e.clerk_user_id} entry={e} isMe={e.clerk_user_id === myId} />
            ))}
          </View>
        ) : (
          <Rise style={styles.emptyWrap}>
            <Medallion size={80} icon="trophy-outline" />
            <RText color={palette.textMuted}>{t("No scores were recorded for this game.", "এই খেলার কোনো স্কোর রাখা হয়নি।")}</RText>
          </Rise>
        )}

        {rest.length > 0 && (
          <View style={{ gap: space.sm }}>
            {rest.map((e, i) => {
              const last = e.clerk_user_id === lastId;
              return (
                <Rise key={e.clerk_user_id} index={i} delay={1300}>
                  <GlassPanel
                    radius={radius.lg}
                    borderColor={last ? "rgba(255,107,134,0.4)" : undefined}
                    style={[styles.row, e.clerk_user_id === myId && styles.rowMe]}
                  >
                    <RText variant="number" color={palette.textMuted} style={styles.rank}>
                      {e.rank}
                    </RText>
                    <Avatar name={e.username} size={36} tone={last ? "ruby" : "gold"} />
                    <View style={{ flex: 1 }}>
                      <RText variant="label" numberOfLines={1}>
                        {e.clerk_user_id === myId ? `${e.username} (you)` : e.username}
                      </RText>
                      {last && <Caps color={palette.rubySoft}>{t("Last place", "সবার শেষে")}</Caps>}
                    </View>
                    <RText variant="number" color={e.total_score < 0 ? colors.danger : palette.gold200}>
                      {e.total_score.toLocaleString()}
                    </RText>
                  </GlassPanel>
                </Rise>
              );
            })}
          </View>
        )}
        {highlights.length > 0 && (
          <Rise delay={1500} style={{ gap: space.sm }}>
            <Caps color={palette.rubyText} align="center">
              {t("Roast hall of shame", "লজ্জার তালিকা")}
            </Caps>
            <GlassPanel radius={radius.lg} style={{ padding: space.md, gap: 6 }}>
              {highlights.map((h) => (
                <View key={h.action.type} style={styles.shameRow}>
                  <RText style={{ fontSize: 18 }}>{h.action.emoji}</RText>
                  <RText variant="bodySmall" color={palette.textSoft} style={{ flex: 1 }}>
                    {h.action.most}: <RText variant="label">{h.name}</RText>
                  </RText>
                  <RText variant="label" color={palette.gold200}>
                    ×{h.count}
                  </RText>
                </View>
              ))}
            </GlassPanel>
          </Rise>
        )}
        {leaderboard.length > 1 && !local && (
          <Rise delay={1600}>
            <AddFriendsCard players={leaderboard.map((e) => ({ id: e.clerk_user_id, name: e.username, avatar: avatars[e.clerk_user_id] }))} myId={myId} />
          </Rise>
        )}
      </ScrollView>

      {/* Drawn off-screen, captured as a picture when you share. */}
      <View style={styles.offscreen} pointerEvents="none">
        <ResultCard
          ref={cardRef}
          standings={leaderboard.map((e) => ({ id: e.clerk_user_id, name: e.username, score: e.total_score, rank: e.rank }))}
          roastChampion={champion || undefined}
          highlight={topHighlight}
        />
      </View>

      <Modal visible={ceremony} transparent animationType="fade" onRequestClose={() => setCeremony(false)} statusBarTranslucent navigationBarTranslucent>
        <View style={styles.ceremony}>
          <LinearGradient colors={["rgba(18,4,10,0.6)", "rgba(58,15,29,0.97)", palette.night]} style={StyleSheet.absoluteFill} />
          <ScrollView contentContainerStyle={{ paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl, paddingHorizontal: space.lg }}>
            <RoastStage
              roomId={id}
              variant="ceremony"
              targets={losers.map((uid) => ({ id: uid, name: leaderboard.find((e) => e.clerk_user_id === uid)?.username ?? "Player", avatar: avatars[uid] }))}
              myUserId={myId ?? ""}
              nameOf={nameOf}
            />
            <Pressable onPress={() => setCeremony(false)} accessibilityRole="button" style={styles.ceremonyClose}>
              <RText variant="label" color={palette.textSoft}>
                Done roasting · {Math.max(0, ceremonyLeft)}s
              </RText>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      <LinearGradient
        colors={["transparent", palette.night]}
        style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}
        pointerEvents="box-none"
      >
        {atTable && session?.role === "guest" && (
          <RText variant="bodySmall" color={palette.textSoft} align="center" style={{ marginBottom: space.md }}>
            {t(`Waiting for ${session.hostName} to start the next game…`, `${session.hostName} পরের খেলা শুরু করার অপেক্ষায়…`)}
          </RText>
        )}
        {(!nearby || (atTable && session?.role === "host")) && <RoyalButton
          label={
            rematchNote
              ? t(`Join ${rematchNote.from_name}'s rematch`, `${rematchNote.from_name}-এর নতুন খেলায় বসো`)
              : !nearby && leaderboard.some((e) => e.clerk_user_id.startsWith("bot:"))
                ? t("Play the bots again 🤖", "আবার বটের সাথে 🤖")
                : t("Rematch 🔁", "আবার খেলি 🔁")
          }
          onPress={rematch}
          loading={startingRematch}
          height={54}
          style={{ marginBottom: space.sm }}
        />}
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <RoyalButton label={t("Share", "শেয়ার")} variant="ghost" onPress={share} height={48} style={{ flex: 1 }} />
          <RoyalButton label={local ? t("Back", "ফিরে যাও") : t("Back to lobby", "লবিতে ফেরো")} variant="glass" onPress={backToLobby} height={48} style={{ flex: 1.4 }} />
        </View>
      </LinearGradient>
      {confetti && <Confetti onDone={() => setConfetti(false)} />}
    </RoyalBackground>
  );
}

function PodiumColumn({ entry, isMe }: { entry: LeaderboardEntry; isMe: boolean }) {
  const t = useT();
  const reduced = useReducedMotion();
  const rank = entry.rank as 1 | 2 | 3;
  const medal = MEDAL[rank];
  // 3rd rises first, then 2nd, then the champion.
  const order = rank === 1 ? 2 : rank === 2 ? 1 : 0;
  const delay = 250 + order * 320;
  const grow = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    grow.value = withDelay(delay, withTiming(1, { duration: motion.slow, easing: Easing.bezier(...motion.easeOut) }));
  }, [delay, reduced, grow]);
  const pillar = useAnimatedStyle(() => ({ height: medal.height * grow.value }));

  return (
    <View style={styles.column}>
      <Pop delay={delay + 380} style={styles.person}>
        {rank === 1 && <RText style={styles.crown}>👑</RText>}
        <View style={styles.medalRing}>
          <LinearGradient colors={[...medal.ring]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.medalRingFill} />
          <Avatar name={entry.username} size={rank === 1 ? 70 : 56} />
        </View>
        <RText variant="label" numberOfLines={1} style={styles.podiumName} color={isMe ? palette.gold200 : colors.text}>
          {isMe ? t("You", "তুমি") : entry.username}
        </RText>
        <Chip tone={rank === 1 ? "gold" : "default"}>
          <RText style={styles.podiumScore} color={entry.total_score < 0 ? colors.danger : palette.gold200}>
            {entry.total_score.toLocaleString()}
          </RText>
        </Chip>
      </Pop>
      <Animated.View style={[styles.pillar, pillar]}>
        <LinearGradient
          colors={rank === 1 ? [palette.wine400, palette.velvet] : [palette.wine600, palette.wine800]}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.pillarCap, { backgroundColor: medal.ring[1] }]} />
        <RText style={styles.pillarRank} color={medal.ring[0]}>
          {rank}
        </RText>
      </Animated.View>
    </View>
  );
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const styles = StyleSheet.create({
  shameRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  offscreen: { position: "absolute", left: -10000, top: 0 },
  ceremony: { flex: 1 },
  ceremonyClose: { alignSelf: "center", marginTop: space.lg, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1, borderColor: "rgba(227,195,132,0.25)" },
  content: { paddingHorizontal: space.xl, gap: space.xl },
  head: { alignItems: "center", gap: 4 },
  podium: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: space.sm, minHeight: 330 },
  column: { flex: 1, alignItems: "center", maxWidth: 120 },
  person: { alignItems: "center", gap: 6, marginBottom: space.sm },
  crown: { fontSize: 26, lineHeight: 30, marginBottom: -4 },
  medalRing: { padding: 3, borderRadius: 999, overflow: "hidden" },
  medalRingFill: { ...StyleSheet.absoluteFillObject },
  podiumName: { maxWidth: 104, textAlign: "center" },
  podiumScore: { fontFamily: fonts.displayBold, fontSize: 16, lineHeight: 20 },
  pillar: {
    width: "100%",
    borderTopLeftRadius: radius.md,
    borderTopRightRadius: radius.md,
    overflow: "hidden",
    alignItems: "center",
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.hairlineStrong,
  },
  pillarCap: { position: "absolute", top: 0, left: 0, right: 0, height: 3 },
  pillarRank: { fontFamily: fonts.displayBold, fontSize: 34, lineHeight: 40, marginTop: 10 },
  emptyWrap: { alignItems: "center", gap: space.md, paddingVertical: 40 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowMe: { backgroundColor: "rgba(227,195,132,0.07)" },
  rank: { width: 22, textAlign: "center" },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.xl, paddingTop: 40 },
});
