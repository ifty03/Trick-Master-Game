// The round velvet table: seats around the rim, played cards in the middle,
// the trick sweep to the winner and the count-up of the pot.
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import type { GameState, PlayerStatus, RoomPlayer } from "@/types/game";
import {
  Avatar,
  Caps,
  Chip,
  CountdownRing,
  GoldText,
  JaliPattern,
  Medallion,
  PlayingCard,
  RText,
  useReducedMotion,
  WaxSeal,
} from "@/components/royal";
import { colors, fonts, gradients, motion, palette, shadow } from "@/theme/tokens";
import { nicknameOf } from "@/lib/roast";
import { useT } from "@/lib/i18n";

const SEAT_W = 84;
const CARD_W = 38;
/** How long the winning trick stays in the middle before sweeping away. */
export const SWEEP_DELAY_MS = 1000;

export interface RoyalTableProps {
  players: RoomPlayer[];
  gameState: GameState;
  myUserId: string;
  /** Set while a finished trick is shown before the next one starts. */
  winnerId: string | null;
  turnActive: boolean;
  onSeatLongPress?: (p: RoomPlayer) => void;
  statusLabel?: (s: PlayerStatus) => string;
  /** Table diameter; defaults to the screen width, at most 340. */
  size?: number;
  /** Fallback turn length when the server sent no deadline. */
  fallbackTurnMs?: number;
  /** Quick emotes to show over seats: { [userId]: { char, key } }. */
  emotes?: Record<string, { char: string; key: number }>;
}

