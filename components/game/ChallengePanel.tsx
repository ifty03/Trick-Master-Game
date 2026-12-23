// Challenge mode: the short window after the bids are revealed, before the
// first card. Pick an opponent you think will miss their bid. Right: +stake,
// wrong: −stake. Only the challenger's score moves, and it counts at once.
//
// Games started under the old rule have no stake: there the target accepts
// (a duel) or declines (🐔). Scoring for such a duel (C = challenger, T = target, b = bid):
//   T makes:  T gets 2 × T.b, C loses their bid   (C: 0 if made, −C.b if missed)
//   T misses: T gets −T.b,    C gains T.b on top  (C: C.b + T.b if made, T.b if missed)

import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Avatar, Caps, GoldText, RoyalButton, RText, useReducedMotion } from "@/components/royal";
import { colors, fonts, palette, radius, space } from "@/theme/tokens";
import type { Challenge, GameState, RoomPlayer } from "@/types/game";
import { useT } from "@/lib/i18n";
import { ActionPopup, useSecondsLeft } from "@/components/game/ActionPopup";

export interface ChallengePanelProps {
  gameState: GameState;
  players: RoomPlayer[];
  myUserId: string;
  onThrow: (targetId: string) => Promise<void> | void;
  onAnswer: (accept: boolean) => Promise<void> | void;
  onDone: () => Promise<void> | void;
  bottomInset?: number;
  /** Where the popup sits from the top of the screen. */
  top?: number;
}

