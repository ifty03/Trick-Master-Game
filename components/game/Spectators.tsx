// For the players at a table: how many people are watching, their cheers
// floating up the side, and (for the host) a switch to send them away.
import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import { Dialog, RoyalButton, RText } from "@/components/royal";
import { tableSocket } from "@/lib/socket";
import { emoteOf } from "@/lib/emotes";
import { useT } from "@/lib/i18n";
import { setSpectatorsAllowed } from "@/lib/watch";
import { colors, palette, radius } from "@/theme/tokens";

interface Cheer {
  key: number;
  char: string;
  name: string;
}

/** Live spectator count and cheers for a table. */
export function useSpectators(roomId: string | undefined, seated?: boolean) {
  const [count, setCount] = useState(0);
  // Only someone known to have no seat here is sent to watch instead.
  const seatedRef = useRef(seated);
  seatedRef.current = seated;
  const [cheers, setCheers] = useState<Cheer[]>([]);
  useEffect(() => {
    if (!roomId) return;
    const s = tableSocket(roomId);
    const onCount = (e: { room_id: string; count: number }) => e.room_id === roomId && setCount(e.count);
    const onCheer = (e: { emote: string; name: string }) => {
      const em = emoteOf(e.emote);
      if (!em) return;
      const c = { key: Date.now() + Math.random(), char: em.char, name: e.name };
      setCheers((list) => [...list.slice(-4), c]);
      setTimeout(() => setCheers((list) => list.filter((x) => x.key !== c.key)), 2600);
    };
    // Not a player at this game (an old link, a lost seat): watch it instead.
    const onWatchRequired = (e: { room_id: string }) => {
      if (e.room_id === roomId && seatedRef.current === false) router.replace(`/(home)/watch/${roomId}` as never);
    };
    s.on("spectators", onCount);
    s.on("watch:react", onCheer);
    s.on("watch:required", onWatchRequired);
    return () => {
      s.off("spectators", onCount);
      s.off("watch:react", onCheer);
      s.off("watch:required", onWatchRequired);
    };
  }, [roomId]);
  return { count, cheers };
}

/** "👁 3" under the round number; the host can tap it to turn watching off or on. */
export function SpectatorChip({
  roomId,
  count,
  isHost,
  allowed,
  onAllowedChange,
}: {
  roomId: string;
  count: number;
  isHost: boolean;
  allowed: boolean;
  onAllowedChange: (allowed: boolean) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!count && !(isHost && !allowed)) return null;

  const change = async (next: boolean) => {
    setBusy(true);
    try {
      await setSpectatorsAllowed(roomId, next);
      onAllowedChange(next);
      setOpen(false);
    } catch {
      // stays as it was
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Pressable
        onPress={isHost ? () => setOpen(true) : undefined}
        disabled={!isHost}
        hitSlop={6}
        accessibilityRole={isHost ? "button" : "text"}
        accessibilityLabel={allowed ? t(`${count} watching`, `${count} জন দেখছে`) : t("Watching is off", "দেখা বন্ধ")}
        style={styles.chip}
      >
        <Ionicons name={allowed ? "eye-outline" : "eye-off-outline"} size={12} color={palette.textMuted} />
        {allowed && (
          <RText variant="bodySmall" style={{ fontSize: 11 }} color={palette.textMuted}>
            {count}
          </RText>
        )}
      </Pressable>
      <Dialog
        visible={open}
        onClose={() => setOpen(false)}
        icon={allowed ? "eye-outline" : "eye-off-outline"}
        title={allowed ? t(`${count} watching`, `${count} জন দেখছে`) : t("Watching is off", "দেখা বন্ধ")}
        message={
          allowed
            ? t(
                "Spectators see the cards on the table, never anyone's hand. You can send them away and stop new ones.",
                "দর্শকেরা শুধু টেবিলের কার্ড দেখে, কারো হাত নয়। চাইলে তাদের সরিয়ে দিতে আর নতুন দর্শক বন্ধ করতে পারো।"
              )
            : t("Nobody can watch this game. Let people watch again?", "এই খেলা কেউ দেখতে পারছে না। আবার দেখতে দেবে?")
        }
        footer={
          <View style={{ gap: 8 }}>
            <RoyalButton
              label={allowed ? t("Stop spectators", "দর্শক বন্ধ করো") : t("Let people watch", "দেখতে দাও")}
              variant={allowed ? "ruby" : undefined}
              loading={busy}
              onPress={() => change(!allowed)}
            />
            <RoyalButton label={t("Close", "বন্ধ")} variant="ghost" onPress={() => setOpen(false)} />
          </View>
        }
      />
    </>
  );
}

/** Spectators' cheers, floating up the right edge (never over your cards). */
export function SpectatorCheers({ cheers, top }: { cheers: Cheer[]; top: number }) {
  if (!cheers.length) return null;
  return (
    <View pointerEvents="none" style={[styles.cheers, { top }]}>
      {cheers.map((c) => (
        <Animated.View key={c.key} entering={FadeInDown.duration(300)} exiting={FadeOut.duration(400)} style={styles.cheer}>
          <RText style={{ fontSize: 20 }}>{c.char}</RText>
          <RText variant="bodySmall" style={{ fontSize: 9 }} color={palette.textMuted} numberOfLines={1}>
            {c.name}
          </RText>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginTop: 2,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  cheers: { position: "absolute", right: 10, gap: 4, alignItems: "center", width: 56 },
  cheer: { alignItems: "center" },
});
