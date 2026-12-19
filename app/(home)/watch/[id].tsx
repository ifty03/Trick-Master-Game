// Watching a game in progress: the table as everyone sees it (cards played,
// bids, tricks and scores; never anyone's hand), live updates, cheering, and a
// seat offer when the players start a rematch.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View, Alert } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useUser } from "@clerk/expo";
import Animated, { FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";
import { Avatar, Caps, GlassPanel, RoyalBackground, RoyalButton, RText, ScreenHeader } from "@/components/royal";
import { RoyalTable, SWEEP_DELAY_MS } from "@/components/game/RoyalTable";
import { EmoteBar } from "@/components/game/EmoteBar";
import { useAuthContext } from "@/context/AuthContext";
import { getSocket } from "@/lib/socket";
import { emoteOf, type EmoteId } from "@/lib/emotes";
import { bnDigits, useLang, useT } from "@/lib/i18n";
import { joinTable, type InviteNote } from "@/lib/invites";
import { cheer, loadWatch, refusalText, stopWatching, watchRoom, WatchError } from "@/lib/watch";
import type { GameState, Room, RoomPlayer } from "@/types/game";
import { colors, palette, radius, space } from "@/theme/tokens";

/** A cheer floating up the side of the screen. */
interface Cheer {
  key: number;
  char: string;
  name: string;
  left: number;
}

export default function WatchScreen() {
  const { id, code } = useLocalSearchParams<{ id: string; code?: string }>();
  const roomId = String(id);
  const t = useT();
  const [lang] = useLang();
  const num = (n: number | string) => (lang === "bn" ? bnDigits(n) : String(n));
  const insets = useSafeAreaInsets();
  const { user } = useUser();
  const userId = user?.id ?? "";
  const { isSocketReady } = useAuthContext();

  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [game, setGame] = useState<GameState | null>(null);
  const [spectators, setSpectators] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const finishedRef = useRef(false);
  finishedRef.current = finished;
  const [rematch, setRematch] = useState<InviteNote | null>(null);
  const [joining, setJoining] = useState(false);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const [seatEmotes, setSeatEmotes] = useState<Record<string, { char: string; key: number }>>({});
  const [cheers, setCheers] = useState<Cheer[]>([]);
  const playersRef = useRef<RoomPlayer[]>([]);
  playersRef.current = players;

  // ── Game updates, with a pause on each finished trick so it can be seen ──
  const gameRef = useRef<GameState | null>(null);
  const sweeping = useRef(false);
  const queue = useRef<GameState[]>([]);
  const apply = useCallback((next: GameState) => {
    if (sweeping.current) {
      queue.current.push(next);
      return;
    }
    const prev = gameRef.current;
    if (prev?.rev !== undefined && next.rev !== undefined && next.rev < prev.rev) return;
    const done = next.last_trick ?? [];
    const trickJustEnded = !!prev && prev.current_trick.length > 0 && next.current_trick.length === 0 && done.length > 0;
    if (trickJustEnded) {
      // Show the whole trick and who took it, then move on.
      const winner = done.reduce((hi, c) => (c.card > hi.card ? c : hi));
      sweeping.current = true;
      const showing = { ...prev, current_trick: done };
      gameRef.current = showing;
      setGame(showing);
      setWinnerId(winner.clerk_user_id);
      setTimeout(() => {
        sweeping.current = false;
        setWinnerId(null);
        gameRef.current = next;
        setGame(next);
        const waiting = queue.current.splice(0);
        waiting.forEach((q) => apply(q));
      }, SWEEP_DELAY_MS + 900);
      return;
    }
    gameRef.current = next;
    setGame(next);
    if (next.phase === "finished") setFinished(true);
  }, []);

  // First look (REST), then live updates over the socket.
  const open = useCallback(async () => {
    try {
      const v = await loadWatch(roomId, code);
      setRoom(v.room);
      setPlayers(v.players);
      setSpectators(v.spectators);
      if (v.game_state) apply(v.game_state);
      setError(null);
    } catch (e) {
      if (e instanceof WatchError && e.code === "seated") {
        router.replace(`/(home)/game/${roomId}` as never);
        return;
      }
      setError(e instanceof Error ? e.message : t("Couldn't open the game.", "খেলাটা খোলা গেল না।"));
    }
  }, [roomId, code, apply, t]);

  useEffect(() => {
    open();
  }, [open]);

  useEffect(() => {
    if (!isSocketReady || !userId || error || ended) return;
    const s = getSocket();
    const join = async () => {
      const ack = await watchRoom(roomId, userId, code);
      if (ack.ok) setSpectators(ack.spectators ?? 0);
      // Once the game is over the table is gone on the server: keep showing the final scores.
      else if (ack.code && !finishedRef.current) setError(refusalText(ack.code, t, ack.reason));
    };
    const onState = (g: GameState) => g.room_id === roomId && apply(g);
    const onPlayers = (p: RoomPlayer[]) => Array.isArray(p) && p.every((x) => String(x.room_id) === roomId) && setPlayers(p);
    const onRoom = (raw: Partial<Omit<Room, "status">> & { room_id?: string; status?: string }) => {
      const u = raw as Partial<Room> & { room_id?: string; status?: string };
      if (u.room_id && u.room_id !== roomId) return;
      if (u.status === "finished") setFinished(true);
      if (raw.status === "deleted") setEnded(t("The table was closed.", "টেবিলটা বন্ধ হয়ে গেছে।"));
      setRoom((r) => (r ? { ...r, ...u, id: r.id } : r));
    };
    const onCount = (e: { room_id: string; count: number }) => e.room_id === roomId && setSpectators(e.count);
    const onEnded = (e: { room_id: string; reason: string }) => {
      if (e.room_id !== roomId) return;
      setEnded(
        e.reason === "host"
          ? t("The host turned off spectators for this game.", "হোস্ট এই খেলায় দর্শক বন্ধ করে দিয়েছে।")
          : t("The game has finished.", "খেলাটা শেষ হয়ে গেছে।")
      );
    };
    const onEmote = (e: { from_id: string; emote: string }) => {
      const em = emoteOf(e.emote);
      if (em) setSeatEmotes((m) => ({ ...m, [e.from_id]: { char: em.char, key: Date.now() } }));
    };
    const onCheer = (e: { emote: string; name: string }) => float(e.emote, e.name);
    const onRematch = (note: InviteNote) => setRematch(note);

    join();
    s.on("connect", join);
    s.on("game:state", onState);
    s.on("room:players", onPlayers);
    s.on("room:updated", onRoom);
    s.on("spectators", onCount);
    s.on("watch:ended", onEnded);
    s.on("emote", onEmote);
    s.on("watch:react", onCheer);
    s.on("rematch", onRematch);
    return () => {
      s.off("connect", join);
      s.off("game:state", onState);
      s.off("room:players", onPlayers);
      s.off("room:updated", onRoom);
      s.off("spectators", onCount);
      s.off("watch:ended", onEnded);
      s.off("emote", onEmote);
      s.off("watch:react", onCheer);
      s.off("rematch", onRematch);
      stopWatching();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSocketReady, userId, roomId, code, error, ended]);

  // Seat emotes fade after a moment.
  useEffect(() => {
    if (!Object.keys(seatEmotes).length) return;
    const timer = setTimeout(() => setSeatEmotes({}), 2200);
    return () => clearTimeout(timer);
  }, [seatEmotes]);

  const float = (emote: string, name: string) => {
    const em = emoteOf(emote);
    if (!em) return;
    const c: Cheer = { key: Date.now() + Math.random(), char: em.char, name, left: 8 + Math.random() * 60 };
    setCheers((list) => [...list.slice(-7), c]);
    setTimeout(() => setCheers((list) => list.filter((x) => x.key !== c.key)), 2600);
  };

  const onCheer = (emote: EmoteId) => {
    float(emote, t("You", "তুমি"));
    cheer(emote).catch(() => {});
  };

  const takeSeat = async () => {
    if (!rematch) return;
    setJoining(true);
    const name = user?.username || user?.firstName || "Player";
    const res = await joinTable(rematch.room_id, name);
    setJoining(false);
    if (res.ok) router.replace(`/(home)/room/${rematch.room_id}` as never);
    else {
      // The seat is gone (full, started...): say so and drop the offer, keep the scores.
      setRematch(null);
      Alert.alert(t("Rematch", "আবার খেলা"), res.message);
    }
  };

  const standings = useMemo(() => {
    const scores = game?.scores ?? {};
    return [...players]
      .filter((p) => p.status !== "left" || scores[p.clerk_user_id] !== undefined)
      .sort((a, b) => (scores[b.clerk_user_id] ?? 0) - (scores[a.clerk_user_id] ?? 0));
  }, [players, game?.scores]);

  const turnPlayer = game ? players.find((p) => p.seat_order === game.current_turn_seat) : undefined;
  const phaseText = !game
    ? ""
    : finished || game.phase === "finished"
      ? t("Game over", "খেলা শেষ")
      : game.phase === "bidding"
        ? turnPlayer
          ? t(`${turnPlayer.username} is bidding…`, `${turnPlayer.username} ডাক দিচ্ছে…`)
          : t("Bidding…", "ডাক চলছে…")
        : game.phase === "scoring"
          ? t("Round results", "রাউন্ডের ফলাফল")
          : winnerId
            ? t(`${players.find((p) => p.clerk_user_id === winnerId)?.username ?? ""} takes the trick`, `${players.find((p) => p.clerk_user_id === winnerId)?.username ?? ""} হাত জিতল`)
            : turnPlayer
              ? t(`${turnPlayer.username} to play`, `${turnPlayer.username}-এর পালা`)
              : "";

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/(home)/lobby" as never));

  // ── Can't watch / sent away ──
  if (error || ended) {
    return (
      <RoyalBackground>
        <View style={[styles.flex, { paddingTop: insets.top }]}>
          <ScreenHeader eyebrow={t("Watching", "দেখছ")} title={room?.name ?? t("Live game", "লাইভ খেলা")} onBack={leave} />
          <View style={styles.center}>
            <Ionicons name={ended ? "eye-off-outline" : "lock-closed-outline"} size={40} color={palette.gold300} />
            <RText variant="body" align="center" color={palette.textSoft}>
              {ended ?? error}
            </RText>
            <RoyalButton label={t("Back", "ফিরে যাও")} variant="glass" onPress={leave} />
          </View>
        </View>
      </RoyalBackground>
    );
  }

  return (
    <RoyalBackground>
      <View style={[styles.flex, { paddingTop: insets.top }]}>
        <ScreenHeader
          eyebrow={t("Watching live", "লাইভ দেখছ")}
          title={room?.name ?? "…"}
          onBack={leave}
          right={
            <View style={styles.eye} accessibilityLabel={t(`${spectators} watching`, `${spectators} জন দেখছে`)}>
              <Ionicons name="eye-outline" size={14} color={palette.gold200} />
              <RText variant="label" color={palette.gold200}>
                {num(spectators)}
              </RText>
            </View>
          }
        />

        {!game || !room ? (
          <ActivityIndicator color={palette.gold300} style={{ marginTop: space.xxl }} />
        ) : (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 96 }]}>
            <View style={styles.statusRow}>
              <View style={styles.live}>
                <View style={styles.liveDot} />
                <Caps style={{ color: colors.danger }}>{finished ? t("Ended", "শেষ") : t("Live", "লাইভ")}</Caps>
              </View>
              <RText variant="bodySmall" color={palette.textMuted}>
                {t(`Round ${game.current_round} of ${room.total_rounds}`, `রাউন্ড ${num(game.current_round)} / ${num(room.total_rounds)}`)}
              </RText>
            </View>
            <RText variant="heading" align="center" numberOfLines={1}>
              {phaseText}
            </RText>

            <View style={{ alignItems: "center" }}>
              <RoyalTable
                players={players}
                gameState={game}
                myUserId=""
                winnerId={winnerId}
                turnActive={!finished && (game.phase === "playing" || game.phase === "bidding")}
                emotes={seatEmotes}
              />
            </View>

            <RText variant="bodySmall" align="center" color={palette.textFaint}>
              {t("You see what's on the table, never anyone's cards.", "তুমি শুধু টেবিলের কার্ড দেখছ, কারো হাতের কার্ড নয়।")}
            </RText>

            {rematch && (
              <Animated.View entering={FadeInDown.duration(300)}>
                <GlassPanel radius={radius.xl} borderColor={palette.gold400} style={styles.rematch}>
                  <RText variant="heading">{t("Rematch! Want a seat?", "আবার খেলা! বসবে?")}</RText>
                  <RText variant="bodySmall" color={palette.textMuted}>
                    {t(`${rematch.from_name} started a new game. Spectators are invited too.`, `${rematch.from_name} নতুন খেলা শুরু করেছে। দর্শকদেরও আমন্ত্রণ।`)}
                  </RText>
                  <View style={{ flexDirection: "row", gap: space.sm }}>
                    <RoyalButton label={t("Not now", "এখন না")} variant="ghost" onPress={() => setRematch(null)} style={{ flex: 1 }} />
                    <RoyalButton label={t("Take a seat", "বসে পড়ো")} loading={joining} onPress={takeSeat} style={{ flex: 1.4 }} />
                  </View>
                </GlassPanel>
              </Animated.View>
            )}

            <Caps style={styles.section}>{finished ? t("Final scores", "চূড়ান্ত স্কোর") : t("Scores", "স্কোর")}</Caps>
            <GlassPanel radius={radius.xl} style={{ paddingVertical: space.xs }}>
              {standings.map((p, i) => {
                const bid = game.bids[p.clerk_user_id];
                const took = game.tricks_collected[p.clerk_user_id] ?? 0;
                const showBid = game.bids_revealed || game.phase !== "bidding";
                return (
                  <View key={p.clerk_user_id} style={[styles.scoreRow, i > 0 && styles.divider]}>
                    <RText variant="label" color={palette.textMuted} style={{ width: 18 }}>
                      {num(i + 1)}
                    </RText>
                    <Avatar name={p.username} uri={p.avatar_url || null} size={30} />
                    <RText variant="label" numberOfLines={1} style={{ flex: 1 }}>
                      {p.username}
                    </RText>
                    {!finished && (
                      <RText variant="bodySmall" color={palette.textMuted}>
                        {bid === null || bid === undefined
                          ? "–"
                          : showBid
                            ? t(`${took}/${bid}`, `${num(took)}/${num(bid)}`)
                            : t("bid in", "ডাক দিয়েছে")}
                      </RText>
                    )}
                    <RText variant="number" color={palette.gold200} style={{ minWidth: 44, textAlign: "right" }}>
                      {num(game.scores[p.clerk_user_id] ?? 0)}
                    </RText>
                  </View>
                );
              })}
            </GlassPanel>
          </ScrollView>
        )}

        {/* Cheers from everyone watching */}
        <View pointerEvents="none" style={[styles.cheers, { bottom: insets.bottom + 90 }]}>
          {cheers.map((c) => (
            <Animated.View key={c.key} entering={FadeIn.duration(200)} exiting={FadeOut.duration(400)} style={[styles.cheer, { left: `${c.left}%` }]}>
              <RText style={{ fontSize: 26 }}>{c.char}</RText>
              <RText variant="bodySmall" style={{ fontSize: 10 }} color={palette.textSoft} numberOfLines={1}>
                {c.name}
              </RText>
            </Animated.View>
          ))}
        </View>

        {game && !finished && (
          <View style={[styles.cheerBar, { bottom: insets.bottom + space.md }]} pointerEvents="box-none">
            <EmoteBar onSend={onCheer} />
          </View>
        )}
      </View>
    </RoyalBackground>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xl },
  content: { paddingHorizontal: space.lg, gap: space.md },
  statusRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  live: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
  eye: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  section: { marginTop: space.sm },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, paddingVertical: 10 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  rematch: { padding: space.lg, gap: space.sm },
  cheers: { position: "absolute", left: 0, right: 0, height: 160 },
  cheer: { position: "absolute", bottom: 0, alignItems: "center", maxWidth: 90 },
  cheerBar: { position: "absolute", right: space.lg },
});
