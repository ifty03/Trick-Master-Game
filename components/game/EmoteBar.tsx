// The quick-emote button on the game table. Tap it to open a row of emotes;
// tapping one shows it over your seat on every phone at the table.
import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, { FadeIn, FadeOut, ZoomIn } from "react-native-reanimated";
import { RText } from "@/components/royal";
import { colors, palette, shadow } from "@/theme/tokens";
import { EMOTES, type EmoteId } from "@/lib/emotes";

/** Local limit, matching the server's (one a second, a burst of three). */
const COOLDOWN_MS = 900;

export function EmoteBar({ onSend }: { onSend: (id: EmoteId) => void }) {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState(0);

  const send = (id: EmoteId) => {
    const now = Date.now();
    if (now - last < COOLDOWN_MS) return;
    setLast(now);
    Haptics.selectionAsync().catch(() => {});
    onSend(id);
    setOpen(false);
  };

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      {open && (
        <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(140)} style={styles.tray}>
          {EMOTES.map((e, i) => (
            <Animated.View key={e.id} entering={ZoomIn.delay(i * 25).springify().damping(12)}>
              <Pressable
                onPress={() => send(e.id)}
                accessibilityRole="button"
                accessibilityLabel={`Send ${e.label}`}
                hitSlop={4}
                style={({ pressed }) => [styles.emote, pressed && { transform: [{ scale: 1.25 }] }]}
              >
                <RText style={styles.char}>{e.char}</RText>
              </Pressable>
            </Animated.View>
          ))}
        </Animated.View>
      )}
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          setOpen((o) => !o);
        }}
        accessibilityRole="button"
        accessibilityLabel={open ? "Close emotes" : "Send an emote"}
        style={[styles.toggle, open && styles.toggleOn]}
      >
        <RText style={styles.char}>{open ? "✕" : "😄"}</RText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", right: 12, bottom: 8, alignItems: "flex-end", gap: 8, zIndex: 30 },
  tray: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    width: 4 * 44 + 3 * 4 + 16 + 2,
    gap: 4,
    padding: 8,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: "rgba(30,6,16,0.95)",
    ...shadow.soft,
  },
  emote: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  char: { fontSize: 24, lineHeight: 30 },
  toggle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: "rgba(30,6,16,0.85)",
  },
  toggleOn: { borderColor: palette.gold300 },
});
