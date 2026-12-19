// A banner at the top of any screen when someone invites you to a table or
// starts a rematch. Tap Join to go straight to the table.
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, usePathname } from "expo-router";
import * as Haptics from "expo-haptics";
import Animated, { SlideInUp, SlideOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RText } from "@/components/royal";
import { colors, palette, radius, shadow, space } from "@/theme/tokens";
import { getSocket } from "@/lib/socket";
import { playSound } from "@/lib/sound";
import type { InviteNote } from "@/lib/invites";
import { useT } from "@/lib/i18n";
import { declineInvite, dismissInvite } from "@/lib/push";

const SHOW_MS = 12_000;

export function InviteToast() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [note, setNote] = useState<InviteNote | null>(null);

  useEffect(() => {
    const s = getSocket();
    const onInvite = (n: InviteNote) => {
      setNote(n);
      playSound("chime");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    };
    // The game started or the table closed: the invite is no use any more.
    const onGone = (p: { room_id?: string }) => setNote((n) => (n && n.room_id === p?.room_id ? null : n));
    s.on("invite", onInvite);
    s.on("invite:gone", onGone);
    return () => {
      s.off("invite", onInvite);
      s.off("invite:gone", onGone);
    };
  }, []);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), SHOW_MS);
    return () => clearTimeout(t);
  }, [note]);

  // Already at that table: nothing to show.
  const visible = note && !pathname.includes(note.room_id);
  if (!visible) return null;

  return (
    <Animated.View entering={SlideInUp.duration(280)} exiting={SlideOutUp.duration(200)} style={[styles.wrap, { top: insets.top + space.sm }]}>
      <RText style={{ fontSize: 22 }}>{note.rematch ? "🔁" : "✉️"}</RText>
      <View style={{ flex: 1 }}>
        <RText variant="label" numberOfLines={1} color={palette.gold200}>
          {note.rematch
            ? t(`${note.from_name} wants a rematch!`, `${note.from_name} আবার খেলতে চায়!`)
            : t(`${note.from_name} invited you`, `${note.from_name} তোমাকে ডেকেছে`)}
        </RText>
        <RText variant="bodySmall" numberOfLines={1} color={palette.textSoft}>
          {note.room_name}
        </RText>
      </View>
      <Pressable
        onPress={() => {
          const id = note.room_id;
          setNote(null);
          declineInvite(id);
          dismissInvite(id);
        }}
        accessibilityRole="button"
        accessibilityLabel={t(`Decline the invite to ${note.room_name}`, `${note.room_name}-এর ডাক ফিরিয়ে দাও`)}
        hitSlop={8}
        style={styles.later}
      >
        <RText variant="label" color={palette.textMuted}>
          {t("Decline", "না")}
        </RText>
      </Pressable>
      <Pressable
        onPress={() => {
          const id = note.room_id;
          setNote(null);
          dismissInvite(id);
          router.push(`/(home)/join/${id}`);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Join ${note.room_name}`}
        style={styles.join}
      >
        <RText variant="label" color={palette.night}>
          {t("Join", "বসো")}
        </RText>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: space.md,
    right: space.md,
    zIndex: 1000,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: "rgba(30,6,16,0.97)",
    ...shadow.deep,
  },
  later: { paddingHorizontal: 6, paddingVertical: 6 },
  join: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: palette.gold300 },
});
