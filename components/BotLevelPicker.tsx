// Easy / Normal / Hard for practice games.
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Caps, RText } from "@/components/royal";
import { useT } from "@/lib/i18n";
import type { BotLevel } from "@/lib/prefs";
import { colors, palette, radius, space } from "@/theme/tokens";

export function BotLevelPicker({ value, onChange }: { value: BotLevel; onChange: (v: BotLevel) => void }) {
  const t = useT();
  const levels: { id: BotLevel; label: string; hint: string }[] = [
    { id: "easy", label: t("Easy", "সহজ"), hint: t("Simple play with plenty of mistakes. Good for learning.", "সাদামাটা খেলে, ভুলও করে অনেক। শেখার জন্য ভালো।") },
    { id: "normal", label: t("Normal", "মাঝারি"), hint: t("Plans for its bid, but slips now and then.", "নিজের ডাক মেলানোর হিসাব করে, তবে মাঝে মাঝে ভুল করে।") },
    { id: "hard", label: t("Hard", "কঠিন"), hint: t("Counts cards, thinks ahead and tries to spoil your bid.", "কার্ড গোনে, আগে থেকে ভাবে, তোমার ডাক নষ্ট করতে চায়।") },
  ];
  return (
    <View style={{ gap: 7 }}>
      <Caps>{t("Bot level", "বটের লেভেল")}</Caps>
      <View style={styles.row} accessibilityRole="radiogroup">
        {levels.map((l) => {
          const on = l.id === value;
          return (
            <Pressable
              key={l.id}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onChange(l.id);
              }}
              style={[styles.option, on && styles.optionOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${l.label}. ${l.hint}`}
            >
              <RText variant="label" color={on ? colors.textOnGold : palette.gold200}>
                {l.label}
              </RText>
            </Pressable>
          );
        })}
      </View>
      <RText variant="bodySmall" color={palette.textMuted}>
        {levels.find((l) => l.id === value)?.hint}
      </RText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 4, padding: 4, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline },
  option: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", paddingHorizontal: space.sm, borderRadius: radius.pill },
  optionOn: { backgroundColor: palette.gold300 },
});