export function ChallengePanel({ gameState, players, myUserId, onThrow, onAnswer, onDone, top = 80 }: ChallengePanelProps) {
  const t = useT();
  const challenges = (gameState.challenges ?? []).filter((c) => c.status !== "expired");
  const bidOf = (uid: string) => gameState.bids[uid] ?? 0;
  const player = (uid: string) => players.find((p) => p.clerk_user_id === uid);
  const nameOf = (uid: string) => (uid === myUserId ? t("You", "তুমি") : player(uid)?.username ?? t("Player", "খেলোয়াড়"));

  const incoming = challenges.find((c) => c.target_id === myUserId && c.status === "pending");
  const stake = gameState.challenge_stake ?? 0;
  const lastPick = players.length > 2 ? gameState.last_challenged?.[myUserId] : undefined;
  const onMe = stake ? challenges.find((c) => c.target_id === myUserId) : undefined;
  const sent = challenges.find((c) => c.challenger_id === myUserId);
  const iAmDone = (gameState.ready_players ?? []).includes(myUserId);

  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "throw" | "accept" | "decline" | "done">(null);
  const run = async (what: NonNullable<typeof busy>, fn: () => Promise<void> | void) => {
    if (busy) return;
    setBusy(what);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  // Who can I challenge? Not me, not a 0 bid, not away, not already challenged, not last round's pick.
  const options = [...players]
    .filter((p) => p.clerk_user_id !== myUserId)
    .sort((a, b) => a.seat_order - b.seat_order)
    .map((p) => {
      const uid = p.clerk_user_id;
      let why: string | null = null;
      const bot = uid.startsWith("bot:");
      if (bidOf(uid) <= 0) why = t("Bid 0", "ডাক ০");
      else if (!bot && (p.status ?? "online") !== "online") why = t("Away", "নেই");
      else if (challenges.some((c) => c.target_id === uid)) why = t("Taken", "নেওয়া");
      else if (stake && uid === lastPick) why = t("Last round", "গত রাউন্ডে");
      return { p, uid, why };
    });

  useEffect(() => {
    // Someone else challenged my pick first.
    if (picked && options.find((o) => o.uid === picked)?.why) setPicked(null);
  });

  // ── the VS clash when a duel is accepted ──
  const [clash, setClash] = useState<Challenge | null>(null);
  const seenAccepted = useRef(new Set<string>());
  const acceptedKey = challenges
    .filter((c) => c.status === "accepted")
    .map((c) => `${c.challenger_id}>${c.target_id}`)
    .join(",");
  useEffect(() => {
    for (const c of challenges) {
      const key = `${c.challenger_id}>${c.target_id}`;
      if (c.status === "accepted" && !seenAccepted.current.has(key)) {
        seenAccepted.current.add(key);
        setClash(c);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        return;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acceptedKey]);
  useEffect(() => {
    if (!clash) return;
    const t = setTimeout(() => setClash(null), 2200);
    return () => clearTimeout(t);
  }, [clash]);

  const pickedBid = picked ? bidOf(picked) : 0;
  const myBid = bidOf(myUserId);

  return (
    <>
      <ActionPopup
        visible
        deadline={gameState.turn_deadline}
        eyebrow={t("⚔️ Challenge window", "⚔️ চ্যালেঞ্জের সময়")}
        title={incoming ? t("You've been challenged!", "তোমাকে চ্যালেঞ্জ দিয়েছে!") : t("Throw a challenge?", "চ্যালেঞ্জ দেবে?")}
        tone="ruby"
        top={top}
      >
        {!incoming && (
          <RText variant="bodySmall" color={palette.textMuted}>
            {onMe
              ? t(
                  `${nameOf(onMe.challenger_id)} thinks you'll miss your bid of ${myBid}. Your points don't change. Prove them wrong!`,
                  `${nameOf(onMe.challenger_id)} ভাবছে তুমি ${myBid} ডাক তুলতে পারবে না। তোমার পয়েন্ট বদলাবে না। ভুল প্রমাণ করো!`,
                )
              : stake
                ? t("Think a player will miss their bid? Challenge them.", "মনে হচ্ছে কেউ তার ডাক তুলতে পারবে না? চ্যালেঞ্জ করো।")
                : t("Bet that someone misses their bid.", "বাজি ধরো, কেউ তার ডাক মেলাতে পারবে না।")}
          </RText>
        )}

        {incoming ? (
          <IncomingDuel
            challenge={incoming}
            challengerName={nameOf(incoming.challenger_id)}
            challengerAvatar={player(incoming.challenger_id)?.avatar_url}
            myBid={myBid}
            busy={busy}
            onAccept={() => run("accept", () => onAnswer(true))}
            onDecline={() => run("decline", () => onAnswer(false))}
          />
        ) : !sent ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.options}>
              {options.map(({ p, uid, why }) => {
                const on = picked === uid;
                return (
                  <Pressable
                    key={uid}
                    disabled={!!why}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setPicked(on ? null : uid);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on, disabled: !!why }}
                    accessibilityLabel={`Challenge ${p.username}, bid ${bidOf(uid)}${why ? `, ${why}` : ""}`}
                    style={[styles.option, on && styles.optionOn, !!why && styles.optionOff]}
                  >
                    <Avatar name={p.username} uri={p.avatar_url} size={36} tone={on ? "ruby" : "gold"} />
                    <RText variant="label" numberOfLines={1} style={styles.optionName} color={on ? palette.rubyMist : colors.text}>
                      {p.username}
                    </RText>
                    <RText variant="bodySmall" style={{ fontSize: 11 }} color={why ? palette.textFaint : palette.gold300}>
                      {why ?? t(`Bid ${bidOf(uid)}`, `ডাক ${bidOf(uid)}`)}
                    </RText>
                  </Pressable>
                );
              })}
            </ScrollView>
            {picked ? (
              <Animated.View entering={FadeIn.duration(180)} style={{ gap: space.sm }}>
                <View style={styles.stakes}>
                  <StakeLine
                    tone="gold"
                    text={stake ? t(`${nameOf(picked)} misses → you get +${stake}`, `${nameOf(picked)} না পারলে → তুমি পাবে +${stake}`) : t(
                      `${nameOf(picked)} misses → you +${pickedBid}, ${nameOf(picked)} −${pickedBid}`,
                      `${nameOf(picked)} না পারলে → তুমি +${pickedBid}, ${nameOf(picked)} −${pickedBid}`,
                    )}
                  />
                  <StakeLine
                    tone="ruby"
                    text={stake ? t(`${nameOf(picked)} makes it → you lose ${stake}`, `${nameOf(picked)} পারলে → তোমার যাবে ${stake}`) : t(
                      `${nameOf(picked)} makes it → ${nameOf(picked)} ×2 (+${pickedBid * 2}), you lose your bid${myBid ? ` (−${myBid})` : ""}`,
                      `${nameOf(picked)} পারলে → ${nameOf(picked)} ×২ (+${pickedBid * 2}), তোমার ডাক যাবে${myBid ? ` (−${myBid})` : ""}`,
                    )}
                  />
                </View>
                <RoyalButton
                  label={t(`Challenge ${nameOf(picked)}`, `${nameOf(picked)}-কে চ্যালেঞ্জ`)}
                  variant="ruby"
                  height={48}
                  loading={busy === "throw"}
                  onPress={() => run("throw", () => onThrow(picked))}
                />
              </Animated.View>
            ) : null}
          </>
        ) : null}

        {challenges.length > 0 && (
          <View style={styles.duels}>
            {challenges.map((c) => (
              <DuelRow key={`${c.challenger_id}>${c.target_id}`} c={c} stake={stake} nameOf={nameOf} />
            ))}
          </View>
        )}

        {!incoming &&
          (iAmDone ? (
            <RText variant="bodySmall" align="center" color={palette.textMuted}>
              {t("Waiting for the others · play starts when the timer ends", "বাকিদের অপেক্ষা · সময় শেষ হলেই খেলা শুরু")}
            </RText>
          ) : (
            <RoyalButton
              label={sent ? t("Done · start play", "হয়েছে · খেলা শুরু") : t("No challenge · start play", "চ্যালেঞ্জ নেই · খেলা শুরু")}
              variant="ghost"
              height={44}
              loading={busy === "done"}
              onPress={() => run("done", onDone)}
            />
          ))}
      </ActionPopup>

      {clash && (
        <VsClash
          key={`${clash.challenger_id}>${clash.target_id}`}
          left={{ name: nameOf(clash.challenger_id), avatar: player(clash.challenger_id)?.avatar_url }}
          right={{ name: nameOf(clash.target_id), avatar: player(clash.target_id)?.avatar_url }}
        />
      )}
    </>
  );
}

