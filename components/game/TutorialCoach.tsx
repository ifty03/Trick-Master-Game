import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import { Caps, GlassPanel, RText } from "@/components/royal";
import { useT } from "@/lib/i18n";
import { tutorialDonePref } from "@/lib/prefs";
import { palette, radius, shadow, space } from "@/theme/tokens";
import type { GamePhase } from "@/types/game";

export interface CoachState {
  phase: GamePhase;
  isMyTurn: boolean;
  isDealer: boolean;
  hasBid: boolean;
  /** Points collected so far this round, by everyone. */
  collectedTotal: number;
  /** Cards on the table in the current trick. */
  trickCards: number;
  round: number;
  totalRounds: number;
}

type TipId = "welcome" | "deal" | "bid" | "reveal" | "play" | "trick" | "score" | "last";

/**
 * The guided first game: short tips that appear as the game reaches each
 * step, in order. A tip goes away with "Got it", or by itself once its moment
 * has passed (you dealt, you bid...). Reaching the scores marks the tutorial done.
 */
export function TutorialCoach({ state, top }: { state: CoachState; top: number }) {
  const t = useT();
  const [seen, setSeen] = useState<Set<TipId>>(() => new Set());
  const shown = useRef(new Set<TipId>());

  const tips = useMemo(
    () =>
      [
        {
          id: "welcome" as const,
          when: true,
          title: t("Your first game", "তোমার প্রথম খেলা"),
          text: t(
            "A short game against two bots. Tips like this one will guide you. Tap Got it to hide one.",
            "দুটো বটের সাথে ছোট একটা খেলা। এরকম টিপস তোমাকে পথ দেখাবে। লুকাতে 'বুঝেছি' চাপো।",
          ),
        },
        {
          id: "deal" as const,
          when: state.phase === "dealing" && state.isDealer,
          title: t("You're the dealer", "তুমি বাটবে"),
          text: t("Tap Shuffle & deal at the bottom. Everyone gets the same number of cards.", "নিচে 'বেটে দাও' চাপো। সবাই সমান কার্ড পাবে।"),
        },
        {
          id: "bid" as const,
          when: state.phase === "bidding" && state.isMyTurn && !state.hasBid,
          title: t("Make your bid", "ডাক দাও"),
          text: t(
            "Cards are just numbers (5, 10, 15…). The highest card wins a trick and takes the points of every card in it. Bid how many points you think you'll collect. Tap Safe for a sensible bid.",
            "কার্ড মানে শুধু সংখ্যা (৫, ১০, ১৫…)। সবচেয়ে বড় কার্ড হাত জেতে আর হাতের সব কার্ডের পয়েন্ট পায়। কত পয়েন্ট তুলতে পারবে মনে হয়, সেটা ডাকো। 'নিরাপদ' চাপলে একটা ভালো ডাক বসে যাবে।",
          ),
        },
        {
          id: "reveal" as const,
          when: state.phase === "playing" && state.trickCards === 0 && state.collectedTotal === 0 && !state.isMyTurn,
          title: t("Bids are open", "ডাক খুলে গেছে"),
          text: t("Now everyone plays one card per trick, taking turns around the table.", "এবার প্রতি হাতে সবাই পালা করে একটা করে কার্ড দেবে।"),
        },
        {
          id: "play" as const,
          when: state.phase === "playing" && state.isMyTurn,
          title: t("Your turn to play", "তোমার চাল"),
          text: t(
            "Tap a card to play it. Still need points? Play high to win the trick. Already made your bid? Throw your lowest card.",
            "একটা কার্ড চাপো। আরও পয়েন্ট লাগলে বড় কার্ড দাও, হাত জেতো। ডাক মিলে গেলে সবচেয়ে ছোট কার্ডটা ফেলো।",
          ),
        },
        {
          id: "trick" as const,
          when: state.phase === "playing" && state.collectedTotal > 0,
          title: t("Trick won", "হাত জেতা হলো"),
          text: t(
            "The highest card took the trick and all its points. The winner leads the next one.",
            "সবচেয়ে বড় কার্ড হাতটা আর তার সব পয়েন্ট নিয়ে গেল। জয়ী পরের হাত শুরু করবে।",
          ),
        },
        {
          id: "score" as const,
          when: state.phase === "scoring",
          title: t("Round scores", "রাউন্ডের স্কোর"),
          text: t(
            "Collected at least your bid? You score your bid. Fell short? 0 for the round. Tap Ready for the next round.",
            "ডাকের সমান বা বেশি তুললে ডাকের পয়েন্ট পাবে। কম হলে এই রাউন্ডে ০। পরের রাউন্ডের জন্য 'তৈরি' চাপো।",
          ),
        },
        {
          id: "last" as const,
          when: state.phase === "dealing" && state.round > 1 && state.round === state.totalRounds,
          title: t("Last round", "শেষ রাউন্ড"),
          text: t(
            "You've got it. After this round the highest total wins. Then play with friends: create a table and share its code.",
            "তুমি শিখে গেছ। এই রাউন্ডের পর যার মোট বেশি সে জিতবে। এরপর বন্ধুদের সাথে খেলো: টেবিল খুলে কোড পাঠাও।",
          ),
        },
      ] satisfies { id: TipId; when: boolean; title: string; text: string }[],
    [t, state],
  );

  // A tip for what's happening now comes first; the welcome only fills a quiet moment
  // (otherwise it would hide "You're the dealer" until you tapped Got it).
  const current =
    tips.find((tip) => tip.id !== "welcome" && tip.when && !seen.has(tip.id)) ??
    tips.find((tip) => tip.id === "welcome" && !seen.has(tip.id)) ??
    null;
  const dismiss = (id: TipId) => setSeen((s) => new Set(s).add(id));

  const currentId = current?.id;
  // A tip whose moment has passed (you dealt, bid or played) goes away by itself
  // and doesn't come back. The welcome tip only goes with "Got it".
  useEffect(() => {
    if (currentId) shown.current.add(currentId);
    const stale = tips.filter((tip) => tip.id !== "welcome" && !tip.when && !seen.has(tip.id) && shown.current.has(tip.id));
    if (stale.length) setSeen((s) => new Set([...s, ...stale.map((x) => x.id)]));
  }, [tips, seen, currentId]);

  // Reaching the scores counts as having learned the game.
  useEffect(() => {
    if (state.phase === "scoring" || state.phase === "finished") tutorialDonePref.set(true);
  }, [state.phase]);

  if (!current) return null;
  return (
    <Animated.View
      key={current.id}
      entering={FadeInDown.duration(260)}
      exiting={FadeOutUp.duration(180)}
      style={[styles.wrap, { top }]}
      accessibilityLiveRegion="polite"
    >
      <GlassPanel radius={radius.lg} style={styles.card} borderColor={palette.gold500}>
        <View style={{ flex: 1, gap: 2 }}>
          <Caps color={palette.gold300}>💡 {current.title}</Caps>
          <RText variant="bodySmall" color={palette.textSoft}>
            {current.text}
          </RText>
        </View>
        <Pressable onPress={() => dismiss(current.id)} accessibilityRole="button" hitSlop={8} style={styles.ok}>
          <RText variant="label" style={{ fontSize: 12 }} color={palette.night}>
            {t("Got it", "বুঝেছি")}
          </RText>
        </Pressable>
      </GlassPanel>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: space.md, right: space.md, zIndex: 40 },
  card: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md, ...shadow.soft },
  ok: { backgroundColor: palette.gold300, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill },
});
