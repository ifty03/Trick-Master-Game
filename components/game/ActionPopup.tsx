// The popup for anything a player must do before the game can go on: deal, bid,
// answer a challenge, say ready. It shows how long is left, can be tucked away
// into a small pill (and brought back), and goes away by itself when the time
// runs out: the server acts for the player then, so the buttons would only fail.

import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, { FadeIn, FadeOut, SlideInDown, ZoomIn } from "react-native-reanimated";
import { Caps, GoldText, RText } from "@/components/royal";
import { useT } from "@/lib/i18n";
import { colors, fonts, palette, radius, space } from "@/theme/tokens";

/** Seconds left until an ISO time, updated a few times a second (null without a time). */
export function useSecondsLeft(iso?: string | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!iso) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [iso]);
  if (!iso) return null;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 1000));
}

export interface ActionPopupProps {
  visible: boolean;
  /** When the server stops waiting for this player. */
  deadline?: string | null;
  eyebrow?: string;
  title: string;
  tone?: "gold" | "ruby";
  /** Where the popup sits from the top (keeps the hand visible below it). */
  top: number;
  /** Once, when the time is up. */
  onExpired?: () => void;
  /** Whether the player may tuck the popup away (it always comes back on tap). */
  minimizable?: boolean;
  children: React.ReactNode;
}

export function ActionPopup({ visible, deadline, eyebrow, title, tone = "gold", top, onExpired, minimizable = true, children }: ActionPopupProps) {
  const t = useT();
  const left = useSecondsLeft(deadline);
  const timeUp = left === 0;
  const [tucked, setTucked] = useState(false);
  const [gone, setGone] = useState(false);
  // When this moment began, so the bar shows the real share of time left
  // (also after the popup was tucked away and opened again).
  const startedAt = useRef(Date.now());

  // A new deadline is a new moment to act: show it again, open.
  useEffect(() => {
    setTucked(false);
    setGone(false);
    startedAt.current = Date.now();
  }, [deadline, visible]);

  // Time's up: say so for a moment, then go away by itself.
  const told = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!visible || !timeUp || told.current === deadline) return;
    told.current = deadline;
    onExpired?.();
    const h = setTimeout(() => setGone(true), 1400);
    return () => clearTimeout(h);
  }, [visible, timeUp, deadline, onExpired]);

  if (!visible || gone) return null;
  const accent = tone === "ruby" ? palette.rubyText : palette.gold300;
  const hot = left !== null && left <= 5;

  if (tucked && !timeUp) {
    return (
      <Animated.View entering={ZoomIn.duration(180)} exiting={FadeOut.duration(150)} style={[styles.pillWrap, { top }]} pointerEvents="box-none">
        <Pressable
          onPress={() => setTucked(false)}
          style={[styles.pill, { borderColor: accent }]}
          accessibilityRole="button"
          accessibilityLabel={t(`${title}. Open`, `${title}। খোলো`)}
        >
          <Ionicons name="hand-left-outline" size={15} color={accent} />
          <RText variant="label" color={colors.text} numberOfLines={1} style={{ flexShrink: 1 }}>
            {title}
          </RText>
          {left !== null && (
            <RText style={[styles.pillClock, hot && { color: palette.rubyText }]} color={palette.gold200}>
              {left}s
            </RText>
          )}
          <Ionicons name="chevron-down" size={15} color={palette.textSoft} />
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} style={[StyleSheet.absoluteFill, styles.scrim]}>
      <Animated.View entering={SlideInDown.duration(260)} style={[styles.card, { marginTop: top, borderColor: accent + "88" }]} accessibilityViewIsModal>
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            {eyebrow ? <Caps color={accent}>{eyebrow}</Caps> : null}
            <GoldText variant="title" style={{ fontSize: 20, lineHeight: 26 }} numberOfLines={2}>
              {title}
            </GoldText>
          </View>
          {left !== null && (
            <View style={[styles.clock, hot && styles.clockHot]} accessibilityLabel={t(`${left} seconds left`, `আর ${left} সেকেন্ড`)}>
              <RText style={styles.clockText} color={hot ? palette.rubyMist : palette.gold200}>
                {left}
              </RText>
            </View>
          )}
          {minimizable && !timeUp && (
            <Pressable onPress={() => setTucked(true)} hitSlop={10} style={styles.close} accessibilityRole="button" accessibilityLabel={t("Hide for now", "এখন লুকাও")}>
              <Ionicons name="close" size={20} color={palette.textSoft} />
            </Pressable>
          )}
        </View>
        {deadline && left !== null && <Countdown deadline={deadline} startedAt={startedAt.current} tone={hot ? palette.rubyText : accent} />}
        {timeUp ? (
          <Animated.View entering={FadeIn.duration(160)} style={styles.timeUp}>
            <Ionicons name="time-outline" size={22} color={palette.rubyText} />
            <RText variant="label" color={palette.textSoft} style={{ flex: 1 }}>
              {t("Time's up. The game moves on.", "সময় শেষ। খেলা এগিয়ে যাচ্ছে।")}
            </RText>
          </Animated.View>
        ) : (
          children
        )}
      </Animated.View>
    </Animated.View>
  );
}

/** A thin bar that empties as the time runs out. */
function Countdown({ deadline, startedAt, tone }: { deadline: string; startedAt: number; tone: string }) {
  const end = new Date(deadline).getTime();
  const start = startedAt;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(h);
  }, []);
  const total = Math.max(1, end - start);
  const frac = Math.max(0, Math.min(1, (end - now) / total));
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${frac * 100}%`, backgroundColor: tone }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: "rgba(8,2,5,0.55)", zIndex: 60, paddingHorizontal: space.md },
  card: {
    padding: space.lg,
    gap: space.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    backgroundColor: "rgba(26,8,16,0.97)",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 16,
  },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm },
  clock: {
    minWidth: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
  },
  clockHot: { borderColor: palette.rubyText, backgroundColor: "rgba(179,38,74,0.35)" },
  clockText: { fontFamily: fonts.displayBold, fontSize: 18, lineHeight: 22, fontVariant: ["lining-nums", "tabular-nums"] },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)" },
  track: { height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" },
  fill: { height: 4, borderRadius: 2 },
  timeUp: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.sm },
  pillWrap: { position: "absolute", left: 0, right: 0, alignItems: "center", zIndex: 60 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    maxWidth: "90%",
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    backgroundColor: "rgba(26,8,16,0.96)",
  },
  pillClock: { fontFamily: fonts.displayBold, fontSize: 14, fontVariant: ["tabular-nums"] },
});