function StakeLine({ tone, text }: { tone: "gold" | "ruby"; text: string }) {
  return (
    <View style={styles.stakeLine}>
      <View style={[styles.stakeDot, { backgroundColor: tone === "gold" ? palette.gold300 : palette.rubyText }]} />
      <RText variant="bodySmall" color={palette.textSoft} style={{ flex: 1 }}>
        {text}
      </RText>
    </View>
  );
}

function DuelRow({ c, stake, nameOf }: { c: Challenge; stake: number; nameOf: (uid: string) => string }) {
  const t = useT();
  const label =
    c.status === "accepted"
      ? stake
        ? `±${stake}`
        : t("Duel on", "লড়াই চলছে")
      : c.status === "declined"
        ? t("🐔 Chickened out", "🐔 পালিয়েছে")
        : c.status === "pending"
          ? t("Waiting…", "অপেক্ষা…")
          : t("Expired", "সময় শেষ");
  const color = c.status === "accepted" ? palette.rubySoft : c.status === "declined" ? palette.gold300 : palette.textMuted;
  return (
    <Animated.View entering={FadeIn.duration(220)} style={styles.duelRow}>
      <RText variant="label" numberOfLines={1} style={{ flex: 1 }}>
        {nameOf(c.challenger_id)} <RText color={palette.rubyText}>⚔️</RText> {nameOf(c.target_id)}
      </RText>
      <RText variant="bodySmall" color={color}>
        {label}
      </RText>
    </Animated.View>
  );
}

function IncomingDuel({
  challenge,
  challengerName,
  challengerAvatar,
  myBid,
  busy,
  onAccept,
  onDecline,
}: {
  challenge: Challenge;
  challengerName: string;
  challengerAvatar?: string;
  myBid: number;
  busy: string | null;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const t = useT();
  const left = useSecondsLeft(challenge.expires_at) ?? 0;
  const shake = useSharedValue(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    if (!reduced) {
      shake.value = withSequence(
        withTiming(-6, { duration: 50 }),
        withTiming(6, { duration: 70 }),
        withTiming(-4, { duration: 60 }),
        withTiming(0, { duration: 60 }),
      );
    }
  }, [reduced, shake]);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  return (
    <Animated.View style={[styles.incoming, shakeStyle]}>
      <View style={styles.incomingHead}>
        <Avatar name={challengerName} uri={challengerAvatar} size={40} tone="ruby" />
        <View style={{ flex: 1 }}>
          <GoldText variant="label" style={{ fontSize: 16 }}>
            {t(`${challengerName} challenges you!`, `${challengerName} তোমাকে চ্যালেঞ্জ দিয়েছে!`)}
          </GoldText>
          <RText variant="bodySmall" color={palette.textSoft}>
            {t(`They bet you won't make your bid of ${myBid}.`, `ওর বাজি, তুমি ${myBid} ডাক মেলাতে পারবে না।`)}
          </RText>
        </View>
        <RText style={styles.clockText} color={left <= 3 ? palette.rubyText : palette.gold200}>
          {left}
        </RText>
      </View>
      <View style={styles.stakes}>
        <StakeLine tone="gold" text={t(`Accept and make it → +${myBid * 2} (×2)`, `নিয়ে পারলে → +${myBid * 2} (×২)`)} />
        <StakeLine tone="ruby" text={t(`Accept and miss → −${myBid}`, `নিয়ে না পারলে → −${myBid}`)} />
        <StakeLine tone="gold" text={t("Decline → no points lost, but you're 🐔 Murgi this round", "না নিলে → পয়েন্ট যাবে না, কিন্তু এই রাউন্ডে তুমি 🐔 মুরগি")} />
      </View>
      {left === 0 ? (
        <RText variant="label" align="center" color={palette.textSoft}>
          {t("Too late: this challenge ran out.", "দেরি হয়ে গেছে: চ্যালেঞ্জের সময় শেষ।")}
        </RText>
      ) : (
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <RoyalButton label={t("🐔 Decline", "🐔 না")} variant="glass" height={48} style={{ flex: 1 }} loading={busy === "decline"} onPress={onDecline} />
        <RoyalButton label={t("⚔️ Accept", "⚔️ নিলাম")} variant="ruby" height={48} style={{ flex: 1.4 }} loading={busy === "accept"} onPress={onAccept} />
      </View>
      )}
    </Animated.View>
  );
}

