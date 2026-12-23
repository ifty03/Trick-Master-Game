import React from "react";
import { StyleSheet, View } from "react-native";
import { Caps, GlassPanel, RText } from "@/components/royal";
import { brainSkills, type PlayerStats } from "@/lib/brainSkills";
import { useT } from "@/lib/i18n";
import { fonts, palette, radius, space } from "@/theme/tokens";

function brainRank(score: number, t: ReturnType<typeof useT>) {
  if (score >= 75) return t("Grandmaster 🧠👑", "মহাগুরু 🧠👑");
  if (score >= 60) return t("Mastermind 🧠", "মাস্টারমাইন্ড 🧠");
  if (score >= 45) return t("Sharp thinker", "তীক্ষ্ণ বুদ্ধি");
  if (score >= 30) return t("Rising strategist", "উঠতি কৌশলী");
  return t("Brain in training", "মগজের ব্যায়াম চলছে");
}

export function BrainSkills({ stats }: { stats: PlayerStats }) {
  const t = useT();
  const { skills, score } = brainSkills(stats);
  const names = {
    predict: [t("Prediction", "অনুমান"), t("Bids that came true", "যত ডাক মিলেছে")],
    strategy: [t("Strategy", "কৌশল"), t("Top-three finishes", "সেরা তিনে শেষ")],
    nerve: [t("Nerve", "সাহস"), t("How often your challenges are right", "তোমার চ্যালেঞ্জ কতবার ঠিক হয়")],
  } as const;
  return (
    <GlassPanel radius={radius.lg} style={styles.brain}>
      <View style={styles.brainHead}>
        <RText style={styles.brainScore} color={palette.gold100}>
          {score ?? "—"}
        </RText>
        <View style={{ flex: 1 }}>
          <Caps color={palette.gold300}>{t("Brain score", "বুদ্ধির স্কোর")}</Caps>
          <RText variant="heading">{score == null ? "—" : brainRank(score, t)}</RText>
        </View>
      </View>
      {skills.map((s) => (
        <View key={s.key} style={{ gap: 4 }}>
          <View style={styles.skillRow}>
            <RText color={palette.ivory}>{names[s.key][0]}</RText>
            <RText color={palette.gold200}>{s.value == null ? "—" : s.value}</RText>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${s.value ?? 0}%` }]} />
          </View>
          <RText variant="bodySmall" color={palette.textMuted}>
            {names[s.key][1]}
          </RText>
        </View>
      ))}
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  brain: { padding: space.md, gap: space.md },
  brainHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  brainScore: { fontFamily: fonts.displayBold, fontSize: 44, lineHeight: 50 },
  skillRow: { flexDirection: "row", justifyContent: "space-between" },
  track: { height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" },
  fill: { height: 8, borderRadius: 4, backgroundColor: palette.gold300 },
});