export function RoyalTable({
  players,
  gameState,
  myUserId,
  winnerId,
  turnActive,
  onSeatLongPress,
  statusLabel,
  fallbackTurnMs = 60000,
  size: sizeProp,
  emotes,
}: RoyalTableProps) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const t = useT();
  const size = sizeProp ?? Math.min(340, width - 20);
  const c = size / 2;

  // Table entrance: tilts up from the felt and settles.
  const enter = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    enter.value = withSpring(1, { damping: 20, stiffness: 120, mass: 1 });
  }, [reduced, enter]);
  const tableStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ perspective: 900 }, { rotateX: `${(1 - enter.value) * 22}deg` }, { scale: 0.84 + 0.16 * enter.value }],
  }));

  const me = players.find((p) => p.clerk_user_id === myUserId);
  const mySeat = me?.seat_order ?? 0;
  const total = players.length || 1;
  const angleOf = (seat: number) => (((90 + (((seat - mySeat + total) % total) * 360) / total) * Math.PI) / 180);
  const seatCenter = (seat: number) => {
    const a = angleOf(seat);
    return { x: c + c * 0.72 * Math.cos(a), y: c + c * 0.72 * Math.sin(a) };
  };

  const trickTotal = gameState.current_trick.reduce((s, t) => s + t.card, 0);
  const winner = winnerId ? players.find((p) => p.clerk_user_id === winnerId) : undefined;
  const winnerName = winner ? (winner.clerk_user_id === myUserId ? "You" : winner.username) : null;

  useEffect(() => {
    if (winnerId) Haptics.notificationAsync(winnerId === myUserId ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
  }, [winnerId, myUserId]);

  const startedAt = gameState.updated_at ? new Date(gameState.updated_at).getTime() : Date.now();
  const endsAt = gameState.turn_deadline ? new Date(gameState.turn_deadline).getTime() : startedAt + fallbackTurnMs;
  const turnTotal = Math.max(1, endsAt - startedAt);
  const turnLeft = Math.max(0, endsAt - Date.now());

  return (
    <Animated.View style={[{ width: size, height: size }, tableStyle]}>
      <View style={[styles.shadow, { borderRadius: size }]} pointerEvents="none" />
      <LinearGradient
        colors={[palette.gold100, palette.gold400, palette.gold700, palette.gold300]}
        locations={[0, 0.35, 0.7, 1]}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={[styles.rim, { borderRadius: size }]}
      />
      <View style={[styles.felt, { borderRadius: size }]}>
        <LinearGradient
          colors={[...gradients.table.colors]}
          locations={[...gradients.table.locations]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <JaliPattern opacity={0.07} spacing={15} />
        <View style={[styles.inlay, { borderRadius: size }]} />
      </View>

      {/* Centre */}
      <View style={styles.center} pointerEvents="none">
        {winnerName ? (
          <Animated.View entering={ZoomIn.duration(240)} style={{ alignItems: "center" }}>
            <RText style={{ fontSize: 22 }}>👑</RText>
            <GoldText variant="heading" align="center" sheen={false}>
              {winnerName === "You" ? "Your trick" : winnerName}
            </GoldText>
            <CountUp to={trickTotal} delay={reduced ? 0 : 250} />
          </Animated.View>
        ) : gameState.phase === "playing" && gameState.current_trick.length > 0 ? (
          <View style={{ alignItems: "center", marginTop: size * 0.36 }}>
            <Caps>In the pot</Caps>
            <RText variant="number" color={palette.gold200}>
              {trickTotal}
            </RText>
          </View>
        ) : (
          <Animated.View key={gameState.phase} entering={FadeIn.duration(400)} style={{ alignItems: "center", gap: 6 }}>
            <Medallion
              size={64}
              icon={gameState.phase === "dealing" ? "shuffle" : gameState.phase === "bidding" ? "flame-outline" : "sparkles-outline"}
            />
            <Caps color={palette.gold300}>
              {gameState.phase === "dealing" ? "Dealing" : gameState.phase === "bidding" ? "Bidding" : gameState.phase === "playing" ? "Lead a card" : ""}
            </Caps>
          </Animated.View>
        )}
      </View>

      {/* Played cards */}
      {gameState.phase === "playing" &&
        gameState.current_trick.map((t) => {
          const a = angleOf(t.seat_order);
          const from = { x: c + c * 0.33 * Math.cos(a), y: c + c * 0.33 * Math.sin(a) };
          const to = winner ? seatCenter(winner.seat_order) : from;
          return (
            <TrickCard
              key={`${t.clerk_user_id}-${t.card}`}
              card={t.card}
              from={from}
              to={to}
              sweeping={!!winner}
              isWinning={t.clerk_user_id === winnerId}
              reduced={reduced}
            />
          );
        })}

      {/* Seats */}
      {players.map((p) => {
        const { x, y } = seatCenter(p.seat_order);
        const isActive = p.seat_order === gameState.current_turn_seat && turnActive && !winnerId;
        const isDealing = gameState.phase === "dealing" && p.seat_order === gameState.dealer_seat;
        const acting = isActive || isDealing;
        const actionLabel = isDealing
          ? t("Dealing…", "বাটছে…")
          : gameState.phase === "bidding"
            ? t("Bidding…", "ডাকছে…")
            : t("Playing…", "চাল দিচ্ছে…");
        const isMe = p.clerk_user_id === myUserId;
        const bid = gameState.bids[p.clerk_user_id];
        const taken = gameState.tricks_collected[p.clerk_user_id] ?? 0;
        const away = !!p.status && p.status !== "online";
        const made = bid !== null && bid !== undefined && taken >= bid;
        return (
          <Pressable
            key={p.id}
            onLongPress={onSeatLongPress ? () => onSeatLongPress(p) : undefined}
            delayLongPress={350}
            accessibilityLabel={`${isMe ? "You" : p.username}${away && statusLabel ? `, ${statusLabel(p.status!)}` : ""}`}
            style={[styles.seat, { left: x - SEAT_W / 2, top: y - 38 }]}
          >
            {emotes?.[p.clerk_user_id] && (
              <Animated.View
                key={emotes[p.clerk_user_id].key}
                entering={ZoomIn.duration(220)}
                exiting={FadeOut.duration(300)}
                style={styles.emote}
                pointerEvents="none"
              >
                <RText style={styles.emoteChar}>{emotes[p.clerk_user_id].char}</RText>
              </Animated.View>
            )}
            <View style={styles.seatAvatar}>
              {acting && <ActingHalo reduced={reduced} />}
              {isActive && (
                <CountdownRing
                  key={`${gameState.updated_at}-${p.seat_order}`}
                  size={56}
                  durationMs={turnTotal}
                  remainingMs={turnLeft}
                  color={turnLeft < 10000 ? palette.rubyText : palette.gold300}
                  style={styles.ring}
                />
              )}
              <SeatPulse winner={p.clerk_user_id === winnerId && !reduced}>
                <Avatar
                  name={p.username}
                  uri={p.avatar_url}
                  size={46}
                  active={isActive}
                  status={away ? p.status : undefined}
                  dealer={p.seat_order === gameState.dealer_seat}
                />
              </SeatPulse>
              {(() => {
                // Challenge mode: a ⚔️ marks both players of a duel for the round.
                const d = (gameState.challenges ?? []).find(
                  (c) => (c.status === "accepted" || c.status === "pending") &&
                    (c.challenger_id === p.clerk_user_id || c.target_id === p.clerk_user_id),
                );
                return d ? (
                  <View style={[styles.duelBadge, d.status === "pending" && { opacity: 0.55 }]} pointerEvents="none">
                    <RText style={{ fontSize: 11, lineHeight: 14 }}>⚔️</RText>
                  </View>
                ) : null;
              })()}
            </View>
            <RText variant="label" numberOfLines={1} style={styles.name} color={isMe ? palette.gold200 : colors.text}>
              {isMe ? t("You", "তুমি") : p.username}
            </RText>
            {acting && (
              <Animated.View entering={FadeIn.duration(200)} style={styles.actingTag} pointerEvents="none">
                <RText style={styles.actingText} color="#1a0f05" numberOfLines={1}>
                  {isMe ? (isDealing ? t("Your deal", "তোমার বাটা") : t("Your turn", "তোমার পালা")) : actionLabel}
                </RText>
              </Animated.View>
            )}
            {(() => {
              // A roast nickname rides on the name badge through the next round.
              const nick = nicknameOf(gameState.nicknames?.[p.clerk_user_id]?.id);
              return nick ? (
                <RText numberOfLines={1} style={styles.nick} color={palette.rubyText}>
                  “{nick.label}”
                </RText>
              ) : null;
            })()}
            {gameState.phase === "bidding" && !gameState.bids_revealed ? (
              bid !== null && bid !== undefined ? (
                <WaxSeal size={18} />
              ) : (
                <RText variant="bodySmall" color={palette.textFaint} style={{ lineHeight: 16 }}>
                  …
                </RText>
              )
            ) : gameState.phase !== "dealing" ? (
              <Chip tone={made ? "gold" : "default"} style={styles.chip}>
                <RText style={styles.chipText} color={made ? palette.gold200 : palette.textSoft}>
                  {taken}/{bid ?? "–"}
                </RText>
              </Chip>
            ) : null}
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

/** A played card. When the trick is won it lifts, then flies into the winner's seat. */
function TrickCard({
  card,
  from,
  to,
  sweeping,
  isWinning,
  reduced,
}: {
  card: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  sweeping: boolean;
  isWinning: boolean;
  reduced: boolean;
}) {
  const h = CARD_W * 1.48;
  const p = useSharedValue(0); // 0 = on the table, 1 = in the winner's seat
  const lift = useSharedValue(0);

  useEffect(() => {
    if (!sweeping) {
      p.value = 0;
      lift.value = 0;
      return;
    }
    if (reduced) {
      p.value = withDelay(SWEEP_DELAY_MS, withTiming(1, { duration: 200 }));
      return;
    }
    if (isWinning) lift.value = withSequence(withSpring(1, motion.springBouncy), withDelay(500, withTiming(0, { duration: 200 })));
    p.value = withDelay(SWEEP_DELAY_MS, withTiming(1, { duration: 620, easing: Easing.bezier(0.55, 0, 0.3, 1) }));
  }, [sweeping, isWinning, reduced, p, lift]);

  const st = useAnimatedStyle(() => {
    const x = from.x + (to.x - from.x) * p.value;
    const y = from.y + (to.y - from.y) * p.value;
    return {
      left: x - CARD_W / 2,
      top: y - h / 2,
      opacity: 1 - Math.max(0, p.value - 0.75) * 4,
      transform: [
        { scale: (1 + lift.value * 0.22) * (1 - p.value * 0.55) },
        { rotate: `${p.value * (from.x < to.x ? 160 : -160)}deg` },
      ],
      zIndex: isWinning ? 7 : 5,
    };
  });

  return (
    <Animated.View style={[styles.card, st]} entering={reduced ? undefined : ZoomIn.duration(220)}>
      <PlayingCard value={card} width={CARD_W} glow={isWinning && sweeping} />
    </Animated.View>
  );
}

/** Pulse on the winner's avatar as the cards land. */
/** A soft gold glow that breathes behind whoever has to act now. */
function ActingHalo({ reduced }: { reduced: boolean }) {
  const k = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    k.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [reduced, k]);
  const st = useAnimatedStyle(() => ({
    opacity: reduced ? 0.6 : 0.35 + 0.45 * k.value,
    transform: [{ scale: reduced ? 1.1 : 1.02 + 0.16 * k.value }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.halo, st]} />;
}

function SeatPulse({ winner, children }: { winner: boolean; children: React.ReactNode }) {
  const s = useSharedValue(1);
  useEffect(() => {
    if (!winner) return;
    s.value = withDelay(SWEEP_DELAY_MS + 520, withSequence(withSpring(1.18, motion.springBouncy), withSpring(1, motion.spring)));
  }, [winner, s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

/** "+85" that counts up from 0. */
export function CountUp({ to, delay = 0, duration = 700 }: { to: number; delay?: number; duration?: number }) {
  const [n, setN] = useState(delay === 0 && duration === 0 ? to : 0);
  useEffect(() => {
    let raf = 0;
    const t = setTimeout(() => {
      const start = Date.now();
      const tick = () => {
        const k = Math.min(1, (Date.now() - start) / duration);
        setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      tick();
    }, delay);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [to, delay, duration]);
  return (
    <RText style={styles.count} color={palette.gold200}>
      +{n}
    </RText>
  );
}

const styles = StyleSheet.create({
  shadow: {
    position: "absolute",
    left: 16,
    right: 16,
    top: 30,
    bottom: -10,
    backgroundColor: "rgba(0,0,0,0.55)",
    ...shadow.deep,
  },
  rim: { position: "absolute", left: 22, top: 22, right: 22, bottom: 22 },
  felt: { position: "absolute", left: 28, top: 28, right: 28, bottom: 28, overflow: "hidden" },
  inlay: {
    ...StyleSheet.absoluteFillObject,
    margin: 14,
    borderWidth: 1,
    borderColor: "rgba(227,195,132,0.28)",
    borderStyle: "dashed",
  },
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  card: { position: "absolute" },
  seat: { position: "absolute", width: SEAT_W, alignItems: "center", zIndex: 10 },
  seatAvatar: { width: 56, height: 56, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute" },
  halo: {
    position: "absolute",
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(232, 196, 110, 0.28)",
    borderWidth: 2,
    borderColor: palette.gold300,
    shadowColor: palette.gold300,
    shadowOpacity: 0.9,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  actingTag: {
    marginTop: 2,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: palette.gold300,
  },
  actingText: { fontSize: 10, lineHeight: 13, fontWeight: "700", letterSpacing: 0.3 },
  emote: {
    position: "absolute",
    top: -34,
    zIndex: 20,
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(253,246,227,0.96)",
    borderWidth: 1,
    borderColor: palette.gold300,
    ...shadow.soft,
  },
  emoteChar: { fontSize: 24, lineHeight: 30 },
  duelBadge: {
    position: "absolute",
    top: -2,
    right: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.night,
    borderWidth: 1,
    borderColor: palette.rubyText,
  },
  name: { fontSize: 11, marginTop: 2, maxWidth: SEAT_W, textAlign: "center" },
  chip: { paddingVertical: 0, marginTop: 1 },
  nick: { fontFamily: fonts.bodyBold, fontSize: 9, lineHeight: 12, maxWidth: SEAT_W, textAlign: "center" },
  chipText: { fontFamily: fonts.bodyBold, fontSize: 10, lineHeight: 14 },
  count: { fontFamily: fonts.displayBold, fontSize: 22, lineHeight: 26 },
});