/** Two avatars slam together with a VS flash when a challenge counts. */
export function VsClash({ left, right }: { left: { name: string; avatar?: string }; right: { name: string; avatar?: string } }) {
  const t = useT();
  const reduced = useReducedMotion();
  const l = useSharedValue(reduced ? 0 : -220);
  const r = useSharedValue(reduced ? 0 : 220);
  const vs = useSharedValue(reduced ? 1 : 0);
  const flash = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    l.value = withSpring(0, { damping: 18, stiffness: 200 });
    r.value = withSpring(0, { damping: 18, stiffness: 200 });
    vs.value = withDelay(260, withSequence(withTiming(1.3, { duration: 140 }), withSpring(1, { damping: 14 })));
    flash.value = withDelay(260, withSequence(withTiming(0.8, { duration: 60 }), withTiming(0, { duration: 420, easing: Easing.out(Easing.quad) })));
  }, [reduced, l, r, vs, flash]);
  const ls = useAnimatedStyle(() => ({ transform: [{ translateX: l.value }] }));
  const rs = useAnimatedStyle(() => ({ transform: [{ translateX: r.value }] }));
  const vss = useAnimatedStyle(() => ({ transform: [{ scale: vs.value }], opacity: Math.min(1, vs.value) }));
  const fs = useAnimatedStyle(() => ({ opacity: flash.value }));

  return (
    <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(260)} style={styles.clash} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, styles.clashFlash, fs]} />
      <View style={styles.clashBand}>
        <Animated.View style={[styles.fighter, ls]}>
          <Avatar name={left.name} uri={left.avatar} size={64} tone="gold" />
          <RText variant="label" numberOfLines={1} color={palette.gold200}>
            {left.name}
          </RText>
        </Animated.View>
        <Animated.View style={vss}>
          <RText style={styles.vs}>VS</RText>
          <RText style={styles.bolt}>⚡</RText>
        </Animated.View>
        <Animated.View style={[styles.fighter, rs]}>
          <Avatar name={right.name} uri={right.avatar} size={64} tone="ruby" />
          <RText variant="label" numberOfLines={1} color={palette.rubyMist}>
            {right.name}
          </RText>
        </Animated.View>
      </View>
      <Caps color={palette.rubySoft} style={{ marginTop: space.sm }}>
        {t("Challenge!", "চ্যালেঞ্জ!")}
      </Caps>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginHorizontal: space.md,
    padding: space.md,
    gap: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "rgba(255,107,134,0.35)",
    backgroundColor: "rgba(30,6,16,0.94)",
  },
  header: { flexDirection: "row", alignItems: "center", gap: space.sm },
  clock: {
    minWidth: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
  },
  clockHot: { borderColor: palette.rubyText, backgroundColor: "rgba(179,38,74,0.35)" },
  clockText: { fontFamily: fonts.displayBold, fontSize: 18, lineHeight: 22, fontVariant: ["lining-nums", "tabular-nums"] },
  options: { gap: space.sm, paddingVertical: 2 },
  option: {
    width: 84,
    alignItems: "center",
    gap: 2,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  optionOn: { borderColor: palette.rubyText, backgroundColor: "rgba(179,38,74,0.28)" },
  optionOff: { opacity: 0.4 },
  optionName: { maxWidth: 76, fontSize: 12 },
  stakes: { gap: 4 },
  stakeLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  stakeDot: { width: 6, height: 6, borderRadius: 3 },
  duels: { gap: 4, paddingTop: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  duelRow: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingTop: 4 },
  incoming: {
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.rubyText,
    backgroundColor: "rgba(142,27,54,0.32)",
  },
  incomingHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  clash: { ...StyleSheet.absoluteFillObject, zIndex: 50, elevation: 50, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(10,2,6,0.72)" },
  clashFlash: { backgroundColor: palette.rubyMist },
  clashBand: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.lg },
  fighter: { alignItems: "center", gap: 6, width: 96 },
  vs: {
    fontFamily: fonts.displayBold,
    fontSize: 44,
    lineHeight: 50,
    color: palette.gold200,
    textAlign: "center",
    textShadowColor: palette.rubyBright,
    textShadowRadius: 18,
  },
  bolt: { position: "absolute", top: -18, right: -16, fontSize: 22 },
});
